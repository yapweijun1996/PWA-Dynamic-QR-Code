'use strict';

// A single stroke set for navigation, QR types and commands. Keep text beside the SVG for translation.
const Studio = (() => {
  const paths = {
    qr: 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM21 15v3M15 21h6',
    create: 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM17.5 14v7M14 17.5h7',
    rotate: 'M21 10a9 9 0 0 0-15-4L3 9m0-6v6h6M3 14a9 9 0 0 0 15 4l3-3m0 6v-6h-6',
    scan: 'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M3 12h18',
    url: 'M9.5 14.5l5-5M8 10l-3 3a4.25 4.25 0 0 0 6 6l3-3M10 8l3-3a4.25 4.25 0 0 1 6 6l-3 3',
    text: 'M4 8V5h16v3M12 5v15m-4 0h8',
    wifi: 'M2 8a16 16 0 0 1 20 0M5.5 12a10.8 10.8 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 20h.01',
    vcard: 'M6 3h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2V5q0-2 2-2zm6 4a2.5 2.5 0 1 0 .01 0M8 17c.5-4 7.5-4 8 0M2 8h3m-3 8h3',
    email: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM3 6l9 7 9-7',
    phone: 'M7 3H5Q2 3 3 8q3 10 13 13 5 1 5-2v-2l-5-3-2 2q-4-2-6-6l2-2z',
    sms: 'M6 4h12q3 0 3 3v8q0 3-3 3h-8l-7 3V7q0-3 3-3zM8 9h8m-8 4h5',
    whatsapp: 'M3 5h14v10H9l-5 4v-4H3zM8 9h4M18 9h3v12l-4-3h-5',
    telegram: 'M4 4h16v13h-5l-3 4-3-4H4zM8 9h.1m3.9 0h.1m3.9 0h.1',
    instagram: 'M3 5h15v14H3zM3 16l5-5 4 4 2-2 4 4M13 9h.1M21 8v8',
    facebook: 'M9 4a3 3 0 1 0 .01 0M2 20v-2a7 5 0 0 1 14 0v2M16 5a3 3 0 0 1 0 6M18 14q4 1 4 6',
    youtube: 'M3 4h18v13H3zM8 21h8M7 8v5m4-5h6m-6 5h3',
    tiktok: 'M6 3h12v18H6zM6 7h12M6 17h12M10 3v4m4 10v4M10 11h4',
    linkedin: 'M3 7h18v13H3zM8 7V4h8v3M3 12q9 4 18 0M12 13v3',
    xiaohongshu: 'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15M6 9h3m-3 4h3',
    shopee: 'M3 10l3-6h12l3 6q-1 4-6 1-3 3-6 0-4 3-6-1zM5 13v7h14v-7M10 20v-5h4v5',
    lazada: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M8 5l9 4v4',
    maps: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6 3V6',
    review: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
    location: 'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12zm0-15a3 3 0 1 0 .01 0',
    number: 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
    json: 'M9 3Q5 3 6 8t-3 4q4 0 3 4t3 5M15 3q4 0 3 5t3 4q-4 0-3 4t-3 5',
    xml: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
    event: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2',
    more: 'M5 11a1 1 0 1 0 .01 0M12 11a1 1 0 1 0 .01 0M19 11a1 1 0 1 0 .01 0',
    close: 'M6 6l12 12M6 18 18 6',
    right: 'M9 6l6 6-6 6',
    check: 'M5 12l5 5 9-10',
    sliders: 'M3 7h4m5 0h9M3 17h9m5 0h4M9.5 4.5a2.5 2.5 0 1 0 .01 0m5 10a2.5 2.5 0 1 0 .01 0',
    palette: 'M21.5 11a9.5 9.5 0 1 0-10 10.5c3 0 3-2 2-4-1-2 0-3 2-3h3q3 0 3-3.5zM7 13h.4m.6-5h.4M13 6h.4M17 9h.4',
    save: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    share: 'M12 15V2M7 7l5-5 5 5M7 10H4v11h16V10h-3',
    copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2zM15 5V3H3v12h2',
    shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6',
    camera: 'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2zM12 9a4 4 0 1 0 .01 0',
    image: 'M3 3h18v18H3zM3 17l5-5 3 3 5-5 5 5M8 7h.1',
    play: 'M6 4l13 8-13 8z',
    stop: 'M5 5h14v14H5z',
    border: 'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3zM8 8h8v8H8z',
    globe: 'M12 2a10 10 0 1 0 .01 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }
  for (const slot of document.querySelectorAll('[data-icon]')) slot.replaceWith(icon(slot.dataset.icon));
  for (const select of document.querySelectorAll('.field select')) select.after(icon('right'));
  for (const swatch of document.querySelectorAll('.color-swatch')) swatch.append(icon('check'));
  for (const trigger of document.querySelectorAll('[data-open]')) {
    trigger.addEventListener('click', () => {
      const sheet = document.getElementById(trigger.dataset.open);
      sheet.showModal();
      sheet.scrollTop = 0;
    });
  }
  for (const sheet of document.querySelectorAll('dialog')) {
    sheet.querySelector('h2').tabIndex = -1;
    sheet.querySelector('h2').autofocus = true;
    sheet.querySelector('[data-close]').addEventListener('click', () => sheet.close());
    sheet.addEventListener('click', event => {
      if (event.target !== sheet) return;
      const { left, right, top, bottom } = sheet.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) sheet.close();
    });
  }
  return { icon };
})();

// iOS pans the visual viewport independently of the layout viewport during keyboard use.
// Anchor the editor to that visible rectangle and scroll only the fields inside it.
if (document.body.classList.contains('index') && window.visualViewport) {
  const view = window.visualViewport;
  const editor = document.getElementById('universal-form');
  // Keep the viewport adjustments in the same-origin stylesheet.
  const rules = document.querySelector('link[rel="stylesheet"]').sheet?.cssRules;
  const viewport = Array.from(rules || []).find(rule => rule.selectorText === ':root')?.style;
  function fitEditor() {
    const compact = view.height < document.documentElement.clientHeight - 100 ||
      (view.height < 540 && editor.contains(document.activeElement));
    document.body.classList.toggle('typing', compact);
    viewport?.setProperty('--visible', view.height + 'px');
    viewport?.setProperty('--pan', view.offsetTop + 'px');
    const focused = document.activeElement;
    if (!compact || !focused.closest('#content-fields')) return;
    const field = focused.getBoundingClientRect(), box = editor.getBoundingClientRect();
    if (field.bottom > box.bottom - 6) editor.scrollTop += field.bottom - box.bottom + 6;
    else if (field.top < box.top) editor.scrollTop += field.top - box.top - 6;
  }
  view.addEventListener('resize', fitEditor);
  view.addEventListener('scroll', fitEditor);
  editor.addEventListener('focusin', () => requestAnimationFrame(fitEditor));
  editor.addEventListener('focusout', () => requestAnimationFrame(fitEditor));
  fitEditor();
}
