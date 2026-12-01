const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

/**
 * @purpose Expo Metro config for the pnpm monorepo: watch packages/* and resolve deps from the workspace root.
 */
const config = getDefaultConfig(projectRoot);

const localModules = [path.resolve(projectRoot, 'node_modules'), path.resolve(workspaceRoot, 'node_modules')];

/**
 * Packages Metro must always find under pnpm (hierarchical lookup is off). Stripe.js is only imported from
 * `stripe.web.ts` / Checkout web hosts; without an explicit map Expo web fails with "Unable to resolve module
 * @stripe/stripe-js" when the installer hoists the real files under `node_modules/.pnpm`.
 */
const pinnedModules = [
  '@stripe/stripe-js',
  '@stripe/react-stripe-js',
  'expo-router',
  'expo',
  'react-native',
  'react',
];

/**
 * Resolve a workspace package to its real install folder (follows pnpm links). Missing packages are skipped.
 */
function resolvePackageRoot(name) {
  for (const dir of localModules) {
    const entry = path.join(dir, ...name.split('/'));
    try {
      return fs.realpathSync(entry);
    } catch {
      // Try the next node_modules root.
    }
  }
  return null;
}

/**
 * Git worktrees (for example `.claude/worktrees/<name>`) do not get their own install: their `node_modules` entries are
 * symlinks into the main checkout's `node_modules`, which sits outside this workspace root. Metro follows symlinks to
 * real paths and refuses files outside `watchFolders` ("Unable to resolve module …/expo-router/entry"), so this adds
 * the real folders those links point into. In the main checkout every link already resolves inside the workspace
 * root, so nothing is added and the config is exactly as before.
 */
function linkedModuleRoots() {
  const realWorkspace = fs.realpathSync(workspaceRoot);
  const inside = (dir) => dir === realWorkspace || dir.startsWith(realWorkspace + path.sep);
  const found = [];
  for (const dir of localModules) {
    for (const probe of pinnedModules) {
      const entry = path.join(dir, ...probe.split('/'));
      try {
        // The folder holding the link target (e.g. the main checkout's apps/mobile/node_modules).
        if (fs.lstatSync(entry).isSymbolicLink()) found.push(fs.realpathSync(path.dirname(path.resolve(dir, fs.readlinkSync(entry)))));
        // The pnpm store's node_modules that finally holds the package files.
        const real = fs.realpathSync(entry);
        const store = real.lastIndexOf(`${path.sep}node_modules${path.sep}.pnpm${path.sep}`);
        if (store >= 0) found.push(real.slice(0, store) + `${path.sep}node_modules`);
      } catch {
        // Probe package missing in this folder: nothing to add for it.
      }
    }
  }
  return [...new Set(found)].filter((dir) => !inside(dir));
}
const linked = linkedModuleRoots();

const extraNodeModules = {};
for (const name of pinnedModules) {
  const root = resolvePackageRoot(name);
  if (root) extraNodeModules[name] = root;
}

config.watchFolders = [workspaceRoot, ...linked];
config.resolver.nodeModulesPaths = [...new Set([...localModules, ...linked])];
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  ...extraNodeModules,
};
config.resolver.disableHierarchicalLookup = true;

/**
 * Linked-worktree web lazy imports lose leading parent URL segments in the browser.
 * Translate only the observed installed Skia entry, never a caller-derived path or a broader serving root.
 */
const skiaRoot = resolvePackageRoot('@shopify/react-native-skia');
let linkedSkiaEntry = null;
if (linked.length > 0 && skiaRoot) {
  try {
    const entry = fs.realpathSync(path.join(skiaRoot, 'lib/module/web/index.js'));
    const roots = linked.map((dir) => fs.realpathSync(dir));
    const allowed = roots.some((dir) => entry.startsWith(dir + path.sep));
    const relative = path.relative(path.dirname(workspaceRoot), entry);
    if (allowed && !relative.startsWith('..') && !path.isAbsolute(relative) && !entry.startsWith(workspaceRoot + path.sep)) {
      linkedSkiaEntry = { file: entry, request: './' + relative.slice(0, -3).split(path.sep).join('/') };
    }
  } catch {
    // Missing or outside-root entries retain Metro's ordinary refusal; never widen resolution.
  }
}
if (linkedSkiaEntry) {
  const priorResolve = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    let request = moduleName;
    if (platform === 'web' && moduleName === linkedSkiaEntry.request) {
      try {
        // Recheck the canonical file so replacing an installed link cannot escape the original allowlist.
        if (fs.realpathSync(linkedSkiaEntry.file) === linkedSkiaEntry.file && fs.statSync(linkedSkiaEntry.file).isFile()) request = linkedSkiaEntry.file;
      } catch { /* An unavailable entry follows the original resolver and remains an error. */ }
    }
    return priorResolve ? priorResolve(context, request, platform) : context.resolveRequest(context, request, platform);
  };
}

module.exports = config;
