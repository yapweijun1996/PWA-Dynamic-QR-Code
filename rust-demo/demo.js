'use strict';

const worker = new Worker('worker.js?v=contract-3');
const pending = new Map();
let nextId = 0;
let workerFailure = null;
function request(operation, bytes, width, height) {
  if (workerFailure) return Promise.reject(workerFailure);
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, operation, bytes, width, height }, [bytes.buffer]);
  });
}
worker.onmessage = event => {
  const { id, error, ...result } = event.data;
  const job = pending.get(id);
  if (!job) return;
  pending.delete(id);
  if (error) job.reject(new Error(error)); else job.resolve(result);
};
worker.onerror = () => {
  workerFailure = new Error('QR engine could not start. Build the demo and serve it over localhost.');
  for (const job of pending.values()) job.reject(workerFailure);
  pending.clear();
};

const form = document.getElementById('generate-form');
const content = document.getElementById('content');
const qrCanvas = document.getElementById('qr');
const generateStatus = document.getElementById('generate-status');
let generateVersion = 0;
content.addEventListener('input', () => {
  generateVersion++;
  qrCanvas.hidden = true;
  generateStatus.textContent = 'Content changed. Generate a new QR code.';
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const version = ++generateVersion;
  const value = content.value;
  const bytes = new TextEncoder().encode(value);
  qrCanvas.hidden = true;
  if (!value || bytes.length > 600 || new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) !== value) {
    generateStatus.textContent = 'Enter valid text of at most 600 UTF-8 bytes.';
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  generateStatus.textContent = 'Generating QR code…';
  try {
    const { size, matrix } = await request('generate', bytes);
    if (version !== generateVersion) return;
    const scale = 6, quiet = 4;
    qrCanvas.width = qrCanvas.height = (size + quiet * 2) * scale;
    const context = qrCanvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, qrCanvas.width, qrCanvas.height);
    context.fillStyle = '#111';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (matrix[y * size + x]) context.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }
    qrCanvas.hidden = false;
    generateStatus.textContent = 'QR code ready.';
  } catch (error) {
    if (version === generateVersion) generateStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

const video = document.getElementById('camera');
const frame = document.getElementById('frame');
const frameContext = frame.getContext('2d', { willReadFrequently: true });
const start = document.getElementById('start');
const stop = document.getElementById('stop');
const scanStatus = document.getElementById('scan-status');
const resultPanel = document.getElementById('result-panel');
const result = document.getElementById('result');
const resultNote = document.getElementById('result-note');
const resultBytes = document.getElementById('result-bytes');
const resultSegments = document.getElementById('result-segments');
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(' ');
let stream = null, starting = false, frameRequest = null, session = 0, decodeBusy = false, lastScan = 0;
let unsupportedFrames = 0;

function stopCamera() {
  session++;
  starting = false;
  if (frameRequest !== null) cancelAnimationFrame(frameRequest);
  frameRequest = null;
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  start.disabled = false;
  stop.disabled = true;
}

async function scanFrame(timestamp) {
  frameRequest = null;
  const activeSession = session;
  if (!stream) return;
  if (!decodeBusy && timestamp - lastScan >= 150 && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
    decodeBusy = true;
    lastScan = timestamp;
    try {
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      frame.width = Math.max(1, Math.round(video.videoWidth * scale));
      frame.height = Math.max(1, Math.round(video.videoHeight * scale));
      frameContext.drawImage(video, 0, 0, frame.width, frame.height);
      const rgba = frameContext.getImageData(0, 0, frame.width, frame.height).data;
      const gray = new Uint8Array(frame.width * frame.height);
      for (let i = 0; i < gray.length; i++) gray[i] = (77 * rgba[i * 4] + 150 * rgba[i * 4 + 1] + 29 * rgba[i * 4 + 2]) >> 8;
      const decoded = await request('decode', gray, frame.width, frame.height);
      if (activeSession !== session) return;
      if (decoded.status === 'unsupported_mode') {
        if (++unsupportedFrames >= 3) {
          stopCamera();
          scanStatus.textContent = 'This QR code uses a format this scanner does not support.';
          return;
        }
      } else {
        unsupportedFrames = 0;
      }
      if (decoded.status === 'decoded') {
        stopCamera();
        result.textContent = decoded.result.text ?? decoded.result.guessedText ?? '';
        resultNote.textContent = decoded.result.textStatus === 'complete'
          ? 'Text decoded from QR segments.'
          : decoded.result.guessedText !== null
            ? 'UTF-8 interpretation; the original encoding is not verified.'
            : 'Text is unavailable or ambiguous for this encoding. Decoded bytes and segments are shown below.';
        resultBytes.textContent = hex(decoded.result.bytes);
        resultSegments.textContent = decoded.result.segments.map(segment => {
          if (segment.mode === 'eci') return `ECI ${segment.assignment}`;
          if (segment.bytes) return `${segment.mode}: ${hex(segment.bytes)}`;
          return `${segment.mode}: ${segment.text}`;
        }).join('\n');
        resultPanel.hidden = false;
        scanStatus.textContent = 'QR code scanned.';
        return;
      }
    } catch (error) {
      if (activeSession !== session) return;
      stopCamera();
      scanStatus.textContent = error.message;
      return;
    } finally {
      decodeBusy = false;
    }
  }
  if (activeSession === session && stream) frameRequest = requestAnimationFrame(scanFrame);
}

start.addEventListener('click', async () => {
  if (stream || starting) return;
  resultPanel.hidden = true;
  result.textContent = '';
  resultNote.textContent = '';
  resultBytes.textContent = '';
  resultSegments.textContent = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    scanStatus.textContent = 'Camera unavailable. Use HTTPS or localhost and a supported browser.';
    return;
  }
  const activeSession = ++session;
  unsupportedFrames = 0;
  starting = true;
  start.disabled = true;
  stop.disabled = false;
  scanStatus.textContent = 'Waiting for camera permission…';
  try {
    const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (activeSession !== session) { camera.getTracks().forEach(track => track.stop()); return; }
    stream = camera;
    video.srcObject = camera;
    await video.play();
    if (activeSession !== session) return;
    starting = false;
    lastScan = 0;
    scanStatus.textContent = 'Scanning for a QR code…';
    frameRequest = requestAnimationFrame(scanFrame);
  } catch (_) {
    if (activeSession !== session) return;
    stopCamera();
    scanStatus.textContent = 'Could not start the camera. Check permission and try again.';
  }
});
stop.addEventListener('click', () => { stopCamera(); scanStatus.textContent = 'Camera stopped.'; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (stream || starting)) { stopCamera(); scanStatus.textContent = 'Camera stopped. Select Start camera to scan again.'; }
});
window.addEventListener('pagehide', stopCamera);
