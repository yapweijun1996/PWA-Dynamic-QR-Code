'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const qrcode = require('../vendor/qrcode-generator/qrcode.js');
const jsQR = require('../vendor/jsqr/jsQR.js');

const wasmPath = path.join(__dirname, '../rust-demo/target/wasm32-unknown-unknown/release/rust_qr_demo.wasm');
if (!fs.existsSync(wasmPath)) throw new Error('Build the Rust demo before running this test.');

function render(size, dark) {
  const scale = 6, quiet = 4, width = (size + quiet * 2) * scale;
  const gray = new Uint8Array(width * width).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (dark(x, y)) {
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      gray[((y + quiet) * scale + dy) * width + (x + quiet) * scale + dx] = 0;
    }
  }
  return { gray, width };
}

async function main() {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath));
  const wasm = instance.exports;
  assert.equal(wasm.contract_version(), 3);
  function input(bytes) {
    const ptr = wasm.input_buffer(bytes.length);
    if (ptr) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    return ptr;
  }
  function output() {
    return Buffer.from(new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()));
  }
  for (const text of ['Hello Rust WASM', '你好 Rust 🌏', '\uFEFFLeading mark']) {
    input(Buffer.from(text));
    const size = wasm.generate();
    const matrix = output();
    assert.equal(matrix.length, size * size);
    const { gray, width } = render(size, (x, y) => matrix[y * size + x]);
    const rgba = new Uint8ClampedArray(gray.length * 4);
    for (let i = 0; i < gray.length; i++) rgba.set([gray[i], gray[i], gray[i], 255], i * 4);
    const decoded = jsQR(rgba, width, width);
    assert.ok(decoded);
    assert.equal(decoded.data, text);
    assert.ok(decoded.chunks.some(chunk => chunk.type === 'eci' && chunk.assignmentNumber === 26));

    const independent = qrcode(0, 'M');
    independent.addData(text, /[^\x00-\x7F]/.test(text) ? 'UTF8' : 'Byte');
    independent.make();
    const image = render(independent.getModuleCount(), (x, y) => independent.isDark(y, x));
    input(image.gray);
    assert.equal(wasm.decode(image.width, image.width), 1);
    assert.deepEqual(output(), Buffer.from(text));
    assert.equal(wasm.output_eci(), /[^\x00-\x7F]/.test(text) ? 27 : 0);
  }
  input(Buffer.from([0xff]));
  assert.equal(wasm.generate(), 0);
  input(Buffer.alloc(601, 65));
  assert.equal(wasm.generate(), 0);
  input(new Uint8Array(96 * 96).fill(255));
  assert.equal(wasm.decode(96, 96), 0);
  assert.equal(wasm.output_eci(), 0);
  assert.equal(wasm.decode(96, 95), -1);
  assert.equal(wasm.decode(641, 1), -1);
  assert.equal(wasm.input_buffer(640 * 640 + 1), 0);

  const messages = [];
  const worker = { postMessage: message => messages.push(message) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../rust-demo/worker.js'), 'utf8'), {
    self: worker, Uint8Array, TextDecoder,
    fetch: () => Promise.resolve({}),
    WebAssembly: { instantiateStreaming: () => Promise.resolve({ instance }) },
  });
  async function scan(qr) {
    const image = render(qr.getModuleCount(), (x, y) => qr.isDark(y, x));
    await worker.onmessage({ data: { id: messages.length + 1, operation: 'decode', bytes: image.gray, width: image.width, height: image.width } });
    const message = messages.at(-1);
    assert.equal(message.error, undefined);
    return message.result;
  }
  function qrWithSegments(factory, segments) {
    const qr = factory(0, 'M');
    for (const [value, mode] of segments) qr.addData(value, mode);
    qr.make();
    return qr;
  }
  function eciFixture(expression) {
    const file = fs.readFileSync(path.join(__dirname, '../vendor/qrcode-generator/qrcode.js'), 'utf8');
    const marker = 'buffer.put(26, 8); // UTF-8';
    assert.ok(file.includes(marker));
    const module = { exports: {} };
    vm.runInNewContext(file.replace(marker, `buffer.put(${expression}, 8); // fixture ECI`), { module, exports: module.exports });
    return module.exports;
  }

  const utf8 = await scan(qrWithSegments(qrcode, [['Hello 世界', 'UTF8']]));
  assert.equal(utf8.version, 3);
  assert.equal(utf8.reportedEci, 26);
  assert.equal(utf8.text, 'Hello 世界');
  assert.equal(utf8.textStatus, 'complete');
  assert.deepEqual(Buffer.from(utf8.bytes), Buffer.from('Hello 世界'));

  const ordinary = await scan(qrWithSegments(qrcode, [['ASCII', 'Byte']]));
  assert.equal(ordinary.reportedEci, null);
  assert.equal(ordinary.text, null);
  assert.equal(ordinary.textStatus, 'ambiguous');
  assert.equal(ordinary.guessedText, 'ASCII');

  const binary = await scan(qrWithSegments(qrcode, [[String.fromCharCode(255, 254), 'Byte']]));
  assert.deepEqual(Buffer.from(binary.bytes), Buffer.from([255, 254]));
  assert.equal(binary.text, null);
  assert.equal(binary.textStatus, 'ambiguous');
  assert.equal(binary.guessedText, null);

  const other = await scan(qrWithSegments(eciFixture('1'), [['ASCII', 'UTF8']]));
  assert.equal(other.reportedEci, 1);
  assert.deepEqual(Buffer.from(other.bytes), Buffer.from('ASCII'));
  assert.equal(other.text, null);
  assert.equal(other.textStatus, 'unsupported_eci');

  const unknown = await scan(qrWithSegments(eciFixture('99'), [['ASCII', 'UTF8']]));
  assert.equal(unknown.reportedEci, 99);
  assert.equal(unknown.text, null);
  assert.equal(unknown.textStatus, 'unsupported_eci');
  assert.equal(unknown.guessedText, null);

  const mixed = await scan(qrWithSegments(eciFixture('i === 0 ? 1 : 26'), [['A', 'UTF8'], ['B', 'UTF8']]));
  assert.equal(mixed.reportedEci, 26);
  assert.deepEqual(Buffer.from(mixed.bytes), Buffer.from('AB'));
  assert.equal(mixed.text, null);
  assert.equal(mixed.textStatus, 'unsupported_eci');
  console.log('PASS: independent interoperability, encoding uncertainty, binary payloads, and invalid input');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
