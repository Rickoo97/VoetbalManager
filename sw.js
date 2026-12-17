// Service Worker: maakt de game offline speelbaar en installeerbaar (PWA)
const CACHE_NAME = 'ovm-cache-v3.28.0';

const ASSETS = [
  '.',
  'index.html',
  'style.css',
  'manifest.json',
  'js/main.js',
  'js/config.js',
  'js/engine.js',
  'js/store.js',
  'js/ui.js',
  'js/utils.js',
  'js/views.js',
  'js/career.js',
  'js/sponsorship.js',
  'js/icons.js',
  'js/cards.js',
  'js/matchview.js',
  'js/europe.js',
  'js/clubhistory.js',
  'js/tutorial.js',
  'js/staff.js',
  'js/market.js',
  'js/scouting.js',
  'js/buildings.js',
  'js/condition.js',
  'js/pricing.js',
  'js/youth.js',
  'js/youthview.js',
  'fonts/inter-latin-wght-normal.woff2',
  'fonts/barlow-condensed-latin-500-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-700-normal.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first voor same-origin: altijd de nieuwste versie als er internet is,
// cache als fallback zodat de game offline blijft werken.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('index.html')))
  );
});
