// Exercise retry, safe result display, and camera lifecycle with synthetic frames.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const jsQR = require('../vendor/jsqr/jsQR.js');
const { loadCases, render } = require('./eci_helpers.js');
const token = 'A'.repeat(52);
const value = expiry => `Q1:${token}:${expiry.toString(36).toUpperCase()}`;
let now = 10000, nextCode = null, frame, stopped = 0;
let preview = { left: 20, top: 30, width: 400, height: 300 };
let drawn, pixels;
const regions = [];
const guide = { getBoundingClientRect: () => ({ left: 120, top: 80, width: 200, height: 200 }) };
const context = {
  drawImage(video, ...rect) { drawn = rect; },
  getImageData(x, y, width, height) {
    regions.push([x, y, width, height]);
    return { data: pixels, width, height };
  },
};
let cameraRequest = async () => ({ getTracks: () => [{ stop: () => { stopped++; } }] });
const elements = {
  camera: { readyState: 4, videoWidth: 360, videoHeight: 640, play: async () => {}, getBoundingClientRect: () => preview },
  frame: { getContext: () => context },
  start: { disabled: false, addEventListener() {} }, stop: { disabled: true, addEventListener() {} },
  status: { textContent: '' }, 'scan-result': { hidden: true }, 'scan-value': { textContent: '' },
};
const sandbox = {
  document: {
    getElementById: id => elements[id], addEventListener() {},
    querySelector: () => guide,
  },
  navigator: { mediaDevices: { getUserMedia: (...args) => cameraRequest(...args) } },
  window: { addEventListener() {} }, Date: { now: () => now },
  requestAnimationFrame: callback => { frame = callback; return 1; },
  cancelAnimationFrame: () => { frame = null; }, TextDecoder, Uint8Array,
  jsQR: () => nextCode && { chunks: [{ type: 'alphanumeric', text: nextCode }], binaryData: Buffer.from(nextCode) },
};
vm.createContext(sandbox);
for (const file of ['qr-camera.js', 'qr-text.js', 'qr-scanner.js']) {
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), sandbox, { filename: file });
}
(async () => {
  assert.equal(sandbox.classifyDynamicQr(value(10000), now), 'expired');
  assert.equal(sandbox.classifyDynamicQr(value(10001), now), 'valid');
  assert.equal(sandbox.classifyDynamicQr('Q1:bad', now), 'invalid');
  assert.equal(sandbox.classifyDynamicQr('ordinary QR', now), 'other');
  const split = sandbox.scanResult({
    chunks: [{ type: 'eci', assignmentNumber: 26 }, { type: 'byte', bytes: [0xe4] }, { type: 'byte', bytes: [0xbd, 0xa0] }],
    binaryData: [0xe4, 0xbd, 0xa0],
  });
  assert.equal(split.text, '\u4f60', 'a UTF-8 character can span consecutive byte chunks');
  const invisible = sandbox.scanResult({ chunks: [{ type: 'byte', bytes: [0] }], binaryData: [0] });
  assert.equal(invisible.display, '00', 'control-only payloads must not look blank');
  const truncated = sandbox.scanResult({
    chunks: [{ type: 'alphanumeric', text: 'Q1:' }, { type: 'eci', assignmentNumber: 26 }, { type: 'byte', bytes: [255] }],
    binaryData: [81, 49, 58, 255],
  });
  assert.equal(truncated.text, null, 'never classify partial text as a dynamic token');
  assert.equal(truncated.display, '51 31 3a ff');
  await sandbox.startCamera();
  const visible = preview;
  preview = { width: 0, height: 0 };
  frame(100);
  assert.equal(drawn, undefined, 'skip an unmeasurable preview');
  preview = visible;
  frame(200);
  assert.deepEqual(drawn, [0, 185, 360, 270, 0, 0, 360, 270], 'crop portrait input to visible rows');
  assert.deepEqual(regions.splice(0), [[90, 45, 180, 180], [0, 0, 360, 270]], 'guide first, then visible preview');
  Object.assign(elements.camera, { videoWidth: 1920, videoHeight: 1080 });
  frame(300);
  assert.deepEqual(drawn, [240, 0, 1440, 1080, 0, 0, 640, 480], 'crop landscape input before downscaling');
  regions.length = 0;
  nextCode = value(9999); frame(400);
  assert.deepEqual(regions, [[160, 80, 320, 320]], 'do not replace the intended code with another outside the guide');
  assert.match(elements.status.textContent, /expired/i);
  assert.ok(frame, 'expired QR must continue scanning');
  nextCode = 'Q1:bad'; frame(500);
  assert.match(elements.status.textContent, /invalid/i);
  assert.ok(frame, 'invalid dynamic QR must continue scanning');
  nextCode = value(10001); frame(600);
  assert.equal(elements['scan-value'].textContent, nextCode);
  assert.equal(elements['scan-result'].hidden, false);
  assert.equal(stopped, 1);
  await sandbox.startCamera();
  assert.equal(elements['scan-result'].hidden, true);
  assert.equal(elements['scan-value'].textContent, '');
  nextCode = '<img src=x onerror=alert(1)>'; frame(100);
  assert.equal(elements['scan-value'].textContent, nextCode);
  assert.equal(stopped, 2);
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
  // Use real jsQR chunks and independent matrices all the way to the rendered result.
  const warnings = {
    ambiguous: /unverified/i, binary: /binary/i, unsupported_eci: /unsupported/i, invalid_text: /invalid text/i,
  };
  sandbox.jsQR = jsQR;
  for (const { matrix, expected } of loadCases()) {
    const { gray, width, height } = render(matrix);
    pixels = new Uint8ClampedArray(gray.length * 4);
    for (let i = 0; i < gray.length; i++) pixels.set([gray[i], gray[i], gray[i], 255], i * 4);
    preview = { left: 0, top: 0, width, height };
    Object.assign(elements.camera, { videoWidth: width, videoHeight: height });
    guide.getBoundingClientRect = () => preview;
    await sandbox.startCamera();
    frame(100);
    const bytes = expected.events.filter(event => event.mode === 'byte').map(event => event.hex).join('');
    const display = expected.text ?? (expected.textStatus === 'ambiguous'
      ? Buffer.from(bytes, 'hex').toString('utf8') : bytes.match(/../g).join(' '));
    assert.equal(elements['scan-value'].textContent, display, matrix.id);
    assert.equal(elements['scan-result'].hidden, false, matrix.id);
    assert.match(elements.status.textContent, warnings[expected.textStatus] || /^QR scanned\.$/, matrix.id);
  }
  console.log('PASS: visible crop, guide priority, dynamic retry, camera cancellation and real ECI display');
})().catch(error => { console.error(error); process.exitCode = 1; });
