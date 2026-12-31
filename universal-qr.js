'use strict';

const handleField = { name: 'handle', label: 'handleOrLink', placeholder: 'exampleHandle', required: true, preview: true };
const copiedLink = hint => ({ name: 'url', label: 'copiedLink', hint, required: true, preview: true });

const UNIVERSAL_TYPES = {
  telegram: { label: 'telegram', fields: [handleField, { name: 'message', label: 'draftMessage', multiline: true }] },
  instagram: { label: 'instagram', fields: [handleField] },
  facebook: { label: 'facebook', fields: [handleField] },
  youtube: { label: 'youtube', fields: [handleField] },
  tiktok: { label: 'tiktok', fields: [handleField] },
  linkedin: { label: 'linkedin', fields: [{ ...handleField, label: 'slugOrLink', placeholder: 'exampleSlug' },
    { name: 'kind', label: 'linkedInKind', options: [['in', 'profile'], ['company', 'company']] }] },
  xiaohongshu: { label: 'xiaohongshu', fields: [{ ...copiedLink('xhsHint'), label: 'shareTextOrLink', multiline: true }] },
  shopee: { label: 'shopee', fields: [copiedLink('shopHint')] },
  lazada: { label: 'lazada', fields: [copiedLink('shopHint')] },
  maps: { label: 'maps', fields: [{ name: 'query', label: 'placeOrLink', required: true, preview: true },
    { name: 'placeId', label: 'placeId' }] },
  review: { label: 'review', fields: [copiedLink('reviewHint')] },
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

const TYPE_GROUPS = {
  groupContact: ['whatsapp', 'phone', 'sms', 'email', 'vcard', 'telegram'],
  groupSocial: ['instagram', 'facebook', 'youtube', 'tiktok', 'linkedin', 'xiaohongshu'],
  groupBusiness: ['shopee', 'lazada', 'maps', 'review', 'location', 'event'],
  groupBasic: ['url', 'text', 'wifi', 'number', 'json', 'xml'],
};
const QUICK_TYPES = ['url', 'whatsapp', 'wifi'];
const TYPE_LABELS = {
  telegram: 'telegram', instagram: 'instagram', facebook: 'facebook', youtube: 'youtube', tiktok: 'tiktok',
  linkedin: 'linkedin', xiaohongshu: 'xiaohongshu', shopee: 'shopee', lazada: 'lazada', maps: 'maps', review: 'review',
  url: 'typeLink', text: 'typeText', wifi: 'wifi', vcard: 'typeContact',
  email: 'email', phone: 'typePhone', sms: 'sms', whatsapp: 'whatsapp',
  location: 'typeGPS', event: 'typeEvent', number: 'number', json: 'json', xml: 'xml',
};

// The URL parser will turn even the first keystroke into a single-label hostname.
// Keep explicit intranet URLs, local development addresses and IP literals usable.
function completeWebsite(raw, value) {
  const { hostname } = new URL(value);
  if (hostname.startsWith('[') || hostname === 'localhost') return true;
  if (hostname.split('.').some(part => !part || /^-|-$/.test(part))) return false;
  return hostname.includes('.') || /^(https?:)?\/\//i.test(raw.trim()) || /:\d+/.test(raw);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { UNIVERSAL_TYPES, TYPE_LABELS, TYPE_GROUPS, QUICK_TYPES, completeWebsite, makeUniversalQr, universalWarning };
}

if (typeof document !== 'undefined') {
  const byId = id => document.getElementById(id);
  const form = byId('universal-form');
  const fieldsBox = byId('content-fields');
  const types = byId('types');
  const row = byId('content-type');
  const style = byId('style');
  const level = byId('correction-level');
  const mask = byId('universal-mask');
  const canvas = byId('universal-canvas');
  const placeholder = byId('universal-placeholder');
  const message = byId('universal-status');
  const warning = byId('universal-warning');
  const info = byId('universal-info');
  const download = byId('universal-download');
  const share = byId('universal-share');
  const copyImage = byId('universal-copy-image');
  const actionStatus = byId('universal-action-status');
  const upload = byId('static-logo');
  const logoStatus = byId('logo-status');
  const art = form.elements.namedItem('art-style');
  const artStatus = byId('art-status');
  const ink = () => form.elements.namedItem('qr-color').value;
  const size = () => Number(form.elements.namedItem('size').value);
  let type = 'url', current = null, activeMask, rotation, errorTimer;
  let logo = null, logoRevision = 0, previousLevel;
  let revision = 0, png, pngTimer, checker;

  function choice(name) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'type-choice';
    button.dataset.type = name;
    const caption = document.createElement('span');
    caption.dataset.i18n = TYPE_LABELS[name];
    button.append(Studio.icon(name), caption);
    return button;
  }

  const grid = types.querySelector('.type-grid');
  for (const [key, names] of Object.entries(TYPE_GROUPS)) {
    const group = document.createElement('section');
    const heading = document.createElement('h3');
    heading.dataset.i18n = key;
    group.append(heading, ...names.map(choice));
    grid.append(group);
  }
  const more = row.querySelector('[data-open]');
  more.before(...QUICK_TYPES.map(choice));
  row.append(grid.cloneNode(true));

  for (const group of [row, types]) {
    QrI18n.apply(group);
    group.addEventListener('click', event => {
      const button = event.target.closest('[data-type]');
      if (!button) return;
      if (types.open) types.close();
      if (type !== button.dataset.type) {
        type = button.dataset.type;
        renderFields();
      }
      const selected = [...row.querySelectorAll('[aria-pressed="true"]')].find(item => item.offsetWidth);
      selected?.focus({ preventScroll: true });
    });
  }

  function renderFields() {
    clearResult();
    row.querySelector('.extra-choice')?.remove();
    if (!QUICK_TYPES.includes(type)) {
      const extra = choice(type);
      extra.classList.add('extra-choice');
      more.before(extra);
      QrI18n.apply(extra);
    }
    for (const item of document.querySelectorAll('[data-type]')) {
      item.setAttribute('aria-pressed', item.dataset.type === type);
    }
    fieldsBox.after(message);
    fieldsBox.replaceChildren();
    form.scrollTop = 0;
    for (const spec of UNIVERSAL_TYPES[type].fields) {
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
        input = document.createElement('textarea'); input.rows = 2;
      } else {
        input = document.createElement('input'); input.type = spec.type || 'text';
        if (spec.inputMode) input.inputMode = spec.inputMode;
      }
      if (spec.name === 'url' && !spec.multiline) input.inputMode = 'url';
      if (spec.name === 'url' || spec.name === 'handle' || spec.name === 'placeId') {
        input.autocapitalize = 'none'; input.spellcheck = false;
      }
      input.name = spec.name; input.required = !!spec.required; input.autocomplete = 'off';
      if (spec.placeholder) input.dataset.i18nPlaceholder = spec.placeholder;
      if (spec.type === 'checkbox') label.append(input, title); else label.append(title, input);
      if (spec.options) label.append(Studio.icon('right'));
      if (spec.hint) {
        const hint = document.createElement('small');
        hint.dataset.i18n = spec.hint;
        label.append(hint);
      }
      fieldsBox.append(label);
      if (spec.preview) {
        const preview = document.createElement('p');
        preview.id = 'link-preview';
        preview.dir = 'ltr';
        input.setAttribute('aria-details', preview.id);
        fieldsBox.append(preview);
      }
    }
    QrI18n.apply(fieldsBox);
  }

  function clearResult() {
    ++revision;
    clearTimeout(rotation);
    clearTimeout(errorTimer);
    cancelPendingImage();
    current = png = null;
    download.disabled = share.disabled = copyImage.disabled = true;
    QrI18n.set(artStatus);
    const preview = byId('link-preview');
    if (preview) preview.textContent = '';
    canvas.hidden = true;
    placeholder.hidden = false;
    for (const node of [actionStatus, info, warning, message, byId('ready')]) QrI18n.set(node);
    for (const field of fieldsBox.querySelectorAll('[aria-invalid]')) {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
  }

  function showError(key, version) {
    if (version !== revision) return;
    const names = {
      errorInvalidHandle: 'handle', errorCopiedLink: UNIVERSAL_TYPES[type].fields[0].name,
      errorPlace: 'query', errorPlaceId: 'placeId',
      errorInvalidEmail: 'email', errorInvalidPhone: 'phone', errorWifiPassword: 'password',
      errorRequiredNetwork: 'ssid', errorRequiredName: 'name', errorRequiredEvent: 'title',
      errorRequiredLat: 'latitude', errorRequiredLon: 'longitude', errorEventOrder: 'end',
      errorRequiredStart: 'start', errorInvalidStart: 'start', errorInvalidStartLocal: 'start',
      errorRequiredEnd: 'end', errorInvalidEnd: 'end', errorInvalidEndLocal: 'end',
    };
    const field = form.elements.namedItem(names[key]) || fieldsBox.querySelector(':focus') ||
      fieldsBox.querySelector('input, textarea');
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', message.id);
    field.closest('label').after(message);
    QrI18n.set(message, key);
  }

  function cancelPendingImage() {
    clearTimeout(pngTimer);
    checker?.terminate();
    checker = null;
  }

  function show(qr) {
    activeMask = qr.getMaskPattern();
    const n = qr.getModuleCount();
    QrI18n.set(info, 'universalInfo', { version: (n - 17) / 4, n, level: level.value, mask: activeMask });
    QrI18n.set(warning, universalWarning(type, current.fields, current.value, (n + 8) * 8));
    canvas.hidden = false;
    placeholder.hidden = true;
    QrI18n.set(byId('ready'), 'qrReady');
  }

  function publish(qr, target, blob) {
    if (target !== canvas) {
      canvas.width = canvas.height = target.width;
      canvas.getContext('2d').drawImage(target, 0, 0);
      show(qr);
    }
    png = blob;
    scheduleRotation();
    download.disabled = share.disabled = copyImage.disabled = false;
  }

  // Stage rotations offscreen so the visible frame and its PNG change together.
  // Edits clear the previous PNG, allowing an immediate Plain preview.
  function draw(qr) {
    cancelPendingImage();
    const version = ++revision;
    const styled = art.value !== 'plain';
    const target = styled || png ? document.createElement('canvas') : canvas;
    target.width = target.height = size();

    function fallback() {
      if (version !== revision) return;
      art.value = 'plain';
      syncStyle();
      const key = logo ? 'artLogoFailed' : 'artFailed';
      // Never carry an unverified overlay onto the fallback.
      if (logo) applyLogo(null);
      else draw(qr);
      QrI18n.set(artStatus, key);
      QrI18n.set(actionStatus, key);
    }

    function check(blob) {
      const worker = checker = new Worker('art-check.js?v=' + self.APP_VERSION);
      const finish = passed => {
        if (version !== revision || checker !== worker) return;
        clearTimeout(pngTimer);
        worker.terminate();
        checker = null;
        if (!passed) return fallback();
        publish(qr, target, blob);
      };
      worker.onmessage = event => finish(event.data === true);
      worker.onerror = worker.onmessageerror = () => finish(false);
      pngTimer = setTimeout(() => finish(false), 8000);
      worker.postMessage({ blob, value: current.value, modules: qr.getModuleCount() });
    }

    // Prepare files before the tap so iOS can share or copy during user activation.
    function prepare() {
      try {
        if (target !== canvas) QrArt.draw(target, qr, art.value, ink(), logo);
        target.toBlob(blob => {
          if (version !== revision) return;
          if (!styled) return blob ? publish(qr, target, blob) : QrI18n.set(actionStatus, 'imageFailed');
          if (!blob) return fallback();
          try { check(blob); } catch { fallback(); }
        }, 'image/png');
      } catch {
        if (styled) fallback();
        else QrI18n.set(actionStatus, 'imageFailed');
      }
    }
    if (target === canvas) {
      QrArt.draw(canvas, qr, 'plain', ink(), logo);
      show(qr);
    }
    pngTimer = setTimeout(prepare, 90);
  }

  function scheduleRotation() {
    clearTimeout(rotation);
    if (!png || !current || mask.value !== 'rotate' || document.hidden) return;
    rotation = setTimeout(() => {
      if (!current || document.hidden) return;
      try {
        draw(makeUniversalQr(QrEncoder, current.value, level.value, (activeMask + 1) % 8));
      } catch (_) {
        clearResult();
        showError('universalUpdateFailed', revision);
      }
    }, 4000);
  }

  async function update({ restyle = false, immediate = false } = {}) {
    // Reusing the payload on style changes preserves the UID and timestamp of calendar events.
    const previous = restyle && current;
    clearResult();
    const version = revision;
    // A copied URL already identifies the destination.
    if (type === 'maps' || type === 'linkedin') {
      const option = fieldsBox.querySelector('[name=placeId], [name=kind]');
      option.closest('label').hidden = option.disabled = /^https?:/i.test(fieldsBox.querySelector('input').value.trim());
    }
    const fields = {};
    for (const input of fieldsBox.querySelectorAll('input, select, textarea')) {
      if (input.disabled || (input.type === 'checkbox' && !input.checked)) continue;
      fields[input.name] = input.value;
    }
    if (!Object.entries(fields).some(([name, value]) => !['security', 'hidden', 'kind'].includes(name) && value.trim())) return;
    try {
      await QrEncoder.load();
      if (version !== revision) return;
      const value = previous ? previous.value : QrEncoder.buildPayload(type, fields);
      if (type === 'url' && !completeWebsite(fields.url, value)) throw new Error('Enter a valid website URL.');
      if (fieldsBox.querySelector('input[type=email]:invalid')) throw new Error('Enter a valid email address.');
      const fixed = /^[0-7]$/.test(mask.value) ? Number(mask.value) : undefined;
      const qr = makeUniversalQr(QrEncoder, value, level.value, fixed);
      current = { value, fields };
      const preview = byId('link-preview');
      if (preview) preview.textContent = value;
      draw(qr);
    } catch (error) {
      if (version !== revision) return;
      current = null;
      const key = QrI18n.errorKey(error, 'generateFailed');
      errorTimer = setTimeout(() => showError(key, version), immediate ? 0 : 900);
    }
  }

  fieldsBox.addEventListener('input', event => {
    if (event.target.name === 'security') {
      const password = form.elements.namedItem('password');
      password.closest('label').hidden = password.disabled = event.target.value === 'nopass';
    }
    if (event.isComposing) clearResult();
    else update();
  });
  fieldsBox.addEventListener('compositionend', () => update());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!current) update({ immediate: true });
    document.activeElement.blur();
  });
  function syncStyle() {
    byId('size-label').textContent = size() + ' px';
    const label = style.querySelector('.art-options input:checked + span [data-i18n]');
    QrI18n.set(byId('art-label'), art.value === 'plain' ? null : label.dataset.i18n);
    for (const sample of style.querySelectorAll('.art-options canvas')) {
      QrArt.sample(sample, sample.closest('label').control.value, ink());
    }
  }
  style.addEventListener('change', event => {
    if (event.target === upload) return;
    syncStyle();
    update({ restyle: true });
  });

  function applyLogo(image, source) {
    if (image && !logo) previousLevel = level.value;
    if (image) level.value = 'H';
    else if (logo) level.value = previousLevel;
    level.disabled = !!image;
    logo = image;
    if (source !== 'upload') upload.value = '';
    byId('no-logo').setAttribute('aria-pressed', !image);
    byId('use-logo').setAttribute('aria-pressed', source === 'sample');
    upload.closest('label').classList.toggle('selected', source === 'upload');
    QrI18n.set(logoStatus, 'staticLogoHint');
    update({ restyle: true });
  }

  async function loadLogo(file) {
    const request = ++logoRevision;
    if (file && (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
      upload.value = '';
      return QrI18n.set(logoStatus, 'logoSize');
    }
    const image = new Image();
    image.src = file ? URL.createObjectURL(file) : 'assets/sample-logo.svg';
    try {
      await image.decode();
      if (request === logoRevision) applyLogo(image, file ? 'upload' : 'sample');
    } catch (_) {
      if (request !== logoRevision) return;
      upload.value = '';
      QrI18n.set(logoStatus, 'logoReadFailed');
    } finally {
      if (file) URL.revokeObjectURL(image.src);
    }
  }
  upload.addEventListener('change', () => { if (upload.files[0]) loadLogo(upload.files[0]); });
  byId('use-logo').addEventListener('click', () => loadLogo());
  byId('no-logo').addEventListener('click', () => { ++logoRevision; applyLogo(null); });
  byId('universal-clear').addEventListener('click', () => {
    ++logoRevision;
    form.reset();
    type = 'url';
    logo = null;
    renderFields();
    applyLogo(null);
    syncStyle();
    fieldsBox.querySelector('input').focus({ preventScroll: true });
  });
  download.addEventListener('click', () => {
    if (!png) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(png);
    link.download = 'qr-code.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  function imageMenu() {
    const dialog = byId('image-actions');
    const image = byId('image-output');
    image.src = URL.createObjectURL(png);
    dialog.addEventListener('close', () => {
      URL.revokeObjectURL(image.src);
      image.removeAttribute('src');
    }, { once: true });
    dialog.showModal();
  }

  share.addEventListener('click', async () => {
    if (!png) return;
    const requested = current;
    try {
      const data = { files: [new File([png], 'qr-code.png', { type: 'image/png' })] };
      if (!navigator.share || !navigator.canShare?.(data)) return imageMenu();
      await navigator.share(data);
    } catch (error) {
      if (current === requested && error.name !== 'AbortError') QrI18n.set(actionStatus, 'shareImageFailed');
    }
  });
  copyImage.addEventListener('click', async () => {
    if (!png) return;
    const requested = current;
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem !== 'function' ||
          ClipboardItem.supports?.('image/png') === false) return imageMenu();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      if (current === requested) QrI18n.set(actionStatus, 'imageCopied');
    } catch (_) {
      if (current === requested) QrI18n.set(actionStatus, 'copyImageFailed');
    }
  });
  document.addEventListener('visibilitychange', scheduleRotation);
  renderFields();
  syncStyle();
}
