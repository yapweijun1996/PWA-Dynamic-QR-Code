// Project-scoped service worker. Precached files are served cache-first; navigations try the
// network first. A new version waits until the page asks it to take over (Update button).
importScripts('version.js');

const CACHE_PREFIX = 'dynamic-qr-';
const CACHE = CACHE_PREFIX + self.APP_VERSION;
const OFFLINE_URL = 'offline.html';
const PRECACHE = [
  './', 'index.html', 'universal-qr.html', 'qr-scanner.html', 'offline.html',
  'styles.css', 'version.js', 'pwa.js', 'qr-generator.js', 'universal-qr.js', 'qr-camera.js',
  'qr-scanner.js', 'qr-encoder.js', 'rust-demo/engine-loader.js', 'rust-demo/payload-request.js', 'rust-demo/dot-plan.js', 'rust-demo/worker.js', 'rust-demo/qr_engine.wasm',
  'manifest.webmanifest', 'assets/sample-logo.svg', 'assets/icons/icon-192.png',
  'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  // cache: 'reload' bypasses the HTTP cache so a new version never precaches stale files.
  event.waitUntil(caches.open(CACHE).then(cache =>
    Promise.all(PRECACHE.map(url => cache.add(new Request(url, { cache: 'reload' }))))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () =>
      (await caches.match(request, { ignoreSearch: true })) || (await caches.match(OFFLINE_URL))));
    return;
  }
  event.respondWith(caches.match(request).then(hit => hit || fetch(request)));
});
