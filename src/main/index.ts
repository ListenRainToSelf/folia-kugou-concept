import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { FoliumSourceMainApi, FoliumSourceSeal } from '@folia/folium';
import { createKugouApiBridge, type KugouSafeStorage } from './kugouApiBridge.cjs';
import { buildKugouAnonymousSearch, buildKugouLegacyPlayInfo, isKugouHash, type KugouPlainAnswer, type KugouPlainRequest } from '../core/kugouRequests';
import type { KugouBridgeResult } from '../core';

// 概念版音源的 main 入口。
// 与官方内置酷狗插件的 main 入口同构，区别只有三点：
//   1. 上游 KuGouMusicApi 不是宿主的 asar 依赖，而是本模组打包的 vendor/kugou-api.cjs（钉在 EchoMusic 所用提交 083ec6b，v1.6.3）；
//   2. 第三方音源拿不到 api.legacy.store（只有内置源可用），会话改存到本模组的缓存目录，内容仍是 api.seal 加密后的密文；
//   3. 新增 `youth_playhistory_upload` 操作（概念版听歌历史云同步），由 client 的 reports@1 调用。
// 第一次请求前设 process.env.platform = 'lite'：上游 util/index.js 在 require 时读取它来选择概念版 appid/clientver 与签名盐。

const sealAsSafeStorage = (seal: FoliumSourceSeal): KugouSafeStorage => ({
    isEncryptionAvailable: () => seal.available(),
    encryptString: text => Buffer.from(seal.seal(text), 'base64'),
    decryptString: sealed => seal.open(sealed.toString('base64')),
});

const md5 = (text: string): string => crypto.createHash('md5').update(text).digest('hex');
const isPageNumber = (value: unknown, max: number): value is number => (
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
);
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * 一个最小的同步键值存储，文件放在 api.cache.dir()。
 * 写入的是桥已经用 OS 密钥封好的会话密文（或非敏感的 dfid）；不加密的值只有别名的空值，不会落盘。
 * 不使用 api.legacy.store：那是宿主给内置源的旧数据表，第三方调用会抛 legacy-key-not-claimed。
 */
function createCacheFileStore(dir: string): { get(key: string): unknown; set(key: string, value: unknown): void; delete(key: string): void; has(key: string): boolean } {
    const file = path.join(dir, 'kugou-session-store.json');
    let loaded = false;
    let data: Record<string, unknown> = {};
    const load = (): void => {
        if (loaded) return;
        loaded = true;
        try {
            const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
        } catch {
            // 文件不存在或损坏：当作没有会话，登录状态从空开始。
            data = {};
        }
    };
    const save = (): void => {
        try {
            fs.mkdirSync(dir, { recursive: true });
            const temp = `${file}.${process.pid}.tmp`;
            fs.writeFileSync(temp, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 });
            fs.renameSync(temp, file);
        } catch {
            // 持久化失败只影响下次启动是否还记得登录；当前运行的会话仍在内存里。
        }
    };
    return {
        get(key) { load(); return data[key]; },
        has(key) { load(); return Object.prototype.hasOwnProperty.call(data, key); },
        set(key, value) {
            load();
            if (value === undefined || value === null) delete data[key];
            else data[key] = value;
            save();
        },
        delete(key) { load(); delete data[key]; save(); },
    };
}

export default function activate(api: FoliumSourceMainApi): void {
    // 酷狗系的媒体、XHR 与图片读取跨域放行；证书例外在 mod.json 的 sources[].certificateExceptions 里。
    api.media.allow({ hosts: ['kugou.com', '*.kugou.com'] });

    let loaded: Record<string, unknown> | null = null;
    let loadError: Error | null = null;
    let loading: Promise<void> | null = null;

    // 运行期加载：确保 platform='lite' 在 vendor 内的 util/index.js 求值前已经设置。
    const loadVendor = (): Record<string, unknown> => {
        if (loaded) return loaded;
        if (loadError) throw loadError;
        try {
            const requireVendor = createRequire(path.join(__dirname, 'index.cjs'));
            const vendorPath = path.join(__dirname, 'vendor', 'kugou-api.cjs');
            const mod = requireVendor(vendorPath) as Record<string, unknown>;
            loaded = { ...((mod as { default?: Record<string, unknown> }).default ?? {}), ...mod };
            return loaded;
        } catch (error) {
            loadError = error instanceof Error ? error : new Error(String(error));
            throw loadError;
        }
    };

    const ensureLoaded = (): Promise<void> => {
        loading ??= (async () => {
            try {
                process.env.platform = 'lite';
                loadVendor();
            } catch (error) {
                loadError = error instanceof Error ? error : new Error(String(error));
            }
        })();
        return loading;
    };

    const bridge = createKugouApiBridge({
        store: createCacheFileStore(api.cache.dir()),
        safeStorage: sealAsSafeStorage(api.seal),
        apiLoader: () => {
            if (loaded) return loaded;
            throw loadError ?? new Error('KuGouMusicApi is not loaded');
        },
    });

    api.rpc.handle('request', async (operation: unknown, params: unknown): Promise<KugouBridgeResult> => {
        await ensureLoaded();
        try {
            const data = await bridge.request(
                String(operation),
                params && typeof params === 'object' ? params as Record<string, unknown> : {},
            );
            return { ok: true, data };
        } catch (error) {
            return { ok: false, message: messageOf(error) };
        }
    });

    const askPlain = async (request: KugouPlainRequest): Promise<KugouPlainAnswer> => {
        try {
            const response = await api.net.fetch(request.url, { method: 'GET', headers: request.headers, credentials: 'omit' });
            return { status: response.status, bodyText: await response.text() };
        } catch (error) {
            return { unreachable: true, message: messageOf(error) };
        }
    };

    api.rpc.handle('anonymousSearch', (keyword: unknown, page: unknown, pagesize: unknown): Promise<KugouPlainAnswer> => {
        if (typeof keyword !== 'string' || !isPageNumber(page, 10000) || !isPageNumber(pagesize, 100)) {
            return Promise.reject(new TypeError('anonymousSearch: a keyword and two page numbers'));
        }
        return askPlain(buildKugouAnonymousSearch(keyword, page, pagesize, md5));
    });

    api.rpc.handle('legacyPlayInfo', (hash: unknown): Promise<KugouPlainAnswer> => {
        if (!isKugouHash(hash)) return Promise.reject(new TypeError('legacyPlayInfo: a track hash'));
        return askPlain(buildKugouLegacyPlayInfo(hash));
    });
}
