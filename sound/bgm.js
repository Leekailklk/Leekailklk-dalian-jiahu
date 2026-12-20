/* 背景音乐管理：4 首本地游戏音乐，循环播放。
   游戏开始默认关闭；需要时在设置里手动选曲或「随机一首」，仅记忆音量。*/
(function () {
  var TRACKS = [
    { id: 'hazy-moon',        name: '垂樱朦胧月夜', file: 'bgm/bgm-hazy-moon.mp3', desc: '东方和风 · 安静空灵' },
    { id: 'fairy-concert',    name: '妖精音乐会',   file: 'bgm/bgm-fairy-concert.mp3', desc: '童话轻快 · 明朗' },
    { id: 'full-energy',      name: '活力满满',     file: 'bgm/bgm-full-energy.mp3', desc: '明快流行 · 提神' },
    { id: 'summer-adventure', name: '暑假冒险',     file: 'bgm/bgm-summer-adventure.mp3', desc: '明亮兴奋 · 轻快' }
  ];
  var KEY = 'dalian_jiahu_bgm';
  var audio = null;
  var currentId = null;   // 当前播放曲目 id
  var volume = 0.32;      // 默认音量：垫底，不盖过报牌音
  var pendingAuto = false; // 自动播放被浏览器拦截，等待首次用户手势
  var gestureArmed = false;

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && typeof o.vol === 'number') volume = Math.max(0, Math.min(1, o.vol));
    } catch (e) {}
  }
  function save() {
    // 只记忆音量，不记忆曲目（每次打开都要随机换一首）
    try { localStorage.setItem(KEY, JSON.stringify({ vol: volume })); } catch (e) {}
  }
  function notify() {
    try { window.dispatchEvent(new Event('mjbgmchanged')); } catch (e) {}
  }
  function ensureAudio() {
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
      audio.volume = volume;
      audio.preload = 'auto';
    }
    return audio;
  }
  function armGestureFallback() {
    if (gestureArmed) return;
    gestureArmed = true;
    function onGesture() {
      document.removeEventListener('touchstart', onGesture);
      document.removeEventListener('click', onGesture);
      document.removeEventListener('pointerdown', onGesture);
      gestureArmed = false;
      if (!pendingAuto) return;
      var t = findTrack(currentId);
      if (t) doPlay(t);
    }
    document.addEventListener('touchstart', onGesture);
    document.addEventListener('click', onGesture);
    document.addEventListener('pointerdown', onGesture);
  }
  function findTrack(id) {
    for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === id) return TRACKS[i];
    return null;
  }
  function doPlay(t) {
    var a = ensureAudio();
    currentId = t.id;
    a.src = t.file;
    a.volume = volume;
    try { a.currentTime = 0; } catch (e) {}
    var p = a.play();
    if (p && typeof p.then === 'function') {
      p.then(function () { pendingAuto = false; notify(); })
       .catch(function () { pendingAuto = true; armGestureFallback(); notify(); });
    } else {
      // 老 WebView 的 play() 无返回值，默认视为成功
      pendingAuto = false;
      notify();
    }
  }
  function stop() {
    pendingAuto = false;
    if (audio) { try { audio.pause(); audio.currentTime = 0; } catch (e) {} }
    currentId = null;
    notify();
  }
  function play(id) {
    pendingAuto = false;
    var t = findTrack(id);
    if (!t) { stop(); return false; }
    if (currentId === id && audio && !audio.paused) return true;
    doPlay(t);
    return true;
  }
  function pickRandom() {
    return TRACKS[Math.floor(Math.random() * TRACKS.length)];
  }
  function playRandom() { return play(pickRandom().id); }
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (audio) audio.volume = volume;
    save();
  }
  function current() { return currentId; }
  function isOn() { return !!currentId && !!audio && !audio.paused; }

  load();
  // 游戏开始不自动播放背景音乐；由用户在设置中主动开启

  window.MJBgm = {
    tracks: TRACKS,
    play: play,
    stop: stop,
    setVolume: setVolume,
    getVolume: function () { return volume; },
    current: current,
    isOn: isOn,
    playRandom: playRandom
  };
})();
