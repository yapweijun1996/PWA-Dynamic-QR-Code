'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Adapts the current worker's ordered segment and text result.
module.exports = async function createAdapter() {
  const root = path.resolve(__dirname, '../..');
  const wasmPath = path.join(root, 'rust-demo/target/wasm32-unknown-unknown/release/rust_qr_demo.wasm');
  if (!fs.existsSync(wasmPath)) throw new Error('Build the Rust/WASM demo before testing the current adapter.');
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath));
  let response;
  const self = { postMessage: message => { response = message; } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'rust-demo/worker.js'), 'utf8'), {
    self, Uint8Array, TextDecoder,
    fetch: () => Promise.resolve({}),
    WebAssembly: { instantiateStreaming: () => Promise.resolve({ instance }) },
  });
  return {
    async decode({ gray, width, height }) {
      response = undefined;
      await self.onmessage({ data: { id: 1, operation: 'decode', bytes: gray, width, height } });
      if (!response || response.error) throw new Error(response?.error || 'Worker did not respond.');
      if (response.result === null) return { status: 'not_found', reason: response.status };
      return {
        status: 'decoded',
        events: Array.from(response.result.segments),
        textStatus: response.result.textStatus,
        text: response.result.text,
        flattenedBytes: response.result.bytes,
      };
    },
  };
};
