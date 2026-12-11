'use strict';

const jsQR = require('../../vendor/jsqr/jsQR.js');
const { normalizeEvents, interpret } = require('../eci_helpers.js');

// Test oracle for this corpus only; it is not the Rust demo's decoder.
module.exports = async function createAdapter() {
  return {
    async decode({ gray, width, height }) {
      const rgba = new Uint8ClampedArray(gray.length * 4);
      for (let i = 0; i < gray.length; i++) rgba.set([gray[i], gray[i], gray[i], 255], i * 4);
      const decoded = jsQR(rgba, width, height);
      if (!decoded) return { status: 'not_found' };
      const events = decoded.chunks.map(chunk => {
        if (chunk.type === 'eci') return { mode: 'eci', assignment: chunk.assignmentNumber };
        if (chunk.type === 'byte') return { mode: 'byte', bytes: Uint8Array.from(chunk.bytes) };
        if (chunk.type === 'numeric' || chunk.type === 'alphanumeric') return { mode: chunk.type, text: chunk.text };
        throw new Error(`unsupported reference chunk: ${chunk.type}`);
      });
      return { status: 'decoded', events, ...interpret(normalizeEvents(events)) };
    },
  };
};
