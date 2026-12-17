'use strict';

// Synchronous QR encoding for the generator pages, through the shared engine (rust-demo/qr_engine.wasm).
// Call load() once and wait for it; make() then returns immediately, so redraws inside the four-second
// validity window never wait on a worker. The returned object keeps the small interface the pages use.
const QrEncoder = (() => {
  const Loader = typeof QrEngineLoader !== 'undefined' ? QrEngineLoader : require('./rust-demo/engine-loader.js');
  const LEVELS = { L: 0, M: 1, Q: 2, H: 3 };
  let engine = null;
  let loading = null;

  // For hosts that instantiate the module themselves (the Node tests).
  function use(exports) { engine = Loader.check(exports); }

  function load() {
    if (engine) return Promise.resolve();
    if (!loading) {
      loading = Loader.load('rust-demo/qr_engine.wasm').then(
        exports => { engine = exports; },
        error => { loading = null; throw error; });
    }
    return loading;
  }

  // options: text, ecc ('L' | 'M' | 'Q' | 'H'), mask (0 to 7, or undefined for automatic), minVersion, maxVersion.
  function make({ text, ecc = 'M', mask, minVersion = 1, maxVersion = 40 }) {
    if (!engine) throw new Error('QR engine is still loading.');
    if (!(ecc in LEVELS)) throw new Error('Choose an error correction level.');
    if (mask !== undefined && !(Number.isInteger(mask) && mask >= 0 && mask <= 7)) throw new Error('Mask pattern must be 0 to 7.');
    const bytes = new TextEncoder().encode(text);
    const ptr = engine.input_buffer(bytes.length);
    if (!ptr) throw new Error('Content is too long. Shorten it and try again.');
    new Uint8Array(engine.memory.buffer, ptr, bytes.length).set(bytes);
    const size = engine.generate_with(LEVELS[ecc], mask === undefined ? -1 : mask, minVersion, maxVersion);
    if (!size) throw new Error('This content does not fit a QR code with these settings.');
    const modules = new Uint8Array(engine.memory.buffer, engine.output_ptr(), engine.output_len()).slice();
    const usedMask = engine.output_mask(), version = engine.output_version();
    return {
      getModuleCount: () => size,
      isDark: (row, column) => modules[row * size + column] === 1,
      getMaskPattern: () => usedMask,
      getVersion: () => version,
    };
  }

  return { load, make, use };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QrEncoder;
