'use strict';

/*
 * KuGouMusicApi 1.6.3（EchoMusic 子模块所钉提交 083ec6b189037e35ec402830fa3d31d7089c85fb）的按需打包入口。
 *
 * 不引入 main.js / server.js：它们会带进 Express 并动态扫描 module/ 目录。这里只列出本插件真正用到的模块，
 * 交给 esbuild 把 util、crypto、axios 等打成单文件 vendor/kugou-api.cjs。
 *
 * platform='lite' 必须由调用方（src/main/index.ts）在 require 本文件之前设置：
 * util/index.js 在求值时读取 process.env.platform，决定 appid/clientver/签名盐。
 *
 * 注意：每个 require 路径都写成完整的字面量，esbuild 才能在打包时把它们全部收进来。
 * 本文件为手写入口；新增上游模块时在这里补一行显式 require，并在桥的 OPERATION_MODULES 里登记。
 */

const util = require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/util/index.js');
const { createRequest } = require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/util/request.js');

const handlers = {
  register_dev: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/register_dev.js'),
  login_qr_key: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/login_qr_key.js'),
  login_qr_create: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/login_qr_create.js'),
  login_qr_check: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/login_qr_check.js'),
  login_token: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/login_token.js'),
  user_detail: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/user_detail.js'),
  user_vip_detail: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/user_vip_detail.js'),
  youth_union_vip: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/youth_union_vip.js'),
  youth_day_vip: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/youth_day_vip.js'),
  youth_day_vip_upgrade: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/youth_day_vip_upgrade.js'),
  user_playlist: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/user_playlist.js'),
  user_cloud: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/user_cloud.js'),
  user_cloud_url: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/user_cloud_url.js'),
  user_listen: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/user_listen.js'),
  search: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/search.js'),
  audio: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/audio.js'),
  krm_audio: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/krm_audio.js'),
  song_url: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/song_url.js'),
  song_url_new: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/song_url_new.js'),
  song_climax: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/song_climax.js'),
  search_lyric: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/search_lyric.js'),
  lyric: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/lyric.js'),
  playlist_track_all: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_track_all.js'),
  playlist_track_all_new: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_track_all_new.js'),
  playlist_detail: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_detail.js'),
  album_detail: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/album_detail.js'),
  album_songs: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/album_songs.js'),
  artist_detail: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/artist_detail.js'),
  artist_albums: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/artist_albums.js'),
  artist_audios: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/artist_audios.js'),
  everyday_recommend: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/everyday_recommend.js'),
  everyday_history: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/everyday_history.js'),
  personal_fm: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/personal_fm.js'),
  top_card_youth: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/top_card_youth.js'),
  playlist_add: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_add.js'),
  playlist_del: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_del.js'),
  playlist_tracks_add: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_tracks_add.js'),
  playlist_tracks_del: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/playlist_tracks_del.js'),
  // EchoMusic / 概念版新增：听歌历史云同步上传。
  youth_playhistory_upload: require('../../vendor-src/KuGouMusicApi-083ec6b189037e35ec402830fa3d31d7089c85fb/module/youth_playhistory_upload.js'),
};

const api = {};
for (const [name, handler] of Object.entries(handlers)) {
  api[name] = (data = {}) => {
    if (typeof data.cookie === 'string') data.cookie = util.cookieToJson(data.cookie);
    return handler(
      { ...data, cookie: data.cookie ? data.cookie : {} },
      (...args) => createRequest(...args),
    );
  };
}

// 只读元信息，供本模组的自检/测试确认加载时确实是概念版（lite）身份。
api.__meta = {
  upstream: 'KuGouMusicApi 1.6.3',
  commit: '083ec6b189037e35ec402830fa3d31d7089c85fb',
  platform: process.env.platform || '',
  isLite: util.isLite === true,
  appid: util.appid,
  clientver: util.clientver,
};

module.exports = api;
