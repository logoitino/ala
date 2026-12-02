/**
 * Native Metro must stub `react-native-svg/css` so Share & Give QR does not pull Node `url`
 * through css-tree/source-map. Web keeps the real package.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const mobileRoot = path.join(root, 'apps/mobile');
const require = createRequire(path.join(mobileRoot, 'package.json'));

test('metro stubs react-native-svg/css on android and ios only', () => {
  const stub = path.join(mobileRoot, 'metro-stubs/react-native-svg-css.js');
  assert.equal(fs.existsSync(stub), true);

  const config = require(path.join(mobileRoot, 'metro.config.js'));
  const resolve = config.resolver.resolveRequest;
  assert.equal(typeof resolve, 'function');

  const android = resolve({ resolveRequest: () => ({ type: 'empty' }) }, 'react-native-svg/css', 'android');
  assert.equal(android.type, 'sourceFile');
  assert.equal(android.filePath, stub);

  const ios = resolve({ resolveRequest: () => ({ type: 'empty' }) }, 'react-native-svg/css', 'ios');
  assert.equal(ios.filePath, stub);

  const web = resolve(
    { resolveRequest: (_ctx, name, platform) => ({ type: 'sourceFile', filePath: `default:${name}:${platform}` }) },
    'react-native-svg/css',
    'web',
  );
  assert.equal(web.filePath, 'default:react-native-svg/css:web');
});
