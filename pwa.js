// PWA shell: service worker updates, version display, zoom lock.
(function () {
  // iOS Safari can ignore the viewport meta for pinch zoom; block only the gesture, not scrolling.
  document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });

  const box = document.getElementById('pwa-status');
  const text = box && box.querySelector('[data-pwa-version]');
  const check = box && box.querySelector('[data-pwa-check]');
  const languageChoice = document.querySelector('[data-language]');
  const version = self.APP_VERSION || '?';
  const say = key => QrI18n.set(text, key, { version });
  say('pwaVersion');
  if (!('serviceWorker' in navigator)) { if (check) check.hidden = true; say('pwaUnavailable'); return; }

  const workers = navigator.serviceWorker;
  let controller = workers.controller;
  let registration, requested, controllerChanged = false, reloading = false, leaving = false;

  function hasUnsavedInput() {
    // Stop is enabled while opening or using the camera. Dynamic codes refresh on their own.
    if (document.querySelector('#universal-canvas:not([hidden]), #scan-result:not([hidden]), #stop:enabled, #qr-logo[data-custom-logo]')) return true;
    // The type and sample image choices use pressed buttons.
    if (document.querySelector('#use-logo[aria-pressed="true"], #content-type [aria-pressed="true"]:not([data-type="url"])')) return true;
    return Array.from(document.querySelectorAll('input, select, textarea')).some(control => {
      if (control === languageChoice) return false;
      if (control.type === 'checkbox' || control.type === 'radio') return control.checked !== control.defaultChecked;
      if (control.type === 'file') return control.files.length > 0;
      if (control.type === 'select-one') {
        const initial = Array.from(control.options).reverse().find(option => option.defaultSelected) || control.options[0];
        return control.value !== (initial?.value ?? '');
      }
      return control.validity.badInput || control.value !== control.defaultValue;
    });
  }

  function applyUpdate() {
    const next = workers.controller;
    if (next && next !== controller) {
      // A first install claims an uncontrolled page. Only replacement controllers need a reload.
      if (controller) controllerChanged = true;
      controller = next;
    }
    const waiting = registration?.waiting;
    if (leaving || reloading || (!controllerChanged && !(controller && waiting))) return reloading;
    // Let the page finish restoring its controls before replacing or reloading it.
    if (document.readyState !== 'complete') return true;
    if (hasUnsavedInput()) {
      say('pwaPending');
    } else if (controllerChanged) {
      reloading = true;
      location.reload();
    } else if (waiting !== requested) {
      requested = waiting;
      say('pwaUpdating');
      waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    return true;
  }

  workers.addEventListener('controllerchange', applyUpdate);
  window.addEventListener('pagehide', () => { leaving = true; }, true);
  window.addEventListener('pageshow', () => { leaving = false; applyUpdate(); });
  for (const type of ['input', 'change', 'click']) document.addEventListener(type, applyUpdate);
  const observer = new MutationObserver(applyUpdate);
  for (const element of document.querySelectorAll('#universal-canvas, #scan-result, #stop, #qr-logo')) {
    observer.observe(element, { attributeFilter: ['hidden', 'disabled', 'data-custom-logo'] });
  }

  workers.register('sw.js', { scope: './', updateViaCache: 'none' }).then(registered => {
    registration = registered;
    const watchInstalling = () => registration.installing?.addEventListener('statechange', applyUpdate);
    registration.addEventListener('updatefound', watchInstalling);
    watchInstalling();

    let lastCheck = -Infinity, checking = false;
    async function checkForUpdates(manual = false) {
      const pending = applyUpdate();
      const now = performance.now();
      if (leaving || checking || reloading || (!manual && (pending || now - lastCheck < 60_000))) return;
      lastCheck = now;
      checking = true;
      if (manual && !pending) say('pwaChecking');
      try {
        await registration.update();
        if (!applyUpdate() && manual) say('pwaCurrent');
      } catch (_) {
        if (!applyUpdate() && manual) say('pwaCheckFailed');
      } finally {
        checking = false;
      }
    }
    if (check) check.addEventListener('click', () => checkForUpdates(true));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdates(); });
    if (document.readyState === 'complete') checkForUpdates();
    else window.addEventListener('load', () => checkForUpdates(), { once: true });
  }, () => say('pwaStartFailed'));
})();
