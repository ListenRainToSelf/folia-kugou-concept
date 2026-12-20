# 酷狗音乐概念版音源（Folia / Folium 2）

这是一个 **Folia 的第三方酷狗音乐概念版（lite）音源模组**。协议来自 EchoMusic 使用的 [KuGouMusicApi](https://github.com/MakcRe/KuGouMusicApi) 1.6.3（提交 `083ec6b189037e35ec402830fa3d31d7089c85fb`，下文简称 `083ec6b`），按 [Folia 官方内置酷狗音源](https://github.com/chthollyphile/folia-major/tree/main/sources/kugou) 的 Folium 2 音源契约移植。

- 模组 id / 音源 id：`kugou-concept`，在宿主里注册为 `kugou-concept:kugou-concept`。**不占用**内置音源的 `kugou` 短 id，可与内置酷狗音源并存。
- 版本：`1.0.0`；协议栈：KuGouMusicApi **1.6.3，`platform=lite`**。
- 安装包：`release/kugou-concept-1.0.0.zip`（根目录即 `mod.json`）。
- 公开仓库与问题反馈：<https://github.com/ListenRainToSelf/folia-kugou-concept>（也见清单的 `repository` / `bugs`）。
- 分发方式：这是独立第三方音源，不由 Folium 官方签名。按 Folia 官方指南，音源模组不收入 `folium-compound` 签名仓库，而是以 **Awesome-Folia 外部作品**登记进 Folia 模组市场；若登记提供应用内安装，市场会读取本仓库最新正式 Release 中的 `kugou-concept-<版本>.zip`，核对后按未验证模组安装，启用时仍需用户确认。

## 协议来源：EchoMusic 里的“酷狗音乐概念版”

EchoMusic 仓库：<https://github.com/hoowhoami/EchoMusic>。

1. EchoMusic 的 `server` 是 Git 子模块，指向 **MakcRe/KuGouMusicApi**，固定在提交 [`083ec6b`](https://github.com/MakcRe/KuGouMusicApi/commit/083ec6b189037e35ec402830fa3d31d7089c85fb)（上游版本 1.6.3）。
2. EchoMusic 的 Electron 主进程入口 `src/main/server.ts` 在加载 KuGouMusicApi 前设置 `process.env.platform = 'lite'`，再按需 `require` 子模块的 `module/*.js` 在进程内调用，不启动独立 HTTP 服务。
3. KuGouMusicApi 在 `util/index.js` 读取 `platform`：`lite` 选择概念版的 `appid=3116`、`clientver=11440`（以及概念版签名盐）；`module/search.js` 在 lite 下使用概念版搜索参数 `clientver=201`。
4. 概念版专属能力集中在：
   - **概念版签名**：`util/helper.js` 的 `signatureConceptAndroidParams` / `signatureConceptWebParams` 与 `util/index.js` 的概念版身份常量；
   - **概念版曲库与福利**：`top_card_youth`（概念版推荐卡片）、`youth_union_vip` / `youth_day_vip` / `youth_day_vip_upgrade`（概念版会员与每日领取，官方插件在读取账号时使用）、`privilege_lite`（概念版免费听判断）；
   - **概念版听歌历史**：`youth_playhistory_upload`（`/playhistory/youth/v1/upload_songs`）与 `user_playlist` 中的概念版历史读取；这是本插件新增 `reports@1` 的协议依据。

相比 Folia 官方内置酷狗插件钉住的 v1.6.0，`083ec6b` 是 v1.6.3（`v1.6.0...083ec6b` 共 82 个提交、131 个文件变化）。本插件没有把 v1.6.3 当成新协议另写一套，而是**把官方插件的 core / provider / bridge 整套移植，替换上游为 1.6.3，并保留全部官方能力**。升级差异可查看上游的 [compare](https://github.com/MakcRe/KuGouMusicApi/compare/v1.6.0...083ec6b189037e35ec402830fa3d31d7089c85fb)。

## 与官方酷狗插件的关系

| 项目 | 官方内置 `kugou` 1.0.0 | 本模组 `kugou-concept` 1.0.0 |
| --- | --- | --- |
| 协议库 | KuGouMusicApi v1.6.0（宿主 asar 依赖，带 `server.js` Express 路由） | KuGouMusicApi `083ec6b`（v1.6.3），按需打包进插件的 `vendor/kugou-api.cjs`，不启动 Express |
| 平台身份 | lite | lite（`appid=3116`、`clientver=11440` 等概念版身份） |
| 音源 id | `kugou` | `kugou-concept`（独立命名空间，不接管内置源） |
| 能力 | 10 个标准能力（见下） | 官方 10 个能力**全部保留**，另新增 `reports@1` |
| 会话存储 | `api.legacy.store`（内置源才有） | 本插件缓存目录 `kugou-session-store.json`，内容经 `api.seal` 封装；第三方不能也不调用 `api.legacy.store` |
| 媒体权限 | `api.media.allow` + `certificateExceptions` | 相同：放行 `kugou.com` / `*.kugou.com`，对 `fs.youthandroid2.kugou.com` 放宽证书名例外 |
| 代码来源 | Folia 仓库 `sources/kugou`，AGPL-3.0 | 直接复用 Folia 的 client/core/provider/bridge 并修改；AGPL-3.0-or-later |

官方能力（全部在 `mod.json` 的 `requires` 中声明）：

- `search@1`：歌曲 / 专辑 / 歌单搜索；已登录走带凭据搜索，空结果或过期会退回酷狗安卓客户端匿名搜索；未登录直接匿名搜索。
- `songs@1`：歌曲详情、本地歌元数据匹配。
- `playback.audio@1`：按音质取播放地址，先走 VIP 地址 `song_url_new`（需要 `login_token` 续期得到的凭据），再按音质问 `song_url`，最后回退收藏页上下文与旧接口；VIP 地址试听会被过滤，不支持时逐档降级。云盘歌曲走云盘地址。
- `lyrics@1`：KRC 逐字歌词、副歌段、纯音乐判断、跨源歌词（`crossSource`）。
- `auth@1`：扫码登录（`login_qr_key` / `login_qr_create` / `login_qr_check`，确认后桥写入会话并在下次请求续取 VIP 凭据），登录态读取（包含概念版会员每日领取）、退出。
- `library@1`：账号歌单、收藏专辑、红心（“我喜欢”）、音乐云盘、听歌排行（周 / 全部）。
- `catalog@1`：歌单 / 专辑 / 歌手详情与曲目、订阅状态等。
- `recommendations@1`：每日推荐、私人 FM、推荐集合（私信 FM 等）、历史日推、不喜欢歌曲。
- `mutations@1`：歌单增删歌、收藏歌单、收藏专辑、红心等写入操作。
- `covers@1`：封面按尺寸请求。

### 新增：`reports@1`（概念版听歌历史云同步）

这是本模组相对官方插件的**新增**能力，不是官方插件原有功能：

- 仅当会话已登录且歌曲带有正整数 `mixSongId` 时 `canReport` 为真；否则 `report` 是空操作。
- `report(song)` 调上游 `youth_playhistory_upload`，参数为 `{ mxid: Number(song.data.mixSongId), pc: 1, op: 1, ot: 当前 Unix 秒 }`，由 KuGouMusicApi 按概念版协议签名并提交到 `/playhistory/youth/v1/upload_songs`。
- 成功以 KuGouMusicApi 最终响应体的 `status === 1`（真实成功回执同时带 `error_code: 0`）为准；业务失败时 `report` 以 `unavailable` 错误拒绝，不会把失败当成功。桌面桥直接把响应体交给插件，代码同时兼容仍带 `{status, body}` 外壳的传输，离线单测覆盖两种形状和失败分支。
- 每次上报会输出一条 `[KugouProvider] play-history:upload-response` 摘要日志，只含响应键名、`status`、`error_code`、消息和数据键名，不记录 token、cookie 或请求头。
- 是否需要上报由 Folia 宿主按 `reports@1` 契约和用户设置决定；插件不额外保存播放历史。

## 安装

1. 在 Folia 的「设置 → 模组」中打开 **「社区模组」**（第三方模组没有 Folia 官方签名，安装后显示「未验证」）。
2. 从 GitHub 的[正式 Release](https://github.com/ListenRainToSelf/folia-kugou-concept/releases) 下载 `kugou-concept-1.0.0.zip` 拖入模组面板，或在 Folia 模组市场的 Awesome-Folia 外部作品区找到本模组安装（新登记条目可能需要等待维护者审核与站点同步）；等待安装完成后启用并确认信任提示。
3. 到在线音乐源设置里选择「酷狗音乐概念版」，**使用酷狗音乐概念版 App 扫码登录**（登录页中英文文案均已明确指向概念版 App）。登录后才会出现需要账号的集合与播放；未登录时仍能做匿名搜索（搜索在联邦来源列表中只在已登录时列出，与官方酷狗一致）。
4. 内置「酷狗音乐」可继续保留；两个源 id 不同。想要单一列表可在来源设置里只启用本模组。

如需彻底注销会话，请先在音源里退出登录；停用/卸载时缓存目录是否清理由 Folia 模组面板决定。

## 实测结果与限制（2026-12-20，Folia v0.8.4 桌面版）

以下“实测”是真实 Folia、真实扫码账号「卧听雨」（酷狗音乐概念版）上的操作结果，不是 mock。关键证据截图在 `qa/`（不进入安装包）。

### 已在真实环境验证

- **安装与启用**：模组 v1.0.0 安装到 Folia 模组目录后显示已启用，重载后仍保持登录、音源可用；音源在列表与搜索来源中显示为「酷狗音乐概念版」。
- **真实扫码登录与会话保持**：使用酷狗音乐概念版 App 扫码并确认；Folia 音质面板显示「卧听雨 · 酷狗概念版」，播放和账号能力正常。登录页中英文文案已改为只引导使用概念版 App；重载后登录态保持。
- **搜索、播放与歌词**：真实账号搜索「稻香 周杰伦」，来源显示酷狗概念版，共返回 **432 条**。依次真实播放了《晴天》《稻香》《青花瓷》《告白气球》等，播放进度、音质切换、歌词逐字高亮与 KRC 歌词均正常；播放器与 Lattice 均可用。验收期间队列变为 **37 首**，保留了测试时加入的《晴天》《稻香》《青花瓷》《告白气球》等歌曲，同时产生了对应的媒体缓存。
- **四档音质**：逐档在界面选择，再直接解析 Folia `media-cache/audio` 中实际落盘的缓存字节（不只看界面标签）：

| Folia 默认档位 | 实测歌曲 | 缓存文件大小 | 文件头 / 帧头解析结果 |
| --- | --- | ---: | --- |
| Hi-Res | 《晴天》 | 55,397,039 B | `fLaC`；FLAC 44.1 kHz / 立体声 / **24-bit**，时长约 269.75 秒，约 1,642 kbps |
| 无损 | 《稻香》 | 26,012,257 B | `fLaC`；FLAC 44.1 kHz / 立体声 / **16-bit**，时长约 223.45 秒，约 931 kbps |
| 极高 | 《青花瓷》 | 9,576,683 B | ID3 后为 MPEG-1 Layer III，**320 kbps**、44.1 kHz、立体声 |
| 标准 | 《告白气球》 | 3,450,877 B | ID3 后为 MPEG-1 Layer III，**128 kbps**、44.1 kHz、立体声 |

  说明：Folia 的「Hi-Res」档在本插件上实际取到的是 **24-bit / 44.1 kHz FLAC**，并不是 96/192 kHz；「无损」是 16-bit / 44.1 kHz FLAC。缓存元数据里的 MIME 对非 FLAC 可能写 `application/octet-stream`，上表按文件头 / 帧头判定。切换音质会重新取流并从头播放该曲，这是真实观察到的宿主行为。
- **可逆红心操作**：在《晴天》播放页点「喜爱」，出现「已添加到喜欢的音乐」提示，按钮变为「取消收藏」；随后取消，出现「已取消喜欢」提示，恢复为未喜欢状态。没有执行歌单增删、创建歌单等其它账号写入。
- **听歌上报 `reports@1`**：Folia 的逐音源上报开关默认关闭；临时打开后宿主在满足其听歌时长结算条件时真实调用了本插件。首次真机上报暴露了缺陷：桌面桥把 `youth_playhistory_upload` 的响应体直接返回，旧代码却把它当作外层 `{status, body}` 读取，因而报 `KuGou play history upload failed: upstream did not confirm the upload`。修复后重新构建、重载并实测，插件收到 `{status:1, error_code:0, data:{userid, pre_bp, bp}}`，Folia 宿主输出 `[Scrobble] reported a play {provider: 'folium.kugou-concept.kugou-concept', id: '37A8F50A9EC3B267C3CCB6EC633D9C4A', seconds: 90}`，本次上报成功；没有再出现旧失败。成功与失败处理均有离线单测。

  Folia v0.8.4 的界面把这个通用开关写作「上报播放记录(仅网易云)／听满 30 秒后上报到你的网易云账号」；在该验收环境中只有已登录且支持 `reports@1` 的本音源，宿主实际调用与成功日志中的 provider 均确认走的是 `kugou-concept`。测试结束后该开关已恢复为关闭。

### 未逐项验证 / 已知限制

- 账号相关的其它能力（每日推荐、私人 FM、云盘、听歌排行、歌单/专辑/歌手详情、概念版会员每日领取等）没有逐项做真实操作验收；它们直接沿用官方酷狗插件的 Folium 2 实现与上游 1.6.3 模块，仍可能受酷狗风控、账号权限或上游接口变更影响。
- `mutations@1` 仅实测了上述可逆红心；歌单内增删歌曲、创建/删除歌单、收藏专辑等没有在真实账号上执行。
- `reports@1` 只确认到真实宿主一次成功调用和上游 `status=1 / error_code=0` 回执；没有在手机或其它客户端独立读回云端听歌历史，也未验证连续多首、长时间挂机、重启后的上报。`data` 的三个键名 `userid / pre_bp / bp` 为真实回执如实记录；其中 `bp` 系列业务含义未进一步确认，插件只依据 `status===1` 判断成功。界面标签写「仅网易云」也意味着该开关是宿主通用行为，未来宿主若调整路由可能需要复测。
- 仅在 Windows 桌面版 Folia v0.8.4 实测；没有逐项验证其它宿主版本、网页版或第三方 API 服务模式。

### 构建与测试（本轮最终版本）

- `npm run build` 成功：client（ESM，约 107 KB）、main（CJS，约 32 KB）、vendor（约 1.8 MB）；只有来自上游 vendor `top_card_youth.js` 的既有 duplicate key 警告。`dist/index.cjs` 直接导出 `activate` 函数，与宿主 `nodeEntry.cjs` 的 `require(entryPath)` 用法一致。
- `npm test`：**10 pass / 1 skip / 0 fail**（跳过的是需 `KUGOU_LIVE=1` 的实时测试）。覆盖清单通过 Folia 官方 `validateManifest`、产物/入口/能力/许可证、`reports@1` 的登录判定、`mxid`/`pc`/`op`/`ot` 参数、**真实未包裹成功回执**与旧包装兼容、业务失败必须拒绝、会话封装落盘与退出清理。
- `KUGOU_LIVE=1 npm run test:live`（此前真实请求，未登录）：走通「匿名搜索 → `request:audio` 歌曲详情 → `search_lyric`/`lyric` KRC 逐字歌词 → 创建并轮询登录二维码」。示例：关键词「周杰伦 晴天」返回 5 条，`晴天` hash `B3A52A7A958BF0AED0EBFBA2E9A818B7`，MixSongID `32100650`，KRC 8405 字符含逐字标签，二维码状态 `waiting`。本轮修复上报后未改动匿名搜索链路，未重跑此实时脚本。
- `npm run probe`（此前真实请求，直接调用 vendor 函数）：确认 `platform=lite`、`appid=3116 / clientver=11440`；`register_dev`、`search`、`audio`、`search_lyric` + `lyric`、`top_card_youth` 返回 200。设备注册偶发空 `data` 的重试仍沿用官方桥逻辑。
- **未登录无法取播放地址**：未登录时真实 `song_url` 对《晴天》等返回 HTTP 200 + 上游 `status=2`、无 URL，符合酷狗要求登录的限制；真实登录后的播放与四档取流已由上面的真机验收覆盖，但收费/VIP 专享曲、试听片段过滤等边界没有穷举。

登录凭据只保存在主进程，经系统安全存储（Electron `safeStorage`，通过 `api.seal`）封装后写入插件缓存；渲染进程只拿到页面存储里的 userid 提示。`safeStorage` 不可用时只在当前进程内存里保存会话。如果在模组面板清除本插件数据/缓存，或宿主清理应用缓存时清掉了插件缓存目录，届时需要重新登录。

## 构建、测试与打包

要求 Node.js 18+（开发使用 Node 24）与 npm；依赖只在开发/打包时需要，安装后的插件不再依赖 `node_modules`。

```powershell
npm install
npm run build        # 生成 dist/
npm test             # 离线测试：清单、构建产物、单测（默认跳过实时测试）
$env:KUGOU_LIVE='1'; npm run test:live   # 可选：真实匿名联调
npm run probe        # 可选：直接探测 vendor 的各上游模块
npm run pack         # 构建并输出 release/kugou-concept-1.0.0.zip
```

`npm test` 中的清单校验使用 Folia 的 `validateManifest`（副本在 `test/fixtures/folia-validator/`）。测试的 Folia 宿主替身在 `test/helpers/harness.mjs`，它把 `dist/client.mjs` 与 `dist/index.cjs` 经内存 RPC 接在一起，并使用临时目录和测试用 base64 “封装”替代 Electron `safeStorage`；它是测试替身，不是真实加密。

打包使用 `fflate` 生成 zip；`npm run pack` 后 zip 内根目录即 `mod.json`，不包含 `node_modules`、测试或探针脚本。

## 目录结构

```text
mod.json                       Folium 2 清单（id、入口、requires、证书例外）
package.json                   构建/测试脚本与 devDependencies
scripts/build.mjs              esbuild 打包 client/main/vendor，复制静态文件，可选 zip
scripts/vendor-smoke.cjs       vendor 实时探针（npm run probe）
scripts/probe.mjs              probe 入口
src/client/index.ts            Folium client 入口
src/core/                      官方酷狗插件的 core/provider（仅改 SOURCE_ID、上游模块与 reports@1）
src/kit/                       官方 core 依赖的两个运行期工具（errorText、loginRequestLimit）
src/main/index.ts              插件 main 入口：api.media.allow、缓存文件存储、RPC、自加载 vendor
src/main/kugouApiBridge.cjs    官方桥；增加 youth_playhistory_upload 操作
src/vendor/entry.cjs           vendor 入口：显式列出用到的上游模块，esbuild 打成单文件
vendor/                        本地化文件（zh-CN / en）
licenses/                      Folia AGPL、EchoMusic GPL、KuGouMusicApi MIT 原文
src/                           插件 TypeScript/CJS 源码
test/                          离线测试 + 需 KUGOU_LIVE=1 的实时测试
folia-ref/、echo-src/、kugouapi-src/、vendor-src/  研究用参考源码（不进入安装包）
release/                       打包输出（npm run pack 生成）
```

## 许可证与致谢

- 本插件基于 Folia 的官方酷狗音源代码，按 **AGPL-3.0-or-later** 分发；根目录 `LICENSE` 为 AGPL-3.0 副本，`licenses/Folia-AGPL-3.0.txt` 为上游原文。重新分发或修改后提供网络服务时，请遵守 AGPL 的源码提供义务。
- [Folia](https://github.com/chthollyphile/folia-major)：官方酷狗插件与模组 API；License 为 AGPL-3.0。
- [KuGouMusicApi](https://github.com/MakcRe/KuGouMusicApi)（MakcRe 等）：概念版协议实现；MIT，见 `licenses/KuGouMusicApi-MIT.txt`。
- [EchoMusic](https://github.com/hoowhoami/EchoMusic)：概念版协议的使用方式与内嵌子模块线索；GPL-3.0，见 `licenses/EchoMusic-GPL-3.0.txt`。

本项目不包含酷狗官方客户端代码或账号凭据，也不为酷狗服务可用性、账号风控或第三方接口变更作保证；请遵守所在地区法律与酷狗服务条款。
