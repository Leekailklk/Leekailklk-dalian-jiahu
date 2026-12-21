/* 大连夹胡·有声版 —— 本地音频串行队列
 * 所有发音均为随游戏一起打包的本地 MP3，不依赖网络语音。
 * 队列保证：上一段播完才开始下一段；游戏流程通过 whenIdle() 等待声音播完再推进，避免叠加。
 */
(function () {
  'use strict';

  var BASE = 'audio/';
  var EVENT_SRC = {
    chow: 'events/chow.mp3',
    pong: 'events/pong.mp3',
    kong: 'events/kong.mp3',    // 暗杠/补杠/明杠统称「杠」
    ready: 'events/ready.mp3',      // 「听」读第四声（同音字「梃」tìng）
    'ready-standard': 'events/ready-standard.mp3',
    win: 'events/win.mp3',
    victory: 'events/victory.mp3' // 胡牌后 3 秒欢快庆祝音效
  };
  var HONOR_ID = { '1': 'feng-dong', '2': 'feng-nan', '3': 'feng-xi', '4': 'feng-bei', '5': 'zhong', '6': 'fa', '7': 'bai' };
  var SUIT_ID = { m: 'wan', s: 'tiao', p: 'bing' };
  var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

  var queue = [];           // [{src, label}]
  var current = null;       // 正在播放的 Audio
  var playing = false;
  var enabled = true;
  var volume = 1;
  var watchdog = null;
  var idleCbs = [];

  function tileSrc(t) {
    if (!t || t.length < 2) return '';
    var n = parseInt(t[0], 10), suit = t[1];
    if (suit === 'z') {
      var id = HONOR_ID[t[0]];
      return id ? BASE + 'tiles/' + id + '.mp3' : '';
    }
    var s = SUIT_ID[suit];
    if (!s || !n || n > 9) return '';
    return BASE + 'tiles/' + s + '-' + n + '.mp3';
  }
  function tileName(t) {
    if (t[1] === 'z') {
      return { '1': '东风', '2': '南风', '3': '西风', '4': '北风', '5': '红中', '6': '发财', '7': '白脸' }[t[0]] || t;
    }
    if (t[1] === 's' && t[0] === '1') return '幺机';
    return CN[parseInt(t[0], 10)] + ({ m: '万', s: '条', p: '饼' }[t[1]] || '');
  }

  function finishOne() {
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
    if (current) {
      try { current.onended = current.onerror = null; current.pause(); } catch (e) {}
      current = null;
    }
    playing = false;
    fireIdle();
    pump();
  }

  function pump() {
    if (playing || !queue.length || !enabled) return;
    var item = queue.shift();
    playing = true;
    var label = item.label;
    var audio;
    try { audio = new Audio(item.src); } catch (e) { playing = false; pump(); return; }
    audio.preload = 'auto';
    audio.volume = volume;
    current = audio;
    var done = false;
    function end() { if (done) return; done = true; finishOne(); }
    audio.onended = end;
    audio.onerror = end;
    audio.onstalled = function () { /* 仅提示网络异常，交给超时兜底 */ };
    try {
      var pr = audio.play();
      if (pr && typeof pr.catch === 'function') pr.catch(end);
    } catch (e) { end(); return; }
    // 兜底：任何原因卡住都不能让游戏流程永久停住
    watchdog = setTimeout(end, 8000);
    if (window.MJSoundDebug) window.MJSoundDebug(label, item.src);
  }

  function enqueue(src, label) {
    if (!enabled || !src) return;
    queue.push({ src: src, label: label });
    pump();
  }

  function isBusy() { return enabled && (playing || queue.length > 0); }

  function whenIdle(cb) {
    if (typeof cb !== 'function') return;
    if (!isBusy()) { cb(); return; }
    idleCbs.push(cb);
  }
  function fireIdle() {
    if (isBusy() || !idleCbs.length) return;
    var cbs = idleCbs.slice(); idleCbs = [];
    for (var i = 0; i < cbs.length; i++) {
      try { cbs[i](); } catch (e) { console.error('MJSound idle callback:', e); }
    }
  }
  function flush() {
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
    if (current) { try { current.pause(); } catch (e) {} current = null; }
    playing = false; queue = [];
    fireIdle();
  }

  window.MJSound = {
    playTile: function (t) { enqueue(tileSrc(t), tileName(t)); },
    playEvent: function (name) {
      var src = EVENT_SRC[name];
      if (src) enqueue(BASE + src, name);
    },
    whenIdle: whenIdle,
    isBusy: isBusy,
    flush: flush,
    setEnabled: function (v) {
      enabled = !!v;
      if (!enabled) flush();
      return enabled;
    },
    isEnabled: function () { return enabled; },
    setVolume: function (v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); if (current) current.volume = volume; },
    getVolume: function () { return volume; },
    tileSrc: tileSrc,
    tileName: tileName,
    // 仅供测试：当前队列状态
    debugState: function () { return { enabled: enabled, playing: playing, queued: queue.length, idleCbs: idleCbs.length }; }
  };
})();
