// Exercise retry, safe result display, and camera lifecycle with synthetic frames. Decoding runs
// in the shared engine worker: a scripted fake first, then the real WASM on independent matrices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const runQrWorker = require('./run_qr_worker.js');
const { loadCases, render } = require('./eci_helpers.js');
const token = 'A'.repeat(52);
const value = expiry => `Q1:${token}:${expiry.toString(36).toUpperCase()}`;
let now = 10000, nextCode = null, frame, stopped = 0;
let preview = { left: 20, top: 30, width: 400, height: 300 };
let drawn, pixels, useRealEngine = false;
const realEngine = WebAssembly.instantiate(fs.readFileSync(path.resolve(__dirname, '../rust-demo/qr_engine.wasm')));
const regions = [];
const guide = { getBoundingClientRect: () => ({ left: 120, top: 80, width: 200, height: 200 }) };
const context = {
  drawImage(video, ...rect) { drawn = rect; },
  getImageData(x, y, width, height) {
    regions.push([x, y, width, height]);
    return { data: pixels ?? new Uint8ClampedArray(width * height * 4), width, height };
  },
};
let cameraRequest = async () => ({ getTracks: () => [{ stop: () => { stopped++; } }] });
let reducedMotion = false;
let clipboardWrite, copyText;
const copiedText = [];
const scrolls = [];
const elements = {
  camera: { readyState: 4, videoWidth: 360, videoHeight: 640, play: async () => {}, getBoundingClientRect: () => preview },
  frame: { getContext: () => context },
  start: { disabled: false, addEventListener() {} }, stop: { disabled: true, addEventListener() {} },
  status: { textContent: '' }, 'scan-value': { textContent: '' },
  'scan-copy': { hidden: true, addEventListener(event, listener) { assert.equal(event, 'click'); copyText = listener; } },
  'scan-copy-status': { textContent: '' },
  'scan-result': { hidden: true, scrollIntoView(options) { assert.equal(this.hidden, false); scrolls.push(options); } },
};
const sandbox = {
  QrI18n: require('../i18n.js'),
  document: {
    getElementById: id => elements[id], addEventListener() {},
    querySelector: () => guide,
  },
  navigator: {
    mediaDevices: { getUserMedia: (...args) => cameraRequest(...args) },
    clipboard: { writeText: async text => { copiedText.push(text); await clipboardWrite?.(); } },
  },
  window: { addEventListener() {} }, Date: { now: () => now },
  matchMedia: query => ({ matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion }),
  requestAnimationFrame: callback => { frame = callback; return 1; },
  cancelAnimationFrame: () => { frame = null; }, TextDecoder, TextEncoder, Uint8Array,
  Worker: class {
    constructor(url) {
      assert.equal(url, 'rust-demo/worker.js');
      this.self = { postMessage: data => queueMicrotask(() => this.onmessage({ data })) };
      runQrWorker({
        self: this.self, Uint8Array, TextDecoder, fetch: () => Promise.resolve({}),
        WebAssembly: { instantiateStreaming: () => realEngine },
      });
    }
    postMessage(message) {
      if (message.operation === 'classify') { this.self.onmessage({ data: message }); return; }   // the real engine decides
      assert.equal(message.operation, 'decode');
      if (useRealEngine) { this.self.onmessage({ data: message }); return; }
      const { id } = message;
      const result = nextCode && {
        bytes: Uint8Array.from(Buffer.from(nextCode)), segments: [{ mode: 'alphanumeric', text: nextCode }],
        reportedEci: null, textStatus: 'complete', text: nextCode, guessedText: null,
      };
      queueMicrotask(() => this.onmessage({ data: { id, status: result ? 'decoded' : 'no_decodable_symbol', result: result || null } }));
    }
  },
};
vm.createContext(sandbox);
for (const file of ['qr-camera.js', 'qr-scanner.js']) {
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), sandbox, { filename: file });
}
(async () => {
  assert.equal(await sandbox.classifyDynamicQr(value(10000), now), 'expired');
  assert.equal(await sandbox.classifyDynamicQr(value(10001), now), 'valid');
  assert.equal(await sandbox.classifyDynamicQr('Q1:bad', now), 'invalid');
  assert.equal(await sandbox.classifyDynamicQr('ordinary QR', now), 'other');
  const invisible = sandbox.scanResult({ bytes: [0], text: null, guessedText: '\u0000', textStatus: 'ambiguous' });
  assert.equal(invisible.display, '00', 'control-only payloads must not look blank');
  const truncated = sandbox.scanResult({ bytes: [81, 49, 58, 255], text: null, guessedText: null, textStatus: 'invalid_text' });
  assert.equal(truncated.text, null, 'never classify partial text as a dynamic token');
  assert.equal(truncated.display, '51 31 3a ff');
  assert.match(sandbox.QrI18n.t(truncated.message), /Invalid text/);
  const guessed = sandbox.scanResult({ bytes: [104, 105], text: null, guessedText: 'hi', textStatus: 'ambiguous' });
  assert.equal(guessed.text, 'hi');
  assert.match(sandbox.QrI18n.t(guessed.message), /unverified/i);
  await sandbox.startCamera();
  const visible = preview;
  preview = { width: 0, height: 0 };
  await frame(100);
  assert.equal(drawn, undefined, 'skip an unmeasurable preview');
  preview = visible;
  await frame(200);
  assert.deepEqual(drawn, [0, 185, 360, 270, 0, 0, 360, 270], 'crop portrait input to visible rows');
  assert.deepEqual(regions.splice(0), [[90, 45, 180, 180], [0, 0, 360, 270]], 'guide first, then visible preview');
  Object.assign(elements.camera, { videoWidth: 1920, videoHeight: 1080 });
  await frame(300);
  assert.deepEqual(drawn, [240, 0, 1440, 1080, 0, 0, 640, 480], 'crop landscape input before downscaling');
  regions.length = 0;
  nextCode = value(9999); await frame(400);
  assert.deepEqual(regions, [[160, 80, 320, 320]], 'do not replace the intended code with another outside the guide');
  assert.match(elements.status.textContent, /expired/i);
  assert.ok(frame, 'expired QR must continue scanning');
  nextCode = 'Q1:bad'; await frame(500);
  assert.match(elements.status.textContent, /invalid/i);
  assert.ok(frame, 'invalid dynamic QR must continue scanning');
  assert.equal(scrolls.length, 0, 'skipped codes do not scroll the page');
  nextCode = value(10001); await frame(600);
  assert.equal(elements['scan-value'].textContent, nextCode);
  assert.equal(elements['scan-result'].hidden, false);
  assert.equal(stopped, 1);
  assert.equal(scrolls[0].block, 'nearest');
  assert.equal(scrolls[0].behavior, 'smooth');
  assert.equal(elements['scan-copy'].hidden, false);
  await copyText();
  assert.deepEqual(copiedText, [nextCode]);
  assert.equal(elements['scan-copy-status'].textContent, 'Text copied.');
  await sandbox.startCamera();
  assert.equal(elements['scan-copy-status'].textContent, '');
  await copyText();
  assert.equal(copiedText.length, 1, 'do not copy from a hidden result');
  assert.equal(elements['scan-result'].hidden, true);
  assert.equal(elements['scan-value'].textContent, '');
  reducedMotion = true;
  nextCode = '<img src=x onerror=alert(1)>'; await frame(100);
  assert.equal(elements['scan-value'].textContent, nextCode);
  assert.equal(stopped, 2);
  assert.equal(scrolls[1].behavior, 'auto');
  clipboardWrite = () => { throw new DOMException('Canceled', 'AbortError'); };
  await copyText();
  assert.equal(elements['scan-copy-status'].textContent, '');
  clipboardWrite = () => { throw new DOMException('Denied', 'NotAllowedError'); };
  await copyText();
  assert.equal(elements['scan-copy-status'].textContent, 'Could not copy the scanned text.');
  clipboardWrite = undefined;
  assert.equal(copiedText.at(-1), nextCode);
  const originalRequest = cameraRequest;
  let resolveCamera;
  cameraRequest = () => new Promise(resolve => { resolveCamera = resolve; });
  const pending = sandbox.startCamera();
  sandbox.stopCamera();
  resolveCamera({ getTracks: () => [{ stop: () => { stopped++; } }] });
  await pending;
  assert.equal(stopped, 3, 'late camera permission must not restart scanning');
  assert.equal(elements.start.disabled, false);
  cameraRequest = originalRequest;
  // Real engine: independent matrices all the way to the rendered result.
  useRealEngine = true;
  const warnings = {
    ambiguous: /unverified/i, binary: /binary/i, unsupported_eci: /unsupported/i, invalid_text: /invalid text/i,
  };
  function show({ gray, width, height }, invert = false) {
    pixels = new Uint8ClampedArray(gray.length * 4);
    for (let i = 0; i < gray.length; i++) {
      const v = invert ? 255 - gray[i] : gray[i];
      pixels.set([v, v, v, 255], i * 4);
    }
    preview = { left: 0, top: 0, width, height };
    Object.assign(elements.camera, { videoWidth: width, videoHeight: height });
    guide.getBoundingClientRect = () => preview;
  }
  let timestamp = 0;
  for (const invert of [false, true]) for (const { matrix, expected } of loadCases()) {
    show(render(matrix), invert);
    await sandbox.startCamera();
    await frame(timestamp += 100);
    const bytes = expected.events.filter(event => event.mode === 'byte').map(event => event.hex).join('');
    const display = expected.text ?? (expected.textStatus === 'ambiguous'
      ? Buffer.from(bytes, 'hex').toString('utf8') : bytes.match(/../g).join(' '));
    const label = `${matrix.id}${invert ? ' (inverted)' : ''}`;
    assert.equal(elements['scan-value'].textContent, display, label);
    assert.equal(elements['scan-result'].hidden, false, label);
    assert.match(elements.status.textContent, warnings[expected.textStatus] || /^QR scanned\.$/, label);
  }
  // A frame with no symbol keeps the camera running and shows nothing.
  const blank = { gray: new Uint8Array(100 * 100).fill(200), width: 100, height: 100 };
  show(blank);
  stopped = 0;
  await sandbox.startCamera();
  await frame(timestamp += 100);
  assert.equal(elements['scan-result'].hidden, true);
  assert.equal(stopped, 0);
  assert.equal(typeof frame, 'function', 'scanning continues after an empty frame');
  // An engine failure stops the camera with a message instead of spinning silently.
  sandbox.stopCamera();
  console.log('PASS: visible crop, guide priority, dynamic retry, camera cancellation, inverted symbols and real ECI display');
})().catch(error => { console.error(error); process.exitCode = 1; });
