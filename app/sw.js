// 定番帳 Service Worker
// レシピデータやアプリのファイルを変えたら CACHE_VERSION を 1 上げる。
const CACHE_VERSION = 9;
const CACHE_NAME = `teiban-v${CACHE_VERSION}`;

// 実装でファイルを増やしたらここにも追加する
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/app.css',
  './js/app.js',
  './js/util.js',
  './js/data.js',
  './js/search.js',
  './js/scale.js',
  './js/cook-logic.js',
  './js/wakelock.js',
  './js/state.js',
  './js/views/list.js',
  './js/views/detail.js',
  './js/views/cook.js',
  './data/recipes.json',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon-64.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('teiban-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // レシピデータ: ネットワーク優先（失敗したらキャッシュ）
  if (url.pathname.endsWith('/data/recipes.json')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // それ以外: キャッシュ優先（なければ取得してキャッシュ）
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((res) => {
          if (res.ok && (url.origin === location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com'))) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
    )
  );
});
