'use strict';

// Draw in module coordinates. Keep the quiet zone and every grid line on whole pixels.
const QrArt = (() => {
  // All four selectable inks are dark. Keep that ink for the structure and use
  // two contrasting dark accents on a pale ground for each style.
  const palettes = {
    plain: ['#fff'],
    reed: ['#f3faf4', '#007565', '#b34921'],
    petal: ['#fff6f1', '#8a2351', '#b63840'],
    prism: ['#f7f8ff', '#4b37a2', '#005970'],
  };

  // Alignment centres are spaced back from the last one, except for the
  // first at 6. The three corners occupied by finders do not have one.
  function structure(n) {
    const fixed = new Uint8Array(n * n);
    const version = (n - 17) / 4;
    if (version > 1) {
      const count = Math.floor(version / 7) + 2;
      const step = 2 * Math.ceil((n - 13) / (2 * (count - 1)));
      const centres = [6];
      for (let i = 0; i < count - 1; i++) centres.push(n - 7 - step * i);
      for (const x of centres) for (const y of centres) {
        if ((x === 6 && (y === 6 || y === n - 7)) || (y === 6 && x === n - 7)) continue;
        for (let j = y - 2; j <= y + 2; j++) fixed.fill(1, j * n + x - 2, j * n + x + 3);
      }
    }
    return (x, y) => x === 6 || y === 6 || fixed[y * n + x];
  }

  function paint(ctx, style, ink, n, dark) {
    const [paper, mid, pop] = palettes[style];
    function rect(x, y, w, h, radius, color) {
      ctx.fillStyle = color;
      if (!radius) return ctx.fillRect(x, y, w, h);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
    }
    function facet(x, y, width, flip, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + width, y);
      ctx.lineTo(flip ? x + width : x, y + width);
      ctx.fill();
    }
    const fixed = structure(n);
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      const r = style === 'prism' ? 0 : .3;
      rect(x, y, 7, 7, 0, ink);
      rect(x + 1, y + 1, 5, 5, 0, paper);
      rect(x + 2, y + 2, 3, 3, r, mid);
      if (style === 'reed') rect(x + 3, y + 2, 1, 3, .4, pop);
      if (style === 'prism') facet(x + 2, y + 2, 3, false, pop);
      if (style === 'petal') {
        ctx.fillStyle = pop;
        for (let j = 0; j < 4; j++) {
          ctx.beginPath();
          ctx.arc(x + 3 + Math.floor(j / 2), y + 3 + j % 2, .55, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!dark(y, x) || (x < 7 && (y < 7 || y >= n - 7)) || (y < 7 && x >= n - 7)) continue;
      const flip = (x + y) % 2;
      if (fixed(x, y)) {
        rect(x, y, 1, 1, 0, ink);
      } else if (style === 'reed') {
        let end = y + 1;
        if (y && dark(y - 1, x) && !fixed(x, y - 1)) continue;
        while (end < n && dark(end, x) && !fixed(x, end)) end++;
        const color = end === y + 1 && x % 3 === 0 ? pop : x % 4 < 2 ? ink : mid;
        rect(x + .025, y + .02, .95, end - y - .04, .44, color);
      } else if (style === 'petal') {
        const color = (x * 5 + y * 7) % 13 === 0 ? pop : (x + y) % 8 < 4 ? mid : ink;
        rect(x, y, 1, 1, flip ? [.46, 0] : [0, .46], color);
      } else {
        rect(x, y, 1, 1, 0, ink);
        facet(x, y, 1, flip, (x - 2 * y + 154) % 11 < 5 ? pop : mid);
      }
    }
  }

  function draw(canvas, qr, style, ink, logo) {
    const n = qr.getModuleCount();
    const side = canvas.width;
    const scale = Math.floor(side / (n + 8));
    const inset = Math.floor((side - n * scale) / 2);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = palettes[style][0];
    ctx.fillRect(0, 0, side, side);
    ctx.save();
    ctx.translate(inset, inset);
    ctx.scale(scale, scale);
    if (style === 'plain') {
      ctx.fillStyle = ink;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (qr.isDark(y, x)) ctx.fillRect(x, y, 1, 1);
      }
    } else {
      paint(ctx, style, ink, n, qr.isDark);
    }
    ctx.restore();
    if (logo) {
      const box = Math.floor(n * .18) * scale;
      const ratio = (box - scale) / Math.max(logo.naturalWidth, logo.naturalHeight);
      const width = logo.naturalWidth * ratio, height = logo.naturalHeight * ratio;
      ctx.fillStyle = '#fff';
      ctx.fillRect((side - box) / 2, (side - box) / 2, box, box);
      ctx.drawImage(logo, (side - width) / 2, (side - height) / 2, width, height);
    }
  }
  // A finder and a few modules, never any user data.
  function sample(canvas, style, ink) {
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(12, 12);
    ctx.fillStyle = palettes[style][0];
    ctx.fillRect(0, 0, 12, 7);
    const dark = (y, x) => x >= 8 && [11, 9, 13, 6, 14, 9, 5][y] & (1 << (x - 8));
    if (style === 'plain') {
      ctx.fillStyle = ink;
      for (let y = 0; y < 7; y++) for (let x = 0; x < 12; x++) {
        const r = Math.max(Math.abs(x - 3), Math.abs(y - 3));
        if (r === 3 || r < 2 || dark(y, x)) ctx.fillRect(x, y, 1, 1);
      }
    } else {
      paint(ctx, style, ink, 21, dark);
    }
    ctx.restore();
  }
  return { draw, sample };
})();
