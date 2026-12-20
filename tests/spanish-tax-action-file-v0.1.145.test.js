'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const root = path.join(__dirname, '..');

const en = fs.readFileSync(path.join(root, 'public/tax-action-file-builder.html'), 'utf8');
const es = fs.readFileSync(path.join(root, 'public/es/tax-action-file-builder.html'), 'utf8');
const ids = [
  'tax-action-file-form', 'tax-action-language', 'tax-action-files', 'tax-action-load-device',
  'tax-action-file-status', 'tax-action-save', 'tax-action-download-text', 'tax-action-download-json',
  'tax-action-compare-form', 'tax-action-compare-earlier', 'tax-action-compare-later',
  'tax-action-compare-status', 'tax-action-compare-download-text', 'tax-action-compare-download-json'
];
for (const html of [en, es]) {
  for (const id of ids) assert(html.includes(`id="${id}"`), `missing ${id}`);
}
assert(es.includes('<html lang="es">'));
assert(es.includes('<option value="es" selected>Español</option>'));
assert(es.includes('no se envían a Justice Tax Solutions'));
assert(es.includes('no calcula impuestos ni plazos'));
assert(es.includes('/es/irs-account-transcript-organizer.html'));
for (const html of [en, es]) {
  assert(html.includes('hreflang="en"'));
  assert(html.includes('hreflang="es"'));
  assert(html.includes('hreflang="x-default"'));
  assert(html.includes('rel="canonical"'));
}
const org = fs.readFileSync(path.join(root, 'public/es/irs-account-transcript-organizer.html'), 'utf8');
assert(org.includes('href="/es/tax-action-file-builder.html"'));
cp.execFileSync(process.execPath, [path.join(root, 'tools/build_public_indexing_assets.js'), '--check'], { cwd: root, stdio: 'pipe' });
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/public-route-manifest.json'), 'utf8'));
assert.strictEqual(manifest.version, '0.1.145');
const pair = manifest.routes.find((x) => x.route === '/es/tax-action-file-builder.html');
assert(pair && pair.alternates.en && pair.alternates.es);
console.log('v0.1.145 Spanish Tax Action File Builder parity passed.');
