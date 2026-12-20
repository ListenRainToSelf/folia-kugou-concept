import type { FoliumClientApi } from '@folia/folium';
import { createSource } from '../core';

/**
 * 酷狗音乐概念版音源的 client 入口。
 *
 * 所有能力定义都由 core 注册；真正的 HTTP 请求经 folium.rpc 交给 main 入口里的
 * KuGouMusicApi（概念版 lite 身份），凭据只留在主进程。
 * 必须在 activate 的第一个 await 之前完成注册，宿主的第一屏才能找到这个音源。
 */
export default function activate(folium: FoliumClientApi): void {
    folium.sources.register(createSource({
        modId: folium.modId,
        call: <T>(name: string, ...args: unknown[]) => folium.rpc.call<T>(name, ...args),
        text: (key, params) => folium.i18n.key(key, params),
        translate: (key, params) => folium.i18n.text(key, params),
        error: (code, message, details) => folium.sources.error(code, message, details),
        isPureMusicText: text => folium.lyrics.isPureMusicText(text),
        pageStore: sourceId => folium.sources.pageStore(sourceId),
    }));
}
