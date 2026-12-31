// Optional host package. The standalone site, including its service worker, never imports Pomelo.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = process.argv[2];
if (!out || process.argv.length !== 3) throw new Error('Usage: node pomelo/package.mjs NEW_OUTPUT_DIRECTORY');
execFileSync('sh', [fileURLToPath(new URL('../tools/package-site.sh', import.meta.url)), out]);
const overlay = readFileSync(new URL('editable.js', import.meta.url));
const key = createHash('sha256').update(overlay).digest('hex').slice(0, 16);
const script = 'editable.js?v=' + key;
writeFileSync(join(out, 'editable.js'), overlay);

function change(name, replacements) {
  const path = join(out, name);
  let source = readFileSync(path, 'utf8');
  for (const [anchor, value] of replacements) {
    if (source.split(anchor).length !== 2) throw new Error('Check the host integration point in ' + name);
    source = source.replace(anchor, value);
  }
  writeFileSync(path, source);
}

change('index.html', [['</head>', '  <script async src="/platform-assets/loading.js"></script>\n</head>']]);
for (const page of ['index.html', 'privacy.html']) {
  change(page, [['</body>', '  <script src="' + script + '"></script>\n</body>']]);
}
change('sw.js', [
  ['CACHE_PREFIX + self.APP_VERSION;', "CACHE_PREFIX + self.APP_VERSION + '-pomelo-" + key + "';"],
  ['const PRECACHE = [', "const PRECACHE = [\n  '" + script + "',"],
]);
