'use strict';
const canvas = document.getElementById('qr');
const qrFrame = document.getElementById('qr-frame');
const flowBorder = document.getElementById('flow-border');
const flowEnabled = document.getElementById('flow-enabled');
const borderOptions = document.getElementById('border-style');
const context = canvas.getContext('2d');
const transition = document.getElementById('qr-transition');
const transitionContext = transition.getContext('2d');
const status = document.getElementById('status');
const refresh = document.getElementById('refresh');
const colorOptions = document.getElementById('qr-color');
const styleOptions = document.getElementById('qr-style');
const finderOptions = document.getElementById('finder-style');
const color = { get value() { return colorOptions.querySelector('input:checked').value; } };
const style = { get value() { return styleOptions.querySelector('input:checked').value; } };
const finderStyle = { get value() { return finderOptions.querySelector('input:checked').value; } };
const brandInput = document.getElementById('brand-input');
const brandName = document.getElementById('brand-name');
const logoInput = document.getElementById('qr-logo');
const sampleLogo = document.getElementById('sample-logo');
const removeLogo = document.getElementById('remove-logo');
const customStatus = document.getElementById('custom-status');
const motionDuration = document.getElementById('motion-duration');
const motionDurationLabel = document.getElementById('motion-duration-label');
const previewMotion = document.getElementById('preview-motion');
const motionNote = document.getElementById('motion-note');
const maskMode = document.getElementById('mask-mode');
const maskCurrent = document.getElementById('mask-current');
const nextMask = document.getElementById('next-mask');
let timer = null;
let maskTimer = null;
let pending = false;
let currentValue = null;
let logo = null;
let logoRequest = 0;
let currentMatrix = null;
let currentMask = null;
let previousMatrix = null;
let validUntil = 0;
let transitionFrame = null;
let transitionVersion = 0;

function encodeBase32(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let buffer = 0, bits = 0, output = '';
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += alphabet[(buffer >> bits) & 31];
      buffer &= (1 << bits) - 1;
    }
  }
  if (bits) output += alphabet[(buffer << (5 - bits)) & 31];
  return output;
}

function createDynamicPayload(now, bytes) {
  return `Q1:${encodeBase32(bytes)}:${(now + 4000).toString(36).toUpperCase()}`;
}

function makeQr(value, mask) {
  // Version 5 at level H: the dot transitions below assume its 37 modules and single alignment pattern.
  const qr = QrEncoder.make({ text: value, ecc: 'H', mask, minVersion: 5, maxVersion: 5 });
  if (qr.getModuleCount() !== 37) throw new Error('Unsupported QR size');
  return qr;
}

function reservedModule(x, y, n) {
  const finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const timing = x === 6 || y === 6;
  const alignment = x >= n - 9 && x <= n - 5 && y >= n - 9 && y <= n - 5;
  return finder || timing || alignment;
}

function captureMatrix(qr) {
  const n = qr.getModuleCount();
  const cells = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) cells[y * n + x] = qr.isDark(y, x) ? 1 : 0;
  return { n, cells };
}

function planDotTransition(from, to) {
  if (!from || !to || from.n !== to.n) return null;
  const n = to.n, stationary = [], removed = [], added = [], moving = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (reservedModule(x, y, n)) continue;
    const before = from.cells[y * n + x], after = to.cells[y * n + x];
    if (before && after) stationary.push({ x, y });
    else if (before) removed.push({ x, y });
    else if (after) added.push({ x, y });
  }
  const fromOnly = removed.slice(), toOnly = added.slice();
  while (removed.length && added.length) {
    const start = removed.pop();
    let nearest = 0, best = Infinity;
    for (let i = 0; i < added.length; i++) {
      const dx = start.x - added[i].x, dy = start.y - added[i].y;
      const distance = dx * dx + dy * dy;
      if (distance < best) { best = distance; nearest = i; }
    }
    moving.push({ start, end: added.splice(nearest, 1)[0] });
  }
  return { n, stationary, moving, removed, added, fromOnly, toOnly, matrix: to };
}

function dotPhase(motion, point, n) {
  const last = n - 1, middle = last / 2;
  const x = point.x, y = point.y;
  const distance = Math.hypot(x - middle, y - middle) / Math.hypot(middle, middle);
  const edge = Math.min(x, y, last - x, last - y) / middle;
  switch (motion) {
    case 'wave': return Math.max(0, Math.min(1, (y + 3 * Math.sin(x / 3)) / last));
    case 'scan-sweep': return y / last;
    case 'ring': case 'halo': return distance;
    case 'corners': return Math.hypot(Math.min(x, last - x), Math.min(y, last - y)) / Math.hypot(middle, middle);
    case 'trace': return edge;
    case 'bar': return x / last;
    case 'dual': return Math.min(x, last - x) / middle;
    default: return 0;
  }
}

function localDotProgress(motion, point, n, progress) {
  if (['wave', 'scan-sweep', 'ring', 'corners', 'trace', 'bar', 'dual', 'halo'].includes(motion)) {
    return Math.max(0, Math.min(1, (progress - dotPhase(motion, point, n) * 0.6) / 0.4));
  }
  return progress;
}

// Draw data modules separately from the finder, timing, and alignment patterns.
function drawModule(ctx, shape, left, top, scale, size = 1) {
  const unit = scale * size;
  const cx = left + scale / 2, cy = top + scale / 2;
  if (shape === 'connected-square' || shape === 'squares') {
    const width = unit * (shape === 'squares' ? 0.92 : 1);
    ctx.fillRect(cx - width / 2, cy - width / 2, width, width);
    return;
  }
  ctx.beginPath();
  if (shape === 'diamond') {
    const radius = unit * 0.51;
    ctx.moveTo(cx, cy - radius); ctx.lineTo(cx + radius, cy);
    ctx.lineTo(cx, cy + radius); ctx.lineTo(cx - radius, cy); ctx.closePath();
  } else if (shape === 'dots' || shape === 'soft-dots' || shape === 'organic-fluid') {
    const radius = shape === 'dots' ? 0.43 : shape === 'soft-dots' ? 0.39 : 0.52;
    ctx.arc(cx, cy, unit * radius, 0, Math.PI * 2);
  } else {
    let width = unit * 0.88, height = width, radius = unit * 0.25;
    if (shape === 'extra-rounded') { width = height = unit * 0.96; radius = unit * 0.38; }
    if (shape === 'connected-rounded') { width = height = unit; radius = unit * 0.27; }
    if (shape === 'horizontal-capsule') { width = unit * 0.96; height = unit * 0.72; radius = height / 2; }
    if (shape === 'vertical-capsule') { width = unit * 0.72; height = unit * 0.96; radius = width / 2; }
    if (shape === 'leaf') { width = height = unit * 0.92; radius = [unit * 0.06, unit * 0.42, unit * 0.06, unit * 0.42]; }
    ctx.roundRect(cx - width / 2, cy - height / 2, width, height, radius);
  }
  ctx.fill();
}

function drawFinders(ctx, n, scale, quiet, shape, ink, coreOpacity = 1) {
  // Clear the finder regions and their one-module separators first.
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  for (const [x, y] of [[0, 0], [n - 8, 0], [0, n - 8]]) {
    ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, 8 * scale, 8 * scale);
  }
  function layer(x, y, size, rounded, circular, cornerRadius = 0.22) {
    if (!rounded && !circular) { ctx.fillRect(x, y, size, size); return; }
    ctx.beginPath();
    if (circular) ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    else ctx.roundRect(x, y, size, size, size * cornerRadius);
    ctx.fill();
  }
  const roundOuter = shape === 'rounded' || shape === 'hybrid';
  const roundCore = shape === 'rounded';
  const circleOuter = shape === 'circle';
  const circleCore = shape === 'circle' || shape === 'hybrid';
  const outerRadius = shape === 'hybrid' ? 0.28 : 0.22;
  // The mixed shape needs a slightly larger core to remain detectable.
  const coreInset = shape === 'hybrid' ? 1.94 : 2;
  const coreSize = shape === 'hybrid' ? 3.12 : 3;
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    const left = (x + quiet) * scale, top = (y + quiet) * scale;
    ctx.fillStyle = ink;
    layer(left, top, 7 * scale, roundOuter, circleOuter, outerRadius);
    ctx.fillStyle = '#fff';
    layer(left + scale, top + scale, 5 * scale, roundOuter, circleOuter, outerRadius);
    ctx.fillStyle = ink;
    ctx.globalAlpha = coreOpacity;
    layer(left + coreInset * scale, top + coreInset * scale, coreSize * scale, roundCore, circleCore);
    ctx.globalAlpha = 1;
  }
}

function drawQr(value, preparedQr) {
  const qr = preparedQr || makeQr(value, currentMask === null ? undefined : currentMask);
  const n = qr.getModuleCount(), scale = 8, quiet = 4;
  const selectedColor = color.value, selectedStyle = style.value;
  canvas.width = canvas.height = (n + quiet * 2) * scale;
  context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = selectedColor;
  // Some styles extend slightly past their cell; keep the quiet zone clear.
  context.save();
  context.beginPath();
  context.rect(quiet * scale, quiet * scale, n * scale, n * scale);
  context.clip();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!qr.isDark(y, x)) continue;
    const finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
    const timing = x === 6 || y === 6;
    // The version 5 code has one alignment pattern.
    const alignment = x >= n - 9 && x <= n - 5 && y >= n - 9 && y <= n - 5;
    if (finder) continue;
    if (timing || alignment) {
      context.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    } else {
      drawModule(context, selectedStyle, (x + quiet) * scale, (y + quiet) * scale, scale);
    }
  }
  drawFinders(context, n, scale, quiet, finderStyle.value, selectedColor);
  context.restore();
  if (logo) {
    const box = Math.floor(n * 0.19) * scale;
    const left = Math.floor((canvas.width - box) / 2);
    const padding = scale;
    context.fillStyle = '#fff'; context.fillRect(left, left, box, box);
    const ratio = Math.min((box - 2 * padding) / logo.naturalWidth, (box - 2 * padding) / logo.naturalHeight);
    const width = logo.naturalWidth * ratio, height = logo.naturalHeight * ratio;
    context.drawImage(logo, left + (box - width) / 2, left + (box - height) / 2, width, height);
  }
}

function stopTransition() {
  transitionVersion += 1;
  if (transitionFrame !== null) cancelAnimationFrame(transitionFrame);
  transitionFrame = null;
  transition.hidden = true;
  qrFrame.classList.remove('is-transitioning');
  if (currentValue) status.textContent = 'Ready to scan.';
}

function renderDotTransition(plan, progress, locatorOpacity = 0.2, motion = 'dot-rearrange') {
  const n = plan.n, scale = 8, quiet = 4;
  const selectedColor = color.value, selectedStyle = style.value;
  const t = progress * progress * (3 - 2 * progress);
  transitionContext.globalAlpha = 1;
  transitionContext.fillStyle = '#fff';
  transitionContext.fillRect(0, 0, transition.width, transition.height);
  transitionContext.fillStyle = selectedColor;
  function dot(x, y, alpha, size = 1) {
    if (alpha <= 0 || size <= 0) return;
    transitionContext.globalAlpha = Math.max(0, Math.min(1, alpha));
    drawModule(transitionContext, selectedStyle, (x + quiet) * scale, (y + quiet) * scale, scale, size);
  }
  for (const p of plan.stationary) dot(p.x, p.y, 1);
  if (['dot-rearrange', 'dot-morph', 'pixel-shuffle', 'brackets'].includes(motion)) {
    for (const p of plan.moving) {
      let xProgress = t, yProgress = t, dx = 0, dy = 0;
      if (motion === 'brackets') { xProgress = Math.min(1, t * 2); yProgress = Math.max(0, t * 2 - 1); }
      if (motion === 'pixel-shuffle') {
        xProgress = yProgress = progress >= 1 ? 1 : Math.floor(t * 8) / 8;
        const drift = Math.sin(Math.PI * t);
        dx = (((p.start.x * 17 + p.start.y * 31) % 7) - 3) * drift * 0.7;
        dy = (((p.start.x * 11 + p.start.y * 19) % 7) - 3) * drift * 0.7;
      }
      const x = Math.max(0, Math.min(n - 1, p.start.x + (p.end.x - p.start.x) * xProgress + dx));
      const y = Math.max(0, Math.min(n - 1, p.start.y + (p.end.y - p.start.y) * yProgress + dy));
      const size = motion === 'dot-morph' ? 0.55 + 0.45 * Math.abs(1 - 2 * t) : 1;
      dot(x, y, 1, size);
    }
    for (const p of plan.removed) dot(p.x, p.y, 1 - t);
    for (const p of plan.added) dot(p.x, p.y, t);
  } else {
    for (const p of plan.fromOnly) {
      const local = localDotProgress(motion, p, n, progress);
      if (motion === 'pulse') dot(p.x, p.y, 1, Math.max(0, 1 - 2 * local));
      else if (motion === 'flash') dot(p.x, p.y, Math.max(0, 1 - 2 * local));
      else if (motion === 'halo') dot(p.x, p.y, 1 - local, 1 - 0.4 * local);
      else dot(p.x, p.y, 1 - local);
    }
    for (const p of plan.toOnly) {
      const local = localDotProgress(motion, p, n, progress);
      if (motion === 'pulse') dot(p.x, p.y, 1, Math.max(0, 2 * local - 1));
      else if (motion === 'flash') dot(p.x, p.y, Math.max(0, 2 * local - 1));
      else if (motion === 'halo') dot(p.x, p.y, local, 0.6 + 0.4 * local);
      else dot(p.x, p.y, local);
    }
  }
  transitionContext.globalAlpha = 1;
  // Paint both light and dark timing modules above moving data dots.
  transitionContext.fillStyle = '#fff';
  for (let i = 8; i < n - 8; i++) {
    transitionContext.fillRect((i + quiet) * scale, (6 + quiet) * scale, scale, scale);
    transitionContext.fillRect((6 + quiet) * scale, (i + quiet) * scale, scale, scale);
  }
  transitionContext.fillStyle = selectedColor;
  for (let i = 8; i < n - 8; i++) {
    if (plan.matrix.cells[6 * n + i]) transitionContext.fillRect((i + quiet) * scale, (6 + quiet) * scale, scale, scale);
    if (plan.matrix.cells[i * n + 6]) transitionContext.fillRect((6 + quiet) * scale, (i + quiet) * scale, scale, scale);
  }
  // Draw locators last so moving data dots cannot cover them.
  drawFinders(transitionContext, n, scale, quiet, finderStyle.value, selectedColor, locatorOpacity);
  const alignment = n - 9;
  transitionContext.fillRect((alignment + quiet) * scale, (alignment + quiet) * scale, 5 * scale, 5 * scale);
  transitionContext.fillStyle = '#fff';
  transitionContext.fillRect((alignment + quiet + 1) * scale, (alignment + quiet + 1) * scale, 3 * scale, 3 * scale);
  transitionContext.fillStyle = selectedColor;
  transitionContext.globalAlpha = locatorOpacity;
  transitionContext.fillRect((alignment + quiet + 2) * scale, (alignment + quiet + 2) * scale, scale, scale);
  transitionContext.globalAlpha = 1;
  if (logo) {
    const box = Math.floor(n * 0.19) * scale, left = Math.floor((transition.width - box) / 2), padding = scale;
    transitionContext.fillStyle = '#fff'; transitionContext.fillRect(left, left, box, box);
    const ratio = Math.min((box - 2 * padding) / logo.naturalWidth, (box - 2 * padding) / logo.naturalHeight);
    const width = logo.naturalWidth * ratio, height = logo.naturalHeight * ratio;
    transitionContext.drawImage(logo, left + (box - width) / 2, left + (box - height) / 2, width, height);
  }
}

function showWaitingDots(matrix) {
  const plan = planDotTransition(matrix, matrix);
  if (!plan) return null;
  transition.width = transition.height = (plan.n + 8) * 8;
  const started = performance.now();
  const disabled = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || document.querySelector('input[name="motion"]:checked').value === 'none';
  const duration = disabled ? 0 : 200;
  const version = ++transitionVersion;
  renderDotTransition(plan, 0, duration ? 1 : 0.2);
  transition.hidden = false;
  qrFrame.classList.add('is-transitioning');
  if (duration) {
    function fade(now) {
      if (version !== transitionVersion || document.hidden) return;
      const progress = Math.min(1, Math.max(0, (now - started) / duration));
      renderDotTransition(plan, 0, 1 - 0.8 * progress);
      if (progress < 1) transitionFrame = requestAnimationFrame(fade);
      else transitionFrame = null;
    }
    transitionFrame = requestAnimationFrame(fade);
  }
  return { started, duration };
}

function startLocatorReveal(matrix) {
  const duration = 200;
  if (!currentValue || performance.now() + duration + 100 >= validUntil) return false;
  const plan = planDotTransition(matrix, matrix);
  if (!plan || performance.now() + duration + 100 >= validUntil) return false;
  transition.width = transition.height = (plan.n + 8) * 8;
  const version = ++transitionVersion, started = performance.now();
  transition.hidden = false;
  qrFrame.classList.add('is-transitioning');
  status.textContent = 'Updating QR… scanning resumes shortly.';
  function step(now) {
    if (version !== transitionVersion || !currentValue || document.hidden) return;
    if (now >= validUntil) { clearQr('QR expired. Requesting a new code…'); nextCode(); return; }
    const progress = Math.min(1, Math.max(0, (now - started) / duration));
    if (progress >= 1) {
      stopTransition();
      return;
    }
    renderDotTransition(plan, 0, 0.2 + 0.8 * progress);
    transitionFrame = requestAnimationFrame(step);
  }
  renderDotTransition(plan, 0, 0.2);
  transitionFrame = requestAnimationFrame(step);
  return true;
}

function startDotTransition(from, to, motion) {
  const duration = Number(motionDuration.value);
  if (!currentValue || !Number.isFinite(duration) || duration <= 0 || performance.now() + duration + 100 >= validUntil) return false;
  const plan = planDotTransition(from, to);
  if (!plan || performance.now() + duration + 100 >= validUntil) return false;
  transition.width = transition.height = (plan.n + 8) * 8;
  const version = ++transitionVersion;
  const started = performance.now();
  transition.hidden = false;
  qrFrame.classList.add('is-transitioning');
  status.textContent = 'Updating QR… scanning resumes shortly.';

  function step(now) {
    if (version !== transitionVersion || !currentValue || document.hidden) return;
    if (now >= validUntil) { clearQr('QR expired. Requesting a new code…'); nextCode(); return; }
    if (now - started >= duration) { stopTransition(); return; }
    const progress = Math.min(1, (now - started) / duration);
    const locatorFade = Math.max(0, Math.min(1, (progress - 0.75) / 0.25));
    renderDotTransition(plan, progress, 0.2 + 0.8 * locatorFade, motion);
    transitionFrame = requestAnimationFrame(step);
  }
  renderDotTransition(plan, 0, 0.2, motion);
  transitionFrame = requestAnimationFrame(step);
  return true;
}

function clearQr(message, isError = false) {
  stopTransition();
  clearTimeout(maskTimer);
  maskTimer = null;
  qrFrame.className = 'qr-frame';
  currentValue = null;
  validUntil = 0;
  context.clearRect(0, 0, canvas.width, canvas.height);
  status.textContent = message;
  status.classList.toggle('visually-hidden', !isError);
}

function animateRefresh() {
  stopTransition();
  qrFrame.className = 'qr-frame';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const selected = document.querySelector('input[name="motion"]:checked').value;
  if (selected === 'none') return false;
  return startDotTransition(previousMatrix, currentMatrix, selected) || startLocatorReveal(currentMatrix);
}

async function nextCode() {
  if (document.hidden) return;
  if (pending) return;
  pending = true;
  refresh.disabled = true;
  clearTimeout(timer);
  clearQr('Preparing a new QR…');
  const locatorFade = currentMatrix ? showWaitingDots(currentMatrix) : null;
  const start = performance.now();
  try {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const value = createDynamicPayload(Date.now(), bytes);
    if (document.hidden) return;
    if (locatorFade) {
      const remainingFade = locatorFade.duration - (performance.now() - locatorFade.started);
      if (remainingFade > 0) await new Promise(resolve => setTimeout(resolve, remainingFade));
      if (document.hidden) return;
    }
    const remaining = 4000 - (performance.now() - start);
    if (remaining <= 0) throw new Error('slow');
    let mask;
    if (maskMode.value === 'cycle' || maskMode.value === 'rotate') mask = currentMask === null ? 0 : (currentMask + 1) % 8;
    else if (maskMode.value !== 'auto') mask = Number(maskMode.value);
    const preparedQr = makeQr(value, mask);
    const nextMatrix = captureMatrix(preparedQr);
    drawQr(value, preparedQr);
    previousMatrix = currentMatrix;
    currentMatrix = nextMatrix;
    currentMask = preparedQr.getMaskPattern();
    currentValue = value;
    validUntil = start + 4000;
    status.textContent = 'Ready to scan.';
    updateMaskStatus();
    animateRefresh();
    scheduleMaskRotation();
    timer = setTimeout(nextCode, Math.max(0, 4000 - (performance.now() - start)));
  } catch (error) {
    clearQr('QR unavailable. Use a supported browser and try HTTPS or localhost.', true);
    timer = setTimeout(nextCode, 2000);
  } finally {
    pending = false;
    refresh.disabled = false;
  }
}
function updateMaskStatus() {
  if (currentMask === null) { maskCurrent.textContent = 'Preparing mask…'; return; }
  const mode = maskMode.value === 'auto' ? 'Auto' : maskMode.value === 'cycle' ? 'Cycle on refresh' : maskMode.value === 'rotate' ? 'Rotate in code' : 'Fixed';
  maskCurrent.textContent = `${mode} · Mask ${currentMask}`;
}

function scheduleMaskRotation() {
  clearTimeout(maskTimer);
  maskTimer = null;
  if (document.hidden || !currentValue || maskMode.value !== 'rotate' || validUntil - performance.now() <= 2250) return;
  maskTimer = setTimeout(() => {
    maskTimer = null;
    if (document.hidden || !currentValue || pending || maskMode.value !== 'rotate' || performance.now() + 250 >= validUntil) return;
    const prepared = makeQr(currentValue, (currentMask + 1) % 8);
    const before = currentMatrix;
    drawQr(currentValue, prepared);
    previousMatrix = before;
    currentMatrix = captureMatrix(prepared);
    currentMask = prepared.getMaskPattern();
    // Replace the complete code immediately to maximize the time available for scanning.
    stopTransition();
    updateMaskStatus();
    scheduleMaskRotation();
  }, 2000);
}

function applyMaskChoice() {
  clearTimeout(maskTimer);
  maskTimer = null;
  if (!currentValue || pending) return;
  if (performance.now() >= validUntil) { nextCode(); return; }
  const requested = maskMode.value === 'auto' ? undefined
    : maskMode.value === 'cycle' || maskMode.value === 'rotate' ? currentMask : Number(maskMode.value);
  const prepared = makeQr(currentValue, requested === null ? undefined : requested);
  const selected = prepared.getMaskPattern();
  if (selected !== currentMask) {
    const before = currentMatrix;
    const after = captureMatrix(prepared);
    drawQr(currentValue, prepared);
    previousMatrix = before;
    currentMatrix = after;
    currentMask = selected;
    animateRefresh();
  }
  updateMaskStatus();
  scheduleMaskRotation();
}
maskMode.addEventListener('change', applyMaskChoice);
nextMask.addEventListener('click', () => {
  if (!currentValue || pending) return;
  maskMode.value = String(currentMask === null ? 0 : (currentMask + 1) % 8);
  applyMaskChoice();
});
refresh.addEventListener('click', nextCode);
colorOptions.addEventListener('change', () => {
  styleOptions.style.setProperty('--qr-preview-color', color.value);
  finderOptions.style.setProperty('--qr-preview-color', color.value);
  flowBorder.style.setProperty('--flow-color', color.value);
  borderOptions.style.setProperty('--flow-color', color.value);
  if (currentValue) drawQr(currentValue);
});
styleOptions.addEventListener('change', () => { if (currentValue) drawQr(currentValue); });
finderOptions.addEventListener('change', () => { if (currentValue) drawQr(currentValue); });
function syncFlowBorder() {
  flowBorder.toggleAttribute('hidden', !flowEnabled.checked);
  borderOptions.disabled = !flowEnabled.checked;
}
flowEnabled.addEventListener('change', syncFlowBorder);
const gradientBorderStyles = new Set(['liquid-wave', 'plasma-fusion', 'northern-lights', 'nebula-aurora', 'solar-aurora', 'ocean-aurora', 'polar-halo', 'chromatic-gradient', 'prismatic-gradient', 'metallic-gradient', 'mesh-gradient', 'holographic-gradient']);
function syncBorderStyle() {
  const selected = borderOptions.querySelector('input:checked').value;
  flowBorder.dataset.flowStyle = selected;
  flowBorder.toggleAttribute('data-gradient', gradientBorderStyles.has(selected));
}
borderOptions.addEventListener('change', syncBorderStyle);
syncFlowBorder();
syncBorderStyle();
flowBorder.style.setProperty('--flow-color', color.value);
borderOptions.style.setProperty('--flow-color', color.value);
styleOptions.style.setProperty('--qr-preview-color', color.value);
finderOptions.style.setProperty('--qr-preview-color', color.value);
document.querySelectorAll('input[name="motion"]').forEach(input => input.addEventListener('change', () => { if (currentValue) animateRefresh(); }));
motionDuration.addEventListener('input', () => {
  qrFrame.style.setProperty('--motion-duration', `${motionDuration.value}ms`);
  motionDurationLabel.textContent = `${motionDuration.value} ms`;
});
motionDuration.addEventListener('change', () => { if (currentValue) animateRefresh(); });
previewMotion.addEventListener('click', () => {
  if (!currentValue) {
    motionNote.textContent = 'Wait for the next QR before previewing.';
  } else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    motionNote.textContent = 'Animation is disabled by your device’s reduced-motion setting.';
  } else if (document.querySelector('input[name="motion"]:checked').value === 'none') {
    motionNote.textContent = 'Choose an animation to preview it.';
  } else {
    if (!previousMatrix || performance.now() + Number(motionDuration.value) + 100 >= validUntil) {
      motionNote.textContent = 'Getting a fresh QR to preview the dot animation.';
      nextCode();
    } else if (animateRefresh()) {
      motionNote.textContent = 'Previewing animation on the current QR.';
    } else {
      motionNote.textContent = 'Wait for the next QR to preview this animation.';
    }
  }
});
brandInput.addEventListener('input', () => { brandName.textContent = brandInput.value.trim() || 'Your Brand'; });
function loadSampleLogo() {
  const request = ++logoRequest;
  const image = new Image();
  image.onload = () => {
    if (request !== logoRequest) return;
    logo = image;
    logoInput.value = '';
    removeLogo.disabled = false;
    customStatus.textContent = 'Sample logo is on. Test scanning after changing a logo.';
    if (currentValue) drawQr(currentValue);
  };
  image.onerror = () => {
    if (request === logoRequest) customStatus.textContent = 'Could not load the sample logo.';
  };
  image.src = 'assets/sample-logo.svg';
}
sampleLogo.addEventListener('click', loadSampleLogo);
logoInput.addEventListener('change', () => {
  const file = logoInput.files[0];
  const request = ++logoRequest;
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    customStatus.textContent = 'Choose a PNG, JPEG or WebP image under 2 MB.';
    logoInput.value = '';
    return;
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    if (request !== logoRequest) return;
    logo = image;
    removeLogo.disabled = false;
    customStatus.textContent = 'Logo stays on this device. Test scanning after adding it.';
    if (currentValue) drawQr(currentValue);
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    if (request !== logoRequest) return;
    customStatus.textContent = 'Could not read that image.';
    logoInput.value = '';
  };
  image.src = url;
});
removeLogo.addEventListener('click', () => {
  logoRequest += 1;
  logo = null;
  logoInput.value = '';
  removeLogo.disabled = true;
  customStatus.textContent = 'Logo removed. Choose an image or restore the sample.';
  if (currentValue) drawQr(currentValue);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimeout(timer);
    clearQr('QR paused while this tab is hidden.');
  } else {
    nextCode();
  }
});
loadSampleLogo();
QrEncoder.load().then(nextCode, () => clearQr('QR unavailable. Use a supported browser and try HTTPS or localhost.', true));
