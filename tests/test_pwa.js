// Check PWA installability, update behavior, and the published site.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">';
const appPages = ['index.html', 'dynamic.html', 'qr-scanner.html'];
const pages = [...appPages, 'universal-qr.html', 'offline.html', 'privacy.html'];
const release = read('version.js').match(/self\.APP_VERSION = '(\d+\.\d+\.\d+)'/)[1];
const assetUrl = asset => `${asset}?v=${release}`;

for (const page of pages) {
  const html = read(page);
  assert.ok(html.includes(VIEWPORT), `${page}: viewport must match the PWA standard`);
}
for (const page of appPages) {
  const html = read(page);
  assert.ok(html.includes(`rel="manifest" href="${assetUrl('manifest.webmanifest')}"`), `${page}: manifest link`);
  assert.ok(html.includes('rel="apple-touch-icon"'), `${page}: apple-touch-icon`);
  assert.ok(html.includes(`<script src="${assetUrl('version.js')}"></script><script src="${assetUrl('pwa.js')}"></script>`), `${page}: pwa scripts`);
  assert.ok(html.includes('data-pwa-check') && html.includes('data-pwa-version'), `${page}: version and update controls`);
  assert.doesNotMatch(html, /data-pwa-update|Update now/, `${page}: updates are automatic`);
  assert.ok(html.includes(`href="${assetUrl('styles.css')}"`), `${page}: updated stylesheet`);
}

const create = read('index.html');
assert.doesNotMatch(create, /<select[^>]*id="content-type"|type="submit"/);
assert.match(create, /id="content-type" role="group"/);
assert.match(create, /data-open="types"/);
assert.match(create, /data-open="style"/);
assert.ok(create.includes(assetUrl('link-presets.js')) &&
  create.indexOf(assetUrl('link-presets.js')) < create.indexOf(assetUrl('qr-encoder.js')), 'link presets load before the encoder');
for (const id of ['download', 'share', 'copy-image']) {
  assert.ok(create.includes('id="universal-' + id + '" disabled'), id + ' starts disabled');
}
for (const page of [...appPages, 'privacy.html', 'offline.html']) {
  const html = read(page);
  assert.ok(html.includes(assetUrl('studio.js')), page + ' loads the shared navigation and sheets');
  assert.doesNotMatch(html, /[✳↗↻↓⌗]/);
}

assert.doesNotMatch(read('styles.css'), /\.pwa-update/);
assert.ok(read('dynamic.html').includes(`<script src="${assetUrl('qr-generator.js')}"></script>`));

const manifest = JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.name, 'QR Studio');
assert.equal(manifest.short_name, 'QR Studio');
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
for (const asset of ['styles.css', 'version.js', 'pwa.js', 'qr-generator.js']) {
  assert.ok(precache.includes(asset + '?auto-update'), `${asset} precached for the automatic update release`);
}
for (const page of pages) {
  for (const [, url] of read(page).matchAll(/(?:href|src)="([^"]+\?v=[^"]+)"/g)) {
    assert.equal(url, assetUrl(url.split('?')[0]), `page uses the current release: ${page} / ${url}`);
    assert.ok(precache.includes(url), `precache includes ${page} asset: ${url}`);
  }
}
assert.ok(sw.includes(`importScripts('${assetUrl('version.js')}')`));
assert.match(read('version.js'), /self\.APP_VERSION = '\d+\.\d+\.\d+'/);
assert.ok(!/skipWaiting\(\)/.test(sw.split("addEventListener('message'")[0]), 'no automatic skipWaiting before the message handler');

// Build the same artifact Pages uploads and check the actual published files.
const workflow = read('.github/workflows/pages.yml');
assert.match(workflow, /^\s*run: sh tools\/package-site\.sh _site$/m);
assert.match(workflow, /^\s*path: _site$/m);
const staging = fs.mkdtempSync(path.join(root, '.pwa-package-'));
try {
  const site = path.join(staging, '_site');
  execFileSync('sh', [path.join(root, 'tools/package-site.sh'), '_site'], { cwd: staging, stdio: 'inherit' });
  for (const page of fs.readdirSync(site, { recursive: true }).filter(file => /\.html$/i.test(file))) {
    const html = fs.readFileSync(path.join(site, page), 'utf8');
    const tags = html.matchAll(/<!--[\s\S]*?-->|<([a-z][\w:-]*)(?=[\s/>])((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi);
    for (const [, tag, attributes] of tags) {
      if (!tag) continue;
      assert.notEqual(tag.toLowerCase(), 'style', `${page}: inline style blocks are blocked by CSP`);
      for (const [, name] of attributes.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g)) {
        assert.notEqual(name.toLowerCase(), 'style', `${page}: inline style attributes are blocked by CSP`);
      }
    }
  }
  for (const file of new Set([...files, ...manifest.icons.map(icon => icon.src)])) {
    assert.deepEqual(fs.readFileSync(path.join(site, file)), fs.readFileSync(path.join(root, file)), `${file} is published unchanged`);
  }
  assert.deepEqual(
    fs.readFileSync(path.join(site, 'vendor/unicode/LICENSE')),
    fs.readFileSync(path.join(root, 'rust-demo/vendor/unicode/LICENSE')),
    'the compiled Unicode data notice is published unchanged',
  );
  for (const file of ['vendor/jsqr/jsQR.js', 'vendor/jsqr/LICENSE']) {
    assert.deepEqual(fs.readFileSync(path.join(site, file)), fs.readFileSync(path.join(root, file)), file);
  }
  for (const file of ['.git', 'tests', 'rust-demo/index.html', 'vendor/qrcode-generator']) {
    assert.ok(!fs.existsSync(path.join(site, file)), `${file} stays out of the published site`);
  }
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}

// A page that loads qr-encoder.js must load the shared engine scripts it uses first (a missing one fails only in the browser).
for (const page of ['index.html', 'dynamic.html']) {
  const html = read(page);
  const position = name => html.indexOf(`<script src="${name}"></script>`);
  for (const dependency of ['rust-demo/engine-loader.js', 'rust-demo/payload-request.js', 'rust-demo/dot-plan.js']) {
    assert.ok(position(dependency) >= 0 && position(dependency) < position(assetUrl('qr-encoder.js')), `${page}: ${dependency} before qr-encoder.js`);
  }
}
for (const page of pages) {
  const html = read(page);
  assert.ok(html.includes(`<script src="${assetUrl('i18n.js')}"></script>`), `${page}: shared translations`);
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+\?v=[^"]+)"/g)) {
    assert.ok(precache.includes(url), `${page}: versioned URL is precached: ${url}`);
  }
}

async function checkUpdates() {
  const source = read('pwa.js');
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const fire = (target, event) => target.dispatchEvent(new Event(event));

  async function open(controller, waiting = null, controls = [], readyState = 'complete') {
    const document = new EventTarget(), window = new EventTarget(), serviceWorker = new EventTarget();
    const registration = new EventTarget(), button = new EventTarget(), version = {};
    const tab = { document, serviceWorker, registration, version, time: 0, checks: 0, reloads: 0, localWork: false };
    registration.waiting = waiting;
    registration.update = async () => { tab.checks++; };
    serviceWorker.controller = controller;
    serviceWorker.register = async (_, options) => {
      assert.equal(options.scope, './');
      assert.equal(options.updateViaCache, 'none');
      return registration;
    };
    document.readyState = readyState;
    document.getElementById = () => ({ querySelector: selector => selector === '[data-pwa-check]' ? button : version });
    document.querySelector = selector => {
      if (selector === '[data-language]') return controls.find(control => control.languageChoice);
      if (selector.includes('[aria-pressed="true"]')) return tab.pressed && selector.includes(tab.pressed);
      return tab.localWork;
    };
    document.querySelectorAll = selector => selector === 'input, select, textarea' ? controls : [];
    vm.runInNewContext(source, {
      QrI18n: require('../i18n.js'), self: { APP_VERSION: release }, document, window, navigator: { serviceWorker },
      performance: { now: () => tab.time }, location: { reload: () => { tab.reloads++; } },
      MutationObserver: class { constructor(callback) { tab.stateChanged = callback; } },
    });
    tab.activate = worker => {
      registration.waiting = null;
      serviceWorker.controller = worker;
      fire(serviceWorker, 'controllerchange');
    };
    tab.check = () => fire(button, 'click');
    tab.load = () => { document.readyState = 'complete'; fire(window, 'load'); };
    await flush();
    return tab;
  }

  const old = {}, next = new EventTarget();
  let requests = 0;
  next.postMessage = message => { assert.equal(message.type, 'SKIP_WAITING'); requests++; };

  const firstVisit = await open(null);
  firstVisit.activate(old);
  assert.equal(firstVisit.reloads, 0, 'first install claims the page without reloading');
  assert.equal(firstVisit.checks, 1, 'check on load');
  fire(firstVisit.document, 'visibilitychange');
  assert.equal(firstVisit.checks, 1, 'automatic checks are throttled');
  firstVisit.time = 60_000;
  firstVisit.document.hidden = true;
  fire(firstVisit.document, 'visibilitychange');
  assert.equal(firstVisit.checks, 1, 'no automatic check on hiding');
  firstVisit.document.hidden = false;
  fire(firstVisit.document, 'visibilitychange');
  assert.equal(firstVisit.checks, 2, 'check after returning to the tab');
  await flush();
  firstVisit.check();
  assert.equal(firstVisit.checks, 3, 'manual check works during the automatic cooldown');

  const choice = { type: 'select-one', options: [{ value: 'auto' }, { value: '1' }], value: '1' };
  const dirty = await open(old, next, [choice]);
  assert.equal(requests, 0, 'changed choice delays activation');
  assert.match(dirty.version.textContent, /when current work is cleared/);
  choice.value = 'auto';
  fire(dirty.document, 'change');
  fire(dirty.document, 'click');
  assert.equal(requests, 1, 'reverting the choice requests activation once');

  const field = { type: 'text', defaultValue: '', value: 'typed', validity: { badInput: false } };
  const other = await open(old, null, [field]);
  for (const tab of [dirty, other]) tab.activate(next);
  assert.equal(dirty.reloads, 1);
  assert.equal(other.reloads, 0, 'activation from another tab keeps dirty work even if this tab never saw a waiting worker');
  field.value = '';
  other.localWork = true;
  fire(other.document, 'input');
  assert.equal(other.reloads, 0, 'page output still blocks a reload after the form is clean');
  other.localWork = false;
  other.stateChanged();
  other.activate(next);
  assert.equal(other.reloads, 1, 'clearing the last work reloads once');

  const clean = await open(old);
  clean.registration.installing = next;
  fire(clean.registration, 'updatefound');
  clean.registration.waiting = next;
  fire(next, 'statechange');
  assert.equal(requests, 2, 'a clean page requests activation when an install finishes');
  clean.localWork = true;
  clean.activate(next);
  assert.equal(clean.reloads, 0, 'work entered during activation also blocks the reload');

  for (const selector of ['#content-type', '#use-logo']) {
    const styled = await open(old);
    styled.pressed = selector;
    styled.activate(next);
    assert.equal(styled.reloads, 0, selector + ' protects a changed choice before content is entered');
    styled.pressed = null;
    fire(styled.document, 'click');
    assert.equal(styled.reloads, 1, selector + ' restored to default allows one reload');
  }

  const languageChoice = { ...choice, value: 'ms', languageChoice: true };
  const booting = await open(old, next, [languageChoice], 'interactive');
  assert.equal(requests, 2, 'wait for the page to finish loading before replacing its controller');
  booting.load();
  assert.equal(requests, 3, 'a changed language choice does not block the waiting update');
}

checkUpdates().then(() => console.log('PWA checks passed'), error => { console.error(error); process.exitCode = 1; });
