const assert = require('node:assert/strict');
const { UNIVERSAL_TYPES, makeUniversalQr, universalWarning, completeWebsite } = require('../universal-qr.js');
const { dictionaries, errorKey } = require('../i18n.js');
const qrcode = require('../vendor/qrcode-generator/qrcode.js');
const QrEncoder = require('./load_qr_encoder.js');
const jsQR = require('../vendor/jsqr/jsQR.js');
// The content formats are built by the shared engine; the expectations below are unchanged from the JavaScript version.
const build = (type, fields) => QrEncoder.buildPayload(type, fields);

assert.equal(build('url', { url: 'example.com/a?x=1' }), 'https://example.com/a?x=1');
assert.equal(build('url', { url: '例子.测试:8443/a?x=hello world' }), 'https://xn--fsqu00a.xn--0zwm56d:8443/a?x=hello%20world');
assert.equal(build('url', { url: 'localhost:3000/a' }), 'https://localhost:3000/a');
assert.equal(build('url', { url: 'http://127.0.0.1:8080/a' }), 'http://127.0.0.1:8080/a');
assert.equal(build('url', { url: '[::1]:8080/a' }), 'https://[::1]:8080/a');
assert.equal(build('url', { url: '//example.org/a' }), 'https://example.org/a');
for (const url of ['https//example.org/cafe', 'http//example.org', 'http:/example.org', 'https:///example.org', '/example.org',
  'tea shop.example.org/menu', 'https://tea\tshop.example.org', 'tea%20shop.example.org', 'https', 'https://HTTPS:8443/a', 'https.']) {
  assert.throws(() => build('url', { url }), error => errorKey(error) === 'errorInvalidUrl', url);
}
for (const url of ['h', 'http', 'exam', 'example.', 'a..com', '-bad.org']) {
  assert.equal(completeWebsite(url, build('url', { url })), false, 'no live preview for ' + url);
}
for (const url of ['example.org', 'localhost', 'localhost:3000', 'https://intranet', '10.0.0.1', '[::1]', '例子.测试']) {
  assert.equal(completeWebsite(url, build('url', { url })), true, 'live preview for ' + url);
}
for (const dictionary of Object.values(dictionaries)) assert.ok(dictionary.errorInvalidUrl);
assert.throws(() => build('url', { url: 'ftp://example.org' }), /HTTP or HTTPS/);
assert.throws(() => build('url', { url: 'javascript:alert(1)' }));
assert.equal(build('text', { text: '  Hello 世界 👋  ' }), '  Hello 世界 👋  ');
assert.equal(build('number', { number: '00123' }), '00123');
assert.throws(() => build('number', { number: '12.3' }), /digits/i);
assert.equal(build('json', { json: '{"message":"你好"}' }), '{"message":"你好"}');
assert.throws(() => build('json', { json: '{bad}' }), /valid JSON/i);
assert.throws(() => build('xml', { xml: '<!DOCTYPE root><root/>' }), /document type/i);
assert.throws(() => build('text', { text: 'x'.repeat(601) }), /too long/i);
assert.equal(build('email', { email: 'test@example.com', subject: 'Hi & bye', message: 'A+B' }), 'mailto:test@example.com?subject=Hi%20%26%20bye&body=A%2BB');
assert.equal(build('phone', { phone: '+65 1234-5678' }), 'tel:+6512345678');
assert.equal(build('sms', { phone: '+65 1234-5678', message: 'Hi & hello' }), 'sms:+6512345678?body=Hi%20%26%20hello');
assert.equal(build('whatsapp', { phone: '+65 1234-5678', message: 'Hi there' }), 'https://wa.me/6512345678?text=Hi%20there');
assert.throws(() => build('whatsapp', { phone: '00123' }), /country code/i);
assert.equal(build('wifi', { security: 'WPA', ssid: '  office;east  ', password: 'a:b\\c', hidden: 'on' }), 'WIFI:T:WPA;S:  office\\;east  ;P:a\\:b\\\\c;H:true;;');
assert.equal(build('wifi', { security: 'nopass', ssid: 'cafe' }), 'WIFI:T:nopass;S:"cafe";;');
assert.equal(build('wifi', { security: 'nopass', ssid: '  ' }), 'WIFI:T:nopass;S:  ;;');
assert.throws(() => build('wifi', { security: 'WPA', ssid: 'office' }), /password/i);
for (const security of ['WPA', 'WEP', 'nopass']) {
  const fields = { security, ssid: 'Teal Guest', password: 'previous password' };
  const value = build('wifi', fields);
  if (security === 'nopass') assert.equal(value, 'WIFI:T:nopass;S:Teal Guest;;');
  assert.equal(universalWarning('wifi', fields, value, 296), security === 'nopass' ? undefined : 'wifiWarning');
}
assert.equal(build('location', { latitude: '1.3521', longitude: '103.8198' }), 'geo:1.3521,103.8198');
assert.throws(() => build('location', { latitude: '91', longitude: '0' }), /latitude/i);
assert.throws(() => build('location', { latitude: '0x10', longitude: '0' }), /decimal/i);
const card = build('vcard', { name: 'Alice; Admin', company: 'A,B', phone: '+65 1234 5678', email: 'a@example.com', address: 'Line 1\nLine 2' });
assert.match(card, /FN:Alice\\; Admin/);
assert.match(card, /ORG:A\\,B/);
assert.match(card, /ADR:;;Line 1\\nLine 2;;;;/);
assert.ok(card.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75));
const longCard = build('vcard', { name: '林'.repeat(36) });
assert.ok(longCard.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75));
assert.match(longCard, /\r\n /, 'long vCard lines should fold');
const event = build('event', { title: 'Team; meeting', start: '2027-12-10T09:00', end: '2027-12-10T10:00', location: 'Room, 2' });
assert.match(event, /BEGIN:VCALENDAR\r\nVERSION:2\.0/);
assert.match(event, /UID:[0-9a-f]{32}@qr-studio\.invalid/);
assert.match(event, /DTSTART:\d{8}T\d{6}Z/);
assert.match(event, /SUMMARY:Team\\; meeting/);
assert.match(event, /LOCATION:Room\\, 2/);
assert.throws(() => build('event', { title: 'Event', start: '2027-12-10T10:00', end: '2027-12-10T09:00' }), /after start/i);
assert.throws(() => build('unknown', {}), /supported/i);

function decode(qr) {
  const scale = 6, quiet = 4, n = qr.getModuleCount(), width = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(width * width * 4); data.fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) {
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const offset = (((y + quiet) * scale + dy) * width + (x + quiet) * scale + dx) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 0;
    }
  }
  return jsQR(data, width, width);
}
// Compare both the preset output and the independently decoded QR to fixed URLs.
const generatedLinks = [
  ['telegram', { handle: ' @cafe_123 ', message: 'Tea & 咖啡' }, 'https://t.me/cafe_123?text=Tea%20%26%20%E5%92%96%E5%95%A1'],
  ['telegram', { handle: 'https://t.me/cafe?ref=a%2fb#one', message: 'A+B' }, 'https://t.me/cafe?ref=a%2fb&text=A%2BB#one'],
  ['instagram', { handle: 'cafe.kl' }, 'https://www.instagram.com/cafe.kl/'],
  ['facebook', { handle: '@Cafe.KL' }, 'https://www.facebook.com/Cafe.KL'],
  ['youtube', { handle: '@茶室' }, 'https://www.youtube.com/@%E8%8C%B6%E5%AE%A4'],
  ['tiktok', { handle: '@cafe.kl' }, 'https://www.tiktok.com/@cafe.kl'],
  ['linkedin', { handle: 'a-lim' }, 'https://www.linkedin.com/in/a-lim'],
  ['linkedin', { handle: 'cafe-kl', kind: 'company' }, 'https://www.linkedin.com/company/cafe-kl'],
  ['xiaohongshu', { url: '看这篇笔记！\nhttps://xhslink.com/a/AbC?xsec_token=a%2B%3D，打开小红书' }, 'https://xhslink.com/a/AbC?xsec_token=a%2B%3D'],
  ['maps', { query: 'A & B, KL', placeId: 'ChIJ_abc-1' }, 'https://www.google.com/maps/search/?api=1&query=A%20%26%20B%2C%20KL&query_place_id=ChIJ_abc-1'],
  ['xiaohongshu', { url: 'https://xhslink.com/ABC?tag=key.' }, 'https://xhslink.com/ABC?tag=key.'],
  ['maps', { query: '茶室' }, 'https://www.google.com/maps/search/?api=1&query=%E8%8C%B6%E5%AE%A4'],
];
const copiedLinks = {
  telegram: ['t.me/Cafe_KL'],
  instagram: ['www.instagram.com/cafe.kl/'],
  facebook: ['m.facebook.com/profile.php?id=1234', 'www.facebook.com/share/Abc/'],
  youtube: ['www.youtube.com/channel/UC_123', 'youtu.be/x-Y', 'www.youtube.com/watch?v=a1', 'youtube.com/@Coffee', 'youtube.com/@%E8%8C%B6%E5%AE%A4'],
  tiktok: ['www.tiktok.com/@cafe/video/123', 'vt.tiktok.com/ABC/'],
  linkedin: ['www.linkedin.com/in/a-lim/', 'linkedin.com/company/cafe/'],
  xiaohongshu: ['www.xiaohongshu.com/explore/abc', 'www.xiaohongshu.com/user/profile/123', 'xhslink.com/m/ABC'],
  shopee: ['shopee.com.my/product/12/34', 's.shopee.sg/abc', 'shp.ee/aBC', 's.shopee.com.my/AbC'],
  lazada: ['www.lazada.sg/products/abc.html', 's.lazada.com.my/s.ABC', 's.lazada.sg/s.cafe'],
  maps: ['maps.app.goo.gl/ABC', 'www.google.com/maps/place/Cafe/', 'maps.google.com/?cid=123', 'goo.gl/maps/abc'],
  review: ['g.page/r/AbCd/review', 'search.google.com/local/writereview?placeid=ChIJabc',
    'www.google.com/maps/place//data=!4m3!3m2!1s0x808:0xa4!12e1'],
};
const invalidLinks = {
  telegram: ['@@alice', 'cafe.kl', 'a/b', 'https://t.me/'],
  instagram: ['bad name', '.bad', 'two..dots', 'a'.repeat(31), 'https://instagram.com/a/b'],
  facebook: ['a/b', 'https://www.facebook.com/profile.php', 'https://facebook.com/profile.php?id=x'],
  youtube: ['@', 'bad/name', 'https://youtube.com/watch', 'https://youtube.com/@bad%20name', 'https://www.youtube.com/channel/'],
  tiktok: ['name.', 'bad-name', 'https://www.tiktok.com/@', 'https://tiktok.com/@abc.'],
  linkedin: ['a/b', 'https://linkedin.com/feed/abc', 'https://linkedin.com/in/%2F', 'https://linkedin.com/in/'],
  xiaohongshu: ['share without a link', 'https://xhslink.com/', '分享 https://xhslink.com.bad.com/m/123'],
  shopee: ['shopee.sg/abc', 'https://shopee.sg/', 'https://lazada.sg/item'],
  lazada: ['my shop', 'https://lazada.sg/?tag=abc', 'https://shopee.sg/item'],
  maps: ['https//evil.test', 'evil.test', 'https://www.google.com/search?q=abc', 'https://maps.app.goo.gl/', 'https://google.com/maps/search/?api=1'],
  review: ['https://g.page/abc', 'https://www.google.com/maps/place/Cafe', 'https://search.google.com/local/writereview?placeid='],
};

let rejected = 0;
function rejectLink(type, fields) {
  assert.throws(() => build(type, fields), error => !!errorKey(error), type + ' ' + JSON.stringify(fields));
  rejected++;
}
for (const [type, destinations] of Object.entries(copiedLinks)) {
  const name = UNIVERSAL_TYPES[type].fields[0].name;
  for (const destination of destinations) {
    const link = 'https://' + destination + (destination.includes('?') ? '&' : '?') + 'ref=A%2fb+cd&ref=2#top';
    generatedLinks.push([type, { [name]: link }, link]);
  }
  const first = destinations[0];
  const host = first.split('/')[0];
  for (const input of ['', ...invalidLinks[type], 'http://' + first, 'https://@' + first, 'https://user:pass@' + first,
    'https://' + host + '@invalid.example/test', 'https://' + first.replace(host, host + '.evil.test'),
    'https://' + first.replace(host, 'not' + host), 'https://' + first.replace(host, host + ':8080'),
    'https://' + first.replace('.', '\u3002'), 'https://' + first.replace('.', '%2e')]) {
    rejectLink(type, { [name]: input });
  }
}
rejectLink('maps', { query: '', placeId: 'ChIJ123' });
rejectLink('maps', { query: 'Cafe', placeId: 'id&query=second' });
rejectLink('telegram', { handle: 'cafe', message: 'x'.repeat(600) });
for (const [type, fields, expected] of generatedLinks) {
  const value = build(type, fields);
  assert.equal(value, expected, type);
  assert.equal(decode(makeUniversalQr(QrEncoder, value, 'M'))?.data, expected, type + ' decoded URL');
}
console.log('PASS: ' + generatedLinks.length + ' preset links decoded, ' + rejected + ' invalid inputs rejected');

for (const value of ['https://example.com/你好', 'Hello 世界 👋', '0012345', card, event, 'WIFI:T:WPA;S:Office;P:pass;;']) {
  for (const mask of [undefined, 0, 7]) {
    const qr = makeUniversalQr(QrEncoder, value, 'M', mask);
    const decoded = decode(qr);
    assert.ok(decoded, 'QR must decode');
    assert.equal(decoded.data, value, 'QR must retain its exact content');
    if (/[^\x00-\x7F]/.test(value)) assert.ok(decoded.chunks.some(chunk => chunk.type === 'eci' && chunk.assignmentNumber === 26), 'Unicode content must declare UTF-8');
  }
}
for (const level of ['L', 'M', 'Q', 'H']) for (const length of [1, 6, 7, 14, 30]) {
  const value = '林'.repeat(length);
  const decoded = decode(makeUniversalQr(QrEncoder, value, level));
  assert.ok(decoded && decoded.data === value, `UTF-8 capacity calculation failed at ${level}/${length}`);
}
for (let mask = 0; mask < 8; mask++) {
  const value = 'Hello 世界 👋';
  const qr = makeUniversalQr(QrEncoder, value, 'M', mask);
  const decoded = decode(qr);
  assert.equal(qr.getMaskPattern(), mask);
  assert.ok(decoded && decoded.data === value, `universal QR must decode with mask ${mask}`);
}
assert.throws(() => makeUniversalQr(QrEncoder, 'x'.repeat(601), 'M'), /too long/i);
assert.throws(() => makeUniversalQr(QrEncoder, '\uD800', 'M'), /Unicode/i);
assert.throws(() => makeUniversalQr(QrEncoder, 'test', 'invalid'), /correction/i);
// The engine and qrcode-generator choose the same version and modules for the same content.
for (const [value, mode] of [['0012345', 'Numeric'], ['HELLO WORLD', 'Alphanumeric'], ['plain ascii, text', 'Byte'], ['Hello 世界 👋', 'UTF8']]) {
  for (const level of ['L', 'M', 'Q', 'H']) {
    const made = makeUniversalQr(QrEncoder, value, level, 2);
    const reference = qrcode(0, level); reference.addData(value, mode); reference.make(2);
    assert.equal(made.getModuleCount(), reference.getModuleCount(), `${value} ${level} size`);
    for (let y = 0; y < made.getModuleCount(); y++) for (let x = 0; x < made.getModuleCount(); x++) {
      assert.equal(made.isDark(y, x), reference.isDark(y, x), `${value} ${level} module ${x},${y}`);
    }
  }
}
console.log('PASS: universal formats, escaping, validation, Unicode, and QR decoding');
