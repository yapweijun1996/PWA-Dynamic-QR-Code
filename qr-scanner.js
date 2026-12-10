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

function scanFrame(timestamp) {
  frameRequest = null;
  if (!stream) return;
  try {
    if (timestamp - lastScan >= 100 && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
      lastScan = timestamp;
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
      if (code) {
        const result = classifyDynamicQr(code.data, Date.now());
        if (result === 'valid' || result === 'other') {
          stopCamera();
          resultValue.textContent = code.data;
          resultPanel.hidden = false;
          status.textContent = result === 'valid' ? 'Dynamic QR scanned.' : 'QR scanned.';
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
