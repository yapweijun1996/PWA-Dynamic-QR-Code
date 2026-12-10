// Exercise retry, safe result display, and camera lifecycle with synthetic frames.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.resolve(__dirname, '../qr-scanner.js'), 'utf8');
const token = 'A'.repeat(52);
const value = expiry => `Q1:${token}:${expiry.toString(36).toUpperCase()}`;
let now = 10000, nextCode = null, frame, stopped = 0;
let cameraRequest = async () => ({ getTracks: () => [{ stop: () => { stopped++; } }] });
const elements = {
  camera: { readyState: 4, videoWidth: 200, videoHeight: 200, play: async () => {} },
  frame: { getContext: () => ({ drawImage() {}, getImageData: () => ({ data: [], width: 200, height: 200 }) }) },
  start: { disabled: false, addEventListener() {} }, stop: { disabled: true, addEventListener() {} },
  status: { textContent: '' }, 'scan-result': { hidden: true }, 'scan-value': { textContent: '' },
};
const sandbox = {
  document: { getElementById: id => elements[id], addEventListener() {} },
  navigator: { mediaDevices: { getUserMedia: (...args) => cameraRequest(...args) } },
  window: { addEventListener() {} }, Date: { now: () => now },
  requestAnimationFrame: callback => { frame = callback; return 1; },
  cancelAnimationFrame: () => { frame = null; }, jsQR: () => nextCode && { data: nextCode },
};
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
(async () => {
  assert.equal(sandbox.classifyDynamicQr(value(10000), now), 'expired');
  assert.equal(sandbox.classifyDynamicQr(value(10001), now), 'valid');
  assert.equal(sandbox.classifyDynamicQr('Q1:bad', now), 'invalid');
  assert.equal(sandbox.classifyDynamicQr('ordinary QR', now), 'other');
  await sandbox.startCamera();
  nextCode = value(9999); frame(100);
  assert.match(elements.status.textContent, /expired/i);
  assert.ok(frame, 'expired QR must continue scanning');
  nextCode = 'Q1:bad'; frame(200);
  assert.match(elements.status.textContent, /invalid/i);
  assert.ok(frame, 'invalid dynamic QR must continue scanning');
  nextCode = value(10001); frame(300);
  assert.equal(elements['scan-value'].textContent, nextCode);
  assert.equal(elements['scan-result'].hidden, false);
  assert.equal(stopped, 1);
  await sandbox.startCamera();
  assert.equal(elements['scan-result'].hidden, true);
  assert.equal(elements['scan-value'].textContent, '');
  nextCode = '<img src=x onerror=alert(1)>'; frame(100);
  assert.equal(elements['scan-value'].textContent, nextCode);
  assert.equal(stopped, 2);
  let resolveCamera;
  cameraRequest = () => new Promise(resolve => { resolveCamera = resolve; });
  const pending = sandbox.startCamera();
  sandbox.stopCamera();
  resolveCamera({ getTracks: () => [{ stop: () => { stopped++; } }] });
  await pending;
  assert.equal(stopped, 3, 'late camera permission must not restart scanning');
  assert.equal(elements.start.disabled, false);
  console.log('PASS: dynamic expiry, retry, result display, generic QR, and camera cancellation');
})().catch(error => { console.error(error); process.exitCode = 1; });
