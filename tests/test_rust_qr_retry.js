'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const qrcode = require('../vendor/qrcode-generator/qrcode.js');
const createAdapter = require('./adapters/current_eci.js');
const { loadCases, render, normalizeEvents } = require('./eci_helpers.js');

// Flip deterministic single pixels in module centers; the remaining pixels are intact.
function centerNoise(image, size) {
  const gray = image.gray.slice();
  let seed = 0x1d203041;
  for (let y = 9; y < size - 9; y++) for (let x = 9; x < size - 9; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    if (seed % 100 < 50) {
      const index = (24 + y * 6 + 3) * image.width + 24 + x * 6 + 3;
      gray[index] = 255 - gray[index];
    }
  }
  return { gray, width: image.width, height: image.height };
}

function sideBySide(left, right) {
  assert.equal(left.height, right.height);
  const width = left.width + right.width, gray = new Uint8Array(width * left.height).fill(255);
  for (let y = 0; y < left.height; y++) {
    gray.set(left.gray.subarray(y * left.width, (y + 1) * left.width), y * width);
    gray.set(right.gray.subarray(y * right.width, (y + 1) * right.width), y * width + left.width);
  }
  return { gray, width, height: left.height };
}

function damagedGrid() {
  const qr = qrcode(2, 'M');
  qr.addData('v2-M-\u4e2d\u6587', 'UTF8');
  qr.make(0);
  const size = qr.getModuleCount();
  let modules = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) modules += qr.isDark(y, x) ? '1' : '0';
  const tile = render({ size, modules }), cover = 9 * 6;
  const start = Math.round(24 + size * 3 - cover / 2);
  for (let y = start; y < start + cover; y++) tile.gray.fill(255, y * tile.width + start, y * tile.width + start + cover);
  const width = tile.width * 3, gray = new Uint8Array(width * width).fill(255);
  for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) for (let y = 0; y < tile.height; y++) {
    gray.set(tile.gray.subarray(y * tile.width, (y + 1) * tile.width), (gy * tile.height + y) * width + gx * tile.width);
  }
  return { gray, width, height: width };
}

function kanjiImage() {
  const source = fs.readFileSync(path.join(__dirname, '../vendor/qrcode-generator/qrcode.js'), 'utf8');
  const marker = 'var buffer = qrBitBuffer();';
  assert.ok(source.includes(marker));
  const module = { exports: {} };
  vm.runInNewContext(source.replace(marker, marker + ' buffer.put(8,4); buffer.put(1,8); buffer.put(1855,13);'), { module, exports: module.exports });
  const qr = module.exports(5, 'M');
  qr.make(2);
  const size = qr.getModuleCount();
  let modules = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) modules += qr.isDark(y, x) ? '1' : '0';
  return { size, image: render({ size, modules }) };
}

function checkResult(result, expected, label) {
  assert.equal(result.status, 'decoded', `${label}: symbol was not decoded`);
  assert.deepEqual(normalizeEvents(result.events), expected.events, `${label}: segments`);
  assert.equal(result.textStatus, expected.textStatus, `${label}: text status`);
  assert.equal(result.text, expected.text, `${label}: text`);
  const expectedBytes = Buffer.concat(expected.events.flatMap(event => {
    if (event.mode === 'byte') return [Buffer.from(event.hex, 'hex')];
    if (event.mode === 'numeric' || event.mode === 'alphanumeric') return [Buffer.from(event.text, 'ascii')];
    return [];
  }));
  assert.deepEqual(Buffer.from(result.flattenedBytes), expectedBytes, `${label}: bytes`);
}

async function main() {
  const adapter = await createAdapter(), cases = loadCases();
  for (const { matrix, expected } of cases) {
    const image = render(matrix);
    checkResult(await adapter.decode(image), expected, `${matrix.id} clean`);
    checkResult(await adapter.decode(centerNoise(image, matrix.size)), expected, `${matrix.id} noisy`);
  }
  const kanji = kanjiImage();
  const kanjiResult = await adapter.decode(centerNoise(kanji.image, kanji.size));
  assert.equal(kanjiResult.status, 'decoded');
  assert.equal(kanjiResult.textStatus, 'complete');
  assert.equal(kanjiResult.text, '\u6f22');
  assert.equal(kanjiResult.events.length, 1);
  assert.equal(kanjiResult.events[0].mode, 'kanji');
  assert.equal(Buffer.from(kanjiResult.events[0].bytes).toString('hex'), '8abf');

  // A clean candidate wins over a different candidate that needs five-point sampling.
  const recoverable = cases.find(({ matrix }) => matrix.id === 'mixed_latin1_utf8');
  const clean = cases.find(({ matrix }) => matrix.id === 'utf8');
  const noisyImage = centerNoise(render(recoverable.matrix), recoverable.matrix.size);
  const cleanImage = render(clean.matrix);
  for (const [left, right] of [[noisyImage, cleanImage], [cleanImage, noisyImage]]) {
    checkResult(await adapter.decode(sideBySide(left, right)), clean.expected, 'multiple symbols');
  }
  const damaged = await adapter.decode(damagedGrid());
  assert.equal(damaged.status, 'not_found', 'nine heavily damaged symbols must not decode as valid');
  assert.equal(damaged.reason, 'no_decodable_symbol', 'damage alone must not be reported as an unsupported mode');
  console.log('PASS: five-point retry preserves ECI segments and single-point candidate precedence');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
