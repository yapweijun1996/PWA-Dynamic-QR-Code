'use strict';

const UNIVERSAL_TYPES = {
  url: { label: 'url', fields: [{ name: 'url', label: 'url', placeholder: 'exampleUrl', required: true }] },
  text: { label: 'plainText', fields: [{ name: 'text', label: 'text', multiline: true, required: true }] },
  number: { label: 'number', fields: [{ name: 'number', label: 'digits', inputMode: 'numeric', required: true }] },
  json: { label: 'json', fields: [{ name: 'json', label: 'jsonContent', multiline: true, required: true }] },
  xml: { label: 'xml', fields: [{ name: 'xml', label: 'xmlContent', multiline: true, required: true }] },
  email: { label: 'email', fields: [{ name: 'email', label: 'emailAddress', type: 'email', required: true }, { name: 'subject', label: 'subject' }, { name: 'message', label: 'message', multiline: true }] },
  phone: { label: 'phoneCall', fields: [{ name: 'phone', label: 'phoneNumber', type: 'tel', placeholder: 'examplePhone', required: true }] },
  sms: { label: 'sms', fields: [{ name: 'phone', label: 'phoneNumber', type: 'tel', required: true }, { name: 'message', label: 'message', multiline: true }] },
  whatsapp: { label: 'whatsapp', fields: [{ name: 'phone', label: 'phoneCountry', type: 'tel', required: true }, { name: 'message', label: 'message', multiline: true }] },
  wifi: { label: 'wifi', fields: [{ name: 'ssid', label: 'networkName', required: true }, { name: 'security', label: 'security', options: [['WPA', 'wpa'], ['WEP', 'wep'], ['nopass', 'openNetwork']] }, { name: 'password', label: 'password', type: 'password' }, { name: 'hidden', label: 'hiddenNetwork', type: 'checkbox' }] },
  vcard: { label: 'vcard', fields: [{ name: 'name', label: 'fullName', required: true }, { name: 'company', label: 'company' }, { name: 'phone', label: 'phoneNumber', type: 'tel' }, { name: 'email', label: 'emailAddress', type: 'email' }, { name: 'address', label: 'address', multiline: true }] },
  location: { label: 'gps', fields: [{ name: 'latitude', label: 'latitude', placeholder: 'exampleLat', required: true }, { name: 'longitude', label: 'longitude', placeholder: 'exampleLon', required: true }] },
  event: { label: 'event', fields: [{ name: 'title', label: 'eventTitle', required: true }, { name: 'start', label: 'startLocal', type: 'datetime-local', required: true }, { name: 'end', label: 'endLocal', type: 'datetime-local', required: true }, { name: 'location', label: 'location' }] },
};

function makeUniversalQr(encoder, value, level, mask) {
  if (!['L', 'M', 'Q', 'H'].includes(level)) throw new Error('Choose an error correction level.');
  const bytes = new TextEncoder().encode(value);
  if (new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes) !== value) throw new Error('Text contains an invalid Unicode character.');
  if (bytes.length > 600) throw new Error('Content is too long. Shorten it and try again.');
  // The engine picks numeric, alphanumeric, plain byte or UTF-8 (ECI 26) segments from the content.
  const qr = encoder.make({ text: value, ecc: level, mask });
  if (qr.getModuleCount() > 77) throw new Error('Content is too long for a comfortably scannable QR. Shorten it or lower error correction.');
  return qr;
}

function universalWarning(type, fields, value, width) {
  if (type === 'wifi') return fields.security === 'nopass' ? undefined : 'wifiWarning';
  if (value.startsWith('Q1:')) return 'q1Warning';
  if (width > 520) return 'denseWarning';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { UNIVERSAL_TYPES, makeUniversalQr, universalWarning };

if (typeof document !== 'undefined') {
  const form = document.getElementById('universal-form');
  const typeSelect = document.getElementById('content-type');
  const fieldsBox = document.getElementById('content-fields');
  const levelSelect = document.getElementById('correction-level');
  const colorSelect = document.getElementById('universal-color');
  const maskSelect = document.getElementById('universal-mask');
  const canvas = document.getElementById('universal-canvas');
  const ctx = canvas.getContext('2d');
  const placeholder = document.getElementById('universal-placeholder');
  const message = document.getElementById('universal-status');
  const warning = document.getElementById('universal-warning');
  const info = document.getElementById('universal-info');
  const download = document.getElementById('universal-download');
  const share = document.getElementById('universal-share');
  const copyImage = document.getElementById('universal-copy-image');
  const actionStatus = document.getElementById('universal-action-status');
  const canShareFile = typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
  const canCopyImage = typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem === 'function' && (ClipboardItem.supports?.('image/png') ?? true);
  let current = null, activeMask = null, rotation = null;
  let png = null, shareData = null, pngRevision = 0;

  function reveal(element) {
    element.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function clearResult(key) {
    clearTimeout(rotation); rotation = null; current = null; activeMask = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.hidden = true; placeholder.hidden = false; download.disabled = true;
    pngRevision++;
    png = shareData = null;
    share.hidden = copyImage.hidden = true;
    QrI18n.set(actionStatus);
    QrI18n.set(info); QrI18n.set(warning); QrI18n.set(message, key);
  }

  function renderFields() {
    fieldsBox.replaceChildren();
    document.querySelector('.universal-paper .flow-border').style.setProperty('--flow-color', colorSelect.value);
    for (const spec of UNIVERSAL_TYPES[typeSelect.value].fields) {
      const label = document.createElement('label');
      label.className = spec.type === 'checkbox' ? 'universal-check' : 'field';
      const title = document.createElement('span'); title.dataset.i18n = spec.label;
      let input;
      if (spec.options) {
        input = document.createElement('select');
        for (const [value, key] of spec.options) {
          const option = new Option('', value);
          option.dataset.i18n = key;
          input.add(option);
        }
      } else if (spec.multiline) {
        input = document.createElement('textarea'); input.rows = 4;
      } else {
        input = document.createElement('input'); input.type = spec.type || 'text';
        if (spec.inputMode) input.inputMode = spec.inputMode;
      }
      input.name = spec.name; input.required = !!spec.required; input.autocomplete = 'off';
      if (spec.placeholder) input.dataset.i18nPlaceholder = spec.placeholder;
      if (spec.type === 'checkbox') label.append(input, title); else label.append(title, input);
      fieldsBox.append(label);
    }
    QrI18n.apply(fieldsBox);
    clearResult('enterContent');
  }

  function prepareImage() {
    if (!canShareFile && !canCopyImage) return;
    const revision = ++pngRevision;
    png = shareData = null;
    share.disabled = copyImage.disabled = true;
    canvas.toBlob(blob => {
      if (revision !== pngRevision) return;
      if (!blob) {
        QrI18n.set(actionStatus, 'imageFailed');
        return;
      }
      png = blob;
      if (canShareFile) {
        const data = { files: [new File([png], 'qr-code.png', { type: 'image/png' })] };
        if (navigator.canShare(data)) shareData = data;
      }
      share.hidden = !shareData;
      copyImage.hidden = !canCopyImage;
      share.disabled = copyImage.disabled = false;
    }, 'image/png');
  }

  function renderValue(value, level, mask) {
    const qr = makeUniversalQr(QrEncoder, value, level, mask);
    const n = qr.getModuleCount(), scale = 8, quiet = 4;
    canvas.width = canvas.height = (n + quiet * 2) * scale;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = colorSelect.value;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }
    activeMask = qr.getMaskPattern();
    QrI18n.set(info, 'universalInfo', { version: (n - 17) / 4, n, level, mask: activeMask });
    canvas.hidden = false; placeholder.hidden = true; download.disabled = false;
    prepareImage();
  }

  function scheduleRotation() {
    clearTimeout(rotation); rotation = null;
    if (!current || maskSelect.value !== 'rotate' || document.hidden) return;
    rotation = setTimeout(() => {
      if (!current || maskSelect.value !== 'rotate' || document.hidden) return;
      try {
        renderValue(current.value, current.level, (activeMask + 1) % 8);
        scheduleRotation();
      } catch (_) { clearResult('universalUpdateFailed'); }
    }, 4000);
  }

  function selectedMask() { return maskSelect.value === 'auto' || maskSelect.value === 'rotate' ? undefined : Number(maskSelect.value); }

  typeSelect.addEventListener('change', renderFields);
  fieldsBox.addEventListener('input', () => clearResult('contentChanged'));
  fieldsBox.addEventListener('change', event => {
    if (event.target.name === 'security') {
      const password = form.elements.namedItem('password');
      password.closest('label').hidden = password.disabled = event.target.value === 'nopass';
    }
    clearResult('contentChanged');
  });
  levelSelect.addEventListener('change', () => clearResult('settingsChanged'));
  colorSelect.addEventListener('change', () => {
    document.querySelector('.universal-paper .flow-border').style.setProperty('--flow-color', colorSelect.value);
    if (!current) return;
    try { renderValue(current.value, current.level, activeMask); scheduleRotation(); }
    catch (_) { clearResult('universalUpdateFailed'); }
  });
  maskSelect.addEventListener('change', () => {
    if (!current) return;
    try { renderValue(current.value, current.level, selectedMask()); scheduleRotation(); }
    catch (_) { clearResult('universalUpdateFailed'); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    clearResult('generatingQr');
    try {
      await QrEncoder.load();
      const fields = Object.fromEntries(new FormData(form).entries());
      const value = QrEncoder.buildPayload(typeSelect.value, fields);
      renderValue(value, levelSelect.value, selectedMask());
      current = { value, level: levelSelect.value };
      QrI18n.set(message, 'qrReady');
      QrI18n.set(warning, universalWarning(typeSelect.value, fields, value, canvas.width));
      scheduleRotation();
      const { top, bottom } = canvas.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight) reveal(canvas.closest('.preview-card'));
    } catch (error) {
      clearResult(QrI18n.errorKey(error, 'generateFailed'));
      message.focus({ preventScroll: true });
      reveal(message);
    }
  });
  document.getElementById('universal-clear').addEventListener('click', () => { form.reset(); renderFields(); });
  download.addEventListener('click', () => {
    if (!current) return;
    const requested = current;
    canvas.toBlob(blob => {
      if (current !== requested) return;
      if (!blob) { QrI18n.set(message, 'imageFailed'); return; }
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = 'qr-code.png'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  });
  async function useImage(action, errorKey, successKey) {
    const requested = current;
    try {
      // The browser API must start during the tap, using the already prepared PNG.
      await action();
      if (current === requested) QrI18n.set(actionStatus, successKey);
    } catch (error) {
      if (current === requested && error?.name !== 'AbortError') QrI18n.set(actionStatus, errorKey);
    }
  }
  share.addEventListener('click', () => {
    if (shareData) return useImage(() => navigator.share(shareData), 'shareImageFailed');
  });
  copyImage.addEventListener('click', () => {
    if (png) return useImage(() => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]), 'copyImageFailed', 'imageCopied');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(rotation); rotation = null; } else scheduleRotation(); });
  renderFields();
}
