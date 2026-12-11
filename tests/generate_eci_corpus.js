'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const check = process.argv.includes('--check');
if (process.argv.slice(2).some(arg => arg !== '--check')) {
  console.error('Usage: node tests/generate_eci_corpus.js [--check]');
  process.exit(2);
}
const root = path.resolve(__dirname, '..');
const run = spawnSync(process.platform === 'win32' ? 'cargo.exe' : 'cargo', [
  'run', '--example', 'eci_fixture_generator', '--release', '--locked',
], { cwd: path.join(root, 'rust-demo'), encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 });
if (run.error || run.status !== 0) {
  console.error(run.error?.message || run.stderr || 'Fixture generator failed.');
  process.exit(2);
}
let generated;
try { generated = JSON.stringify(JSON.parse(run.stdout), null, 2) + '\n'; }
catch (error) { console.error(`Invalid fixture generator output: ${error.message}`); process.exit(2); }
const target = path.join(root, 'tests/fixtures/eci-matrices.json');
if (check) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== generated) {
    console.error('Generated ECI matrices do not match the checked-in fixtures.');
    process.exit(1);
  }
  console.log('PASS: generated ECI matrices match the checked-in fixtures');
} else {
  fs.writeFileSync(target, generated, 'utf8');
  console.log('Generated ECI matrices. Review the diff and run node tests/test_eci_corpus.js.');
}
