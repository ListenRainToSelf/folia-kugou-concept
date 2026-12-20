import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

function flattenLocale(node, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(node)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flattenLocale(value, full, out);
    else out[full] = value;
  }
  return out;
}

/**
 * 用假的 Folia 宿主把 dist/index.cjs（main）与 dist/client.mjs（client）接在一起：
 * - main 的 rpc.handle 进入 handlers，client 的 folium.rpc.call 调用它；
 * - seal 用 base64 作为测试替身，缓存目录用临时目录；
 * - api.net.fetch 用 Node 的全局 fetch（真实网络）。
 * 这不会启动 Electron，也不读写真实的 Folia 用户数据。
 */
export async function createHarness({ live = true, rpcOverrides = {}, sealAvailable = true, cacheDir: suppliedCacheDir = null } = {}) {
  const cacheDir = suppliedCacheDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'kugou-concept-test-'));
  const handlers = new Map();
  const pageData = new Map();
  const rpcCalls = [];

  const mainApi = {
    media: { allow: () => () => {} },
    rpc: {
      handle(name, handler) {
        if (typeof handler !== 'function') throw new TypeError('rpc.handle needs a function');
        handlers.set(name, handler);
        return () => handlers.delete(name);
      },
    },
    net: live
      ? { fetch: (url, init) => globalThis.fetch(url, init) }
      : { fetch: async () => { throw new Error('network disabled in this test'); } },
    cache: {
      dir: () => cacheDir,
      requestPrune: () => {},
      provideEntries: () => () => {},
    },
    seal: {
      available: () => sealAvailable,
      seal: text => Buffer.from(text, 'utf8').toString('base64'),
      open: sealed => Buffer.from(sealed, 'base64').toString('utf8'),
    },
    reportError: error => { console.error('main reportError:', error); },
  };

  for (const [name, fn] of Object.entries(rpcOverrides)) handlers.set(name, fn);

  require.cache[require.resolve(path.join(root, 'dist/index.cjs'))] = undefined;
  const activateMain = require(path.join(root, 'dist/index.cjs'));
  if (typeof activateMain !== 'function') throw new TypeError('dist/index.cjs must export a function');
  activateMain(mainApi);

  const locales = JSON.parse(fs.readFileSync(path.join(root, 'dist/locales/zh-CN.json'), 'utf8'));
  const flat = flattenLocale(locales);
  const translate = (key, params) => {
    let text = flat[key] ?? '';
    if (params) for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{{${name}}}`, String(value));
    return text;
  };

  let definition = null;
  const folium = {
    modId: 'kugou-concept',
    sources: {
      register(def) {
        if (definition) throw new Error('already registered');
        definition = def;
        return { unregister() { definition = null; } };
      },
      error(code, message, details) {
        const error = new Error(message);
        error.code = code;
        if (details) Object.assign(error, details);
        return error;
      },
      pageStore(sourceId) {
        return {
          get: key => (pageData.has(`${sourceId}:${key}`) ? pageData.get(`${sourceId}:${key}`) : null),
          set: (key, value) => {
            if (value === null || value === undefined) pageData.delete(`${sourceId}:${key}`);
            else pageData.set(`${sourceId}:${key}`, value);
          },
          delete: key => pageData.delete(`${sourceId}:${key}`),
          keys: () => [...pageData.keys()].filter(k => k.startsWith(`${sourceId}:`)).map(k => k.slice(sourceId.length + 1)),
        };
      },
    },
    rpc: {
      async call(name, ...args) {
        rpcCalls.push({ name, args });
        const handler = handlers.get(name);
        if (!handler) throw new Error(`rpc-not-found: ${name}`);
        return handler(...args);
      },
    },
    i18n: {
      key: (key, params) => translate(key, params),
      text: (key, params) => translate(key, params),
    },
    lyrics: {
      // 宿主真实的 isPureMusicText 规则由 Folia 提供；测试里只做一个宽松近似。
      isPureMusicText: text => /^\s*(?:\[[^\]]*\]\s*)*$/.test(String(text ?? '')),
    },
  };

  const clientModule = await import(`${pathToFileURL(path.join(root, 'dist/client.mjs')).href}?t=${Date.now()}`);
  clientModule.default(folium);
  if (!definition) throw new Error('client did not register a source');

  return {
    definition,
    capabilities: definition.capabilities,
    cacheDir,
    pageData,
    rpcCalls,
    handlers,
    translate,
    cleanup: () => {
      if (!suppliedCacheDir) fs.rmSync(cacheDir, { recursive: true, force: true });
    },
  };
}
