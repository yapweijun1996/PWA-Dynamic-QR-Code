'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadCases, render } = require('./eci_helpers.js');
const jsQR = require('../vendor/jsqr/jsQR.js');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'vendor/qrcode-generator/qrcode.js'), 'utf8');
const marker = 'var buffer = qrBitBuffer();';
assert.ok(source.includes(marker));

// Insert a mode header before an otherwise ordinary, independently encoded payload.
function symbol(header, suffix = '') {
  const module = { exports: {} };
  vm.runInNewContext(source.replace(marker, marker + header).replace('// calc num max data.', `${suffix}\n      // calc num max data.`), { module, exports: module.exports });
  const qr = module.exports(5, 'M');
  qr.addData('ABC', 'Byte');
  qr.make(2);
  let modules = '';
  for (let y = 0; y < qr.getModuleCount(); y++) for (let x = 0; x < qr.getModuleCount(); x++) {
    modules += qr.isDark(y, x) ? '1' : '0';
  }
  return render({ size: qr.getModuleCount(), modules });
}

function sideBySide(a, b) {
  const width = a.width + b.width, height = a.height;
  const gray = new Uint8Array(width * height).fill(255);
  for (let y = 0; y < height; y++) {
    gray.set(a.gray.subarray(y * a.width, (y + 1) * a.width), y * width);
    gray.set(b.gray.subarray(y * b.width, (y + 1) * b.width), y * width + a.width);
  }
  return { gray, width, height };
}

async function main() {
  const wasmPath = path.join(root, 'rust-demo/target/wasm32-unknown-unknown/release/rust_qr_demo.wasm');
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath));
  const wasm = instance.exports;
  function decode(image) {
    const ptr = wasm.input_buffer(image.gray.length);
    assert.ok(ptr);
    new Uint8Array(wasm.memory.buffer, ptr, image.gray.length).set(image.gray);
    return wasm.decode(image.width, image.height);
  }
  function bytes() { return Buffer.from(new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len())); }

  const valid = symbol('');
  const rgba = new Uint8ClampedArray(valid.gray.length * 4);
  for (let i = 0; i < valid.gray.length; i++) rgba.set([valid.gray[i], valid.gray[i], valid.gray[i], 255], i * 4);
  assert.equal(jsQR(rgba, valid.width, valid.height).data, 'ABC');
  const first = symbol('buffer.put(5,4);');
  const second = symbol('buffer.put(9,4); buffer.put(65,8);');
  const structured = symbol('buffer.put(3,4); buffer.put(0,4); buffer.put(1,4); buffer.put(64,8);');
  for (const [name, image] of [['fnc1_first', first], ['fnc1_second', second], ['structured', structured]]) {
    assert.equal(decode(image), 2, name);
    assert.equal(wasm.output_len(), 0, `${name} must not expose a partial payload`);
  }
  assert.equal(decode(symbol('', 'buffer.put(5,4);')), 2, 'an unsupported mode after payload must not return partial success');
  assert.equal(wasm.output_len(), 0);
  assert.equal(decode(symbol('buffer.put(6,4);')), 0, 'unknown mode is not a known unsupported mode');
  assert.equal(decode(symbol('buffer.put(7,4); buffer.put(224,8);')), 0, 'invalid ECI prefix is not an unsupported mode');
  assert.equal(decode(symbol('buffer.put(7,4); buffer.put(0,8);')), 1);
  assert.equal(wasm.output_eci(), 1, 'ECI assignment 0 must be distinct from absent ECI');
  assert.equal(decode({ gray: new Uint8Array(valid.gray.length).fill(255), width: valid.width, height: valid.height }), 0);
  const damaged = { ...first, gray: first.gray.slice() };
  for (let y = 24; y < 66; y++) damaged.gray.fill(255, y * damaged.width + 24, y * damaged.width + 66);
  assert.equal(decode(damaged), 0, 'a damaged finder is not evidence of an unsupported mode');
  for (const image of [sideBySide(first, valid), sideBySide(valid, first)]) {
    assert.equal(decode(image), 1, 'a successfully decoded candidate takes precedence');
    assert.equal(bytes().toString('ascii'), 'ABC');
  }

  for (const { matrix, expected } of loadCases()) {
    assert.equal(decode(render(matrix)), 1, `${matrix.id} must not be mistaken for an unsupported mode`);
    const expectedBytes = Buffer.concat(expected.events.flatMap(event => {
      if (event.mode === 'byte') return [Buffer.from(event.hex, 'hex')];
      if (event.mode === 'numeric' || event.mode === 'alphanumeric') return [Buffer.from(event.text, 'ascii')];
      return [];
    }));
    assert.deepEqual(bytes(), expectedBytes, `${matrix.id} bytes`);
    const assignments = expected.events.filter(event => event.mode === 'eci').map(event => event.assignment);
    assert.equal(wasm.output_eci(), assignments.length ? assignments.at(-1) + 1 : 0, `${matrix.id} last ECI`);
    assert.equal(wasm.output_has_non_utf8_eci(), Number(assignments.some(value => value !== 26)), `${matrix.id} text policy`);
  }

  let response;
  const self = { postMessage: message => { response = message; } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'rust-demo/worker.js'), 'utf8'), {
    self, Uint8Array, TextDecoder, fetch: () => Promise.resolve({}),
    WebAssembly: { instantiateStreaming: () => Promise.resolve({ instance }) },
  });
  for (const [image, status] of [[first, 'unsupported_mode'], [valid, 'decoded'], [{ gray: new Uint8Array(valid.gray.length).fill(255), width: valid.width, height: valid.height }, 'no_decodable_symbol']]) {
    await self.onmessage({ data: { id: 1, operation: 'decode', bytes: image.gray, width: image.width, height: image.height } });
    assert.equal(response.status, status);
    assert.equal(response.error, undefined);
  }
  const unknown = loadCases().find(({ matrix }) => matrix.id === 'unknown_999999');
  const image = render(unknown.matrix);
  await self.onmessage({ data: { id: 2, operation: 'decode', bytes: image.gray, width: image.width, height: image.height } });
  assert.equal(response.status, 'decoded');
  assert.equal(response.result.reportedEci, 999999);
  assert.equal(response.result.textStatus, 'unavailable');
  assert.deepEqual(Buffer.from(response.result.bytes), Buffer.from('Test'));
  console.log('PASS: typed unsupported modes, unknown modes, ECI samples, multiple symbols, and worker statuses');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
