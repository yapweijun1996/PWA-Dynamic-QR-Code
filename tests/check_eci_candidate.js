'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadCases, render, normalizeEvents } = require('./eci_helpers.js');

async function main() {
  if (process.argv.length !== 3) {
    throw new Error('Usage: node tests/check_eci_candidate.js <adapter-path>');
  }
  const createAdapter = require(path.resolve(process.argv[2]));
  const adapter = await createAdapter();
  assert.equal(typeof adapter.decode, 'function', 'adapter must provide decode');
  let failed = 0;
  try {
    for (const { matrix, expected } of loadCases()) {
      let result;
      try { result = await adapter.decode(render(matrix)); }
      catch (error) {
        failed++;
        console.log(`FAIL ${matrix.id}: decoder error: ${error.message}`);
        continue;
      }
      const issues = [];
      if (!result || result.status === 'not_found') {
        issues.push('valid symbol was not decoded');
      } else {
        if (result.status !== 'decoded') issues.push(`status ${result.status} != decoded`);
        try { assert.deepEqual(normalizeEvents(result.events), expected.events); }
        catch (_) { issues.push('ordered segment events or bytes differ'); }
        if (result.textStatus !== expected.textStatus) issues.push(`textStatus ${result.textStatus} != ${expected.textStatus}`);
        if (result.text !== expected.text) issues.push('text differs from expected policy');
        if (result.flattenedBytes instanceof Uint8Array) {
          const expectedBytes = Buffer.concat(expected.events.flatMap(event => {
            if (event.mode === 'byte') return [Buffer.from(event.hex, 'hex')];
            if (event.mode === 'numeric' || event.mode === 'alphanumeric') return [Buffer.from(event.text, 'ascii')];
            return [];
          }));
          if (!Buffer.from(result.flattenedBytes).equals(expectedBytes)) issues.push('flattened payload bytes differ');
        }
      }
      if (issues.length) { failed++; console.log(`FAIL ${matrix.id}: ${issues.join('; ')}`); }
      else console.log(`PASS ${matrix.id}`);
    }
  } finally {
    if (typeof adapter.close === 'function') await adapter.close();
  }
  console.log(`${loadCases().length - failed}/${loadCases().length} cases passed`);
  if (failed) process.exitCode = 1;
}

main().catch(error => { console.error(error.message); process.exitCode = 2; });
