// Check PWA installability files: manifest, icons, precache list, viewport lock, deploy copy list.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">';
const appPages = ['index.html', 'dynamic.html', 'qr-scanner.html'];
const pages = [...appPages, 'universal-qr.html', 'offline.html', 'privacy.html'];

for (const page of pages) {
  const html = read(page);
  assert.ok(html.includes(VIEWPORT), `${page}: viewport must match the PWA standard`);
}
for (const page of appPages) {
  const html = read(page);
  assert.ok(html.includes('rel="manifest" href="manifest.webmanifest?static-home"'), `${page}: manifest link`);
  assert.ok(html.includes('rel="apple-touch-icon"'), `${page}: apple-touch-icon`);
  assert.ok(html.includes('<script src="version.js?static-home"></script><script src="pwa.js"></script>'), `${page}: pwa scripts`);
  assert.ok(html.includes('data-pwa-check') && html.includes('data-pwa-version'), `${page}: version and update controls`);
}

const manifest = JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.display, 'standalone');
assert.ok(manifest.start_url.startsWith('./') && manifest.scope === './', 'start_url/scope stay inside the project path');
assert.deepEqual(manifest.shortcuts.map(shortcut => shortcut.url), appPages);
const sizes = manifest.icons.map(icon => `${icon.sizes}:${icon.purpose}`);
for (const need of ['192x192:any', '512x512:any', '512x512:maskable']) assert.ok(sizes.includes(need), `icon ${need}`);
for (const icon of manifest.icons) {
  const png = fs.readFileSync(path.join(root, icon.src));
  assert.equal(png.subarray(1, 4).toString(), 'PNG', `${icon.src} is a PNG`);
  const [w, h] = icon.sizes.split('x').map(Number);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w, h], `${icon.src} dimensions`);
}

const sw = read('sw.js');
const list = sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
const precache = [...list.matchAll(/'([^']+)'/g)].map(m => m[1]);
const files = new Set(precache.filter(p => p !== './').map(url => url.split('?')[0]));
for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `precache file exists: ${file}`);
for (const page of pages) assert.ok(precache.includes(page), `${page} precached`);
for (const asset of ['styles.css', 'version.js', 'manifest.webmanifest']) {
  assert.ok(precache.includes(asset + '?static-home'), `${asset} precached for the 1.3.2 upgrade`);
}
assert.ok(precache.includes('assets/icons/apple-touch-icon.png'));
assert.match(sw, /importScripts\('version\.js\?static-home'\)/);
assert.match(read('version.js'), /self\.APP_VERSION = '\d+\.\d+\.\d+'/);
assert.ok(!/skipWaiting\(\)/.test(sw.split("addEventListener('message'")[0]), 'no automatic skipWaiting before the message handler');

// Every precached file must be copied into the Pages artifact.
const workflow = read('.github/workflows/pages.yml');
for (const file of files) {
  const top = file.split('/')[0];
  const copied = workflow.includes(` ${file} `) || workflow.includes(` ${top} `) || workflow.includes(`cp -R assets vendor`) && ['assets', 'vendor'].includes(top);
  assert.ok(copied, `${file} is copied by pages.yml`);
}

// A page that loads qr-encoder.js must load the shared engine scripts it uses first (a missing one fails only in the browser).
for (const page of ['index.html', 'dynamic.html']) {
  const html = read(page);
  const position = name => html.indexOf(`<script src="${name}"></script>`);
  for (const dependency of ['rust-demo/engine-loader.js', 'rust-demo/payload-request.js', 'rust-demo/dot-plan.js']) {
    assert.ok(position(dependency) >= 0 && position(dependency) < position('qr-encoder.js'), `${page}: ${dependency} before qr-encoder.js`);
  }
}
console.log('PWA checks passed');
