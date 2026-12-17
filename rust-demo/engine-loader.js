'use strict';

// Loads qr_engine.wasm and checks its contract. The scanner worker (importScripts) and the
// generator pages (script tag) share this file, so the contract number and the required exports
// live in one place. See PROVENANCE.md for the module itself.
const QrEngineLoader = (() => {
  const CONTRACT_VERSION = 11;
  const REQUIRED = [
    'input_buffer', 'output_ptr', 'output_len',
    'generate', 'generate_with', 'output_mask', 'output_version',
    'decode', 'output_eci', 'segments_ptr', 'segments_len',
    'text_status', 'text_ptr', 'text_len', 'guessed_present', 'guessed_ptr', 'guessed_len',
    'build_payload', 'payload_ptr', 'payload_len', 'dynamic_payload', 'classify_dynamic',
    'plan_dots', 'plan_ptr', 'plan_len',
  ];

  function check(exports) {
    if (!exports || !exports.memory || typeof exports.contract_version !== 'function'
      || exports.contract_version() !== CONTRACT_VERSION
      || REQUIRED.some(name => typeof exports[name] !== 'function')) {
      throw new Error('Incompatible QR engine.');
    }
    return exports;
  }

  // The local build may replace the WASM without changing its URL, so skip the HTTP cache;
  // the service worker still answers offline.
  function load(url) {
    return WebAssembly.instantiateStreaming(fetch(url, { cache: 'no-store' }))
      .then(result => check(result.instance.exports));
  }

  return { CONTRACT_VERSION, check, load };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QrEngineLoader;
