'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const en = fs.readFileSync(path.join(root, 'public/v22-control-plane.html'), 'utf8');
const es = fs.readFileSync(path.join(root, 'public/es/v22-control-plane.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'public/v22-control-plane.js'), 'utf8');
const v20en = fs.readFileSync(path.join(root, 'public/v20-live-readiness.html'), 'utf8');
const v20es = fs.readFileSync(path.join(root, 'public/es/v20-live-readiness.html'), 'utf8');
const content = JSON.parse(fs.readFileSync(path.join(root, 'assets/v22-bilingual-content.json'), 'utf8'));
assert(en.includes('id="v22-control-plane"'));
assert(es.includes('id="v22-control-plane"'));
assert(en.includes('/es/v22-control-plane.html'));
assert(es.includes('/v22-control-plane.html'));
assert(js.includes("cache: 'no-store'"));
assert(js.includes("'/api/v22/control-plane'"));
assert(js.includes('Staging and production deployment are not claimed.'));
assert(v20en.includes('id="v20-readiness"'));
assert(v20es.includes('id="v20-readiness"'));
assert.strictEqual(content.version, '0.1.142');
assert(Object.keys(content.strings).length >= 6);
for (const [key, value] of Object.entries(content.strings)) {
  assert(value.en && value.es, `missing locale for ${key}`);
  assert.notStrictEqual(value.en, value.es, `identical placeholder for ${key}`);
}
console.log('V22 measurable bilingual public status and corrected legacy status rendering gates passed.');
