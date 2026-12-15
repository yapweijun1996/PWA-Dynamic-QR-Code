'use strict';

// The expiration is self-reported and is not an authentication mechanism.
function classifyDynamicQr(value, now) {
  if (!value.startsWith('Q1:')) return 'other';
  const match = /^Q1:[A-Z2-7]{52}:([0-9A-Z]{1,9})$/.exec(value);
  if (!match) return 'invalid';
  const expires = parseInt(match[1], 36);
  if (!Number.isSafeInteger(expires) || expires <= 0) return 'invalid';
  return expires <= now ? 'expired' : 'valid';
}

const video = document.getElementById('camera');
const guide = document.querySelector('.scan-frame');
const canvas = document.getElementById('frame');
const context = canvas.getContext('2d', { willReadFrequently: true });
const startButton = document.getElementById('start');
const stopButton = document.getElementById('stop');
const status = document.getElementById('status');
const resultPanel = document.getElementById('scan-result');
const resultValue = document.getElementById('scan-value');
let stream = null;
let frameRequest = null;
let starting = false;
let generation = 0;
let lastScan = 0;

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

function readRegion(x, y, width, height) {
  const image = context.getImageData(x, y, width, height);
  return jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
}

function readPreview() {
  const preview = captureQrPreview(video, canvas, context);
  if (!preview) return null;
  const box = guide.getBoundingClientRect();
  const scaleX = canvas.width / preview.width, scaleY = canvas.height / preview.height;
  const x = Math.max(0, Math.round((box.left - preview.left) * scaleX));
  const y = Math.max(0, Math.round((box.top - preview.top) * scaleY));
  const width = Math.min(canvas.width - x, Math.round(box.width * scaleX));
  const height = Math.min(canvas.height - y, Math.round(box.height * scaleY));
  // Prefer a code inside the guide, but still accept a larger code in the preview.
  const centered = width > 0 && height > 0 && readRegion(x, y, width, height);
  return centered || readRegion(0, 0, canvas.width, canvas.height);
}

function scanResult(code) {
  const segments = code.chunks.map(chunk => {
    if (chunk.type === 'eci') return { mode: 'eci', assignment: chunk.assignmentNumber };
    if (chunk.type === 'byte' || chunk.type === 'kanji') return { mode: chunk.type, bytes: Uint8Array.from(chunk.bytes) };
    return { mode: chunk.type, text: chunk.text };
  });
  const bytes = Uint8Array.from(code.binaryData);
  const decoded = interpretQrText(segments, bytes);
  const text = decoded.text ?? decoded.guessedText;
  if (text && /[^\s\x00-\x1f\x7f-\x9f]/u.test(text)) {
    return { text, message: decoded.text === null ? 'QR scanned. UTF-8 interpretation is unverified.' : 'QR scanned.' };
  }
  const reasons = {
    binary: 'Binary QR data.',
    unsupported_eci: 'Unsupported QR encoding.',
    unsupported_kanji: 'Kanji decoding is unavailable.',
    invalid_text: 'Invalid text for the declared encoding.',
    ambiguous: 'Unknown text encoding.',
  };
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(' ');
  return {
    text: null,
    display: hex || '(empty)',
    message: hex ? (reasons[decoded.textStatus] || 'No readable text.') + ' Showing bytes in hex.' : 'Empty QR data.',
  };
}

function scanFrame(timestamp) {
  frameRequest = null;
  if (!stream) return;
  try {
    if (timestamp - lastScan >= 100 && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
      lastScan = timestamp;
      const code = readPreview();
      if (code) {
        const { text, display, message } = scanResult(code);
        const result = text === null ? 'other' : classifyDynamicQr(text, Date.now());
        if (result === 'valid' || result === 'other') {
          stopCamera();
          resultValue.textContent = text ?? display;
          resultPanel.hidden = false;
          status.textContent = result === 'valid' ? 'Dynamic QR scanned.' : message;
          return;
        }
        status.textContent = result === 'expired'
          ? 'QR expired. Keep your camera pointed at the next code.'
          : 'Invalid dynamic QR. Keep scanning.';
      }
    }
    frameRequest = requestAnimationFrame(scanFrame);
  } catch (error) {
    stopCamera();
    status.textContent = 'Scanning failed. Please try the camera again.';
  }
}

async function startCamera() {
  if (stream || starting) return;
  resultPanel.hidden = true;
  resultValue.textContent = '';
  const currentGeneration = ++generation;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    status.textContent = 'Camera unavailable. Use HTTPS or localhost and a supported browser.';
    return;
  }
  starting = true;
  startButton.disabled = true;
  stopButton.disabled = false;
  status.textContent = 'Waiting for camera permission…';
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
    status.textContent = 'Scanning for a QR code…';
    frameRequest = requestAnimationFrame(scanFrame);
  } catch (error) {
    if (currentGeneration !== generation) return;
    stopCamera();
    status.textContent = 'Could not start the camera. Check permission and try again.';
  }
}

startButton.addEventListener('click', startCamera);
stopButton.addEventListener('click', () => { stopCamera(); status.textContent = 'Camera stopped.'; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (stream || starting)) {
    stopCamera();
    status.textContent = 'Camera stopped. Select Start camera to scan again.';
  }
});
window.addEventListener('pagehide', stopCamera);
