var CACHE = 'dalian-mahjong-sound-v12';
var ASSETS = ['./', './index.html', './logic.js', './sound.js', './bgm.js', './app.js', './stats.js', './manifest.json', './icon.svg',
  './bgm/bgm-hazy-moon.mp3','./bgm/bgm-fairy-concert.mp3','./bgm/bgm-full-energy.mp3','./bgm/bgm-summer-adventure.mp3',
  './audio/tiles/wan-1.mp3','./audio/tiles/wan-2.mp3','./audio/tiles/wan-3.mp3','./audio/tiles/wan-4.mp3','./audio/tiles/wan-5.mp3','./audio/tiles/wan-6.mp3','./audio/tiles/wan-7.mp3','./audio/tiles/wan-8.mp3','./audio/tiles/wan-9.mp3',
  './audio/tiles/tiao-1.mp3','./audio/tiles/tiao-2.mp3','./audio/tiles/tiao-3.mp3','./audio/tiles/tiao-4.mp3','./audio/tiles/tiao-5.mp3','./audio/tiles/tiao-6.mp3','./audio/tiles/tiao-7.mp3','./audio/tiles/tiao-8.mp3','./audio/tiles/tiao-9.mp3',
  './audio/tiles/bing-1.mp3','./audio/tiles/bing-2.mp3','./audio/tiles/bing-3.mp3','./audio/tiles/bing-4.mp3','./audio/tiles/bing-5.mp3','./audio/tiles/bing-6.mp3','./audio/tiles/bing-7.mp3','./audio/tiles/bing-8.mp3','./audio/tiles/bing-9.mp3',
  './audio/tiles/feng-dong.mp3','./audio/tiles/feng-nan.mp3','./audio/tiles/feng-xi.mp3','./audio/tiles/feng-bei.mp3','./audio/tiles/zhong.mp3','./audio/tiles/fa.mp3','./audio/tiles/bai.mp3',
  './audio/events/chow.mp3','./audio/events/pong.mp3','./audio/events/kong.mp3','./audio/events/ready.mp3','./audio/events/ready-standard.mp3','./audio/events/win.mp3','./audio/events/victory.mp3'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(function (cached) {
      if (cached) return cached;
      return fetch(e.request).then(function (resp) {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          var copy = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return resp;
      }).catch(function () { return caches.match('./index.html'); });
    })
  );
});
