'use strict';

// Feed the export worker real QR pixels at each requested resolution. The
// browser tests cover actual canvas drawing, PNG encoding and downsampling.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const encoder = require('./load_qr_encoder.js');
const jsQR = require('../vendor/jsqr/jsQR.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name));
const wasm = new WebAssembly.Instance(new WebAssembly.Module(read('rust-demo/qr_engine.wasm'))).exports;
const value = 'QR Studio · 你好 🍜';

function pixels(text, side) {
  const qr = encoder.make({ text });
  const n = qr.getModuleCount();
  const scale = Math.floor(side / (n + 8));
  const inset = Math.floor((side - n * scale) / 2);
  const data = new Uint8ClampedArray(4 * side * side).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!qr.isDark(y, x)) continue;
    for (let i = 0; i < scale; i++) for (let j = 0; j < scale; j++) {
      const offset = ((inset + y * scale + i) * side + inset + x * scale + j) * 4;
      data.fill(0, offset, offset + 3);
    }
  }
  return data;
}

async function check(width, wrongSize, expected, modules = 25) {
  const sizes = [];
  let passed;
  const image = { width, close() {} };
  const self = { postMessage(result) { passed = result; } };
  class OffscreenCanvas {
    getContext() {
      return {
        drawImage(source) { assert.equal(source, image); },
        getImageData(x, y, size) {
          sizes.push(size);
          return { data: pixels(size === wrongSize ? value + '!' : value, size) };
        },
      };
    }
  }
  vm.runInNewContext(read('art-check.js').toString(), {
    self, TextEncoder, OffscreenCanvas, importScripts() {}, jsQR,
    QrEngineLoader: { load: async () => wasm },
    createImageBitmap: async () => image,
  });
  await self.onmessage({ data: { value, modules } });
  assert.deepEqual(sizes, expected);
  assert.equal(passed, !wrongSize);
}

(async () => {
  await check(512, null, [512, 236]);
  await check(512, 512, [512]);
  await check(512, 384, [512, 384], 77);
  await check(1024, null, [1024, 640, 236]);
  await check(1024, 1024, [1024]);
  await check(1024, 640, [1024, 640]);
  await check(1024, 236, [1024, 640, 236]);
  console.log('Art worker accepts only matching payloads at every size');
})().catch(error => { console.error(error); process.exitCode = 1; });
