'use strict';

const assert = require('node:assert/strict');
const jsQR = require('../vendor/jsqr/jsQR.js');
const { loadCases, render, interpret } = require('./eci_helpers.js');

for (const { matrix, expected } of loadCases()) {
  const { gray, width, height } = render(matrix);
  const rgba = new Uint8ClampedArray(gray.length * 4);
  for (let i = 0; i < gray.length; i++) rgba.set([gray[i], gray[i], gray[i], 255], i * 4);
  const reference = jsQR(rgba, width, height);
  assert.ok(reference, `${matrix.id}: independent reference could not decode the matrix`);
  const events = reference.chunks.map(chunk => {
    if (chunk.type === 'eci') return { mode: 'eci', assignment: chunk.assignmentNumber };
    if (chunk.type === 'byte') return { mode: 'byte', hex: Buffer.from(chunk.bytes).toString('hex') };
    if (chunk.type === 'numeric' || chunk.type === 'alphanumeric') return { mode: chunk.type, text: chunk.text };
    throw new Error(`${matrix.id}: unexpected reference chunk ${chunk.type}`);
  });
  assert.deepEqual(events, expected.events, `${matrix.id}: independent segment and byte mismatch`);
  assert.deepEqual(interpret(expected.events), { textStatus: expected.textStatus, text: expected.text }, `${matrix.id}: expected text policy mismatch`);
}
console.log('PASS: 10 golden matrices independently checked for ordered ECI, segment bytes, and expected text policy');
