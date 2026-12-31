'use strict';

// Validate copied destinations locally. Return the original URL so signed queries,
// repeated parameters and short-link tokens survive without reserialization.
const QrLinks = (() => {
  const handles = {
    telegram: /^[a-z0-9_]+$/i,
    instagram: /^(?!\.)(?!.*\.\.)[a-z0-9._]{0,29}[a-z0-9_]$/i,
    facebook: /^[a-z0-9]+(?:\.[a-z0-9]+)*$/i,
    youtube: /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._·-]*$/u,
    tiktok: /^[a-z0-9._]{0,23}[a-z0-9_]$/i,
    linkedin: /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,
  };
  const hosts = {
    telegram: ['t.me', 'telegram.me'],
    instagram: ['instagram.com', 'www.instagram.com'],
    facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com'],
    youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
    tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    linkedin: ['linkedin.com', 'www.linkedin.com', 'my.linkedin.com', 'sg.linkedin.com'],
    xiaohongshu: ['xhslink.com', 'www.xhslink.com', 'xiaohongshu.com', 'www.xiaohongshu.com'],
    shopee: ['shopee.com.my', 'www.shopee.com.my', 's.shopee.com.my', 'shopee.my',
      'shopee.sg', 'www.shopee.sg', 's.shopee.sg', 'shope.ee', 'shp.ee'],
    lazada: ['lazada.com.my', 'www.lazada.com.my', 's.lazada.com.my', 'c.lazada.com.my',
      'lazada.sg', 'www.lazada.sg', 's.lazada.sg', 'c.lazada.sg', 's.lazada.com', 'c.lazada.com'],
    maps: ['maps.app.goo.gl', 'goo.gl', 'maps.google.com', 'google.com', 'www.google.com',
      'www.google.com.my', 'www.google.com.sg', 'maps.google.com.my', 'maps.google.com.sg'],
    review: ['g.page', 'search.google.com', 'www.google.com', 'google.com', 'maps.google.com', 'maps.app.goo.gl'],
  };

  function validHandle(type, segment) {
    try { return handles[type].test(decodeURIComponent(segment)); }
    catch { return false; }
  }

  function destination(type, url) {
    const { hostname: host, pathname: path, searchParams: query } = url;
    const slug = path.slice(1).replace(/\/$/, '');
    if (slug.startsWith('/')) return false;
    const has = key => !!query.get(key)?.trim();
    switch (type) {
      case 'telegram':
      case 'instagram':
        return validHandle(type, slug);
      case 'facebook':
        return slug === 'profile.php' ? /^\d+$/.test(query.get('id')) :
          !!slug && !/^(?:l\.php|login|sharer)(?:\/|$)/i.test(slug);
      case 'youtube':
        if (host === 'youtu.be') return /^[\w-]+$/.test(slug);
        if (slug === 'watch') return /^[\w-]+$/.test(query.get('v') || '');
        if (slug.startsWith('@')) return validHandle(type, slug.slice(1).split('/')[0]);
        return /^(?:channel|c|user|shorts|live|embed)\/[^/]+(?:\/.*)?$/.test(slug);
      case 'tiktok':
        if (host.startsWith('vm.') || host.startsWith('vt.')) return /^[\w-]+$/.test(slug);
        if (/^t\/[\w-]+$/.test(slug)) return true;
        return /^@[\w.]+(?:\/(?:video|photo)\/\d+)?$/.test(slug) && handles.tiktok.test(slug.slice(1).split('/')[0]);
      case 'linkedin':
        return /^(in|company)\/[^/]+$/.test(slug) && validHandle(type, slug.split('/')[1]);
      case 'xiaohongshu':
        if (host === 'xhslink.com' || host === 'www.xhslink.com') return /^(?:[a-z]\/)?[\w-]+$/i.test(slug);
        return /^(?:user\/profile|explore|discovery\/item|note)\/[\w-]+$/.test(slug);
      case 'shopee':
      case 'lazada':
        return !!slug;
      case 'maps':
        if (host === 'maps.app.goo.gl') return /^[\w-]+$/.test(slug);
        if (host === 'goo.gl') return /^maps\/[\w-]+$/.test(slug);
        if (slug === 'maps' || (!slug && host.startsWith('maps.google.'))) {
          return has('q') || has('cid') || has('query');
        }
        if (slug === 'maps/search') return has('query') || has('q');
        return /^maps\/(?:place\/|search\/|@).+/.test(slug);
      case 'review':
        if (host === 'g.page') return /^(?:r\/)?[\w.-]+\/review$/.test(slug);
        if (host === 'maps.app.goo.gl') return /^[\w-]+$/.test(slug);
        if (slug === 'local/writereview') return has('placeid');
        return /^maps\/place\/.*!12e1(?:!|$)/.test(slug);
    }
  }

  function copied(type, raw) {
    // Check the authority before parsing too. URL otherwise repairs backslashes,
    // strips tabs and accepts empty credentials and encoded host characters.
    if (!/^https:\/\/[a-z0-9.-]+(?::443)?\//i.test(raw) || /[\s\\\x00-\x1f\x7f]/.test(raw)) return false;
    let url;
    try { url = new URL(raw); } catch { return false; }
    return url.protocol === 'https:' && !url.username && !url.password &&
      hosts[type].includes(url.hostname) && destination(type, url);
  }

  function profile(type, handle, kind) {
    if (!handles[type].test(handle)) throw new Error('Check the username or paste a full link.');
    switch (type) {
      case 'telegram': return 'https://t.me/' + handle;
      case 'instagram': return 'https://www.instagram.com/' + handle + '/';
      case 'facebook': return 'https://www.facebook.com/' + handle;
      case 'youtube': return 'https://www.youtube.com/@' + encodeURIComponent(handle);
      case 'tiktok': return 'https://www.tiktok.com/@' + handle;
      case 'linkedin': return 'https://www.linkedin.com/' + (kind === 'company' ? 'company/' : 'in/') + encodeURIComponent(handle);
    }
  }

  function build(type, fields) {
    if (!Object.hasOwn(hosts, type)) return;
    const raw = (fields.handle ?? fields.url ?? fields.query ?? '').trim();
    let link = raw;
    // Do not turn malformed links or a non-Maps URL into a place search.
    const looksLikeUrl = /^(?:[a-z][\w+.-]*:|https?[/\\]|[/\\]|\S+\.[a-z]+(?:[/?#]|$))/i;
    if (type === 'maps' && !looksLikeUrl.test(raw)) {
      if (!raw) throw new Error('Enter a place or address.');
      const id = fields.placeId?.trim();
      if (id && !/^[\w-]+$/.test(id)) throw new Error('Check the Place ID.');
      return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(raw) +
        (id ? '&query_place_id=' + encodeURIComponent(id) : '');
    }
    if (handles[type] && !/^https?:/i.test(raw)) {
      link = profile(type, raw.replace(/^@/, ''), fields.kind);
    } else {
      if (type === 'xiaohongshu') {
        const match = raw.match(/https?:\/\/[^\s<>"“”「」【】。！？，、；）]+/i);
        link = match?.[0] || '';
        if (!/[?#]/.test(link)) link = link.replace(/[.,!;)]+$/, '');
      }
      if (!copied(type, link)) throw new Error('Check the link and paste it again.');
    }
    if (type === 'telegram' && fields.message) {
      const [base, ...fragment] = link.split('#');
      const draft = 'text=' + encodeURIComponent(fields.message);
      const updated = /[?&]text=/.test(base) ? base.replace(/([?&])text=[^&]*/, '$1' + draft) :
        base + (base.includes('?') ? '&' : '?') + draft;
      return [updated, ...fragment].join('#');
    }
    return link;
  }

  return { build };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QrLinks;
