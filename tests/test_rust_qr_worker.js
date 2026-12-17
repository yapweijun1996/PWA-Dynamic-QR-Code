'use strict';

const assert = require('node:assert/strict');
const runQrWorker = require('./run_qr_worker.js');

function worker(instantiateStreaming) {
  const messages = [];
  const self = { postMessage: message => messages.push(message) };
  const memory = new WebAssembly.Memory({ initial: 1 });
  new Uint8Array(memory.buffer)[8] = 1;
  const exports = { memory, contract_version: () => 11, input_buffer: () => 1, generate: () => 1, output_ptr: () => 8, output_len: () => 1, output_eci: () => 0, segments_ptr: () => 0, segments_len: () => 0,
    text_status: () => 0, text_ptr: () => 0, text_len: () => 0, guessed_present: () => 0, guessed_ptr: () => 0, guessed_len: () => 0,
    generate_with: () => 1, output_mask: () => 0, output_version: () => 1, decode: () => 0,
    build_payload: () => 1, payload_ptr: () => 0, payload_len: () => 0, dynamic_payload: () => 1, classify_dynamic: () => 3, plan_dots: () => 1, plan_ptr: () => 0, plan_len: () => 0 };
  let fetches = 0;
  runQrWorker({
    self, Uint8Array, TextDecoder,
    fetch: (_, options) => { assert.equal(options.cache, 'no-store'); fetches++; return Promise.resolve({}); },
    WebAssembly: { instantiateStreaming: response => instantiateStreaming(response, exports) },
  });
  return { self, messages, exports, fetchCount: () => fetches };
}

async function main() {
  let finish;
  const delayed = new Promise(resolve => { finish = resolve; });
  const concurrent = worker((_, exports) => delayed.then(() => ({ instance: { exports } })));
  assert.equal(concurrent.fetchCount(), 1, 'worker should start preloading immediately');
  const first = concurrent.self.onmessage({ data: { id: 1, operation: 'generate', bytes: new Uint8Array([65]) } });
  const second = concurrent.self.onmessage({ data: { id: 2, operation: 'generate', bytes: new Uint8Array([66]) } });
  assert.equal(concurrent.fetchCount(), 1, 'operations must share the in-flight initialization');
  finish();
  await Promise.all([first, second]);
  assert.deepEqual(concurrent.messages.map(message => message.id), [1, 2]);
  assert.ok(concurrent.messages.every(message => message.size === 1 && message.matrix[0] === 1));

  const classified = worker((_, exports) => Promise.resolve({ instance: { exports } }));
  await classified.self.onmessage({ data: { id: 9, operation: 'classify', bytes: new Uint8Array([81]), now: 5 } });
  assert.equal(JSON.stringify(classified.messages), '[{"id":9,"status":"valid"}]', 'the worker reports the engine classification by name');

  let attempts = 0;
  const retry = worker((_, exports) => ++attempts === 1
    ? Promise.reject(new Error('network failure'))
    : Promise.resolve({ instance: { exports } }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(retry.fetchCount(), 1);
  await retry.self.onmessage({ data: { id: 3, operation: 'generate', bytes: new Uint8Array([65]) } });
  assert.equal(retry.fetchCount(), 2, 'a failed background load must be retried');
  assert.equal(retry.messages[0].size, 1);

  let versions = 0;
  const incompatible = worker((_, exports) => Promise.resolve({
    instance: { exports: ++versions === 1 ? { ...exports, contract_version: () => 0 } : exports },
  }));
  await new Promise(resolve => setImmediate(resolve));
  await incompatible.self.onmessage({ data: { id: 4, operation: 'generate', bytes: new Uint8Array([65]) } });
  assert.equal(incompatible.fetchCount(), 2, 'an incompatible engine must be retried');
  assert.equal(incompatible.messages[0].size, 1);
  const malformed = worker((_, exports) => Promise.resolve({ instance: { exports } }));
  malformed.exports.decode = () => 1;
  malformed.exports.output_len = () => 0;
  malformed.exports.segments_ptr = () => 12;
  const segmentBytes = new Uint8Array(malformed.exports.memory.buffer, 12, 8);
  for (const [id, bytes] of [[5, [4, 1]], [6, [4, 9, 0, 0, 0]], [7, [9, 0, 0, 0, 0]]]) {
    segmentBytes.fill(0);
    segmentBytes.set(bytes);
    malformed.exports.segments_len = () => bytes.length;
    await malformed.self.onmessage({ data: { id, operation: 'decode', bytes: new Uint8Array([0]), width: 1, height: 1 } });
    assert.equal(malformed.messages.at(-1).error, 'Invalid QR segment data.');
  }
  console.log('PASS: WASM preloading, shared initialization, and retry after loading or version failure');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
