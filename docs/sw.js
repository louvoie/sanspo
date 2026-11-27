// Service worker : met l'app en cache pour qu'elle fonctionne entièrement hors ligne.
// Il ne touche jamais aux données (IndexedDB) : une mise à jour ne peut pas les effacer.

importScripts('./version.js');

const CACHE = `sanspo-${self.APP_VERSION}`;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './version.js',
  './theme-boot.js',
  './css/app.css',
  './js/theme.js',
  './js/charts.js',
  './js/app.js',
  './js/backup.js',
  './js/db.js',
  './js/exporter.js',
  './js/migrations.js',
  './js/model.js',
  './js/nav.js',
  './js/store.js',
  './js/time.js',
  './js/ui.js',
  './js/views/cardio.js',
  './js/views/common.js',
  './js/views/muscu.js',
  './js/views/plus.js',
  './js/views/sante.js',
  './js/views/sports.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

// En développement sur le PC (localhost), on lit d'abord le réseau pour voir les modifications tout de suite.
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sanspo-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const cacheKey = req.mode === 'navigate' ? './index.html' : req;

  if (DEV) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() => caches.match(cacheKey, { ignoreSearch: true })),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(cacheKey, { ignoreSearch: true }).then((hit) => hit || fetch(req)),
    ),
  );
});
