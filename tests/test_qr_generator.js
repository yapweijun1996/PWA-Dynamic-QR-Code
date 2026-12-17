const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const qrcode = require('../vendor/qrcode-generator/qrcode.js');
const QrEncoder = require('./load_qr_encoder.js');
const jsQR = require('../vendor/jsqr/jsQR.js');
const source = fs.readFileSync(path.resolve(__dirname, '../qr-generator.js'), 'utf8');
const sandbox = { QrEncoder };
vm.createContext(sandbox);
vm.runInContext(source.slice(source.indexOf('function createDynamicPayload('), source.indexOf('function reservedModule(')), sandbox);
assert.match(sandbox.createDynamicPayload(0, Buffer.from('f')), /^Q1:MY:/, 'RFC 4648 base32 without padding');
assert.match(sandbox.createDynamicPayload(0, Buffer.from('foobar')), /^Q1:MZXW6YTBOI:/);
const now = 1796889600000;
const payload = sandbox.createDynamicPayload(now, Buffer.alloc(32, 255));
assert.match(payload, /^Q1:[A-Z2-7]{52}:[0-9A-Z]+$/);
assert.equal(parseInt(payload.split(':')[2], 36), now + 4000);
assert.equal(sandbox.makeQr(payload).getModuleCount(), 37);
assert.throws(() => sandbox.makeQr('x'.repeat(200)), /does not fit/, 'content beyond version 5 must not silently grow the symbol');
assert.notEqual(payload, sandbox.createDynamicPayload(now, Buffer.alloc(32, 254)));
function pixels(qr) {
  const scale = 6, quiet = 4, n = qr.getModuleCount(), width = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(width * width * 4);
  data.fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!qr.isDark(y, x)) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const offset = (((y + quiet) * scale + dy) * width + (x + quiet) * scale + dx) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 0;
    }
  }
  return { data, width };
}
const patterns = new Set();
for (let mask = 0; mask < 8; mask++) {
  const qr = sandbox.makeQr(payload, mask);
  assert.equal(qr.getMaskPattern(), mask);
  const image = pixels(qr);
  const result = jsQR(image.data, image.width, image.width);
  assert.ok(result, `mask ${mask} must decode`);
  assert.equal(result.data, payload, `mask ${mask} must retain the original data`);
  // qrcode-generator is an independent encoder: same level, version and mask must give the same modules.
  const reference = qrcode(5, 'H'); reference.addData(payload, 'Alphanumeric'); reference.make(mask);
  for (let y = 0; y < 37; y++) for (let x = 0; x < 37; x++) assert.equal(qr.isDark(y, x), reference.isDark(y, x), `mask ${mask} module ${x},${y}`);
  patterns.add(Array.from({ length: 37 }, (_, y) => Array.from({ length: 37 }, (_, x) => qr.isDark(y, x) ? '1' : '0').join('')).join(''));
}
assert.equal(patterns.size, 8, 'all masks must produce distinct patterns');
for (const invalid of [-1, 8, 1.5, '0', NaN]) assert.throws(() => sandbox.makeQr(payload, invalid), /mask/i);
const automatic = sandbox.makeQr(payload);
const explicit = sandbox.makeQr(payload, automatic.getMaskPattern());
assert.deepEqual(pixels(automatic).data, pixels(explicit).data, 'auto must report its actual selected mask');
console.log('PASS: payload, expiry, QR size, all eight mask decodes, automatic selection, and invalid masks');
