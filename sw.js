// オフラインでも開けるようにする。画面の部品は先に保存、データと画像は使ったものから保存して更新する。
var CACHE = 'rekipos-v3';
var CORE = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/store.js', 'js/data.js', 'js/counts.js', 'js/render.js', 'js/app.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-180.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 新しい版を優先し、つながらないときは保存したものを使う
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (m) { return m || caches.match('index.html'); });
  }));
});
