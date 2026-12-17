'use strict';

// Loads the shipped qr_engine.wasm into the page-side encoder, the way the browser does after load().
const fs = require('node:fs');
const path = require('node:path');
const QrEncoder = require('../qr-encoder.js');

const bytes = fs.readFileSync(path.resolve(__dirname, '../rust-demo/qr_engine.wasm'));
QrEncoder.use(new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports);
module.exports = QrEncoder;
