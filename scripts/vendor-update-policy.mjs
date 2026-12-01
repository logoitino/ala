/** Fixed staging policy; pure validation never changes provider settings or records customer data. */
import { createHash } from 'node:crypto';

export const targets = Object.freeze({ supabase: 'tucioqipfejqqqtuakdi', expo: '7434ebc5-7ef5-4306-864f-c43f7d02a3de', functions: Object.freeze(['create-payment-intent', 'create-stripe-account']) });
const fail = (message) => { throw new Error(message); };
const sha = (value) => createHash('sha256').update(value).digest('hex');
const uuid = (value) => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

/** Unknown flags are refused rather than forwarded to a vendor CLI. */
export function parseOptions(args) {
  const result = { apply: false, only: ['database', 'functions', 'mobile'], mobile: 'update', platform: 'android', help: false };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (seen.has(arg)) fail('Repeated option. Use --help.');
    seen.add(arg);
    if (arg === '--apply') result.apply = true;
    else if (arg === '--help') result.help = true;
    else if (['--only', '--mobile', '--platform'].includes(arg)) {
      const value = args[++i];
      if (arg === '--only') {
        const selected = value?.split(',');
        if (!selected?.length || new Set(selected).size !== selected.length || selected.some((name) => !['database', 'functions', 'mobile'].includes(name))) fail('Select database,functions,mobile. Web hosting is unconfigured; webhook/settings are excluded.');
        // Dependencies always run in schema → functions → phone order.
        result.only = ['database', 'functions', 'mobile'].filter((name) => selected.includes(name));
      } else if (arg === '--mobile' && ['update', 'build'].includes(value)) result.mobile = value;
      else if (arg === '--platform' && ['android', 'ios', 'all'].includes(value)) result.platform = value;
      else fail('Unsupported option value. Use --help.');
    } else fail('Unsupported option. Only staging is supported; use --help.');
  }
  return result;
}

/** Static configuration is intentional: unknown dynamic config cannot silently redirect a release. */
export function verifyProject(expo, eas) {
  const preview = eas?.build?.preview;
  if (expo?.extra?.eas?.projectId !== targets.expo || expo?.updates?.url !== `https://u.expo.dev/${targets.expo}` || expo?.runtimeVersion?.policy !== 'appVersion') fail('Expo target/runtime changed. Review deployment tooling before publishing.');
  if (preview?.channel !== 'preview' || preview?.distribution !== 'internal' || preview?.environment !== 'preview' || preview?.env?.EXPO_PUBLIC_APP_ENV !== 'preview' || preview?.autoIncrement || preview?.extends) fail('Preview build must explicitly use the preview environment/channel, internal distribution and stable app version.');
  if (Object.entries(preview.env).some(([key]) => key.startsWith('EXPO_PUBLIC_') && key !== 'EXPO_PUBLIC_APP_ENV')) fail('Public build-profile overrides require review; use the verified EAS preview environment.');
}

/** Restrict TOML key syntax to reviewed forms; quoted/dotted/inline function overrides cannot evade JWT checks. */
export function verifyFunctionConfig(text) {
  let section = '';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s*#.*$/, '').trim();
    if (!line) continue;
    if (line.startsWith('[')) {
      if (!/^\[[a-zA-Z0-9_.-]+\]$/.test(line)) fail('Unsupported Supabase configuration syntax requires review.');
      section = line;
      if (line.includes('functions') && !/^\[functions\.[a-z0-9-]+\]$/.test(line)) fail('Unsupported function configuration requires review.');
    } else if (line.includes('=')) {
      const key = line.slice(0, line.indexOf('=')).trim();
      if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(key) || key === 'functions') fail('Unsupported quoted/dotted/inline configuration requires review.');
      if (targets.functions.some((name) => section === `[functions.${name}]`) && key !== 'verify_jwt') fail('Alternate function entrypoints/settings require deployment-policy review.');
      if (targets.functions.some((name) => section === `[functions.${name}]`) && key === 'verify_jwt' && !/^verify_jwt\s*=\s*true$/.test(line)) fail('Allowed functions must retain JWT verification.');
    }
  }
}

/** Only recognizable dry-run inventories can be approved; unknown output never implies zero changes. */
export function migrationPlan(output, files) {
  const names = [...output.matchAll(/^\s*(?:[•*-]\s*)?(20\d{12}_[a-zA-Z0-9_-]+\.sql)\s*$/gm)].map((match) => match[1]);
  // Every mentioned SQL filename must be represented in the approval, including mixed/unsupported names.
  const mentioned = output.match(/\S+\.sql\b/g) ?? [];
  if (mentioned.length !== names.length || mentioned.some((name) => !names.includes(name)) || new Set(names).size !== names.length || names.some((name) => !files.has(name))) fail('Unrecognized migration dry-run inventory; stop and inspect Supabase history.');
  if (!names.length && !/^\s*Remote database is up to date\.?\s*$/m.test(output)) fail('No recognizable migration result; inspect CLI output before SQL deployment.');
  return { names, hash: sha(JSON.stringify(names.map((name) => [name, files.get(name)]))) };
}

/** Only a hash leaves this check; effective public values are never printed or retained. */
export function verifyPreviewEnv(env) {
  if (env.EXPO_PUBLIC_SUPABASE_URL !== `https://${targets.supabase}.supabase.co` || env.EXPO_PUBLIC_APP_ENV !== 'preview' || !/^pk_test_[A-Za-z0-9_]+$/.test(env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '')) fail('EAS preview must use Ala staging, preview app mode and a Stripe TEST public key. No values were printed.');
  const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    try {
      const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
      if (claims.role !== 'anon' || claims.ref !== targets.supabase) fail('Invalid public key.');
    } catch { fail('EAS preview needs the staging public Supabase key.'); }
  }
  if (Object.entries(env).some(([name, value]) => name.startsWith('EXPO_PUBLIC_') && (/(?:SECRET|SERVICE_ROLE|PASSWORD)/i.test(name) && name !== 'EXPO_PUBLIC_DEMO_FAN_PASSWORD' || /^(?:sk_live_|sk_test_|sb_secret_)/.test(value)))) fail('A server credential is present in a public variable; correct EAS preview configuration.');
  return sha(JSON.stringify(Object.entries(env).filter(([name]) => name.startsWith('EXPO_PUBLIC_')).sort(([a], [b]) => a.localeCompare(b))));
}

/** Conservative input boundary: changes outside JS/routes require a new preview binary. */
export function nativeInput(file) {
  return ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.npmrc'].includes(file) || file.startsWith('patches/') || file.startsWith('packages/') || (file.startsWith('apps/mobile/') && !file.startsWith('apps/mobile/src/') && !file.startsWith('apps/mobile/app/'));
}

/** A receipt comes only from a finished exact-source preview build, never from a user-entered commit guess. */
export function verifyBaseline(baseline, nativeHash, envHash, platform, runtimeVersion) {
  const platforms = platform === 'all' ? ['android', 'ios'] : [platform];
  if (!baseline || baseline.project !== targets.expo || baseline.environment !== 'preview' || !/^[a-f0-9]{40}$/.test(baseline.source ?? '') || baseline.nativeHash !== nativeHash || baseline.envHash !== envHash || !Array.isArray(baseline.builds) || platforms.some((name) => !baseline.builds.some((build) => build.platform === name && uuid(build.id) && build.project === targets.expo && build.profile === 'preview' && build.channel === 'preview' && build.distribution === 'INTERNAL' && typeof runtimeVersion === 'string' && build.runtimeVersion === runtimeVersion))) fail('No matching finished preview build baseline. Run --mobile build first; native/config/environment changes require a new build.');
}

/** Validate provider completion/source before persisting a reusable native baseline. */
export function finishedBuilds(value, source, platform, runtimeVersion) {
  const required = platform === 'all' ? ['android', 'ios'] : [platform];
  if (!Array.isArray(value) || value.length !== required.length || required.some((name) => value.filter((build) => build?.platform?.toLowerCase() === name && build.status === 'FINISHED' && build.gitCommitHash === source && uuid(build.id) && build.app?.id === targets.expo && build.buildProfile === 'preview' && build.updateChannel?.name === 'preview' && build.distribution === 'INTERNAL' && typeof runtimeVersion === 'string' && build.runtime?.version === runtimeVersion).length !== 1)) fail('Build completion/source could not be verified. Inspect EAS before rerunning; no baseline was saved.');
  return value.map((build) => ({ id: build.id, platform: build.platform.toLowerCase(), runtimeVersion: build.runtime.version, profile: build.buildProfile, channel: build.updateChannel.name, distribution: build.distribution, project: build.app.id }));
}
