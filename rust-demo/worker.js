'use strict';

let engine;
function loadEngine() {
  if (!engine) {
    // The local build may replace the WASM without changing its URL.
    engine = WebAssembly.instantiateStreaming(fetch('./target/wasm32-unknown-unknown/release/rust_qr_demo.wasm', { cache: 'no-store' }))
      .then(result => {
        const exports = result.instance.exports;
        if (typeof exports.contract_version !== 'function' || exports.contract_version() !== 2 || typeof exports.output_eci !== 'function' || typeof exports.output_has_non_utf8_eci !== 'function') {
          throw new Error('Incompatible QR engine.');
        }
        return exports;
      })
      .catch(() => {
        engine = undefined;
        throw new Error('QR engine unavailable. Build the demo and serve it over localhost.');
      });
  }
  return engine;
}

self.onmessage = async event => {
  const { id, operation, bytes, width, height } = event.data;
  try {
    const wasm = await loadEngine();
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 640 * 640) throw new Error('Invalid input size.');
    const ptr = wasm.input_buffer(bytes.length);
    if (!ptr) throw new Error('Invalid input size.');
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    if (operation === 'generate') {
      const size = wasm.generate();
      if (!size) throw new Error('Enter valid text of at most 600 UTF-8 bytes.');
      const matrix = new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()).slice();
      self.postMessage({ id, size, matrix }, [matrix.buffer]);
    } else if (operation === 'decode') {
      const status = wasm.decode(width, height);
      if (status === -1) throw new Error('Invalid camera frame.');
      if (status === 0) {
        self.postMessage({ id, status: 'no_decodable_symbol', result: null });
        return;
      }
      if (status === 2) {
        self.postMessage({ id, status: 'unsupported_mode', result: null });
        return;
      }
      if (status !== 1) throw new Error('QR decoding failed.');
      const bytes = new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()).slice();
      const encodedEci = wasm.output_eci();
      const reportedEci = encodedEci === 0 ? null : encodedEci - 1;
      let text = null;
      if (!wasm.output_has_non_utf8_eci()) {
        try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch (_) { /* The bytes are still available. */ }
      }
      const result = { version: 2, bytes, text, reportedEci, textStatus: text === null ? 'unavailable' : 'unverified_utf8' };
      self.postMessage({ id, status: 'decoded', result }, [bytes.buffer]);
    } else {
      throw new Error('Unsupported operation.');
    }
  } catch (error) {
    self.postMessage({ id, error: error.message || 'QR engine unavailable.' });
  }
};

// Start loading while the user is reading or entering text; operations share this promise.
loadEngine().catch(() => {});
