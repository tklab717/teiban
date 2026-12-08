// 定番帳 Service Worker
// レシピデータやアプリのファイルを変えたら CACHE_VERSION を 1 上げる。
const CACHE_VERSION = 13;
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
  './js/nutrition.js',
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

// Google Fonts（CSS とフォント本体）。一度読んだものはオフラインでも使えるよう保存する
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

// 保存してよい応答か（エラー応答を保存すると、オフライン時にエラー画面が出続ける）
function cacheable(res, url) {
  if (res.ok) return true;
  // crossorigin なしで読まれたフォントは中身の見えない応答（opaque）になるので、フォントだけ許可する
  return res.type === 'opaque' && FONT_HOSTS.includes(url.hostname);
}

function put(request, res) {
  const copy = res.clone();
  return caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === location.origin;
  if (!sameOrigin && !FONT_HOSTS.includes(url.hostname)) return;

  // 画面の読み込み（ホーム画面から起動など）: ?付きの URL で開いても index.html を返す。
  // キャッシュ優先なのでオフラインや電波の弱い台所でもすぐ開く（更新は app.js の reg.update() で確認）
  if (request.mode === 'navigate' && sameOrigin && /\/(index\.html)?$/.test(url.pathname)) {
    event.respondWith(
      caches.match('./index.html').then((hit) => hit || fetch(request))
    );
    return;
  }

  // レシピデータ: ネットワーク優先（失敗したらキャッシュ）
  if (sameOrigin && url.pathname.endsWith('/data/recipes.json')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) put(request, res);
          return res.ok ? res : caches.match(request, { ignoreSearch: true }).then((hit) => hit || res);
        })
        .catch(() => caches.match(request, { ignoreSearch: true }).then((hit) => hit || Response.error()))
    );
    return;
  }

  // それ以外: キャッシュ優先（なければ取得して保存）
  event.respondWith(
    caches.match(request, { ignoreSearch: sameOrigin }).then(
      (hit) =>
        hit ||
        fetch(request).then((res) => {
          if (cacheable(res, url)) event.waitUntil(put(request, res));
          return res;
        })
    )
  );
});
