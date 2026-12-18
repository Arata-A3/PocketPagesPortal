// PPP のサービスワーカー
// - PPP 自身のファイル（ページ・CSS・JS・apps.json）はネットワーク優先。通信できないときだけ保存分を使う。
// - 各アプリのアイコン画像は、保存分をすぐ出しつつ裏で取り直す。
const CACHE = 'ppp-v5';
const ICON_CACHE = 'ppp-icons'; // js/app.js と同じ名前。各アプリのアイコンを入れる
const CORE = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/version-history.js', 'apps.json', 'version.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ppp-') && k !== CACHE && k !== ICON_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith(SCOPE_PATH)) {
    // navigate のリクエストは init 付きで作り直せないので、URL から作る
    const fresh = req.mode === 'navigate'
      ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      : new Request(req, { cache: 'no-cache' });
    e.respondWith(
      fetch(fresh)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
    );
    return;
  }

  if (req.destination === 'image') {
    // ほかのアプリのアイコン
    e.respondWith(
      caches.open(ICON_CACHE).then(async (c) => {
        const cached = await c.match(req);
        const network = fetch(req)
          .then((res) => { if (res.ok) c.put(req, res.clone()); return res; })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
