// Check mask rotation lifecycle without changing or extending the current token.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '../qr-generator.js'), 'utf8');
const start = source.indexOf('function updateMaskStatus()');
const end = source.indexOf("refresh.addEventListener('click', nextCode)");
assert.ok(start >= 0 && end > start, 'mask lifecycle must be available');

let now = 1000, nextTimer = 0, refreshes = 0, transitionsStopped = 0;
const timers = new Map(), draws = [], handlers = {};
const sandbox = {
  QrI18n: require('../i18n.js'),
  document: { hidden: false }, performance: { now: () => now },
  maskMode: { value: 'rotate', addEventListener: (name, fn) => { handlers.mode = fn; } },
  maskCurrent: { textContent: '' }, nextMask: { addEventListener: (name, fn) => { handlers.next = fn; } },
  maskTimer: null, currentValue: 'same-data', currentMask: 1, currentMatrix: { mask: 1 },
  previousMatrix: null, validUntil: 5000, pending: false,
  setTimeout: (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
  clearTimeout: id => timers.delete(id),
  makeQr: (value, mask) => ({ value, getMaskPattern: () => mask === undefined ? 2 : mask }),
  drawQr: (value, qr) => draws.push({ value, mask: qr.getMaskPattern() }),
  captureMatrix: qr => ({ mask: qr.getMaskPattern() }),
  stopTransition: () => { transitionsStopped++; }, animateRefresh() {},
  nextCode: () => { refreshes++; },
};
vm.createContext(sandbox);
vm.runInContext(source.slice(start, end), sandbox);

sandbox.scheduleMaskRotation();
assert.equal(timers.size, 1);
const [id, scheduled] = timers.entries().next().value;
assert.equal(scheduled.delay, 2000);
timers.delete(id); now = 3000; scheduled.fn();
assert.equal(sandbox.currentMask, 2);
assert.equal(sandbox.currentValue, 'same-data');
assert.equal(sandbox.validUntil, 5000);
assert.deepEqual(draws[0], { value: 'same-data', mask: 2 });
assert.equal(transitionsStopped, 1, 'rotation replaces the complete QR');
assert.equal(timers.size, 0, 'do not rotate again too close to expiry');

now = 1000; sandbox.currentMask = 1; sandbox.currentMatrix = { mask: 1 };
sandbox.maskMode.value = 'rotate'; sandbox.scheduleMaskRotation();
assert.equal(timers.size, 1);
sandbox.maskMode.value = '5'; handlers.mode();
assert.equal(timers.size, 0, 'selecting a fixed mask cancels rotation');
assert.equal(sandbox.currentMask, 5);
assert.equal(sandbox.currentValue, 'same-data');
assert.equal(sandbox.validUntil, 5000);

sandbox.maskMode.value = 'rotate'; sandbox.scheduleMaskRotation();
handlers.next();
assert.equal(timers.size, 0, 'next mask switches to a fixed mask');
assert.equal(sandbox.maskMode.value, '6');
assert.equal(sandbox.currentMask, 6);
now = 5000; sandbox.maskMode.value = '3'; handlers.mode();
assert.equal(refreshes, 1, 'expired data must be refreshed before changing masks');
sandbox.maskMode.value = 'rotate'; sandbox.document.hidden = true; now = 1000;
sandbox.scheduleMaskRotation();
assert.equal(timers.size, 0, 'a hidden page must not schedule rotation');
sandbox.document.hidden = false; now = 2900;
sandbox.scheduleMaskRotation();
assert.equal(timers.size, 0, 'do not schedule a rotation too close to expiry');
console.log('PASS: same-data mask rotation, expiry, cancellation, and expired-code refresh');
