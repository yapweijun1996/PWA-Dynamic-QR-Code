'use strict';

// Mirror the preview's centered object-fit: cover before limiting decoder work.
function captureQrPreview(video, canvas, context) {
  const preview = video.getBoundingClientRect();
  if (!preview.width || !preview.height) return null;
  const sourceScale = Math.min(video.videoWidth / preview.width, video.videoHeight / preview.height);
  const width = preview.width * sourceScale;
  const height = preview.height * sourceScale;
  const scale = Math.min(1, 640 / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  if (canvas.width !== targetWidth) canvas.width = targetWidth;
  if (canvas.height !== targetHeight) canvas.height = targetHeight;
  context.drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2,
    width, height, 0, 0, targetWidth, targetHeight);
  return preview;
}
