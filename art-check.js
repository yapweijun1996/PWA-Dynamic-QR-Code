'use strict';

// Check the actual PNG, including the logo, off the UI thread. The scanner's
// WASM contract caps frames at 640². For larger exports also read every pixel
// at native resolution with the same jsQR library used by the browser tests.
importScripts('rust-demo/engine-loader.js');

function matches(bytes, expected) {
  return bytes?.length === expected.length && expected.every((byte, i) => byte === bytes[i]);
}

function scan(wasm, pixels, side, expected) {
  const ptr = wasm.input_buffer(side * side);
  if (!ptr) return false;
  const gray = new Uint8Array(wasm.memory.buffer, ptr, side * side);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (77 * pixels[i * 4] + 150 * pixels[i * 4 + 1] + 29 * pixels[i * 4 + 2]) >> 8;
  }
  return wasm.decode(side, side) === 1 &&
    matches(new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()), expected);
}

async function verify(blob, value, modules) {
  const expected = new TextEncoder().encode(value);
  const wasm = await QrEngineLoader.load('rust-demo/qr_engine.wasm');
  const image = await createImageBitmap(blob);
  try {
    const side = image.width;
    const canvas = new OffscreenCanvas(side, side);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    function pixels(size) {
      ctx.drawImage(image, 0, 0, size, size);
      return ctx.getImageData(0, 0, size, size).data;
    }
    if (side > 640) {
      importScripts('vendor/jsqr/jsQR.js');
      const result = jsQR(pixels(side), side, side, { inversionAttempts: 'dontInvert' });
      if (!matches(result?.binaryData, expected)) return false;
    }
    const frame = Math.min(side, 640);
    // At least four pixels per module even for Create's densest grids.
    const small = modules + 8 > 236 / 4 ? 384 : 236;
    return scan(wasm, pixels(frame), frame, expected) && scan(wasm, pixels(small), small, expected);
  } finally {
    image.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await verify(data.blob, data.value, data.modules));
  } catch {
    self.postMessage(false);
  }
};
