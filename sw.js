// Service Worker: start het spel direct vanaf de telefoon, ook met slecht of geen internet.
// - Alle bestanden van één versie staan samen in de cache, dus nooit een mix van oud en nieuw.
// - Een nieuwe versie wordt op de achtergrond klaargezet; js/app.js wisselt bij de volgende start.
// - Nieuw bestand in het spel? Zet het ook in ASSETS.
const VERSION = '3.30.0';
const CACHE_NAME = `ovm-cache-v${VERSION}`;

const ASSETS = [
  './',
  'index.html',
  'style.css',
  'manifest.json',
  'js/main.js',
  'js/app.js',
  'js/clubcolors.js',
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

// Tijdens het ontwikkelen op je eigen computer altijd de bestanden van schijf gebruiken
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);

// Alles ophalen; lukt één bestand niet, dan gaat er niets door (nooit een halve versie)
async function download() {
  return Promise.all(ASSETS.map(async (url) => {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    // Meteen helemaal inlezen: anders houden de eerste bestanden alle verbindingen bezet en wacht de rest eeuwig
    const body = await res.arrayBuffer();
    const headers = new Headers(res.headers);
    ['content-encoding', 'content-length'].forEach((h) => headers.delete(h)); // gelden niet meer na het uitpakken
    return [url, new Response(body, { headers })];
  }));
}

async function same(a, b) {
  if (!a || !b) return false;
  const [x, y] = (await Promise.all([a.clone().arrayBuffer(), b.clone().arrayBuffer()])).map((buf) => new Uint8Array(buf));
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// Vangnet: staan er andere bestanden online terwijl VERSION niet verhoogd is? Dan die alsnog klaarzetten.
async function refresh() {
  await self.registration.update().catch(() => {});
  if (DEV || self.registration.installing || self.registration.waiting) return false;
  const cache = await caches.open(CACHE_NAME);
  const fresh = await download();
  const equal = await Promise.all(fresh.map(async ([url, res]) => same(res, await cache.match(url))));
  if (equal.every(Boolean)) return false;
  await Promise.all(fresh.map(([url, res]) => cache.put(url, res)));
  return true;
}

self.addEventListener('install', (e) => {
  e.waitUntil(download().then(async (files) => {
    const cache = await caches.open(CACHE_NAME);
    return Promise.all(files.map(([url, res]) => cache.put(url, res)));
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ovm-cache-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  const reply = (v) => e.ports[0] && e.ports[0].postMessage(v);
  if (e.data === 'versie') reply(VERSION);
  else if (e.data === 'activeer') self.skipWaiting();
  else if (e.data === 'controleer') e.waitUntil(refresh().then(reply, () => reply(null)));
});

async function fromNetwork(request, cache, key) {
  try {
    const res = await fetch(request);
    if (res.ok && res.type === 'basic' && !res.redirected) cache.put(key, res.clone());
    return res;
  } catch (err) {
    return (await cache.match(key, { ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = e.request.mode === 'navigate' && /(\/|\/index\.html)$/.test(url.pathname);
  const key = page ? './' : e.request;
  e.respondWith(caches.open(CACHE_NAME).then(async (cache) =>
    (!DEV && await cache.match(key, { ignoreSearch: true })) || fromNetwork(e.request, cache, key)));
});
