'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { dictionaries, preferred } = require('../i18n.js');
const { UNIVERSAL_TYPES, TYPE_LABELS, TYPE_GROUPS, QUICK_TYPES } = require('../universal-qr.js');

const keys = Object.keys(dictionaries.en).sort();
assert.deepEqual(Object.keys(dictionaries).sort(), ['en', 'ms', 'zh']);
for (const [language, dictionary] of Object.entries(dictionaries)) {
  assert.deepEqual(Object.keys(dictionary).sort(), keys, `${language}: dictionary keys`);
  for (const key of keys) {
    const tokens = text => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();
    assert.ok(dictionary[key].trim(), `${language}: missing translation for ${key}`);
    assert.deepEqual(tokens(dictionary[key]), tokens(dictionaries.en[key]), `${language}: placeholders for ${key}`);
  }
}

const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter(name => name.endsWith('.html'));
pages.push('rust-demo/index.html');
for (const page of pages) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  for (const [, key] of html.matchAll(/\bdata-i18n(?:-(?!n\b)[\w-]+)?="([^"]+)"/g)) {
    assert.ok(Object.hasOwn(dictionaries.en, key), `${page}: unknown translation key ${key}`);
  }
}

assert.deepEqual(Object.keys(TYPE_LABELS).sort(), Object.keys(UNIVERSAL_TYPES).sort(), 'every type has a chooser button');
assert.deepEqual(Object.values(TYPE_GROUPS).flat().sort(), Object.keys(TYPE_LABELS).sort(), 'one group per type');
assert.deepEqual(QUICK_TYPES, ['url', 'whatsapp', 'wifi']);
for (const key of [...Object.keys(TYPE_GROUPS), ...Object.values(TYPE_LABELS)]) {
  assert.ok(Object.hasOwn(dictionaries.en, key), 'translated type label ' + key);
}

for (const { fields } of Object.values(UNIVERSAL_TYPES)) {
  for (const field of fields) {
    const fieldKeys = [field.label, field.placeholder, field.hint, ...(field.options || []).map(option => option[1])];
    for (const key of fieldKeys.filter(Boolean)) {
      assert.ok(Object.hasOwn(dictionaries.en, key), `generated field ${field.name}: unknown translation key ${key}`);
    }
  }
}

assert.equal(preferred(['zh-TW', 'en-US']), 'zh');
assert.equal(preferred(['fr', 'ms-MY']), 'ms');
assert.equal(preferred(['en-GB', 'zh-CN']), 'en');
assert.equal(preferred(['fr']), 'en');
console.log('Translation keys and placeholders match across all pages and languages');
