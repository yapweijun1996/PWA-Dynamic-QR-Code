'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function main() {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      hidden: false, disabled: false, textContent: '', value: '', listeners: {},
      addEventListener(type, listener) { this.listeners[type] = listener; },
      querySelector() { return { disabled: false }; },
      getContext() {
        return {
          drawImage(video, ...rect) { assert.deepEqual(rect, [0, 185, 360, 270, 0, 0, 360, 270]); },
          getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        };
      },
      play: async () => {}, readyState: 2, videoWidth: 360, videoHeight: 640,
      getBoundingClientRect: () => ({ width: 400, height: 300 }),
    });
    return elements.get(id);
  }
  let worker, nextFrame, stopped = 0, timestamp = 0;
  const statuses = [];
  class FakeWorker {
    constructor(url) { assert.equal(url, 'worker.js?v=contract-11'); worker = this; }
    postMessage({ id }) {
      const status = statuses.shift();
      assert.ok(status, 'test must provide a status for each frame');
      queueMicrotask(() => this.onmessage({ data: { id, status, result: null } }));
    }
  }
  const document = { getElementById: element, addEventListener() {}, hidden: false };
  const stream = { getTracks: () => [{ stop: () => { stopped++; } }] };
  const source = ['../qr-camera.js', '../rust-demo/demo.js'].map(file => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n');
  vm.runInNewContext(source, {
    QrI18n: require('../i18n.js'),
    document, window: { addEventListener() {} }, Worker: FakeWorker,
    navigator: { mediaDevices: { getUserMedia: async () => stream } },
    requestAnimationFrame: fn => { nextFrame = fn; return 1; }, cancelAnimationFrame() { nextFrame = null; },
    TextEncoder, TextDecoder, Uint8Array, Map, Promise,
  });
  assert.ok(worker);
  await element('start').listeners.click();
  async function frame(status) {
    statuses.push(status);
    const run = nextFrame;
    assert.equal(typeof run, 'function');
    timestamp += 200;
    await run(timestamp);
  }
  await frame('unsupported_mode');
  await frame('unsupported_mode');
  assert.equal(stopped, 0, 'two transient frames must not stop the camera');
  await frame('no_decodable_symbol');
  await frame('unsupported_mode');
  await frame('unsupported_mode');
  assert.equal(stopped, 0, 'a nonmatching frame resets the count');
  await frame('unsupported_mode');
  assert.equal(stopped, 1);
  assert.equal(element('scan-status').textContent, 'This QR code uses a format this scanner does not support.');
  assert.equal(element('result-panel').hidden, true);
  console.log('PASS: unsupported-mode warning requires three consecutive frames and resets on a blank frame');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
