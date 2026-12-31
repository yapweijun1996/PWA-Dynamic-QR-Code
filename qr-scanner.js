'use strict';

// Decoding runs in the shared QR engine worker (see rust-demo/PROVENANCE.md).
const worker = new Worker('rust-demo/worker.js');
const pending = new Map();
let nextRequest = 0;
let workerFailure = null;
function callWorker(message, transfer) {
  if (workerFailure) return Promise.reject(workerFailure);
  const id = ++nextRequest;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, ...message }, transfer);
  });
}
function decodeInWorker(gray, width, height) {
  return callWorker({ operation: 'decode', bytes: gray, width, height }, [gray.buffer]);
}
// 'other' (not a dynamic code), 'invalid', 'expired' or 'valid'. The engine decides; the expiration
// is self-reported and is not an authentication mechanism.
async function classifyDynamicQr(value, now) {
  if (!value) return 'other';
  const bytes = new TextEncoder().encode(value);
  return (await callWorker({ operation: 'classify', bytes, now }, [bytes.buffer])).status;
}
worker.onmessage = event => {
  const { id, error, ...reply } = event.data;
  const job = pending.get(id);
  if (!job) return;
  pending.delete(id);
  if (error) job.reject(new Error(error)); else job.resolve(reply);
};
worker.onerror = () => {
  workerFailure = new Error('QR engine unavailable.');
  for (const job of pending.values()) job.reject(workerFailure);
  pending.clear();
};

const video = document.getElementById('camera');
const guide = document.querySelector('.scan-frame');
const canvas = document.getElementById('frame');
const context = canvas.getContext('2d', { willReadFrequently: true });
const startButton = document.getElementById('start');
const stopButton = document.getElementById('stop');
const status = document.getElementById('status');
const resultPanel = document.getElementById('scan-result');
const resultValue = document.getElementById('scan-value');
const copyButton = document.getElementById('scan-copy');
const copyStatus = document.getElementById('scan-copy-status');
let stream = null;
let frameRequest = null;
let starting = false;
let generation = 0;
let lastScan = 0;
let decoding = false;

function stopCamera() {
  generation += 1;
  starting = false;
  if (frameRequest !== null) cancelAnimationFrame(frameRequest);
  frameRequest = null;
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  startButton.disabled = false;
  stopButton.disabled = true;
}

async function readRegion(x, y, width, height) {
  const image = context.getImageData(x, y, width, height);
  const rgba = image.data;
  const gray = new Uint8Array(image.width * image.height);
  for (let i = 0; i < gray.length; i++) gray[i] = (77 * rgba[i * 4] + 150 * rgba[i * 4 + 1] + 29 * rgba[i * 4 + 2]) >> 8;
  return decodeInWorker(gray, image.width, image.height);
}

// Returns the decoded reply, { status: 'unsupported_mode' } or null when nothing was read.
async function readPreview() {
  const preview = captureQrPreview(video, canvas, context);
  if (!preview) return null;
  const box = guide.getBoundingClientRect();
  const scaleX = canvas.width / preview.width, scaleY = canvas.height / preview.height;
  const x = Math.max(0, Math.round((box.left - preview.left) * scaleX));
  const y = Math.max(0, Math.round((box.top - preview.top) * scaleY));
  const width = Math.min(canvas.width - x, Math.round(box.width * scaleX));
  const height = Math.min(canvas.height - y, Math.round(box.height * scaleY));
  // Prefer a code inside the guide, but still accept a larger code in the preview.
  const centered = width > 0 && height > 0 ? await readRegion(x, y, width, height) : null;
  if (centered && centered.status === 'decoded') return centered;
  const full = await readRegion(0, 0, canvas.width, canvas.height);
  if (full.status === 'decoded') return full;
  return full.status === 'unsupported_mode' || (centered && centered.status === 'unsupported_mode')
    ? { status: 'unsupported_mode' } : null;
}

function scanResult(code) {
  const text = code.text ?? code.guessedText;
  if (text && /[^\s\x00-\x1f\x7f-\x9f]/u.test(text)) {
    return { text, message: code.text === null ? 'scannedGuess' : 'scanned' };
  }
  const reasons = {
    binary: 'scanBinary',
    unsupported_eci: 'scanUnsupportedEncoding',
    unsupported_kanji: 'scanUnsupportedKanji',
    invalid_text: 'scanInvalidText',
    ambiguous: 'scanAmbiguous',
  };
  const hex = Array.from(code.bytes, byte => byte.toString(16).padStart(2, '0')).join(' ');
  return {
    text: null,
    display: hex,
    message: hex ? reasons[code.textStatus] || 'scanUnreadable' : 'scanEmpty',
  };
}

async function scanFrame(timestamp) {
  frameRequest = null;
  if (!stream) return;
  const current = generation;
  if (!decoding && timestamp - lastScan >= 100 && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
    decoding = true;
    lastScan = timestamp;
    try {
      const read = await readPreview();
      if (current !== generation) return;
      if (read && read.status === 'decoded') {
        const { text, display, message } = scanResult(read.result);
        const result = text === null ? 'other' : await classifyDynamicQr(text, Date.now());
        if (current !== generation) return;
        if (result === 'valid' || result === 'other') {
          stopCamera();
          if (text || display) resultValue.textContent = text ?? display;
          else QrI18n.set(resultValue, 'empty');
          copyButton.hidden = !(text || display) || typeof navigator.clipboard?.writeText !== 'function';
          resultPanel.hidden = false;
          QrI18n.set(status, result === 'valid' ? 'scannedDynamic' : message);
          resultPanel.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          return;
        }
        QrI18n.set(status, result === 'expired' ? 'scanExpired' : 'scanInvalid');
      } else if (read) {
        QrI18n.set(status, 'scanUnsupported');
      }
    } catch (error) {
      if (current !== generation) return;
      stopCamera();
      const failure = QrI18n.errorKey(error, 'scanFailed');
      QrI18n.set(status, workerFailure || failure === 'errorWorkerUnavailable' ? 'scanEngineFailed' : failure);
      return;
    } finally {
      decoding = false;
    }
  }
  if (current === generation && stream) frameRequest = requestAnimationFrame(scanFrame);
}

async function startCamera() {
  if (stream || starting) return;
  resultPanel.hidden = true;
  QrI18n.set(resultValue);
  QrI18n.set(copyStatus);
  const currentGeneration = ++generation;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    QrI18n.set(status, 'cameraUnavailable');
    return;
  }
  starting = true;
  startButton.disabled = true;
  stopButton.disabled = false;
  QrI18n.set(status, 'cameraWaiting');
  try {
    const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (currentGeneration !== generation) {
      camera.getTracks().forEach(track => track.stop());
      return;
    }
    stream = camera;
    video.srcObject = camera;
    await video.play();
    if (currentGeneration !== generation) return;
    starting = false;
    lastScan = 0;
    QrI18n.set(status, 'scanning');
    frameRequest = requestAnimationFrame(scanFrame);
  } catch (error) {
    if (currentGeneration !== generation) return;
    stopCamera();
    QrI18n.set(status, 'cameraStartFailed');
  }
}

copyButton.addEventListener('click', async () => {
  if (resultPanel.hidden || copyButton.hidden) return;
  const current = generation;
  try {
    await navigator.clipboard.writeText(resultValue.textContent);
    if (current === generation) QrI18n.set(copyStatus, 'textCopied');
  } catch (error) {
    if (current === generation && error?.name !== 'AbortError') QrI18n.set(copyStatus, 'copyTextFailed');
  }
});
startButton.addEventListener('click', startCamera);
stopButton.addEventListener('click', () => { stopCamera(); QrI18n.set(status, 'cameraStopped'); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (stream || starting)) {
    stopCamera();
    QrI18n.set(status, 'cameraStoppedHidden');
  }
});
window.addEventListener('pagehide', stopCamera);
