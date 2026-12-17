'use strict';

const UNIVERSAL_TYPES = {
  url: { label: 'Website URL', fields: [{ name: 'url', label: 'Website URL', placeholder: 'https://example.com', required: true }] },
  text: { label: 'Plain text', fields: [{ name: 'text', label: 'Text', multiline: true, required: true }] },
  number: { label: 'Number', fields: [{ name: 'number', label: 'Digits', inputMode: 'numeric', required: true }] },
  json: { label: 'JSON', fields: [{ name: 'json', label: 'JSON content', multiline: true, required: true }] },
  xml: { label: 'XML', fields: [{ name: 'xml', label: 'XML content', multiline: true, required: true }] },
  email: { label: 'Email', fields: [{ name: 'email', label: 'Email address', type: 'email', required: true }, { name: 'subject', label: 'Subject' }, { name: 'message', label: 'Message', multiline: true }] },
  phone: { label: 'Phone call', fields: [{ name: 'phone', label: 'Phone number', type: 'tel', placeholder: '+65 1234 5678', required: true }] },
  sms: { label: 'SMS', fields: [{ name: 'phone', label: 'Phone number', type: 'tel', required: true }, { name: 'message', label: 'Message', multiline: true }] },
  whatsapp: { label: 'WhatsApp', fields: [{ name: 'phone', label: 'Phone number with country code', type: 'tel', required: true }, { name: 'message', label: 'Message', multiline: true }] },
  wifi: { label: 'Wi-Fi', fields: [{ name: 'ssid', label: 'Network name (SSID)', required: true }, { name: 'security', label: 'Security', options: [['WPA', 'WPA / WPA2'], ['WEP', 'WEP'], ['nopass', 'Open network']] }, { name: 'password', label: 'Password', type: 'password' }, { name: 'hidden', label: 'Hidden network', type: 'checkbox' }] },
  vcard: { label: 'Contact (vCard)', fields: [{ name: 'name', label: 'Full name', required: true }, { name: 'company', label: 'Company' }, { name: 'phone', label: 'Phone number', type: 'tel' }, { name: 'email', label: 'Email address', type: 'email' }, { name: 'address', label: 'Address', multiline: true }] },
  location: { label: 'GPS location', fields: [{ name: 'latitude', label: 'Latitude', placeholder: '1.3521', required: true }, { name: 'longitude', label: 'Longitude', placeholder: '103.8198', required: true }] },
  event: { label: 'Calendar event', fields: [{ name: 'title', label: 'Event title', required: true }, { name: 'start', label: 'Start (your local time)', type: 'datetime-local', required: true }, { name: 'end', label: 'End (your local time)', type: 'datetime-local', required: true }, { name: 'location', label: 'Location' }] },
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

if (typeof module !== 'undefined' && module.exports) module.exports = { UNIVERSAL_TYPES, makeUniversalQr };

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
  let current = null, activeMask = null, rotation = null;

  function clearResult(text) {
    clearTimeout(rotation); rotation = null; current = null; activeMask = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.hidden = true; placeholder.hidden = false; download.disabled = true;
    info.textContent = ''; warning.textContent = ''; message.textContent = text;
  }

  function renderFields() {
    fieldsBox.replaceChildren();
    document.querySelector('.universal-paper .flow-border').style.setProperty('--flow-color', colorSelect.value);
    for (const spec of UNIVERSAL_TYPES[typeSelect.value].fields) {
      const label = document.createElement('label');
      label.className = spec.type === 'checkbox' ? 'universal-check' : 'field';
      const title = document.createElement('span'); title.textContent = spec.label;
      let input;
      if (spec.options) {
        input = document.createElement('select');
        for (const [value, text] of spec.options) input.add(new Option(text, value));
      } else if (spec.multiline) {
        input = document.createElement('textarea'); input.rows = 4;
      } else {
        input = document.createElement('input'); input.type = spec.type || 'text';
        if (spec.inputMode) input.inputMode = spec.inputMode;
      }
      input.name = spec.name; input.required = !!spec.required; input.autocomplete = 'off';
      if (spec.placeholder) input.placeholder = spec.placeholder;
      if (spec.type === 'checkbox') label.append(input, title); else label.append(title, input);
      fieldsBox.append(label);
    }
    clearResult('Enter your content, then select Generate QR.');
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
    info.textContent = `Version ${(n - 17) / 4} · ${n} × ${n} modules · ${level} · Mask ${activeMask}`;
    canvas.hidden = false; placeholder.hidden = true; download.disabled = false;
  }

  function scheduleRotation() {
    clearTimeout(rotation); rotation = null;
    if (!current || maskSelect.value !== 'rotate' || document.hidden) return;
    rotation = setTimeout(() => {
      if (!current || maskSelect.value !== 'rotate' || document.hidden) return;
      try {
        renderValue(current.value, current.level, (activeMask + 1) % 8);
        scheduleRotation();
      } catch (_) { clearResult('Could not update the QR. Please generate it again.'); }
    }, 4000);
  }

  function selectedMask() { return maskSelect.value === 'auto' || maskSelect.value === 'rotate' ? undefined : Number(maskSelect.value); }

  typeSelect.addEventListener('change', renderFields);
  fieldsBox.addEventListener('input', () => clearResult('Content changed. Generate a new QR.'));
  fieldsBox.addEventListener('change', () => clearResult('Content changed. Generate a new QR.'));
  levelSelect.addEventListener('change', () => clearResult('Settings changed. Generate a new QR.'));
  colorSelect.addEventListener('change', () => {
    document.querySelector('.universal-paper .flow-border').style.setProperty('--flow-color', colorSelect.value);
    if (!current) return;
    try { renderValue(current.value, current.level, activeMask); scheduleRotation(); }
    catch (_) { clearResult('Could not update the QR. Please generate it again.'); }
  });
  maskSelect.addEventListener('change', () => {
    if (!current) return;
    try { renderValue(current.value, current.level, selectedMask()); scheduleRotation(); }
    catch (_) { clearResult('Could not update the QR. Please generate it again.'); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    clearResult('');
    try {
      await QrEncoder.load();
      const fields = Object.fromEntries(new FormData(form).entries());
      const value = QrEncoder.buildPayload(typeSelect.value, fields);
      renderValue(value, levelSelect.value, selectedMask());
      current = { value, level: levelSelect.value };
      message.textContent = 'QR ready to scan.';
      if (typeSelect.value === 'wifi') warning.textContent = 'Anyone who scans this QR can read the Wi-Fi password.';
      else if (value.startsWith('Q1:')) warning.textContent = 'The included scanner reserves Q1: for dynamic codes; use another QR reader for this content.';
      else if (canvas.width > 520) warning.textContent = 'This QR is dense. Enlarge it and test it with the intended scanner.';
      scheduleRotation();
    } catch (error) {
      clearResult(error instanceof Error ? error.message : 'Could not generate this QR. Shorten the content and try again.');
    }
  });
  document.getElementById('universal-clear').addEventListener('click', () => { form.reset(); renderFields(); });
  download.addEventListener('click', () => {
    if (!current) return;
    const requested = current;
    canvas.toBlob(blob => {
      if (current !== requested) return;
      if (!blob) { message.textContent = 'Could not create the image. Please try again.'; return; }
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = 'qr-code.png'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(rotation); rotation = null; } else scheduleRotation(); });
  renderFields();
}
