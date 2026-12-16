// Render assets/sample-logo.svg geometry to PNG icons without external tools.
// Usage: node tools/make-icons.js
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const BG = [0x17, 0x48, 0x3a], WHITE = [0xf7, 0xfb, 0xf4], LIME = [0xc9, 0xee, 0xa7];
const SS = 4; // 4x4 supersampling

// Colour of the logo at logo-space point (u, v) on a 64x64 canvas, or null when transparent.
function logoColor(u, v, full) {
  if (!full) { // rounded square, rx = 18
    const cx = Math.min(Math.max(u, 18), 46), cy = Math.min(Math.max(v, 18), 46);
    if ((u - cx) ** 2 + (v - cy) ** 2 > 18 * 18) return null;
  }
  if (Math.hypot(u - 47, v - 17) <= 3.5) return LIME;
  // Handle: segment (36.5,36.5)-(45,45), width 6, round caps.
  const ax = 36.5, ay = 36.5, bx = 45, by = 45;
  const t = Math.min(1, Math.max(0, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  if (Math.hypot(u - (ax + t * (bx - ax)), v - (ay + t * (by - ay))) <= 3) return LIME;
  if (Math.abs(Math.hypot(u - 30, v - 30) - 12) <= 2.75) return WHITE;
  return BG;
}

function render(size, maskable) {
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4); // filter byte 0 + RGBA
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        let u = (x + (sx + 0.5) / SS) / size * 64, v = (y + (sy + 0.5) / SS) / size * 64;
        if (maskable) { u = 32 + (u - 32) / 0.68; v = 32 + (v - 32) / 0.68; }
        const c = logoColor(u, v, maskable) || (maskable ? BG : null);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
      }
      const n = SS * SS, o = 1 + x * 4;
      if (a) { row[o] = Math.round(r / a); row[o + 1] = Math.round(g / a); row[o + 2] = Math.round(b / a); }
      row[o + 3] = Math.round(255 * a / n);
    }
    rows.push(row);
  }
  return png(size, size, Buffer.concat(rows));
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}
function png(w, h, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const out = path.join(__dirname, '..', 'assets', 'icons');
fs.mkdirSync(out, { recursive: true });
for (const [name, size, maskable] of [
  ['icon-192.png', 192, false], ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
  fs.writeFileSync(path.join(out, name), render(size, maskable));
  console.log('wrote', name);
}
