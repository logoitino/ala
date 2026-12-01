/** Staging deploy policy rejects unsafe targets, source drift and false completion without contacting vendors. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { command, verifyCommittedFiles } from '../vendor-update.mjs';
import { parseOptions, verifyProject, verifyPreviewEnv, nativeInput, verifyBaseline, finishedBuilds, targets, verifyFunctionConfig, migrationPlan } from '../vendor-update-policy.mjs';

test('default plans; only explicit apply and known selections are accepted', () => {
  assert.equal(parseOptions([]).apply, false);
  assert.deepEqual(parseOptions(['--only', 'functions']).only, ['functions']);
  for (const args of [['--production'], ['--only', 'web'], ['--only', 'stripe-webhook'], ['--mobile', 'production'], ['--platform', 'windows'], ['--apply', '--apply']]) {
    assert.throws(() => parseOptions(args));
  }
});

const expo = { extra: { eas: { projectId: targets.expo } }, updates: { url: `https://u.expo.dev/${targets.expo}` }, runtimeVersion: { policy: 'appVersion' } };
const eas = { build: { preview: { channel: 'preview', distribution: 'internal', environment: 'preview', env: { EXPO_PUBLIC_APP_ENV: 'preview' } } } };
test('both update URL and explicit preview profile must match', () => {
  verifyProject(expo, eas);
  assert.throws(() => verifyProject({ ...expo, updates: { url: 'https://u.expo.dev/other' } }, eas));
  assert.throws(() => verifyProject(expo, { build: { preview: { ...eas.build.preview, environment: 'production' } } }));
  assert.throws(() => verifyProject({ ...expo, extra: { eas: { projectId: 'other' } } }, eas));
  for (const override of [{ EXPO_PUBLIC_SUPABASE_URL: 'https://other.supabase.co' }, { EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_wrong' }]) {
    assert.throws(() => verifyProject(expo, { build: { preview: { ...eas.build.preview, env: { ...eas.build.preview.env, ...override } } } }));
  }
});

test('quoted, dotted and inline TOML cannot disable allowed function JWT checks', () => {
  verifyFunctionConfig('[functions.create-payment-intent]\nverify_jwt = true');
  for (const text of ['[functions.create-payment-intent]\nverify_jwt = false', '[functions.create-payment-intent]\n"verify_jwt" = false', 'functions.create-payment-intent.verify_jwt = false', 'functions = { "create-payment-intent" = { verify_jwt = false } }', '["functions"."create-payment-intent"]\nverify_jwt = false', '[functions.create-payment-intent]\n"verify_\\u006awt" = false']) assert.throws(() => verifyFunctionConfig(text));
  assert.throws(() => verifyFunctionConfig('[functions.create-payment-intent]\nentrypoint = "../../unreviewed.ts"'));
});

test('migration approval binds recognizable exact pending files; unknown output is not empty', () => {
  const file = '20261130235000_profile_crew_directory.sql';
  const files = new Map([[file, 'a'.repeat(64)]]);
  const plan = migrationPlan(`Would push these migrations:\n • ${file}\n`, files);
  assert.deepEqual(plan.names, [file]);
  assert.notEqual(plan.hash, migrationPlan(` • ${file}\n`, new Map([[file, 'b'.repeat(64)]])).hash);
  assert.deepEqual(migrationPlan('Remote database is up to date.\n', files).names, []);
  for (const text of ['Connection succeeded', '[]', ' • 20260101000000_unknown.sql\n', ` • ${file}\n • ${file}\n`]) assert.throws(() => migrationPlan(text, files));
  for (const extra of ['19990101000000_old.sql', '20261130120001_fix.extra.sql']) {
    assert.throws(() => migrationPlan(` • ${file}\n • ${extra}\n`, new Map([...files, [extra, 'b'.repeat(64)]])));
  }
});

const preview = { EXPO_PUBLIC_SUPABASE_URL: `https://${targets.supabase}.supabase.co`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_test', EXPO_PUBLIC_APP_ENV: 'preview', EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_example' };
test('effective public environment requires staging and test keys without exposing values', () => {
  assert.match(verifyPreviewEnv(preview), /^[a-f0-9]{64}$/);
  for (const env of [{ ...preview, EXPO_PUBLIC_APP_ENV: 'production' }, { ...preview, EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_DO_NOT_PRINT' }, { ...preview, EXPO_PUBLIC_SUPABASE_URL: 'https://other.supabase.co' }, { ...preview, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_DO_NOT_PRINT' }, { ...preview, EXPO_PUBLIC_SERVICE_ROLE_KEY: 'DO_NOT_PRINT' }]) {
    assert.throws(() => verifyPreviewEnv(env), (error) => !error.message.includes('DO_NOT_PRINT'));
  }
});

test('native inputs cover lock/config/plugins/assets and exclude normal UI edits', () => {
  for (const path of ['pnpm-lock.yaml', 'package.json', 'patches/example.patch', 'apps/mobile/app.json', 'apps/mobile/eas.json', 'apps/mobile/plugins/config.js', 'apps/mobile/ios/file', 'apps/mobile/assets/font.ttf']) assert.equal(nativeInput(path), true, path);
  for (const path of ['docs/STATE.md', 'apps/mobile/src/frontend/components/Profile/ProfileCrewSheet.tsx', 'apps/mobile/app/(tabs)/index.tsx']) assert.equal(nativeInput(path), false, path);
});

const hash = 'a'.repeat(64);
const baseline = { project: targets.expo, environment: 'preview', source: 'b'.repeat(40), nativeHash: hash, envHash: hash, builds: [{ platform: 'android', id: 'c'.repeat(8) + '-1111-2222-3333-' + 'd'.repeat(12), project: targets.expo, profile: 'preview', channel: 'preview', distribution: 'INTERNAL', runtimeVersion: '1.0.0' }] };
test('OTA baseline needs a successful platform build and identical native/environment inputs', () => {
  verifyBaseline(baseline, hash, hash, 'android', '1.0.0');
  for (const invalid of [null, { ...baseline, nativeHash: 'd'.repeat(64) }, { ...baseline, envHash: 'd'.repeat(64) }, { ...baseline, builds: [] }, { ...baseline, environment: 'production' }, { ...baseline, builds: [{ platform: 'android', id: baseline.builds[0].id }] }]) assert.throws(() => verifyBaseline(invalid, hash, hash, 'android', '1.0.0'));
  assert.throws(() => verifyBaseline(baseline, hash, hash, 'all', '1.0.0'));
});

test('command success alone cannot mark an unfinished or wrong-source build as finished', () => {
  const row = { id: baseline.builds[0].id, status: 'FINISHED', platform: 'ANDROID', gitCommitHash: baseline.source, app: { id: targets.expo }, buildProfile: 'preview', updateChannel: { name: 'preview' }, distribution: 'INTERNAL', runtime: { version: '1.0.0' } };
  assert.equal(finishedBuilds([row], baseline.source, 'android', '1.0.0')[0].id, row.id);
  for (const input of [[{ ...row, status: 'IN_PROGRESS' }], [{ ...row, gitCommitHash: 'e'.repeat(40) }], [], [{ ...row, id: '../../bad' }], [{ ...row, app: { id: 'other' } }], [{ ...row, buildProfile: 'production' }], [{ ...row, updateChannel: { name: 'production' } }], [{ ...row, runtime: { version: '2.0.0' } }], [{ ...row, distribution: 'STORE' }]]) assert.throws(() => finishedBuilds(input, baseline.source, 'android', '1.0.0'));
  assert.throws(() => finishedBuilds([row], baseline.source, 'all', '1.0.0'));
});

test('real child spawn failures, nonzero exits and timeouts reject without retry', async () => {
  await assert.rejects(command('/tapuai-nonexistent-executable', []), /could not start/);
  await assert.rejects(command(process.execPath, ['-e', 'process.exit(5)']), /failed or was cancelled/);
  await assert.rejects(command(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { timeout: 40 }), /failed or was cancelled/);
  assert.equal(await command(process.execPath, ['-e', 'process.stdout.write("fixture")'], { capture: true }), 'fixture');
});

test('cancellation kills a SIGTERM-ignoring child and its descendant within a bounded time', { timeout: 7000 }, async () => {
  if (process.platform === 'win32') return;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tapuai-vendor-child-'));
  const marker = path.join(directory, 'survived');
  const descendant = `process.on('SIGTERM',()=>{});setTimeout(()=>require('node:fs').writeFileSync(${JSON.stringify(marker)},'bad'),2200);setInterval(()=>{},1000);`;
  const parent = `process.on('SIGTERM',()=>{});require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(descendant)}],{stdio:'ignore'});setInterval(()=>{},1000);`;
  const start = Date.now();
  try {
    await assert.rejects(command(process.execPath, ['-e', parent], { timeout: 300 }), /failed or was cancelled/);
    assert.ok(Date.now() - start < 3500);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    assert.equal(fs.existsSync(marker), false);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('actual default plan works without vendor tools, credentials or interactive stdin', () => {
  const script = fileURLToPath(new URL('../vendor-update.mjs', import.meta.url));
  const plan = spawnSync(process.execPath, [script], { encoding: 'utf8', env: { PATH: '/tapuai-no-vendor-tools' } });
  assert.equal(plan.status, 0);
  assert.match(plan.stdout, /Offline plan only/);
  assert.match(plan.stdout, /Web hosting: unconfigured/);
  const denied = spawnSync(process.execPath, [script, '--apply'], { encoding: 'utf8', env: { PATH: '/tapuai-no-vendor-tools' } });
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /interactive Terminal/);
});

test('real Git assume-unchanged and ignored app/SQL files cannot bypass committed-source guards', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tapuai-vendor-source-'));
  const git = (args) => {
    const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  try {
    for (const dir of ['apps/mobile/src', 'apps/mobile/app', 'packages', 'supabase/migrations', 'supabase/functions']) fs.mkdirSync(path.join(directory, dir), { recursive: true });
    fs.writeFileSync(path.join(directory, 'apps/mobile/src/code.ts'), 'export const value = 1;');
    fs.writeFileSync(path.join(directory, '.gitignore'), 'apps/mobile/src/ignored.ts\nsupabase/migrations/19990101000000_old.sql\n');
    git(['init', '-q']); git(['add', '.']); git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture']);
    const source = git(['rev-parse', 'HEAD']);
    verifyCommittedFiles(directory, source);
    git(['update-index', '--assume-unchanged', 'apps/mobile/src/code.ts']);
    fs.writeFileSync(path.join(directory, 'apps/mobile/src/code.ts'), 'export const value = 2;');
    assert.equal(git(['status', '--porcelain']), '');
    assert.throws(() => verifyCommittedFiles(directory, source), /bytes differ/);
    fs.writeFileSync(path.join(directory, 'apps/mobile/src/code.ts'), 'export const value = 1;');
    fs.writeFileSync(path.join(directory, 'apps/mobile/src/ignored.ts'), 'unreviewed');
    assert.throws(() => verifyCommittedFiles(directory, source), /ignored app source/);
    fs.unlinkSync(path.join(directory, 'apps/mobile/src/ignored.ts'));
    fs.writeFileSync(path.join(directory, 'supabase/functions/ignored.ts'), 'unreviewed');
    assert.throws(() => verifyCommittedFiles(directory, source), /ignored app source/);
    fs.unlinkSync(path.join(directory, 'supabase/functions/ignored.ts'));
    fs.writeFileSync(path.join(directory, 'supabase/migrations/19990101000000_old.sql'), 'select 1;');
    assert.throws(() => verifyCommittedFiles(directory, source), /ignored\/uncommitted SQL/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
