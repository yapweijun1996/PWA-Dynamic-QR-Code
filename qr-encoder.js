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

  // ---- payload text (contract 10): the engine builds it, this page-side part resolves what the engine cannot ----
  // Mirrors payloadRequest in Pomelo-Stem-Rust (engines/document-media/qr-engine/js/qr-engine.mjs).
  const PAYLOAD_TYPES = { url: 1, text: 2, number: 3, json: 4, xml: 5, email: 6, phone: 7, sms: 8, whatsapp: 9, wifi: 10, vcard: 11, location: 12, event: 13 };
  const FIELD_IDS = { url: 1, text: 2, number: 3, json: 4, xml: 5, email: 6, subject: 7, message: 8, phone: 9, ssid: 10, security: 11,
    password: 12, hidden: 13, name: 14, company: 15, address: 16, latitude: 17, longitude: 18, title: 19, start: 20, end: 21, location: 22 };
  const HOST_IDS = { url_href: 32, xml_check: 33, start_ms: 34, end_ms: 35, now_ms: 36, uid: 37 };
  // JavaScript trim() and \s: U+FEFF is white space, U+0085 is not.
  const JS_SPACE = /^[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$/g;

  function hasLoneSurrogate(text) {
    for (let i = 0; i < text.length; i++) {
      const unit = text.charCodeAt(i);
      if (unit >= 0xd800 && unit <= 0xdbff) {
        const next = text.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) i++; else return true;
      } else if (unit >= 0xdc00 && unit <= 0xdfff) return true;
    }
    return false;
  }

  function normalisedUrl(raw) {
    try { return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).href; } catch (_) { return ''; }
  }

  function xmlVerdict(text) {
    if (typeof DOMParser === 'undefined') return 'unavailable';
    const errors = new DOMParser().parseFromString(text, 'application/xml').getElementsByTagName('parsererror');
    const namespaces = ['http://www.w3.org/1999/xhtml', 'http://www.mozilla.org/newlayout/xml/parsererror.xml'];
    return Array.from(errors).some(node => namespaces.includes(node.namespaceURI)) ? 'invalid' : 'ok';
  }

  // Epoch milliseconds of a local date and time, or null when that local time does not exist.
  function localTime(year, month, day, hour, minute) {
    const date = new Date(year, month - 1, day, hour, minute);
    const valid = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      && date.getHours() === hour && date.getMinutes() === minute;
    return valid ? date.getTime() : null;
  }

  function payloadRequest(type, fields) {
    const records = [];
    const add = (id, value) => {
      const bytes = value instanceof Uint8Array ? value : new TextEncoder().encode(value);
      const record = new Uint8Array(5 + bytes.length);
      record[0] = id;
      new DataView(record.buffer).setUint32(1, bytes.length, true);
      record.set(bytes, 5);
      records.push(record);
    };
    for (const [name, id] of Object.entries(FIELD_IDS)) {
      const value = fields[name];
      if (name === 'hidden') { if (value) add(id, 'true'); continue; }
      if (typeof value !== 'string') continue;
      if (hasLoneSurrogate(value)) throw new Error('Text contains an invalid Unicode character.');
      add(id, value);
    }
    const text = name => (typeof fields[name] === 'string' ? fields[name] : '').replace(JS_SPACE, '');
    if (type === 'url' && text('url')) add(HOST_IDS.url_href, normalisedUrl(text('url')));
    if (type === 'xml' && text('xml') && !/<!DOCTYPE/i.test(text('xml'))) add(HOST_IDS.xml_check, xmlVerdict(text('xml')));
    if (type === 'event') {
      for (const [name, id] of [['start', HOST_IDS.start_ms], ['end', HOST_IDS.end_ms]]) {
        const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text(name));
        const ms = match && localTime(...match.slice(1).map(Number));
        if (match && ms !== null) add(id, String(ms));
      }
      add(HOST_IDS.now_ms, String(Date.now()));
      add(HOST_IDS.uid, crypto.getRandomValues(new Uint8Array(16)));
    }
    if (!records.length) add(FIELD_IDS.url, '');   // the input buffer cannot be empty
    const bytes = new Uint8Array(records.reduce((sum, record) => sum + record.length, 0));
    let offset = 0;
    for (const record of records) { bytes.set(record, offset); offset += record.length; }
    return { kind: PAYLOAD_TYPES[type] ?? 0, bytes };
  }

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

  // The text to encode for a content type (url, text, number, json, xml, email, phone, sms, whatsapp, wifi,
  // vcard, location, event) from the strings the user typed. Throws an Error whose message is shown to the user.
  function buildPayload(type, fields) {
    if (!engine) throw new Error('QR engine is still loading.');
    const { kind, bytes } = payloadRequest(type, fields);
    put(bytes);
    return payloadResult(engine.build_payload(kind));
  }

  // Q1:<base32 of the random bytes>:<expiry in base 36>, valid for four seconds from `now` (whole milliseconds).
  function createDynamicPayload(now, bytes) {
    if (!engine) throw new Error('QR engine is still loading.');
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 64) throw new RangeError('Invalid dynamic code input.');
    put(bytes);
    return payloadResult(engine.dynamic_payload(Number(now)));
  }

  return { load, make, use, buildPayload, createDynamicPayload };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QrEncoder;
