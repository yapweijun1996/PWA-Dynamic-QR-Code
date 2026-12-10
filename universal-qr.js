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

function requireValue(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} is required.`);
  return value.trim();
}

function phoneNumber(value) {
  const phone = requireValue(value, 'Phone number').replace(/[\s().-]/g, '');
  if (!/^\+?[0-9]{3,20}$/.test(phone)) throw new Error('Enter a valid phone number using digits and an optional leading +.');
  return phone;
}

function emailAddress(value) {
  const email = requireValue(value, 'Email address');
  if (!/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)) throw new Error('Enter a valid email address.');
  return email;
}

function escapeWifi(value) {
  const escaped = value.replace(/[\\;,":]/g, '\\$&');
  return /^(?:[0-9a-fA-F]{2})+$/.test(value) ? `"${escaped}"` : escaped;
}

function escapeVcard(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');
}

function foldVcardLine(line) {
  const encoder = new TextEncoder();
  let result = '', length = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) { result += '\r\n '; length = 1; }
    result += char;
    length += bytes;
  }
  return result;
}

function localEventDate(value, label) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(requireValue(value, label));
  if (!match) throw new Error(`Enter a valid ${label.toLowerCase()}.`);
  const [, year, month, day, hour, minute] = match.map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute) throw new Error(`Enter a valid ${label.toLowerCase()} in your local time zone.`);
  return date;
}

function eventTimestamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function buildUniversalPayload(type, fields) {
  for (const value of Object.values(fields)) {
    if (typeof value === 'string' && new TextEncoder().encode(value).length > 600) throw new Error('Content is too long. Shorten it and try again.');
  }
  const get = name => typeof fields[name] === 'string' ? fields[name] : '';
  switch (type) {
    case 'url': {
      const raw = requireValue(get('url'), 'Website URL');
      let url;
      try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`); }
      catch (_) { throw new Error('Enter a valid website URL.'); }
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an HTTP or HTTPS website URL.');
      return url.href;
    }
    case 'text':
      if (!get('text')) throw new Error('Text is required.');
      return get('text');
    case 'number': {
      const number = requireValue(get('number'), 'Number');
      if (!/^[0-9]+$/.test(number)) throw new Error('Use digits 0–9 only.');
      return number;
    }
    case 'json': {
      const json = requireValue(get('json'), 'JSON');
      try { JSON.parse(json); } catch (_) { throw new Error('Enter valid JSON.'); }
      return get('json');
    }
    case 'xml': {
      const xml = requireValue(get('xml'), 'XML');
      if (/<!DOCTYPE/i.test(xml)) throw new Error('XML document type declarations are not supported.');
      if (typeof DOMParser === 'undefined') throw new Error('XML validation is unavailable in this browser.');
      const parsed = new DOMParser().parseFromString(xml, 'application/xml');
      const errors = parsed.getElementsByTagName('parsererror');
      if (Array.from(errors).some(node => ['http://www.w3.org/1999/xhtml', 'http://www.mozilla.org/newlayout/xml/parsererror.xml'].includes(node.namespaceURI))) throw new Error('Enter valid XML.');
      return get('xml');
    }
    case 'email': {
      const email = emailAddress(get('email'));
      const at = email.lastIndexOf('@');
      const params = [];
      if (get('subject')) params.push(`subject=${encodeURIComponent(get('subject'))}`);
      if (get('message')) params.push(`body=${encodeURIComponent(get('message'))}`);
      return `mailto:${encodeURIComponent(email.slice(0, at))}@${encodeURIComponent(email.slice(at + 1))}${params.length ? '?' + params.join('&') : ''}`;
    }
    case 'phone': return `tel:${phoneNumber(get('phone'))}`;
    case 'sms': return `sms:${phoneNumber(get('phone'))}${get('message') ? '?body=' + encodeURIComponent(get('message')) : ''}`;
    case 'whatsapp': {
      const phone = phoneNumber(get('phone')).replace(/^\+/, '');
      if (!/^[1-9][0-9]{4,14}$/.test(phone)) throw new Error('Use a country code and a valid WhatsApp number.');
      return `https://wa.me/${phone}${get('message') ? '?text=' + encodeURIComponent(get('message')) : ''}`;
    }
    case 'wifi': {
      const ssid = get('ssid');
      if (!ssid) throw new Error('Network name is required.');
      const security = get('security');
      if (!['WPA', 'WEP', 'nopass'].includes(security)) throw new Error('Choose a supported Wi-Fi security type.');
      const password = get('password');
      if (security !== 'nopass' && !password) throw new Error('Wi-Fi password is required for this security type.');
      return `WIFI:T:${security};S:${escapeWifi(ssid)};${security === 'nopass' ? '' : 'P:' + escapeWifi(password) + ';'}${fields.hidden ? 'H:true;' : ''};`;
    }
    case 'vcard': {
      const name = requireValue(get('name'), 'Full name');
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'N:;;;;', `FN:${escapeVcard(name)}`];
      if (get('company').trim()) lines.push(`ORG:${escapeVcard(get('company').trim())}`);
      if (get('phone').trim()) lines.push(`TEL:${phoneNumber(get('phone'))}`);
      if (get('email').trim()) lines.push(`EMAIL:${escapeVcard(emailAddress(get('email')))}`);
      if (get('address').trim()) lines.push(`ADR:;;${escapeVcard(get('address').trim())};;;;`);
      lines.push('END:VCARD');
      return lines.map(foldVcardLine).join('\r\n');
    }
    case 'location': {
      const latitude = requireValue(get('latitude'), 'Latitude'), longitude = requireValue(get('longitude'), 'Longitude');
      if (![latitude, longitude].every(value => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value))) throw new Error('Enter decimal latitude and longitude.');
      const lat = Number(latitude), lon = Number(longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) throw new Error('Enter valid latitude and longitude.');
      return `geo:${lat},${lon}`;
    }
    case 'event': {
      const title = requireValue(get('title'), 'Event title');
      const start = localEventDate(get('start'), 'Start time'), end = localEventDate(get('end'), 'End time');
      if (end <= start) throw new Error('End time must be after start time.');
      const id = new Uint8Array(16);
      crypto.getRandomValues(id);
      const uid = Array.from(id, byte => byte.toString(16).padStart(2, '0')).join('');
      const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//QR Studio//Universal QR//EN', 'BEGIN:VEVENT', `UID:${uid}@qr-studio.invalid`, `DTSTAMP:${eventTimestamp(new Date())}`, `DTSTART:${eventTimestamp(start)}`, `DTEND:${eventTimestamp(end)}`, `SUMMARY:${escapeVcard(title)}`];
      if (get('location').trim()) lines.push(`LOCATION:${escapeVcard(get('location').trim())}`);
      lines.push('END:VEVENT', 'END:VCALENDAR');
      return lines.map(foldVcardLine).join('\r\n');
    }
    default: throw new Error('Choose a supported QR type.');
  }
}

function makeUniversalQr(factory, value, level, mask) {
  if (!['L', 'M', 'Q', 'H'].includes(level)) throw new Error('Choose an error correction level.');
  const bytes = new TextEncoder().encode(value);
  if (new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes) !== value) throw new Error('Text contains an invalid Unicode character.');
  if (bytes.length > 600) throw new Error('Content is too long. Shorten it and try again.');
  const qr = factory(0, level);
  const encoding = /^[0-9]+$/.test(value) ? 'Numeric' : /^[0-9A-Z $%*+\-./:]+$/.test(value) ? 'Alphanumeric' : /[^\x00-\x7F]/.test(value) ? 'UTF8' : 'Byte';
  qr.addData(value, encoding);
  qr.make(mask);
  if (qr.getModuleCount() > 77) throw new Error('Content is too long for a comfortably scannable QR. Shorten it or lower error correction.');
  return qr;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { UNIVERSAL_TYPES, buildUniversalPayload, makeUniversalQr };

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
    const qr = makeUniversalQr(qrcode, value, level, mask);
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
  form.addEventListener('submit', event => {
    event.preventDefault();
    clearResult('');
    try {
      const fields = Object.fromEntries(new FormData(form).entries());
      const value = buildUniversalPayload(typeSelect.value, fields);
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
