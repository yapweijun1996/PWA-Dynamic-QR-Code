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

  // ---- payload text (contract 10): the engine builds it; the request (URL, XML verdict, local times, clock, random
  // bytes) is prepared by the shared payload-request.js that comes with the engine ----
  const { payloadRequest } = typeof QrPayloadRequest !== 'undefined' ? QrPayloadRequest : require('./rust-demo/payload-request.js');

  function put(bytes) {
    const ptr = engine.input_buffer(bytes.length);
    if (!ptr) throw new Error('Content is too long. Shorten it and try again.');
    new Uint8Array(engine.memory.buffer, ptr, bytes.length).set(bytes);
  }

  function payloadResult(status) {
    const text = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, engine.payload_ptr(), engine.payload_len()));
    if (!status) throw new Error(text);
    return text;
  }

  // Only the static page loads the link presets. Pass their checked URLs through
  // the engine's text path to preserve the exact share string and byte limits.
  const links = typeof module !== 'undefined' && module.exports ? require('./link-presets.js') : (typeof QrLinks !== 'undefined' ? QrLinks : null);
  function buildPayload(type, fields) {
    if (!engine) throw new Error('QR engine is still loading.');
    const link = links?.build(type, fields);
    if (link !== undefined) {
      type = 'text';
      fields = { text: link };
    }
    if (type === 'url' && typeof fields.url === 'string') {
      const raw = fields.url.trim();
      const authority = /^(?:[a-z][a-z0-9+.-]*:\/\/|\/\/)?([^/?#]*)/i.exec(raw)[1];
      // Check the address before the URL parser can remove whitespace or repair the slashes.
      if (raw && (!authority || /[\s\\]/.test(authority) || /^https?(?:\/\/|:\/(?!\/))/i.test(raw))) {
        throw new Error('Enter a valid website URL.');
      }
    }
    const { kind, bytes } = payloadRequest(type, fields);
    put(bytes);
    const value = payloadResult(engine.build_payload(kind));
    if (type === 'url' && /^https\.?$|%20/.test(new URL(value).hostname)) {
      throw new Error('Enter a valid website URL.');
    }
    return value;
  }

  // Q1:<base32 of the random bytes>:<expiry in base 36>, valid for four seconds from `now` (whole milliseconds).
  function createDynamicPayload(now, bytes) {
    if (!engine) throw new Error('QR engine is still loading.');
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 64) throw new RangeError('Invalid dynamic code input.');
    put(bytes);
    return payloadResult(engine.dynamic_payload(Number(now)));
  }

  // ---- dot transition plan (contract 11): the engine plans it from the request of the shared dot-plan.js ----
  const { dotPlanRequest, dotPlanResult } = typeof QrDotPlan !== 'undefined' ? QrDotPlan : require('./rust-demo/dot-plan.js');

  // Which dark modules of matrix `from` stay, move or fade on the way to `to` ({ n, cells }); null when there is
  // nothing to animate (a matrix is missing or the sizes differ).
  function planDotTransition(from, to) {
    const request = dotPlanRequest(from, to);
    if (!request) return null;
    if (!engine) throw new Error('QR engine is still loading.');
    put(request);
    if (engine.plan_dots() !== 1) throw new RangeError('Invalid QR matrix.');
    return dotPlanResult(new Uint8Array(engine.memory.buffer, engine.plan_ptr(), engine.plan_len()).slice(), to);
  }

  return { load, make, use, buildPayload, createDynamicPayload, planDotTransition };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QrEncoder;
