'use strict';

// The engine (qr_engine.wasm, see PROVENANCE.md) also interprets ECI text, so this worker only moves bytes.
let engine;
function loadEngine() {
  if (!engine) {
    // The local build may replace the WASM without changing its URL.
    engine = WebAssembly.instantiateStreaming(fetch('./qr_engine.wasm', { cache: 'no-store' }))
      .then(result => {
        const exports = result.instance.exports;
        if (typeof exports.contract_version !== 'function' || exports.contract_version() !== 7 || ['output_eci', 'segments_ptr', 'segments_len', 'text_status', 'text_ptr', 'text_len', 'guessed_present', 'guessed_ptr', 'guessed_len'].some(name => typeof exports[name] !== 'function')) {
          throw new Error('Incompatible QR engine.');
        }
        return exports;
      })
      .catch(() => {
        engine = undefined;
        throw new Error('QR engine unavailable. Serve this directory over localhost and check that qr_engine.wasm is present.');
      });
  }
  return engine;
}

const TEXT_STATUS = ['complete', 'ambiguous', 'binary', 'unsupported_eci', 'invalid_text', 'unsupported_kanji'];
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function readSegments(wasm) {
  const data = new Uint8Array(wasm.memory.buffer, wasm.segments_ptr(), wasm.segments_len());
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const segments = [];
  let offset = 0;
  while (offset < data.length) {
    if (data.length - offset < 5) throw new Error('Invalid QR segment data.');
    const mode = data[offset++], value = view.getUint32(offset, true);
    offset += 4;
    if (mode === 7) {
      if (value > 999999) throw new Error('Invalid QR segment data.');
      segments.push({ mode: 'eci', assignment: value });
      continue;
    }
    if (![1, 2, 4, 8].includes(mode) || value > data.length - offset) throw new Error('Invalid QR segment data.');
    const bytes = data.slice(offset, offset + value);
    offset += value;
    if (mode === 1 || mode === 2) {
      segments.push({ mode: mode === 1 ? 'numeric' : 'alphanumeric', text: Array.from(bytes, byte => String.fromCharCode(byte)).join('') });
    } else {
      segments.push({ mode: mode === 4 ? 'byte' : 'kanji', bytes });
    }
  }
  return segments;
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
      let status = wasm.decode(width, height);
      if (status === -1) throw new Error('Invalid camera frame.');
      if (status === 0) {
        // The engine reads dark-on-light symbols only; retry once with the image inverted
        // so light-on-dark codes work as they did with jsQR's attemptBoth.
        const inverted = new Uint8Array(wasm.memory.buffer, ptr, bytes.length);
        for (let i = 0; i < inverted.length; i++) inverted[i] = 255 - bytes[i];
        status = wasm.decode(width, height);
        if (status === -1) throw new Error('Invalid camera frame.');
      }
      if (status === 0) {
        self.postMessage({ id, status: 'no_decodable_symbol', result: null });
        return;
      }
      if (status === 2) {
        self.postMessage({ id, status: 'unsupported_mode', result: null });
        return;
      }
      if (status !== 1) throw new Error('QR decoding failed.');
      const payload = new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()).slice();
      const encodedEci = wasm.output_eci();
      const reportedEci = encodedEci === 0 ? null : encodedEci - 1;
      const segments = readSegments(wasm);
      const textStatus = TEXT_STATUS[wasm.text_status()];
      const textAt = (ptr, len) => utf8.decode(new Uint8Array(wasm.memory.buffer, ptr, len));
      const result = {
        version: 7, bytes: payload, segments, reportedEci, textStatus,
        text: textStatus === 'complete' ? textAt(wasm.text_ptr(), wasm.text_len()) : null,
        guessedText: wasm.guessed_present() ? textAt(wasm.guessed_ptr(), wasm.guessed_len()) : null,
      };
      const buffers = [payload.buffer, ...segments.filter(segment => segment.bytes).map(segment => segment.bytes.buffer)];
      self.postMessage({ id, status: 'decoded', result }, buffers);
    } else {
      throw new Error('Unsupported operation.');
    }
  } catch (error) {
    self.postMessage({ id, error: error.message || 'QR engine unavailable.' });
  }
};

// Start loading while the user is reading or entering text; operations share this promise.
loadEngine().catch(() => {});
