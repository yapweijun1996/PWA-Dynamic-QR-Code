'use strict';

// Optional Pomelo integration. Static QR inputs never cross the network.
(() => {
  const copy = {
    title: ['Editable link', '可编辑链接', 'Pautan boleh edit'],
    privacy: [
      'Pomelo stores editable destinations and sends them for AI safety checks. Scans go through an online redirect service. It records daily totals without visitor profiles. Network providers process requests and may keep logs.',
      'Pomelo 会保存可编辑的目标网址，并发送给 AI 做安全检查。扫码时会经过在线跳转服务。该服务只统计每天的请求次数，不建立访客档案。网络服务商会处理请求，并可能保留日志。',
      'Pomelo menyimpan destinasi dan menghantarnya untuk semakan keselamatan AI. Imbasan melalui perkhidmatan ubah hala dalam talian yang merekodkan jumlah harian tanpa profil pelawat. Penyedia rangkaian memproses permintaan dan mungkin menyimpan log.',
    ],
    report: ['Report abuse', '举报滥用', 'Laporkan penyalahgunaan'],
    signedOut: ['Sign in to change the destination after printing and see daily scans.', '登录后，打印好的二维码也能更换目标网址，还可查看每日扫码次数。', 'Log masuk untuk mengubah destinasi selepas dicetak dan melihat imbasan harian.'],
    signIn: ['Sign in to Pomelo', '登录 Pomelo', 'Log masuk ke Pomelo'],
    online: ['Scans require the online service. Test the code before printing.', '扫码需要在线服务。请在打印前测试。', 'Imbasan memerlukan perkhidmatan dalam talian. Uji kod sebelum mencetak.'],
    short: ['Short URL', '短链接', 'URL pendek'],
    target: ['Public HTTPS destination', '公开的 HTTPS 网址', 'Destinasi HTTPS awam'],
    screen: ['Pomelo saves this URL and checks it with AI. Leave out private data.', 'Pomelo 会保存网址并交给 AI 检查。请勿包含私人信息。', 'Pomelo menyimpan URL ini dan menyemaknya dengan AI. Jangan sertakan data peribadi.'],
    newLink: ['New link', '新建链接', 'Pautan baharu'],
    links: ['My links', '我的链接', 'Pautan saya'],
    limit: ['Active limit per account', '每个账号的启用上限', 'Had aktif setiap akaun'],
    create: ['Create link', '创建链接', 'Cipta pautan'],
    change: ['Change destination', '更换目标网址', 'Ubah destinasi'],
    pause: ['Pause', '暂停', 'Jeda'],
    resume: ['Resume', '恢复', 'Sambung'],
    show: ['Show QR', '显示二维码', 'Papar QR'],
    refresh: ['Refresh', '刷新', 'Muat semula'],
    fetching: ['Fetching your links…', '正在获取你的链接…', 'Mengambil pautan anda…'],
    slow: ['This is taking longer than usual.', '这次需要多等一会儿。', 'Ini mengambil masa lebih lama daripada biasa.'],
    retry: ['Retry', '重试', 'Cuba lagi'],
    saving: ['Saving…', '保存中…', 'Menyimpan…'],
    active: ['Active', '已启用', 'Aktif'],
    paused: ['Paused', '已暂停', 'Dijeda'],
    blocked: ['Blocked', '已封禁', 'Disekat'],
    review: ['Safety check pending', '等待安全检查', 'Menunggu semakan keselamatan'],
    rejected: ['Destination rejected', '目标网址未通过检查', 'Destinasi ditolak'],
    publishing: ['Updating the redirect service', '正在更新跳转服务', 'Mengemas kini perkhidmatan ubah hala'],
    pending: ['An earlier destination may still work. Refresh to check.', '原网址可能仍然有效。请刷新查看。', 'Destinasi lama mungkin masih aktif. Muat semula untuk menyemak.'],
    counts: ['Redirect requests', '跳转请求次数', 'Permintaan ubah hala'],
    daily: ['Daily counts (UTC)', '每日次数（UTC）', 'Jumlah harian (UTC)'],
    measure: ['Counts are approximate and include repeat scans and bots.', '次数为估算值，包含重复扫码和机器人。', 'Anggaran ini termasuk imbasan berulang dan bot.'],
    csv: ['Export CSV', '导出 CSV', 'Eksport CSV'],
    admin: ['Superadmin', '超级管理员', 'Pentadbir super'],
    saveLimit: ['Save limit', '保存上限', 'Simpan had'],
    code: ['Code from any short URL', '任意短链接的代码', 'Kod daripada sebarang URL pendek'],
    block: ['Block permanently', '永久封禁', 'Sekat secara kekal'],
    blockedNow: ['Code blocked.', '代码已封禁。', 'Kod disekat.'],
    blockPending: ['Block queued. The link may still work.', '已排队封禁。链接可能仍然有效。', 'Sekatan dalam giliran. Pautan mungkin masih aktif.'],
    saved: ['Saved', '已保存', 'Disimpan'],
    invalid: ['Check the value and try again.', '请检查输入再试。', 'Semak nilai dan cuba lagi.'],
    denied: ['This account does not have access to editable links.', '此账号无权使用可编辑链接。', 'Akaun ini tiada akses kepada pautan boleh edit.'],
    missing: ['Code not found.', '找不到代码。', 'Kod tidak ditemui.'],
    conflict: ['This link has changed. Refresh and try again.', '链接已更改，请刷新后重试。', 'Pautan telah berubah. Muat semula dan cuba lagi.'],
    limited: ['Limit reached. Pause another link or try later.', '已达到上限。请暂停其他链接或稍后再试。', 'Had dicapai. Jeda pautan lain atau cuba kemudian.'],
    failed: ['Service unavailable. Refresh and try again.', '服务暂时不可用。请刷新后重试。', 'Perkhidmatan tidak tersedia. Muat semula dan cuba lagi.'],
  };
  for (const [key, labels] of Object.entries(copy)) {
    ['en', 'zh', 'ms'].forEach((lang, i) => { QR_TRANSLATIONS[lang]['editable_' + key] = labels[i]; });
  }
  const t = key => QrI18n.t('editable_' + key);
  const node = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const label = key => {
    const span = node('span', '', t(key));
    span.dataset.i18n = 'editable_' + key;
    return span;
  };
  if (document.body.classList.contains('privacy')) {
    const section = document.createElement('section');
    const title = document.createElement('h2');
    const text = document.createElement('p');
    title.append(label('title'));
    text.append(label('privacy'));
    section.append(title, text);
    document.querySelector('.reading').append(section);
    return;
  }

  const entry = node('button', 'row');
  entry.type = 'button';
  entry.setAttribute('aria-haspopup', 'dialog');
  entry.append(Studio.icon('url'), label('title'), Studio.icon('right'));
  document.querySelector('.style-button').before(entry);
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'editable-title');
  const head = node('div', 'sheet-head');
  const title = document.createElement('h2');
  title.id = 'editable-title';
  title.tabIndex = -1;
  title.autofocus = true;
  title.append(label('title'));
  const close = node('button', 'circle');
  close.dataset.i18nAriaLabel = 'close';
  close.append(Studio.icon('close'));
  close.onclick = () => dialog.close();
  head.append(title, close);
  const status = node('p', 'field-help');
  status.setAttribute('role', 'status');
  const content = document.createElement('fieldset');
  const refresh = node('button', 'text-button');
  refresh.append(Studio.icon('rotate'), label('refresh'));
  const footer = node('div', 'heading');
  const report = node('a', 'text-button');
  report.href = 'mailto:support@pomelostem.com?subject=QR%20abuse';
  report.append(label('report'));
  footer.append(refresh, report);
  dialog.append(head, status, content, footer);
  QrI18n.apply(dialog);
  document.body.append(dialog);

  const endpoint = '/api/qr/links';
  let account, request, loading;
  function reset() {
    loading?.cancel();
    request?.abort();
    request = account = null;
    content.replaceChildren();
    status.textContent = '';
  }
  dialog.onclose = reset;
  window.addEventListener('pagehide', () => { dialog.close(); reset(); });
  entry.onclick = () => {
    dialog.showModal();
    dialog.scrollTop = 0;
    load(selectedCode());
  };
  refresh.onclick = () => load(content.querySelector('select')?.value);

  async function api(signal, suffix = '', body) {
    const response = await fetch(endpoint + suffix, {
      method: body ? 'POST' : 'GET', body, credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal,
    });
    if (!response.ok) throw response.status;
    return response.json();
  }

  // The hosted controller supplies timing and Retry. Native progress also works offline.
  function startLoading(controller, action, retry) {
    const region = node('div', 'ui-load field-help');
    region.dataset.load = '';
    const progress = node('progress', 'ui-load__skeleton');
    progress.setAttribute('aria-hidden', 'true');
    const line = node('div', 'ui-load__status');
    line.setAttribute('role', 'status');
    const text = label(action ? 'saving' : 'fetching');
    text.dataset.loadLabel = '';
    line.append(text);
    const hint = label('slow');
    hint.dataset.loadHint = '';
    const error = node('div', 'ui-load__error');
    error.dataset.loadError = '';
    error.setAttribute('role', 'alert');
    const message = node('p', '');
    message.dataset.loadMessage = '';
    const again = button('retry', window.PomeloLoading ? null : retry);
    again.dataset.loadRetry = '';
    error.append(message, again);
    hint.hidden = error.hidden = true;
    region.append(progress, line, hint, error);
    status.before(region);
    const loader = window.PomeloLoading?.attach(region, {
      kind: action ? 'write' : 'read', onRetry: retry,
      onShow: () => { region.hidden = false; },
      onHide: () => region.remove(),
      onTimeout: () => controller.abort(), timeoutMessage: t('failed'),
    });
    region.hidden = !!loader;
    loader?.start();
    return {
      cancel() {
        loader?.stop(true);
        region.remove();
      },
      stop() {
        if (!loader || loader.state === 'idle') region.remove();
        loader?.stop();
      },
      fail(reason) {
        if (loader) return loader.fail(reason);
        progress.hidden = line.hidden = true;
        message.textContent = reason;
        error.hidden = false;
      },
    };
  }

  // Cancel stale reads when switching links or closing. Never replay a failed write from the browser.
  async function load(code, action, values) {
    loading?.cancel();
    request?.abort();
    const controller = request = new AbortController();
    const { signal } = controller;
    loading = startLoading(controller, action, () => load(code));
    status.textContent = '';
    content.disabled = refresh.disabled = true;
    dialog.scrollTop = 0;
    let notice = '';
    try {
      if (action) {
        if (values.code === selectedCode() && values.code) clearPreview();
        const result = await api(signal, '', new URLSearchParams({ csrf: account.csrf, action, ...values }));
        if (action === 'block') notice = t(result.pending ? 'blockPending' : 'blockedNow');
        else if (action === 'limit') notice = t('saved');
        else code = result.code || code;
      }
      const data = await api(signal);
      if (signal.aborted) return;
      if (selectedCode() && !data.links.some(link => link.code === selectedCode() && link.state === 'active')) clearPreview();
      account = data;
      render(code);
      loading.stop();
      status.textContent = notice;
    } catch (error) {
      if (controller !== request) return;
      if (error === 401 || error === 403 || error === 409 || !account || (action && ![400, 429].includes(error))) {
        clearPreview();
        account = null;
        content.replaceChildren();
      }
      if (error === 401) {
        const login = node('a', 'button primary', t('signIn'));
        login.href = '/login?next=%2Fqr-studio%2F';
        content.append(login);
      }
      const key = { 400: 'invalid', 401: 'signedOut', 403: 'denied', 404: 'missing', 409: 'conflict', 429: 'limited' }[error];
      const reason = [notice, t(key || 'failed')].filter(Boolean).join(' ');
      if (key) {
        loading.stop();
        status.textContent = reason;
      } else if (!signal.aborted) loading.fail(reason);
    } finally {
      if (controller === request) content.disabled = refresh.disabled = false;
    }
  }

  function field(key, control) {
    const row = node('label', 'field', t(key));
    row.append(control);
    if (control.tagName === 'SELECT') row.append(Studio.icon('right'));
    return row;
  }

  function button(key, run, className = 'button') {
    const b = node('button', className, t(key));
    b.type = 'button';
    b.onclick = run;
    return b;
  }

  function render(code) {
    const { links, limit, admin } = account;
    const selected = links.find(item => item.code === code);
    const list = document.createElement('select');
    list.add(new Option(t('newLink'), ''));
    for (const link of links) {
      const host = new URL(link.target).hostname;
      list.add(new Option(host + ' · ' + link.code, link.code));
    }
    list.value = selected?.code || '';
    list.onchange = () => { status.textContent = ''; render(list.value); };
    const state = selected ? t(selected.state) + ' · ' : '';
    content.replaceChildren(field('links', list), node('p', 'field-help', state + t('limit') + ' · ' + limit));
    const target = document.createElement('input');
    Object.assign(target, { type: 'url', required: true, autocomplete: 'off', spellcheck: false,
      placeholder: 'https://example.com/', value: selected?.target || '', pattern: 'https://.+' });
    target.disabled = ['blocked', 'publishing'].includes(selected?.state);
    content.append(field('target', target), node('p', 'field-help', t('screen')));
    const params = selected ? { code, revision: selected.revision } : {};
    const actions = node('div', 'result-actions');
    const preview = button('show', () => show(selected), 'button primary');
    if (!target.disabled) {
      const save = () => {
        if (target.reportValidity()) load(code, selected ? 'change' : 'create', { ...params, target: target.value });
      };
      const submit = button(selected ? 'change' : 'create', save, selected ? 'button' : 'button primary');
      actions.append(submit);
      if (selected) {
        const toggle = selected.state === 'paused' ? 'resume' : 'pause';
        const toggleButton = button(toggle, () => load(code, toggle, params));
        actions.append(toggleButton);
        const sync = () => {
          const unchanged = target.value === selected.target;
          submit.disabled = unchanged;
          preview.disabled = !unchanged;
          if (toggle === 'resume') toggleButton.disabled = !unchanged;
        };
        target.oninput = sync;
        sync();
      }
    }
    content.append(actions);
    if (selected) {
      if (selected.state === 'active') {
        content.append(node('p', 'field-help', t('online')), preview);
      } else if (['review', 'rejected', 'publishing'].includes(selected.state)) {
        content.append(node('p', 'field-help', t('pending')));
      }
      const summary = node('div', 'heading');
      const total = node('strong', '', t('counts') + ' · …');
      const csv = node('a', 'text-button', t('csv'));
      csv.href = endpoint + '/' + code + '.csv';
      summary.append(total, csv);
      const days = document.createElement('details');
      const heading = node('summary', '', t('daily'));
      heading.append(Studio.icon('right'));
      days.append(heading, node('p', 'field-help', t('measure')));
      content.append(summary, days);
      api(request.signal, '/' + code).then(result => {
        total.textContent = t('counts') + ' · ' + result.total;
        for (const day of result.daily) days.append(node('p', 'field-help', day.day + ' · ' + day.count));
      }).catch(() => { total.textContent = t('failed'); });
    }
    if (admin) {
      const settings = document.createElement('details');
      const number = document.createElement('input');
      Object.assign(number, { type: 'number', min: 0, max: 100, required: true, value: limit });
      const block = document.createElement('input');
      Object.assign(block, { autocomplete: 'off', required: true, autocapitalize: 'none', spellcheck: false });
      const heading = node('summary', '', t('admin'));
      heading.append(Studio.icon('right'));
      settings.append(heading, field('limit', number),
        button('saveLimit', () => number.reportValidity() && load(code, 'limit', { limit: number.value })),
        field('code', block), button('block', () => block.reportValidity() && load(code, 'block', { code: block.value.trim() })));
      content.append(settings);
    }
  }

  // Use Studio's existing renderer, PNG verification, styles, sharing and clear behavior.
  function selectedCode() {
    return document.querySelector('#content-fields input')?.dataset.editableCode;
  }
  function clearPreview() {
    if (selectedCode()) document.getElementById('universal-clear').click();
  }
  document.getElementById('content-type').addEventListener('click', event => {
    if (event.target.closest('[data-type="url"]')) clearPreview();
  });
  function show(link) {
    dialog.close();
    if (!selectedCode()) document.querySelector('#content-type [data-type="url"]').click();
    const url = document.querySelector('#content-fields input[name="url"]');
    url.value = link.url;
    url.readOnly = true;
    url.dataset.editableCode = link.code;
    url.closest('label').querySelector('span').dataset.i18n = 'editable_short';
    QrI18n.apply(url.closest('label'));
    url.dispatchEvent(new Event('input', { bubbles: true }));
  }
})();
