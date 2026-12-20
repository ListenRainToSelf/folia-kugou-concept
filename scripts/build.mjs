import { build } from 'esbuild';
import { zipSync } from 'fflate';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const releaseDir = path.join(root, 'release');
const wantZip = process.argv.includes('--zip');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const common = {
  bundle: true,
  logLevel: 'info',
  legalComments: 'none',
  target: ['node18'],
};

// client 入口：只依赖 @folia/folium 的类型（编译后全部擦除），产物为单文件 ESM。
await build({
  ...common,
  entryPoints: [path.join(root, 'src/client/index.ts')],
  outfile: path.join(dist, 'client.mjs'),
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
});

// main 入口：自包含 CJS，vendor 单独在运行期加载，以便先设置 process.env.platform='lite'。
await build({
  ...common,
  entryPoints: [path.join(root, 'src/main/index.ts')],
  outfile: path.join(dist, 'index.cjs'),
  format: 'cjs',
  platform: 'node',
  // 宿主 nodeEntry.cjs 直接 `require(entryPath)` 后调用返回值，要求 module.exports 本身是 activate 函数，
  // 而不是 esbuild 默认的 `{ default: activate }` 对象。
  footer: { js: 'module.exports = module.exports.default;' },
});

// KuGouMusicApi 按需打包：概念版 util + 官方插件用到的全部模块 + youth_playhistory_upload。
await build({
  ...common,
  entryPoints: [path.join(root, 'src/vendor/entry.cjs')],
  outfile: path.join(dist, 'vendor', 'kugou-api.cjs'),
  format: 'cjs',
  platform: 'node',
  minify: false,
});

fs.copyFileSync(path.join(root, 'mod.json'), path.join(dist, 'mod.json'));
if (fs.existsSync(path.join(root, 'preview.png'))) {
  fs.copyFileSync(path.join(root, 'preview.png'), path.join(dist, 'preview.png'));
}
fs.cpSync(path.join(root, 'vendor/locales'), path.join(dist, 'locales'), { recursive: true });
fs.cpSync(path.join(root, 'licenses'), path.join(dist, 'licenses'), { recursive: true });
if (fs.existsSync(path.join(root, 'README.md'))) {
  fs.copyFileSync(path.join(root, 'README.md'), path.join(dist, 'README.md'));
}

const walk = (dir, base = dir) => {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else out.push(path.relative(base, full).replaceAll(path.sep, '/'));
  }
  return out.sort();
};

const files = walk(dist);
console.log('\ndist files:');
for (const file of files) {
  console.log(`  ${file} (${fs.statSync(path.join(dist, file)).size} bytes)`);
}

if (wantZip) {
  fs.mkdirSync(releaseDir, { recursive: true });
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const zipPath = path.join(releaseDir, `kugou-concept-${pkg.version}.zip`);
  const entries = {};
  for (const file of files) entries[file] = new Uint8Array(fs.readFileSync(path.join(dist, file)));
  const zipped = zipSync(entries, { level: 9 });
  fs.writeFileSync(zipPath, zipped);
  console.log(`\nzip: ${path.relative(root, zipPath)} (${zipped.length} bytes)`);
}
