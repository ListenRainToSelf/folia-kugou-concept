import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHarness } from './helpers/harness.mjs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dist = path.join(root, 'dist');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const manifest = readJson(path.join(root, 'mod.json'));

// 官方内置酷狗插件 1.0.0 的完整能力清单（sources/kugou/mod.json，2026-12 取得）。
const OFFICIAL_REQUIRES = [
  'search@1', 'songs@1', 'playback.audio@1', 'lyrics@1', 'auth@1', 'library@1',
  'catalog@1', 'recommendations@1', 'mutations@1', 'covers@1',
];

test('mod.json 通过 Folia 官方的 validateManifest', () => {
  const { validateManifest } = require('./fixtures/folia-validator/manifest.cjs');
  const result = validateManifest(manifest);
  assert.equal(result.ok, true, JSON.stringify(result));
});

test('清单身份与能力：独立 id、保留官方全部能力并新增 reports@1', () => {
  assert.equal(manifest.folium, 2);
  assert.equal(manifest.id, 'kugou-concept');
  assert.notEqual(manifest.id, 'kugou');
  assert.equal(manifest.client, 'client.mjs');
  assert.equal(manifest.main, 'index.cjs');
  assert.equal(manifest.sources.length, 1);
  const source = manifest.sources[0];
  assert.equal(source.id, 'kugou-concept');
  for (const capability of OFFICIAL_REQUIRES) assert.ok(source.requires.includes(capability), `missing ${capability}`);
  assert.ok(source.requires.includes('reports@1'));
  assert.deepEqual(source.certificateExceptions, ['fs.youthandroid2.kugou.com']);
});

test('dist 构建产物齐全，主入口导出 activate 函数', () => {
  for (const file of ['client.mjs', 'index.cjs', 'vendor/kugou-api.cjs', 'mod.json', 'locales/zh-CN.json', 'locales/en.json', 'README.md', 'licenses/KuGouMusicApi-MIT.txt', 'licenses/Folia-AGPL-3.0.txt']) {
    assert.ok(fs.existsSync(path.join(dist, file)), `dist/${file} missing`);
  }
  const mainText = fs.readFileSync(path.join(dist, 'index.cjs'), 'utf8');
  assert.match(mainText, /module\.exports = module\.exports\.default;/);
  const activate = require(path.join(dist, 'index.cjs'));
  assert.equal(typeof activate, 'function');
  assert.equal(activate.name, 'activate');
  // client 不得在运行时 import 裸包（宿主只允许相对 import 模组内文件）。
  const clientText = fs.readFileSync(path.join(dist, 'client.mjs'), 'utf8');
  assert.doesNotMatch(clientText, /from\s*["']@folia\//);
  assert.doesNotMatch(clientText, /from\s*["'](?:node:)?(?:fs|path|module|crypto)["']/);
  // main 不得依赖宿主的私有包或外部 node_modules：vendor 由插件自带。
  assert.doesNotMatch(mainText, /require\(["']kugoumusicapi["']\)/);
  assert.match(mainText, /kugou-api\.cjs/);
});

test('client 注册的 id 与能力同清单一致，名称来自本地化', async () => {
  const harness = await createHarness({ live: false });
  try {
    assert.equal(harness.definition.id, 'kugou-concept');
    assert.equal(harness.definition.displayName, '酷狗音乐概念版');
    assert.equal(harness.definition.shortName, '酷狗概念版');
    assert.deepEqual(Object.keys(harness.definition.capabilities), manifest.sources[0].requires);
    assert.deepEqual(harness.definition.mark, { letter: 'K', color: '#2563eb' });
    assert.deepEqual(harness.definition.getAvailability(), { configured: true });
  } finally {
    harness.cleanup();
  }
});

test('vendor 覆盖桥里的所有 operation，且加载时为 lite 身份', () => {
  process.env.platform = 'lite';
  const { OPERATION_MODULES } = require('../src/main/kugouApiBridge.cjs');
  const api = require(path.join(dist, 'vendor/kugou-api.cjs'));
  assert.equal(api.__meta.upstream, 'KuGouMusicApi 1.6.3');
  assert.equal(api.__meta.commit, '083ec6b189037e35ec402830fa3d31d7089c85fb');
  assert.equal(api.__meta.isLite, true);
  assert.equal(api.__meta.appid, 3116);
  assert.equal(api.__meta.clientver, 11440);
  for (const [operation, candidates] of Object.entries(OPERATION_MODULES)) {
    if (operation === 'logout') continue;
    assert.ok(candidates.some(name => typeof api[name] === 'function'), `vendor missing module for ${operation}`);
  }
  assert.equal(typeof api.login_token, 'function');
  assert.equal(typeof api.youth_playhistory_upload, 'function');
  // 概念版发现的固定身份签名盐出现在打包产物中（helper.js 的 signatureConceptAndroidParams）。
  const vendorText = fs.readFileSync(path.join(dist, 'vendor/kugou-api.cjs'), 'utf8');
  assert.match(vendorText, /LnT6xpN3khm36zse0QzvmgTZ3waWdRSA/);
  assert.match(vendorText, /clientver.?=?.?201|clientver: 201/);
});

test('许可证：Folia 为 AGPL-3.0，插件按 AGPL-3.0-or-later 分发并保留三方许可', () => {
  assert.equal(readJson(path.join(root, 'package.json')).license, 'AGPL-3.0-or-later');
  assert.match(fs.readFileSync(path.join(root, 'licenses/Folia-AGPL-3.0.txt'), 'utf8'), /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(fs.readFileSync(path.join(root, 'licenses/KuGouMusicApi-MIT.txt'), 'utf8'), /MIT License/);
  assert.match(fs.readFileSync(path.join(root, 'licenses/EchoMusic-GPL-3.0.txt'), 'utf8'), /GNU GENERAL PUBLIC LICENSE/);
});
