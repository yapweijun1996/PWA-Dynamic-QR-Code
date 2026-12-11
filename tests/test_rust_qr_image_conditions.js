'use strict';

// Repeatable synthetic conditions; misses are measured, incorrect payloads fail.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const qrcode = require('../vendor/qrcode-generator/qrcode.js');
const jsQR = require('../vendor/jsqr/jsQR.js');
const { render } = require('./eci_helpers.js');

const specs = [
  { version: 2, ecc: 'M', mask: 0, text: 'v2-M-\u4e2d\u6587' },
  { version: 2, ecc: 'H', mask: 2, text: 'v2-H' },
  { version: 5, ecc: 'M', mask: 5, text: 'v5-M-\u4e16\u754c' },
  { version: 5, ecc: 'H', mask: 0, text: 'v5-H-123' },
  { version: 10, ecc: 'Q', mask: 2, text: 'v10-Q-\u6e2c\u8a66' },
  { version: 10, ecc: 'H', mask: 5, text: 'v10-H-\u4e16\u754c' },
];

function sample(spec) {
  const qr = qrcode(spec.version, spec.ecc);
  qr.addData(spec.text, 'UTF8');
  qr.make(spec.mask);
  const size = qr.getModuleCount();
  let modules = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) modules += qr.isDark(y, x) ? '1' : '0';
  return { ...spec, size, image: render({ size, modules }) };
}

function rotate(image, degrees) {
  const angle = degrees * Math.PI / 180, cosine = Math.cos(angle), sine = Math.sin(angle);
  const side = Math.ceil(image.width * (Math.abs(cosine) + Math.abs(sine))) + 8;
  const gray = new Uint8Array(side * side).fill(255);
  const srcCenter = (image.width - 1) / 2, dstCenter = (side - 1) / 2;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const dx = x - dstCenter, dy = y - dstCenter;
    const sx = Math.round(cosine * dx + sine * dy + srcCenter);
    const sy = Math.round(-sine * dx + cosine * dy + srcCenter);
    if (sx >= 0 && sy >= 0 && sx < image.width && sy < image.height) gray[y * side + x] = image.gray[sy * image.width + sx];
  }
  return { gray, width: side, height: side };
}

function light(image, dark, bright, noise, gradient = false) {
  const gray = new Uint8Array(image.gray.length);
  let seed = 0x7139af23;
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const variation = (seed % (2 * noise + 1)) - noise;
    const illumination = gradient ? 0.45 + 0.55 * x / (image.width - 1) : 1;
    const value = (image.gray[y * image.width + x] ? bright : dark) * illumination + variation;
    gray[y * image.width + x] = Math.max(0, Math.min(255, Math.round(value)));
  }
  return { gray, width: image.width, height: image.height };
}

function cover(sample, modules, finder = false) {
  const image = sample.image, gray = image.gray.slice(), scale = 6, quiet = 4 * scale;
  const side = modules * scale;
  const x0 = finder ? quiet : Math.round(quiet + sample.size * scale / 2 - side / 2);
  const y0 = finder ? quiet : x0;
  for (let y = y0; y < y0 + side; y++) gray.fill(255, y * image.width + x0, y * image.width + x0 + side);
  return { gray, width: image.width, height: image.height };
}

const conditions = [
  { name: 'baseline', image: sample => sample.image },
  ...[90, 180, 270, 15, 30, 45].map(degrees => ({ name: `rotate_${degrees}`, image: sample => rotate(sample.image, degrees) })),
  { name: 'low_light_10_55_noise4', image: sample => light(sample.image, 10, 55, 4) },
  { name: 'low_light_20_90_noise8', image: sample => light(sample.image, 20, 90, 8) },
  { name: 'low_contrast_100_130_noise3', image: sample => light(sample.image, 100, 130, 3) },
  { name: 'uneven_light_noise8', image: sample => light(sample.image, 10, 190, 8, true) },
  ...[3, 6, 9, 12].map(modules => ({ name: `center_cover_${modules}x${modules}_modules`, image: sample => cover(sample, modules) })),
  { name: 'finder_cover_7x7_modules', image: sample => cover(sample, 7, true) },
];

function independent(image) {
  const rgba = new Uint8ClampedArray(image.gray.length * 4);
  for (let i = 0; i < image.gray.length; i++) rgba.set([image.gray[i], image.gray[i], image.gray[i], 255], i * 4);
  return jsQR(rgba, image.width, image.height);
}

async function main() {
  const wasmPath = path.join(__dirname, '../rust-demo/target/wasm32-unknown-unknown/release/rust_qr_demo.wasm');
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath));
  const wasm = instance.exports, samples = specs.map(sample);
  for (const condition of conditions) {
    let rust = 0, reference = 0;
    const rustMisses = [], referenceMisses = [];
    for (const test of samples) {
      const image = condition.image(test);
      assert.ok(image.width <= 640 && image.height <= 640, `${condition.name} exceeds demo frame limit`);
      const ptr = wasm.input_buffer(image.gray.length);
      assert.ok(ptr);
      new Uint8Array(wasm.memory.buffer, ptr, image.gray.length).set(image.gray);
      const status = wasm.decode(image.width, image.height);
      const id = `v${test.version}-${test.ecc}-m${test.mask}`;
      if (status === 1) {
        const decoded = Buffer.from(new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()));
        assert.deepEqual(decoded, Buffer.from(test.text), `${condition.name} ${id}: incorrect Rust payload`);
        assert.equal(wasm.output_eci(), 27, `${condition.name} ${id}: incorrect Rust ECI`);
        rust++;
      } else {
        assert.equal(status, 0, `${condition.name} ${id}: unexpected Rust status ${status}`);
        rustMisses.push(id);
      }
      const found = independent(image);
      if (found) {
        assert.deepEqual(Buffer.from(found.binaryData), Buffer.from(test.text), `${condition.name} ${id}: incorrect jsQR payload`);
        assert.ok(found.chunks.some(chunk => chunk.type === 'eci' && chunk.assignmentNumber === 26));
        reference++;
      } else referenceMisses.push(id);
    }
    if (condition.name === 'baseline') {
      assert.equal(rust, samples.length, 'Rust must read every undamaged baseline');
      assert.equal(reference, samples.length, 'jsQR must read every undamaged baseline');
    }
    console.log(JSON.stringify({ condition: condition.name, total: samples.length, rust, jsQR: reference, rustMisses, jsQRMisses: referenceMisses }));
  }
  console.log('PASS: baselines and every returned payload/ECI were correct; degraded-image misses are measurements');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
