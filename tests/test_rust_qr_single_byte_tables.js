'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const reference = require('./fixtures/eci-single-byte-hashes.json');

const source = fs.readFileSync(path.join(__dirname, '../rust-demo/worker.js'), 'utf8');
const context = { self: {}, Uint8Array, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
vm.runInNewContext(source, context);
assert.equal(reference.schemaVersion, 1);
for (const { assignment, encoding, sha256 } of reference.cases) {
  const values = [];
  for (let byte = 0; byte < 256; byte++) {
    const result = context.interpretSegments([
      { mode: 'eci', assignment }, { mode: 'byte', bytes: Uint8Array.of(byte) },
    ]);
    if (result.textStatus === 'invalid_text') {
      assert.equal(result.text, null);
      values.push(-1);
    } else {
      assert.equal(result.textStatus, 'complete', `${encoding} byte ${byte}`);
      assert.equal([...result.text].length, 1, `${encoding} byte ${byte}`);
      values.push(result.text.codePointAt(0));
    }
  }
  const actual = crypto.createHash('sha256').update(JSON.stringify(values)).digest('hex');
  assert.equal(actual, sha256, `${encoding} (ECI ${assignment}) differs from the independent Unicode reference`);
}
const reserved = context.interpretSegments([{ mode: 'eci', assignment: 14 }, { mode: 'byte', bytes: Uint8Array.of(65) }]);
assert.equal(reserved.textStatus, 'unsupported_eci');
assert.equal(reserved.text, null);
console.log(`PASS: all 256 byte values match Unicode for ${reference.cases.length} ECI assignments`);
