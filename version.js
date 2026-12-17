// Single source of truth for the app version; loaded by pages and by sw.js (importScripts).
// Bump this on every release so the service worker gets a new cache and offers an update.
self.APP_VERSION = '1.3.0';
