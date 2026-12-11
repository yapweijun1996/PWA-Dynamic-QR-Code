'use strict';

const assert = require('node:assert/strict');
const matrices = require('./fixtures/eci-matrices.json');
const expectations = require('./fixtures/eci-expectations.json');

function loadCases() {
  assert.equal(matrices.schemaVersion, 1);
  assert.equal(expectations.schemaVersion, 1);
  assert.equal(matrices.generator, 'qrcodegen 1.8.0');
  assert.equal(matrices.qrVersion, 5);
  assert.equal(matrices.ecc, 'M');
  assert.equal(matrices.mask, 2);
  const expected = new Map(expectations.samples.map(sample => [sample.id, sample]));
  assert.equal(expected.size, expectations.samples.length, 'duplicate expected sample ID');
  assert.equal(new Set(matrices.samples.map(sample => sample.id)).size, matrices.samples.length, 'duplicate matrix ID');
  assert.equal(matrices.samples.length, expected.size, 'matrix and expectation counts differ');
  return matrices.samples.map(sample => {
    assert.ok(expected.has(sample.id), `unexpected sample ${sample.id}`);
    assert.equal(sample.size, 37);
    assert.match(sample.modules, /^[01]+$/);
    assert.equal(sample.modules.length, sample.size * sample.size);
    return { matrix: sample, expected: expected.get(sample.id) };
  });
}

function render(matrix) {
  const scale = 6, quiet = 4, width = (matrix.size + quiet * 2) * scale;
  const gray = new Uint8Array(width * width).fill(255);
  for (let y = 0; y < matrix.size; y++) for (let x = 0; x < matrix.size; x++) {
    if (matrix.modules[y * matrix.size + x] !== '1') continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      gray[((y + quiet) * scale + dy) * width + (x + quiet) * scale + dx] = 0;
    }
  }
  return { gray, width, height: width };
}

function normalizeEvents(events) {
  assert.ok(Array.isArray(events), 'ordered segment events are required');
  return events.map(event => {
    if (event.mode === 'eci') {
      assert.ok(Number.isInteger(event.assignment), 'ECI assignment must be an integer');
      return { mode: 'eci', assignment: event.assignment };
    }
    if (event.mode === 'byte') {
      assert.ok(event.bytes instanceof Uint8Array || Buffer.isBuffer(event.bytes), 'byte segments must contain bytes');
      return { mode: 'byte', hex: Buffer.from(event.bytes).toString('hex') };
    }
    if (event.mode === 'numeric' || event.mode === 'alphanumeric') {
      assert.equal(typeof event.text, 'string');
      return { mode: event.mode, text: event.text };
    }
    throw new Error(`unsupported segment event: ${event.mode}`);
  });
}

// This deliberately implements only the small set of encodings in the golden cases.
function interpret(events) {
  let assignment = null, text = '';
  const forbiddenAscii = new Set('#$@[\\]^`{|}~'.split('').map(char => char.charCodeAt(0)));
  for (const event of events) {
    if (event.mode === 'eci') { assignment = event.assignment; continue; }
    if (event.mode === 'numeric' || event.mode === 'alphanumeric') { text += event.text; continue; }
    const bytes = Buffer.from(event.hex, 'hex');
    if (assignment === null) return { textStatus: 'ambiguous', text: null };
    if (assignment === 899) return { textStatus: 'binary', text: null };
    if (assignment === 3) { text += bytes.toString('latin1'); continue; }
    if (assignment === 170) {
      assert.ok([...bytes].every(byte => byte >= 0x20 && byte <= 0x7e && !forbiddenAscii.has(byte)));
      text += bytes.toString('ascii');
      continue;
    }
    if (assignment === 26) {
      try { text += new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
      catch (_) { return { textStatus: 'invalid_text', text: null }; }
      continue;
    }
    return { textStatus: 'unsupported_eci', text: null };
  }
  return { textStatus: 'complete', text };
}

module.exports = { loadCases, render, normalizeEvents, interpret };
