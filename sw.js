// Keep pages and assets on the active release until a waiting worker takes over.
// Use fresh URLs for changed assets when an older worker serves a network navigation.
importScripts('version.js?v=2.1.1');

const CACHE_PREFIX = 'dynamic-qr-';
const CACHE = CACHE_PREFIX + self.APP_VERSION;
const OFFLINE_URL = 'offline.html';
const PRECACHE = [
  './', 'index.html', 'dynamic.html', 'universal-qr.html', 'qr-scanner.html', 'offline.html', 'privacy.html',
  'styles.css', 'styles.css?static-home', 'version.js', 'version.js?static-home',
  'styles.css?auto-update', 'version.js?auto-update', 'pwa.js?auto-update', 'qr-generator.js?auto-update',
  'styles.css?v=1.6.0', 'version.js?v=1.6.0', 'pwa.js?v=1.6.0', 'i18n.js?v=1.6.0',
  'qr-generator.js?v=1.6.0', 'universal-qr.js?v=1.6.0', 'qr-scanner.js?v=1.6.0', 'manifest.webmanifest?v=1.6.0',
  'styles.css?v=1.6.1', 'version.js?v=1.6.1', 'pwa.js?v=1.6.1', 'i18n.js?v=1.6.1', 'manifest.webmanifest?v=1.6.1',
  'qr-encoder.js?v=1.6.1', 'qr-generator.js?v=1.6.1', 'universal-qr.js?v=1.6.1', 'qr-scanner.js?v=1.6.1',
  'styles.css?v=1.7.0', 'version.js?v=1.7.0', 'pwa.js?v=1.7.0', 'i18n.js?v=1.7.0', 'manifest.webmanifest?v=1.7.0',
  'qr-encoder.js?v=1.7.0', 'qr-generator.js?v=1.7.0', 'universal-qr.js?v=1.7.0', 'qr-scanner.js?v=1.7.0',
  'styles.css?v=2.0.0', 'version.js?v=2.0.0', 'pwa.js?v=2.0.0', 'i18n.js?v=2.0.0', 'manifest.webmanifest?v=2.0.0',
  'qr-encoder.js?v=2.0.0', 'qr-generator.js?v=2.0.0', 'universal-qr.js?v=2.0.0', 'qr-scanner.js?v=2.0.0',
  'studio.js', 'studio.js?v=2.0.0', 'link-presets.js', 'link-presets.js?v=2.0.0',
  'styles.css?v=2.0.1', 'version.js?v=2.0.1', 'pwa.js?v=2.0.1', 'i18n.js?v=2.0.1', 'manifest.webmanifest?v=2.0.1',
  'qr-encoder.js?v=2.0.1', 'qr-generator.js?v=2.0.1', 'universal-qr.js?v=2.0.1', 'qr-scanner.js?v=2.0.1',
  'studio.js?v=2.0.1', 'link-presets.js?v=2.0.1',
  'styles.css?v=2.1.0', 'version.js?v=2.1.0', 'pwa.js?v=2.1.0', 'i18n.js?v=2.1.0', 'manifest.webmanifest?v=2.1.0',
  'qr-encoder.js?v=2.1.0', 'qr-generator.js?v=2.1.0', 'universal-qr.js?v=2.1.0', 'qr-scanner.js?v=2.1.0',
  'studio.js?v=2.1.0', 'link-presets.js?v=2.1.0',
  'qr-art.js?v=2.1.0', 'art-check.js?v=2.1.0', 'vendor/jsqr/jsQR.js',
  'styles.css?v=2.1.1', 'version.js?v=2.1.1', 'pwa.js?v=2.1.1', 'i18n.js?v=2.1.1', 'manifest.webmanifest?v=2.1.1',
  'qr-encoder.js?v=2.1.1', 'qr-generator.js?v=2.1.1', 'universal-qr.js?v=2.1.1', 'qr-scanner.js?v=2.1.1',
  'studio.js?v=2.1.1', 'link-presets.js?v=2.1.1',
  'qr-art.js?v=2.1.1', 'art-check.js?v=2.1.1',
  'pwa.js', 'qr-generator.js', 'universal-qr.js', 'qr-camera.js',
  'qr-scanner.js', 'qr-encoder.js', 'rust-demo/engine-loader.js', 'rust-demo/payload-request.js', 'rust-demo/dot-plan.js', 'rust-demo/worker.js', 'rust-demo/qr_engine.wasm',
  'manifest.webmanifest', 'manifest.webmanifest?static-home', 'assets/sample-logo.svg', 'assets/icons/icon-192.png',
  'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  // cache: 'reload' bypasses the HTTP cache so a new version never precaches stale files.
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const navigate = request.mode === 'navigate';
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: navigate });
    if (hit) return hit;
    if (!navigate) return fetch(request);
    return fetch(request).catch(() => {
      const offline = new URL(OFFLINE_URL, self.registration.scope);
      if (url.pathname === offline.pathname) return Response.error();
      const lang = url.searchParams.get('lang');
      if (['en', 'zh', 'ms'].includes(lang)) offline.searchParams.set('lang', lang);
      return Response.redirect(offline);
    });
  })());
});
