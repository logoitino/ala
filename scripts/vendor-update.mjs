/** Owner-run staging deployment. Plan is offline; apply is explicit, source-bound and never a blanket vendor-settings update. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { parseOptions, targets, verifyProject, verifyPreviewEnv, nativeInput, verifyBaseline, finishedBuilds, verifyFunctionConfig, migrationPlan } from './vendor-update-policy.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const MOBILE = path.join(ROOT, 'apps/mobile');
const SCRIPT = fileURLToPath(import.meta.url);
const PIN = { supabase: '2.118.0', eas: '24.8.0' };
const stateDir = path.join(os.homedir(), 'Library', 'Application Support', 'Tapuai', 'vendor-updates');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const fail = (message) => { throw new Error(message); };
const quote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('EXPO_PUBLIC_') && !['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'EAS_NO_VCS', 'EXPO_NO_DOTENV'].includes(key)));
const childEnv = () => ({ ...cleanEnv(), EXPO_NO_DOTENV: '1', FORCE_COLOR: '0', NO_COLOR: '1' });

function git(args, cwd = ROOT) {
  const result = spawnSync('git', args, { cwd, env: childEnv(), encoding: 'utf8', timeout: 30000 });
  if (result.status !== 0) fail('Git source inspection failed. No deployment should continue.');
  return result.stdout.trim();
}

function config() {
  for (const name of ['app.config.ts', 'app.config.js', 'app.config.mjs', 'app.config.cjs']) if (fs.existsSync(path.join(MOBILE, name))) fail('Dynamic Expo config requires a reviewed target/native validation update.');
  const app = json(path.join(MOBILE, 'app.json')).expo;
  verifyProject(app, json(path.join(MOBILE, 'eas.json')));
  verifyFunctionConfig(fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8'));
  return app;
}

function nativeHash() {
  const hash = createHash('sha256');
  const files = git(['ls-files', '-z']).split('\0').filter(nativeInput).sort();
  for (const file of files) {
    const absolute = path.join(ROOT, file);
    if (fs.lstatSync(absolute).isSymbolicLink()) fail('Native input symlinks require explicit review.');
    hash.update(file + '\0').update(fs.readFileSync(absolute)).update('\0');
  }
  return hash.digest('hex');
}

function exactSource(source) {
  if (git(['rev-parse', 'HEAD']) !== source || git(['status', '--porcelain', '--untracked-files=all'])) fail('Source changed or is uncommitted. Commit reviewed work and restart the update.');
  verifyCommittedFiles(ROOT, source);
  config();
}

/** Byte-level source verification is independent of git index flags and rejects ignored app/SQL inputs. */
export function verifyCommittedFiles(root, source) {
  // Git status alone misses assume-unchanged/skip-worktree entries; compare every tracked blob byte directly.
  for (const record of git(['ls-tree', '-r', '-z', source], root).split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t');
    const [mode, kind, expected] = record.slice(0, tab).split(' ');
    const file = record.slice(tab + 1);
    const absolute = path.join(root, file);
    if (kind !== 'blob' || !['100644', '100755'].includes(mode) || !fs.lstatSync(absolute).isFile()) fail('Unsupported tracked source input requires review.');
    const bytes = fs.readFileSync(absolute);
    const actual = createHash(expected.length === 64 ? 'sha256' : 'sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    if (actual !== expected) fail('Tracked source bytes differ from the reviewed commit. Restart after committing the intended changes.');
  }
  const tracked = new Set(git(['ls-tree', '-r', '--name-only', source], root).split('\n'));
  for (const directory of ['apps/mobile/src', 'apps/mobile/app', 'packages', 'supabase/functions']) {
    const inspect = (relative) => {
      for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.DS_Store') continue;
        const file = `${relative}/${entry.name}`;
        if (entry.isDirectory()) inspect(file);
        else if (!tracked.has(file)) fail('Uncommitted or ignored app source exists. Review it before publishing a bundle.');
      }
    };
    inspect(directory);
  }
  for (const name of fs.readdirSync(path.join(root, 'supabase/migrations'))) {
    if (name.endsWith('.sql') && !tracked.has(`supabase/migrations/${name}`)) fail('An ignored/uncommitted SQL migration exists. Review and commit it before deploying.');
  }
}

function privateDirectory(directory) {
  let ancestor = directory;
  while (ancestor !== path.dirname(ancestor)) {
    if (fs.existsSync(ancestor) && fs.lstatSync(ancestor).isSymbolicLink()) fail('Private deployment state must not use symlinks.');
    ancestor = path.dirname(ancestor);
  }
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const stat = fs.statSync(directory);
  if (!stat.isDirectory() || (stat.mode & 0o077) || stat.uid !== process.getuid?.()) fail('Deployment state must be owned by you with permissions0700.');
}

function save(file, value) {
  if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) fail('Refusing a symlink deployment receipt.');
  const temporary = `${file}.${randomUUID()}.partial`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  fs.renameSync(temporary, file);
}

function cli(name) {
  const candidates = (process.env.PATH ?? '').split(path.delimiter).map((directory) => path.join(directory, name));
  const cache = path.join(os.homedir(), '.npm/_npx');
  if (fs.existsSync(cache)) for (const entry of fs.readdirSync(cache)) candidates.push(path.join(cache, entry, 'node_modules/.bin', name));
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const version = spawnSync(candidate, ['--version'], { encoding: 'utf8', timeout: 10000, env: childEnv() });
    const observed = version.stdout?.match(/(?:^|\/)(\d+\.\d+\.\d+)(?:\s|$)/)?.[1];
    if (version.status === 0 && observed === PIN[name]) return candidate;
  }
  fail(`Install/login with the reviewed ${name} CLI version ${PIN[name]}; see docs/engineering/VENDOR_UPDATES.md. No automatic download.`);
}

/** Output may be shown in the owner's Terminal, but is never put in receipts. */
export function command(binary, args, { cwd = ROOT, capture = false, echo = false, timeout = 600000 } = {}) {
  return new Promise((resolve, reject) => {
    // Separate POSIX group lets cancellation terminate bundlers/descendants as well as the CLI.
    // Parent owns all confirmation; vendor children are noninteractive and receive no Terminal stdin.
    const child = spawn(binary, args, { cwd, env: childEnv(), detached: process.platform !== 'win32', stdio: ['ignore', capture ? 'pipe' : 'inherit', capture === 'combined' ? 'pipe' : 'inherit'] });
    let output = '';
    let stopped = false;
    let escalation;
    let finalStop;
    const signal = (name) => {
      try { if (process.platform !== 'win32') process.kill(-child.pid, name); else child.kill(name); } catch { /* An already closed group is normal. */ }
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      signal('SIGTERM');
      escalation = setTimeout(() => {
        signal('SIGKILL');
        // A pipe held by an escaped/reparented process cannot keep the owner waiting forever.
        finalStop = setTimeout(() => { child.stdout?.destroy(); child.stderr?.destroy(); cleanup(); reject(new Error('Command failed or was cancelled. Inspect vendor state before rerunning.')); }, 1000);
      }, 1000);
    };
    const timer = setTimeout(stop, timeout);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    const collect = (chunk) => {
      if (echo) process.stdout.write(chunk);
      output += chunk;
      if (output.length > 16_000_000) stop();
    };
    child.stdout?.on('data', collect);
    if (capture === 'combined') child.stderr?.on('data', collect);
    const cleanup = () => { clearTimeout(timer); clearTimeout(escalation); clearTimeout(finalStop); process.removeListener('SIGINT', stop); process.removeListener('SIGTERM', stop); };
    child.once('error', () => { cleanup(); reject(new Error('Command could not start. Inspect CLI setup before rerunning.')); });
    child.once('close', (code, signal) => {
      if (stopped) { try { if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL'); } catch { /* Closed group. */ } }
      cleanup();
      if (stopped || signal || code !== 0) reject(new Error('Command failed or was cancelled. Earlier completed steps remain applied; inspect the receipt and vendor before rerunning.'));
      else resolve(output);
    });
  });
}

async function capability(binary, args, flags) {
  const help = await command(binary, [...args, '--help'], { capture: true, timeout: 30000 });
  if (flags.some((flag) => !help.includes(flag))) fail('Installed CLI lacks required safety flags; review the pinned tooling before deployment.');
}

async function confirmation(message, expected) {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try { if ((await input.question(`${message}\nType ${expected}: `)).trim() !== expected) fail('Cancelled before the next deployment.'); }
  finally { input.close(); }
}

async function previewEnvironment(eas) {
  config();
  const output = await command(eas, ['env:exec', 'preview', `${quote(process.execPath)} ${quote(SCRIPT)} --check-preview-env`, '--non-interactive'], { cwd: MOBILE, capture: true, timeout: 120000 });
  const matches = [...output.matchAll(/^TAPUAI_PREVIEW_ENV_SHA:([a-f0-9]{64})$/gm)];
  if (matches.length !== 1) fail('Preview environment verification failed; no public or private values were retained.');
  return matches[0][1];
}

async function main(args) {
  // EAS env:exec runs this read-only check inside the actual effective preview environment.
  if (args.length === 1 && args[0] === '--check-preview-env') {
    config();
    console.log(`TAPUAI_PREVIEW_ENV_SHA:${verifyPreviewEnv(process.env)}`);
    return;
  }
  const options = parseOptions(args);
  console.log('Tapua’i staging updates — database → payment/Connect functions → Expo preview.');
  console.log(`Supabase ${targets.supabase}; Expo ${targets.expo}; preview only.`);
  console.log(`Selected: ${options.only.join(', ')}; mobile ${options.mobile}; platform ${options.platform}.`);
  console.log('Web hosting: unconfigured. Stripe settings/webhook, OAuth, secrets and store submission: excluded.');
  if (options.help || !options.apply) {
    console.log('Offline plan only. Run corepack pnpm vendors:update --apply to execute as owner.');
    console.log('Options: --only database,functions,mobile | --mobile update/build | --platform android/ios/all');
    console.log('First phone deployment needs --mobile build to establish a finished preview baseline.');
    return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) fail('Apply requires your interactive Terminal for owner/staging and SQL review.');
  const source = git(['rev-parse', 'HEAD']);
  exactSource(source);
  privateDirectory(stateDir);
  const lock = path.join(stateDir, 'run.lock');
  try { fs.mkdirSync(lock, { mode: 0o700 }); } catch { fail('Another update or unfinished lock exists. Inspect it before starting another deployment.'); }
  const receiptFile = path.join(stateDir, `${randomUUID()}.json`);
  const receipt = { source, project: targets.supabase, expo: targets.expo, startedAt: new Date().toISOString(), steps: Object.fromEntries(options.only.map((name) => [name, 'not-attempted'])), outcome: 'running' };
  fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, source, startedAt: receipt.startedAt }), { flag: 'wx', mode: 0o600 });
  let active = 'preflight';
  try {
    save(receiptFile, receipt);
    const supabase = options.only.some((name) => name !== 'mobile') ? cli('supabase') : null;
    const eas = options.only.includes('mobile') ? cli('eas') : null;
    if (options.only.includes('database')) await capability(supabase, ['db', 'push'], ['--project-ref', '--dry-run', '--skip-vault', '--yes']);
    if (options.only.includes('functions')) await capability(supabase, ['functions', 'deploy'], ['--project-ref', '--use-api']);
    if (eas) {
      await capability(eas, ['env:exec'], ['ENVIRONMENT', 'BASH_COMMAND', '--non-interactive']);
      await capability(eas, [options.mobile === 'build' ? 'build' : 'update'], options.mobile === 'build' ? ['--wait', '--freeze-credentials', '--profile', '--json'] : ['--environment', '--channel', '--json']);
    }
    console.log('Running full local quality gate before any deployment...');
    await command('corepack', ['pnpm', 'check', '--state-dir', path.join(stateDir, 'source-' + createHash('sha256').update(ROOT).digest('hex').slice(0, 12))], { timeout: 900000 });
    exactSource(source);
    const initialEnv = eas ? await previewEnvironment(eas) : null;
    const native = nativeHash();
    const baselinePath = path.join(stateDir, 'preview-baseline.json');
    if (eas && options.mobile === 'update') verifyBaseline(fs.existsSync(baselinePath) ? json(baselinePath) : null, native, initialEnv, options.platform, config().version);
    await confirmation('Confirm this is the reviewed STAGING source and staging Stripe server secrets remain TEST mode. This may publish code or request a preview build.', 'UPDATE STAGING TEST');
    for (const step of options.only) {
      active = step;
      exactSource(source);
      receipt.steps[step] = 'running'; save(receiptFile, receipt);
      if (step === 'database') {
        const tracked = new Set(git(['ls-tree', '-r', '--name-only', source, '--', 'supabase/migrations']).split('\n'));
        const files = new Map(fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).map((name) => {
          if (!tracked.has(`supabase/migrations/${name}`)) fail('An ignored/uncommitted SQL migration exists. Review and commit it before deploying.');
          return [name, createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'supabase/migrations', name))).digest('hex')];
        }));
        const dryArgs = ['db', 'push', '--project-ref', targets.supabase, '--skip-vault', '--dry-run'];
        const plan = migrationPlan(await command(supabase, dryArgs, { capture: 'combined', echo: true }), files);
        receipt.migrations = plan; save(receiptFile, receipt);
        if (plan.names.length) {
          await confirmation('Review these exact SQL files/prerequisites and migration history. Confirm only after reviewing the dry-run inventory.', `SQL ${plan.hash.slice(0, 12)}`);
          exactSource(source);
          const again = migrationPlan(await command(supabase, dryArgs, { capture: 'combined', echo: true }), files);
          if (again.hash !== plan.hash) fail('Pending SQL changed after review; no migration should continue.');
          exactSource(source);
          await command(supabase, ['db', 'push', '--project-ref', targets.supabase, '--skip-vault', '--yes']);
        }
      } else if (step === 'functions') {
        for (const name of targets.functions) {
          exactSource(source);
          receipt.functions ??= {}; receipt.functions[name] = 'running'; save(receiptFile, receipt);
          await command(supabase, ['functions', 'deploy', name, '--project-ref', targets.supabase, '--use-api']);
          receipt.functions[name] = 'command-succeeded'; save(receiptFile, receipt);
        }
      } else {
        const envHash = await previewEnvironment(eas);
        if (envHash !== initialEnv) fail('Preview environment changed after preflight; stop and review.');
        exactSource(source);
        if (options.mobile === 'update') {
          verifyBaseline(json(baselinePath), nativeHash(), envHash, options.platform, config().version);
          await command(eas, ['update', '--channel', 'preview', '--environment', 'preview', '--platform', options.platform, '--message', `Staging ${source.slice(0, 12)}`, '--json'], { cwd: MOBILE, capture: true, echo: true });
        } else {
          const output = await command(eas, ['build', '--profile', 'preview', '--platform', options.platform, '--wait', '--freeze-credentials', '--json', '--non-interactive'], { cwd: MOBILE, capture: true, echo: true, timeout: 5400000 });
          exactSource(source);
          const builds = finishedBuilds(JSON.parse(output), source, options.platform, config().version);
          save(baselinePath, { project: targets.expo, environment: 'preview', source, nativeHash: native, envHash, builds });
          receipt.builds = builds;
        }
      }
      receipt.steps[step] = 'command-succeeded'; save(receiptFile, receipt);
    }
    receipt.outcome = 'selected-commands-succeeded';
    console.log('Selected commands succeeded. Hosted behavior/device installation and excluded services remain separate checks.');
  } catch (error) {
    receipt.outcome = 'stopped'; receipt.failedStep = active;
    if (receipt.steps[active]) receipt.steps[active] = 'failed-or-unknown';
    for (const name of Object.keys(receipt.functions ?? {})) if (receipt.functions[name] === 'running') receipt.functions[name] = 'failed-or-unknown';
    throw error;
  } finally {
    receipt.finishedAt = new Date().toISOString(); save(receiptFile, receipt);
    fs.unlinkSync(path.join(lock, 'owner.json')); fs.rmdirSync(lock);
    console.log(`Private result: ${receiptFile}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT) {
  main(process.argv.slice(2)).catch((error) => {
    // Fixed program errors are safe; JSON/filesystem/provider messages are deliberately not exposed here.
    console.error(error instanceof SyntaxError || error.code ? 'Update stopped: inspect configuration/CLI and private result. No automatic retry.' : error.message);
    process.exitCode = 1;
  });
}
