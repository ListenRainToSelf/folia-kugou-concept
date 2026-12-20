'use strict';

/*
 * 不登录的实时探针：直接加载打包产物 dist/vendor/kugou-api.cjs，确认上游在 platform=lite 下能工作。
 * 只调用匿名/只读端点：搜索、歌曲详情、歌词、播放地址、扫码 key。不会写入任何账号数据。
 *
 * 用法：node scripts/vendor-smoke.cjs
 */

process.env.platform = 'lite';
const path = require('node:path');
const api = require(path.join(__dirname, '..', 'dist', 'vendor', 'kugou-api.cjs'));
const crypto = require('node:crypto');

// 与 kugouApiBridge.cjs 的 createDeviceCookies 相同：KuGouMusicApi 的请求层需要这些设备 cookie，
// 特别是 KUGOU_API_WEBGL，否则触发 SSA 时会走到上游 generate_simulate.js 的未导入函数 bug。
const randomUpperHex = bytes => crypto.randomBytes(bytes).toString('hex').toUpperCase();
const guid = crypto.randomUUID().replace(/-/g, '').toUpperCase();
const digest = crypto.createHash('md5').update(guid).digest('hex');
const device = {
  KUGOU_API_PLATFORM: 'lite',
  KUGOU_API_GUID: guid,
  KUGOU_API_MID: BigInt(`0x${digest}`).toString(10),
  KUGOU_API_DEV: randomUpperHex(5),
  KUGOU_API_MAC: Array.from(crypto.randomBytes(6)).map(value => value.toString(16).padStart(2, '0')).join(':').toUpperCase(),
  KUGOU_API_WEBGL: BigInt(`0x${randomUpperHex(8)}`).toString(10),
};

const summarize = (value, depth = 0) => {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 120 ? `${value.slice(0, 120)}…` : value;
  if (typeof value !== 'object') return value;
  if (depth > 2) return Array.isArray(value) ? `[${value.length} items]` : '{…}';
  if (Array.isArray(value)) return value.slice(0, 3).map(item => summarize(item, depth + 1));
  const out = {};
  for (const [key, item] of Object.entries(value).slice(0, 12)) out[key] = summarize(item, depth + 1);
  return out;
};

const call = async (name, params) => {
  try {
    const started = Date.now();
    const response = await api[name](params);
    const status = response?.status ?? response?.body?.status;
    const ok = response?.body?.status === 1 || response?.status === 200;
    console.log(`\n[${name}] ${ok ? 'OK' : 'FAIL'} status=${status} ${Date.now() - started}ms`);
    return response;
  } catch (error) {
    const status = error?.status;
    const body = error?.body ?? error;
    console.log(`\n[${name}] THROW status=${status} errcode=${body?.errcode ?? body?.error_code ?? ''} msg=${String(body?.error ?? body?.msg ?? error?.message ?? error).slice(0, 160)}`);
    return null;
  }
};

(async () => {
  console.log('meta:', JSON.stringify(api.__meta));
  console.log('exports:', Object.keys(api).filter(key => key !== '__meta').join(', '));

  const reg = await call('register_dev', { cookie: device });
  console.log('register_dev body:', JSON.stringify(reg?.body)?.slice(0, 500));
  console.log('register_dev cookies:', JSON.stringify(reg?.cookie));
  const dfid = reg?.body?.data?.dfid || reg?.body?.dfid;
  console.log('register_dev dfid:', dfid ? `got(${String(dfid).length} chars)` : '(none)');
  if (dfid) device.dfid = String(dfid);

  const search = await call('search', { keywords: '周杰伦 晴天', type: 'song', page: 1, pagesize: 5, cookie: device });
  const songs = search?.body?.data?.info || search?.body?.data?.lists || [];
  console.log('search summary:', JSON.stringify(summarize({ count: songs.length, first: songs[0] }, 0)));
  console.log('first keys:', songs[0] ? Object.keys(songs[0]).join(',') : '(none)');
  const first = songs[0] || {};
  const hash = first.FileHash || first.HighQualityFileHash || first.Hash || first.hash || first.HQFileHash || '';

  if (hash) {
    const audio = await call('audio', { hash, cookie: device });
    const info = audio?.body?.data?.info || audio?.body?.data || audio?.body?.data?.[0];
    console.log('audio summary:', JSON.stringify(summarize({ hash: info?.hash, name: info?.songname || info?.name, mixSongId: info?.mixSongId })));

    const lyricSearch = await call('search_lyric', {
      hash, duration: first.Duration, album_audio_id: first.MixSongID, man: 'no', cookie: device,
    });
    const candidate = lyricSearch?.body?.candidates?.[0];
    console.log('lyric search candidate:', JSON.stringify(summarize({ id: candidate?.id, hasKey: Boolean(candidate?.accesskey), count: lyricSearch?.body?.candidates?.length })));

    const lyric = candidate ? await call('lyric', { id: candidate.id, accesskey: candidate.accesskey, fmt: 'krc', decode: true, cookie: device }) : null;
    const lyricBody = lyric?.body?.data;
    console.log('lyric summary:', JSON.stringify(summarize({ keys: lyric?.body ? Object.keys(lyric.body) : [], len: lyric?.body?.decodeContent ? String(lyric.body.decodeContent).length : 0 })));

    const url = await call('song_url', { hash, quality: '128', cookie: device });
    const urlData = url?.body?.data;
    const one = Array.isArray(urlData) ? urlData[0] : urlData?.url ? urlData : urlData?.[0];
    console.log('song_url summary:', JSON.stringify(summarize({ keys: one ? Object.keys(one) : [], hasUrl: Boolean(one?.url), status: one?.status, bitrate: one?.bitrate, timeLength: one?.timeLength ?? one?.timelength })));
    console.log('song_url raw:', JSON.stringify({ status: url?.status, bodyKeys: url?.body ? Object.keys(url.body) : [] }).slice(0, 500));
  }

  const key = await call('login_qr_key', {});
  console.log('qr key:', JSON.stringify(summarize(key?.body?.data)));

  const qr = await call('login_qr_create', { key: key?.body?.data?.qrcode || 'probe' });
  console.log('qr create:', JSON.stringify(summarize(qr?.body?.data)));

  const card = await call('top_card_youth', { card_id: 3006, pagesize: 3 });
  console.log('top_card_youth summary:', JSON.stringify(summarize(card?.body?.data), 0).slice(0, 500));
  for (const item of (card?.body?.data?.song_list || []).slice(0, 5)) {
    try {
      const answer = await api.song_url({ hash: item.hash, quality: '128', cookie: device });
      const payload = Array.isArray(answer?.body?.data) ? answer.body.data[0] : answer?.body?.data;
      console.log(`card song_url ${item.songname || item.name || item.hash}: http=${answer?.status} bodyStatus=${answer?.body?.status} hasUrl=${Boolean(payload?.url)} errcode=${answer?.body?.error_code ?? answer?.body?.errcode ?? ''}`);
    } catch (error) {
      console.log(`card song_url ${item.hash}: THROW status=${error?.status} errcode=${error?.body?.errcode ?? error?.body?.error_code} msg=${String(error?.body?.error ?? error?.body?.msg ?? '').slice(0, 80)}`);
    }
  }
})().catch(error => {
  console.error('probe crashed:', error);
  process.exitCode = 1;
});
