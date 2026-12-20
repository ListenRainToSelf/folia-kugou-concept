import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness } from './helpers/harness.mjs';

/*
 * 实时联调（默认跳过）：只访问匿名可用的协议路径，不登录、不写入任何账号。
 * 运行：KUGOU_LIVE=1 npm run test:live
 * 网络与酷狗风控都不可控；失败时看输出里的 operation/状态码。
 */
test('实时：匿名搜索 → 歌曲详情 → KRC 歌词，并创建登录二维码（不扫码）', { skip: process.env.KUGOU_LIVE !== '1', timeout: 180000 }, async () => {
  const h = await createHarness();
  try {
    const caps = h.capabilities;

    const search = await caps['search@1'].searchSongs('周杰伦 晴天', 5, 0);
    assert.ok(Array.isArray(search.items) && search.items.length > 0, 'anonymous search returned no rows');
    const first = search.items[0];
    assert.match(first.id, /^[0-9A-F]{32}$/);
    assert.ok(first.title.includes('晴天'));
    assert.ok(first.artists.some(artist => artist.name.includes('周杰伦')));

    let song = null;
    let lastError = null;
    for (let attempt = 0; attempt < 2 && !song; attempt += 1) {
      try {
        song = await caps['songs@1'].getSong(first.id);
      } catch (error) {
        lastError = error;
        await new Promise(resolve => setTimeout(resolve, 1200));
      }
    }
    assert.ok(song, `getSong failed: ${lastError?.message ?? 'no song'}`);
    assert.equal(song.id, first.id);
    assert.ok(song.title.includes('晴天'));

    const lyrics = await caps['lyrics@1'].getLyrics(first);
    assert.ok(lyrics?.main?.text && lyrics.main.text.length > 100, 'KRC lyrics empty');
    assert.equal(lyrics.main.format, 'krc');
    assert.ok(lyrics.main.text.includes('晴天'));
    assert.ok(Array.isArray(lyrics.chorusRanges) && lyrics.chorusRanges.length > 0, 'concept lite chorus ranges missing');

    const auth = caps['auth@1'];
    const key = await auth.startLogin();
    assert.ok(typeof key === 'string' && key.length > 10, 'login QR key missing');
    const qr = await auth.createQr(key);
    assert.ok(typeof qr === 'string' && qr.length > 20, 'login QR image missing');
    const state = await auth.checkLogin(key);
    assert.ok(['waiting', 'scanned', 'expired', 'confirmed'].includes(state.state), `unexpected QR state ${JSON.stringify(state)}`);

    console.log(`[live] search=${search.items.length} song=${song.title} lyrics=${lyrics.main.text.length}chars qr=${state.state}`);
  } finally {
    h.cleanup();
  }
});
