'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const jsQR = require('../vendor/jsqr/jsQR.js');
const { render } = require('./eci_helpers.js');

const root = path.resolve(__dirname, '..');
const generator = fs.readFileSync(path.join(root, 'vendor/qrcode-generator/qrcode.js'), 'utf8');
const workerSource = fs.readFileSync(path.join(root, 'rust-demo/worker.js'), 'utf8');

// These bytes and expected Unicode values are cross-checked with Python codecs.
const cases = [
  [0, '4180', 'A\u00c7'],
  [2, '4180', 'A\u00c7'],
  [4, '41a1', 'A\u0104'],
  [5, '41a1', 'A\u0126'],
  [6, '41a1', 'A\u0104'],
  [7, '41a1', 'A\u0401'],
  [8, '41ac', 'A\u060c'],
  [9, '41a1', 'A\u2018'],
  [10, '41aa', 'A\u00d7'],
  [11, '41d0', 'A\u011e'],
  [12, '41a1', 'A\u0104'],
  [13, '41a1', 'A\u0e01'],
  [15, '41a1', 'A\u201d'],
  [16, '41a1', 'A\u1e02'],
  [17, '41a4', 'A\u20ac'],
  [18, '41a1', 'A\u0104'],
  [1, '809f', '\u0080\u009f'],
  [20, '8abf8e9a', '\u6f22\u5b57'],
  [21, '8e6c759d', '\u017dlu\u0165'],
  [22, 'cff0e8e2e5f2', '\u041f\u0440\u0438\u0432\u0435\u0442'],
  [23, '8020636166e9', '\u20ac caf\u00e9'],
  [24, 'e3d1cdc8c7', '\u0645\u0631\u062d\u0628\u0627'],
  [25, '4e16754cd83cdf0f', '\u4e16\u754c\ud83c\udf0f'],
  [27, '00417f', '\u0000A\u007f'],
  [28, 'a4a4a4e5', '\u4e2d\u6587'],
  [29, 'd6d0cec49439b133', '\u4e2d\u6587\ud83c\udf0f'],
  [30, 'c7d1b1db', '\ud55c\uae00'],
];

function fixture(assignment, hexParts, suffix = '') {
  const marker = 'var buffer = qrBitBuffer();';
  assert.ok(generator.includes(marker));
  const header = `buffer.put(7,4); buffer.put(${assignment},8);`;
  const module = { exports: {} };
  const source = generator.replace(marker, marker + header).replace('// calc num max data.', `${suffix}\n      // calc num max data.`);
  vm.runInNewContext(source, { module, exports: module.exports });
  const qr = module.exports(5, 'M');
  for (const part of hexParts) qr.addData(Buffer.from(part, 'hex').toString('latin1'), 'Byte');
  qr.make(2);
  const size = qr.getModuleCount();
  let modules = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) modules += qr.isDark(y, x) ? '1' : '0';
  return render({ size, modules });
}

function independent(image) {
  const rgba = new Uint8ClampedArray(image.gray.length * 4);
  for (let i = 0; i < image.gray.length; i++) rgba.set([image.gray[i], image.gray[i], image.gray[i], 255], i * 4);
  return jsQR(rgba, image.width, image.height);
}

async function main() {
  const wasmPath = path.join(root, 'rust-demo/target/wasm32-unknown-unknown/release/rust_qr_demo.wasm');
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath));
  function worker(Decoder = TextDecoder) {
    let response;
    const self = { postMessage: message => { response = message; } };
    vm.runInNewContext(workerSource, {
      self, Uint8Array, TextDecoder: Decoder, fetch: () => Promise.resolve({}),
      WebAssembly: { instantiateStreaming: () => Promise.resolve({ instance }) },
    });
    return async image => {
      await self.onmessage({ data: { id: 1, operation: 'decode', bytes: image.gray, width: image.width, height: image.height } });
      assert.equal(response.error, undefined);
      assert.equal(response.status, 'decoded');
      return response.result;
    };
  }
  const scan = worker();
  for (const [assignment, hex, expected] of cases) {
    const image = fixture(assignment, [hex]);
    const reference = independent(image);
    assert.ok(reference, `ECI ${assignment}: independent decoder`);
    assert.equal(reference.chunks[0].assignmentNumber, assignment);
    assert.equal(Buffer.from(reference.chunks[1].bytes).toString('hex'), hex);
    const result = await scan(image);
    assert.equal(result.textStatus, 'complete', `ECI ${assignment} status`);
    assert.equal(result.text, expected, `ECI ${assignment} text`);
    assert.equal(result.segments[0].assignment, assignment);
    assert.equal(Buffer.from(result.segments[1].bytes).toString('hex'), hex);
  }
  for (const [assignment, hex] of [[5, 'a5'], [8, 'a1'], [9, 'ae'], [10, 'a1'], [13, 'db'], [20, '82'], [25, 'd83c'], [27, '80'], [28, '81'], [29, 'ff'], [30, 'ff']]) {
    const result = await scan(fixture(assignment, [hex]));
    assert.equal(result.textStatus, 'invalid_text', `ECI ${assignment} invalid bytes`);
    assert.equal(result.text, null);
    assert.equal(Buffer.from(result.segments[1].bytes).toString('hex'), hex);
  }
  const reserved = await scan(fixture(14, ['41']));
  assert.equal(reserved.textStatus, 'unsupported_eci');
  assert.equal(reserved.reportedEci, 14);
  assert.equal(Buffer.from(reserved.segments[1].bytes).toString('hex'), '41');
  const partial = await scan(fixture(5, ['41a5']));
  assert.equal(partial.textStatus, 'invalid_text');
  assert.equal(partial.text, null, 'an invalid byte must not return partial text');
  const split = await scan(fixture(20, ['8a', 'bf']));
  assert.equal(split.text, '\u6f22', 'a Shift_JIS character may span adjacent byte segments');
  assert.equal(split.segments.length, 3);
  const utf16split = await scan(fixture(25, ['d83c', 'df0f']));
  assert.equal(utf16split.text, '\ud83c\udf0f', 'a UTF-16 surrogate pair may span byte segments');
  const utf16bom = await scan(fixture(25, ['feff0041']));
  assert.equal(utf16bom.text, '\ufeffA', 'the UTF-16BE byte-order mark is preserved');

  // QR Kanji for 漢 followed by a byte segment must not reset the active ECI.
  const suffix = 'buffer.put(8,4); buffer.put(1,8); buffer.put(1855,13); buffer.put(4,4); buffer.put(1,8); buffer.put(66,8);';
  const mixed = await scan(fixture(26, ['41'], suffix));
  assert.equal(mixed.text, 'A\u6f22B');
  assert.deepEqual(Array.from(mixed.segments, part => part.mode), ['eci', 'byte', 'kanji', 'byte']);

  // WHATWG Shift_JIS intentionally maps this byte pair differently from some codecs.
  const mapping = await scan(fixture(20, ['8160']));
  assert.equal(mapping.text, '\uff5e');
  const windowsMapping = await scan(fixture(23, ['80818d9d9f']));
  assert.equal(windowsMapping.text, '\u20ac\u0081\u008d\u009d\u0178');
  function LimitedDecoder(label, options) {
    if (label === 'shift_jis') throw new RangeError('unsupported in test runtime');
    return new TextDecoder(label, options);
  }
  const limited = worker(LimitedDecoder);
  const unavailable = await limited(fixture(20, ['8abf']));
  assert.equal(unavailable.textStatus, 'unsupported_eci');
  assert.equal(Buffer.from(unavailable.segments[1].bytes).toString('hex'), '8abf');
  const unavailableKanji = await limited(fixture(26, ['41'], suffix));
  assert.equal(unavailableKanji.textStatus, 'unsupported_kanji');
  assert.equal(unavailableKanji.text, null);
  console.log('PASS: independent ECI byte fixtures, strict failures, split characters, Kanji, and unavailable decoders');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
