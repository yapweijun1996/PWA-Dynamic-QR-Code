'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const directory = path.resolve(__dirname, '../rust-demo');
module.exports = function runQrWorker(globals) {
  const context = vm.createContext(globals);
  function run(file) {
    const filename = path.join(directory, file);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  context.importScripts = run;
  run('worker.js');
};
