// PWA shell: service worker registration, version display, manual update check, zoom lock.
(function () {
  // iOS Safari can ignore the viewport meta for pinch zoom; block only the gesture, not scrolling.
  document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });

  const box = document.getElementById('pwa-status');
  const text = box && box.querySelector('[data-pwa-version]');
  const check = box && box.querySelector('[data-pwa-check]');
  const update = box && box.querySelector('[data-pwa-update]');
  const version = self.APP_VERSION || '?';
  const say = message => { if (text) text.textContent = message; };
  say('Version ' + version);
  if (!('serviceWorker' in navigator)) { if (check) check.hidden = true; say('Version ' + version + ' · offline mode unavailable'); return; }

  let waiting = null, reloading = false;
  const offer = worker => {
    waiting = worker;
    say('Version ' + version + ' · update ready');
    if (update) update.hidden = false;
  };
  const watch = registration => {
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
      });
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !waiting) return; // first install also fires this; only reload after an Update click
    reloading = true;
    location.reload();
  });
  if (update) update.addEventListener('click', () => { if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' }); });

  navigator.serviceWorker.register('sw.js', { scope: './' }).then(registration => {
    watch(registration);
    if (check) check.addEventListener('click', () => {
      say('Checking for updates…');
      registration.update().then(() => {
        if (!waiting) say('Version ' + version + ' · up to date');
      }, () => say('Version ' + version + ' · could not check (offline?)'));
    });
  }, () => say('Version ' + version + ' · offline mode failed to start'));
})();
