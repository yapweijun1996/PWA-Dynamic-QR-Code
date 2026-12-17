// Check that every changed data module has exactly one transition endpoint.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '../qr-generator.js'), 'utf8');
const functions = source.slice(source.indexOf('function planDotTransition('), source.indexOf('function drawQr('));
// The plan itself is made by the engine; the page only forwards to it.
const sandbox = { Uint8Array, QrEncoder: require('./load_qr_encoder.js') };
vm.createContext(sandbox);
vm.runInContext(functions, sandbox);

const n = 37;
function matrix(points) {
  const cells = new Uint8Array(n * n);
  for (const [x, y] of points) cells[y * n + x] = 1;
  return { n, cells };
}
const timing = [[8, 6], [6, 8], [10, 6], [6, 10]];
const before = matrix([[10, 10], [11, 10], [12, 10], [13, 10], ...timing]);
const after = matrix([[10, 10], [11, 11], [13, 11], ...timing]);
const plan = sandbox.planDotTransition(before, after);
const keys = points => Array.from(points, p => `${p.x},${p.y}`).sort();
assert.deepEqual(keys(plan.stationary), ['10,10']);
assert.deepEqual(keys([...plan.stationary, ...plan.moving.map(m => m.start), ...plan.removed]), ['10,10', '11,10', '12,10', '13,10']);
assert.deepEqual(keys([...plan.stationary, ...plan.moving.map(m => m.end), ...plan.added]), ['10,10', '11,11', '13,11']);
assert.equal(plan.added.length, 0);
assert.equal(plan.removed.length, 1);
assert.deepEqual(keys(plan.fromOnly), ['11,10', '12,10', '13,10']);
assert.deepEqual(keys(plan.toOnly), ['11,11', '13,11']);
assert.equal(sandbox.planDotTransition(null, after), null);
const point = (x, y) => ({ x, y });
for (const motion of ['wave', 'scan-sweep', 'ring', 'corners', 'trace', 'bar', 'dual', 'halo']) {
  assert.equal(sandbox.localDotProgress(motion, point(12, 17), n, 0), 0);
  assert.equal(sandbox.localDotProgress(motion, point(12, 17), n, 1), 1);
}
assert.ok(sandbox.localDotProgress('scan-sweep', point(10, 1), n, 0.5) > sandbox.localDotProgress('scan-sweep', point(10, 35), n, 0.5));
assert.ok(sandbox.localDotProgress('bar', point(1, 10), n, 0.5) > sandbox.localDotProgress('bar', point(35, 10), n, 0.5));
assert.ok(sandbox.localDotProgress('ring', point(18, 18), n, 0.5) > sandbox.localDotProgress('ring', point(1, 1), n, 0.5));
assert.ok(sandbox.localDotProgress('dual', point(1, 10), n, 0.5) > sandbox.localDotProgress('dual', point(18, 10), n, 0.5));

let operations = [];
const context = {
  globalAlpha: 1, fillStyle: '',
  fillRect(...args) { operations.push(['rect', this.fillStyle, this.globalAlpha, ...args]); },
  beginPath() {},
  moveTo(...args) { this.currentArc = args; },
  lineTo(...args) { this.currentArc.push(...args); },
  closePath() {},
  arc(...args) { this.currentArc = args; },
  roundRect(...args) { this.currentArc = args; },
  fill() { operations.push(['dot', this.fillStyle, this.globalAlpha, ...this.currentArc]); },
};
Object.assign(sandbox, {
  transition: { width: 360, height: 360 }, transitionContext: context,
  color: { value: '#183d32' }, style: { value: 'dots' }, finderStyle: { value: 'square' }, logo: null,
});
const renderer = source.slice(source.indexOf('function renderDotTransition('), source.indexOf('function showWaitingDots('));
vm.runInContext(renderer, sandbox);
for (const finder of ['square', 'rounded', 'circle', 'hybrid']) {
  operations = [];
  sandbox.drawFinders(context, n, 8, 4, finder, '#183d32', 0.2);
  assert.equal(operations.filter(op => op[0] === 'rect' && op[1] === '#fff' && op[5] === 64 && op[6] === 64).length, 3, `${finder}: retain all three white separators`);
  assert.equal(operations.filter(op => op[1] === '#183d32' && op[2] === 0.2).length, 3, `${finder}: fade all three locator centers`);
}
for (const finder of ['square', 'rounded', 'circle', 'hybrid']) {
  sandbox.finderStyle.value = finder;
  for (const moduleStyle of ['dots', 'rounded', 'squares', 'diamond', 'extra-rounded', 'horizontal-capsule', 'vertical-capsule', 'connected-rounded', 'connected-square', 'soft-dots', 'leaf', 'organic-fluid']) {
    sandbox.style.value = moduleStyle;
    for (const motion of ['dot-rearrange', 'dot-morph', 'cross-fade', 'wave', 'scan-sweep', 'pulse', 'pixel-shuffle', 'ring', 'corners', 'trace', 'bar', 'dual', 'halo', 'flash', 'brackets']) {
      const frames = new Set();
      for (const progress of [0.2, 0.5, 0.8]) {
        operations = [];
        sandbox.renderDotTransition(plan, progress, 0.2, motion);
        for (const [x, y] of timing) {
          assert.ok(operations.some(op => op[0] === 'rect' && op[1] === '#183d32' && op[2] === 1 && op[3] === (x + 4) * 8 && op[4] === (y + 4) * 8 && op[5] === 8 && op[6] === 8), `${motion} must retain the timing patterns`);
        }
        frames.add(JSON.stringify(operations));
      }
      assert.ok(frames.size > 1, `${moduleStyle}: ${motion} must change data-dot geometry or opacity`);
    }
  }
}
console.log('PASS: dot endpoints, directional ordering, and all 15 motion renderers across 12 module and four finder styles');
