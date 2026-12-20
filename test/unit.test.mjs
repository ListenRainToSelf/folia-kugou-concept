import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHarness } from './helpers/harness.mjs';

const songWithMixId = {
  id: 'B3A52A7A958BF0AED0EBFBA2E9A818B7',
  title: '晴天',
  artists: [{ id: 'kugou-artist-0', name: '周杰伦', ref: false }],
  album: { id: '1001', name: '叶惠美' },
  data: { hash: 'B3A52A7A958BF0AED0EBFBA2E9A818B7', mixSongId: '32100650' },
};

test('reports@1：未登录不上报；已登录时把 MixSongID 作为概念版听歌历史 mxid 上传', async () => {
  const h = await createHarness({ live: false });
  try {
    const reports = h.capabilities['reports@1'];
    const calls = [];
    h.handlers.set('request', async (operation, params) => {
      calls.push({ operation, params });
      return { ok: true, data: { status: 200, body: { status: 1, error_code: 0, data: { uploaded_mix_ids: [params.mxid] } } } };
    });

    assert.equal(reports.canReport(songWithMixId), false);
    await reports.report(songWithMixId);
    assert.equal(calls.length, 0, 'not signed in: report must be a no-op');

    // 页面存储里的 userid 是主进程会话的提示；QR 登录确认或 user_detail 成功后由 transport 写入。
    h.pageData.set('kugou-concept:userid', '10001');
    assert.equal(reports.canReport(songWithMixId), true);
    assert.equal(reports.canReport({ ...songWithMixId, data: { hash: songWithMixId.id } }), false, 'no mixSongId');
    assert.equal(reports.canReport({ ...songWithMixId, data: { mixSongId: 'abc' } }), false, 'non-numeric mixSongId');

    await reports.report(songWithMixId);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].operation, 'youth_playhistory_upload');
    assert.equal(calls[0].params.mxid, 32100650);
    assert.equal(calls[0].params.pc, 1);
    assert.equal(calls[0].params.op, 1);
    assert.ok(Number.isInteger(calls[0].params.ot));
    assert.ok(Math.abs(calls[0].params.ot - Math.floor(Date.now() / 1000)) < 10);

    // 桌面桥实际把模块的响应体直接交回（不再包一层 {status:200, body}）；
    // 真实的 youth_playhistory_upload 回执为 {status:1,error_code:0,data:{...}}，应按成功处理。
    h.handlers.set('request', async (operation, params) => {
      calls.push({ operation, params });
      return { ok: true, data: { status: 1, error_code: 0, data: { uploaded_mix_ids: [params.mxid], upload_result: [{ status: 1 }] } } };
    });
    await reports.report(songWithMixId);
    assert.equal(calls.length, 2);

    // 没有 mixSongId 的歌曲即使在登录态也是 no-op。
    calls.length = 0;
    await reports.report({ ...songWithMixId, data: { hash: songWithMixId.id } });
    assert.equal(calls.length, 0);

    // 上游以 status=0 表示业务失败时，上报必须拒绝而不是静默成功（真实的未包裹响应）。
    h.handlers.set('request', async (operation, params) => {
      calls.push({ operation, params });
      return { ok: true, data: { status: 0, error_code: 1, error: 'upstream refusal' } };
    });
    calls.length = 0;
    await assert.rejects(() => reports.report(songWithMixId), /play history upload failed: upstream refusal/);
    assert.equal(calls.length, 1);
  } finally {
    h.cleanup();
  }
});

test('会话经 OS 封装后落盘到插件缓存目录；登录态可加载，logout 同时清本地提示与主进程会话', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kugou-concept-session-'));
  try {
    const sealed = Buffer.from(JSON.stringify({
      version: 2,
      cookies: {
        token: 'test-token-not-a-real-credential',
        userid: '424242',
        KUGOU_API_PLATFORM: 'lite',
        KUGOU_API_GUID: '0123456789ABCDEF0123456789ABCDEF',
        KUGOU_API_MID: '123456789',
      },
    }), 'utf8').toString('base64');
    fs.writeFileSync(path.join(cacheDir, 'kugou-session-store.json'), JSON.stringify({ KUGOU_API_SESSION_V2: sealed }), 'utf8');

    const h = await createHarness({ live: false, cacheDir });
    try {
      // 模拟登录后页面存储的用户 id 提示（与 QR 登录确认时 transport 写入的值一致）。
      h.pageData.set('kugou-concept:userid', '424242');
      assert.equal(h.capabilities['reports@1'].canReport(songWithMixId), true);

      // logout 在 bridge 内是本地操作，不发网络请求：即使 live=false 也能完成。
      await h.capabilities['auth@1'].logout();
      assert.equal(h.pageData.has('kugou-concept:userid'), false, 'page hint removed');
      assert.equal(h.capabilities['reports@1'].canReport(songWithMixId), false);

      const stored = JSON.parse(fs.readFileSync(path.join(cacheDir, 'kugou-session-store.json'), 'utf8'));
      assert.ok(stored.KUGOU_API_SESSION_V2, 'device session should still be stored after logout');
      const envelope = JSON.parse(Buffer.from(stored.KUGOU_API_SESSION_V2, 'base64').toString('utf8'));
      assert.equal(envelope.version, 2);
      assert.equal(envelope.cookies.token, undefined, 'account token removed');
      assert.equal(envelope.cookies.userid, undefined, 'account id removed');
      assert.ok(envelope.cookies.KUGOU_API_GUID, 'device cookies kept');
      // 落盘的是封装后的密文，不应出现明文 token。
      assert.doesNotMatch(JSON.stringify(stored), /test-token-not-a-real-credential/);
    } finally {
      h.cleanup();
    }
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('主入口请求校验：未知操作被桥拒绝；匿名搜索参数非法直接拒绝', async () => {
  const h = await createHarness({ live: false });
  try {
    const request = h.handlers.get('request');
    const unknown = await request('definitely_not_an_operation', {});
    assert.equal(unknown.ok, false);
    assert.match(unknown.message, /operation=definitely_not_an_operation/);
    assert.match(unknown.message, /Unsupported KuGou operation/);

    await assert.rejects(() => h.handlers.get('anonymousSearch')('晴天', 0, 30), /keyword and two page numbers/);
    await assert.rejects(() => h.handlers.get('anonymousSearch')('晴天', 1, 101), /keyword and two page numbers/);
    await assert.rejects(() => h.handlers.get('legacyPlayInfo')({ not: 'a hash' }), /a track hash/);
  } finally {
    h.cleanup();
  }
});

test('第三方存储：不使用宿主内置源的 api.legacy.store；seal 不可用时仅内存会话', async () => {
  const h = await createHarness({ live: false, sealAvailable: false });
  try {
    // 未加密时 bridge 不写会话文件，但仍可在当前进程内用设备 cookie 发起操作（这里只测会话初始化）。
    const request = h.handlers.get('request');
    const unknown = await request('definitely_not_an_operation', {});
    assert.equal(unknown.ok, false);
    assert.equal(fs.existsSync(path.join(h.cacheDir, 'kugou-session-store.json')), false);
  } finally {
    h.cleanup();
  }
});
