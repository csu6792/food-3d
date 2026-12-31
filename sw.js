// 版本號：每次部署新版前，改這個字串就會觸發「有新版本」更新
const VERSION = '1.771';
const CACHE_NAME = 'burgertown-v' + VERSION;

const ASSETS_TO_CACHE = [
  './',
  'index.html',
  'manifest.json',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png'
];
// 跨網域的必要函式庫（離線也要能玩）
const CDN_ASSETS = [
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
];

// 1. 安裝：預先快取（cache:'reload' 繞過 HTTP 快取，確保抓到最新檔）
//    不呼叫 skipWaiting：頁面會判斷時機（主選單自動更新、遊戲中詢問）後再通知接管
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => Promise.allSettled([
      ...ASSETS_TO_CACHE.map(f => cache.add(new Request(f, { cache: 'reload' })).catch(e => console.log('cache fail:', f, e))),
      ...CDN_ASSETS.map(u => cache.add(new Request(u, { mode: 'cors', cache: 'reload' })).catch(e => console.log('cache fail:', u, e)))
    ]))
  );
});

// 2. 啟用：刪除舊版快取並接管頁面
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 3. 攔截請求：快取優先（版本由 CACHE_NAME 控管）
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isCdn = CDN_ASSETS.includes(url.href);
  if (url.origin !== self.location.origin && !isCdn) return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(event.request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, copy));
        }
        return res;
      }).catch(() => event.request.mode === 'navigate' ? caches.match('index.html') : Response.error());
    })
  );
});

// 4. 頁面訊息：SKIP_WAITING 讓新版接管；GET_VERSION 回報版本號
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  else if (event.data === 'GET_VERSION' && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});
