'use strict';

let engine;
function loadEngine() {
  if (!engine) {
    // The local build may replace the WASM without changing its URL.
    engine = WebAssembly.instantiateStreaming(fetch('./target/wasm32-unknown-unknown/release/rust_qr_demo.wasm', { cache: 'no-store' }))
      .then(result => {
        const exports = result.instance.exports;
        if (typeof exports.contract_version !== 'function' || exports.contract_version() !== 4 || typeof exports.output_eci !== 'function' || typeof exports.segments_ptr !== 'function' || typeof exports.segments_len !== 'function') {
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

// Only decode explicitly supported ECIs; adjacent byte segments share a stream.
function interpretSegments(segments) {
  let assignment = null, text = '', pending = [];
  const labels = {
    20: 'shift_jis', 21: 'windows-1250', 22: 'windows-1251',
    24: 'windows-1256', 25: 'utf-16be',
    26: 'utf-8', 28: 'big5', 29: 'gb18030', 30: 'euc-kr',
  };
  function decodeLabel(label, bytes, unsupportedStatus) {
    let decoder;
    try { decoder = new TextDecoder(label, { fatal: true, ignoreBOM: true }); }
    catch (_) { return unsupportedStatus; }
    try { text += decoder.decode(bytes); }
    catch (_) { return 'invalid_text'; }
    return null;
  }
  function flush() {
    if (!pending.length) return null;
    const length = pending.reduce((sum, bytes) => sum + bytes.length, 0);
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const part of pending) { bytes.set(part, offset); offset += part.length; }
    pending = [];
    if (assignment === null) return 'ambiguous';
    if (assignment === 899) return 'binary';
    if (assignment === 1 || assignment === 3) { text += Array.from(bytes, byte => String.fromCharCode(byte)).join(''); return null; }
    if (assignment === 23) {
      // Node and browser decoders can disagree; use the WHATWG windows-1252 index.
      const c1 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
      text += Array.from(bytes, byte => byte >= 0x80 && byte <= 0x9f ? c1[byte - 0x80] : String.fromCharCode(byte)).join('');
      return null;
    }
    if (assignment === 27) {
      if (bytes.some(byte => byte > 0x7f)) return 'invalid_text';
      text += Array.from(bytes, byte => String.fromCharCode(byte)).join('');
      return null;
    }
    if (assignment === 170) {
      const forbidden = '#$@[\\]^`{|}~';
      if (Array.from(bytes).some(byte => byte < 0x20 || byte > 0x7e || forbidden.includes(String.fromCharCode(byte)))) return 'invalid_text';
      text += Array.from(bytes, byte => String.fromCharCode(byte)).join('');
      return null;
    }
    const label = labels[assignment];
    return label ? decodeLabel(label, bytes, 'unsupported_eci') : 'unsupported_eci';
  }
  for (const segment of segments) {
    if (segment.mode === 'byte') { pending.push(segment.bytes); continue; }
    const error = flush();
    if (error) return { textStatus: error, text: null };
    if (segment.mode === 'eci') assignment = segment.assignment;
    else if (segment.mode === 'kanji') {
      const error = decodeLabel('shift_jis', segment.bytes, 'unsupported_kanji');
      if (error) return { textStatus: error, text: null };
    }
    else text += segment.text;
  }
  const error = flush();
  return error ? { textStatus: error, text: null } : { textStatus: 'complete', text };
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
      const segments = readSegments(wasm);
      const result = { version: 4, bytes, segments, reportedEci, ...interpretSegments(segments) };
      result.guessedText = null;
      if (result.textStatus === 'ambiguous' && reportedEci === null && !segments.some(segment => segment.mode === 'kanji')) {
        try { result.guessedText = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
        catch (_) { /* The undecoded bytes are still available. */ }
      }
      const buffers = [bytes.buffer, ...segments.filter(segment => segment.bytes).map(segment => segment.bytes.buffer)];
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
