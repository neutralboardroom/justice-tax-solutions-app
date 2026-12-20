'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'assets', 'official-forms', 'new-york-personal-income-tax');
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
assert.strictEqual(manifest.version, '0.1.88');
assert.strictEqual(manifest.tax_year, 2025);
assert.strictEqual(manifest.forms.length, 15);
const seen = new Set();
for (const item of manifest.forms) {
  assert(item.form && !seen.has(item.form), `duplicate or missing form ${item.form}`);
  seen.add(item.form);
  assert.strictEqual(item.tax_year, 2025);
  const url = new URL(item.source_url);
  assert(['www.tax.ny.gov', 'tax.ny.gov', 'www.nyc.gov', 'nyc.gov'].includes(url.hostname));
  assert.strictEqual(url.protocol, 'https:');
  assert(['green', 'yellow', 'red'].includes(item.readiness));
  if (item.captured === true) {
    assert(item.sha256 && /^[a-f0-9]{64}$/.test(item.sha256));
    assert(fs.existsSync(path.join(dir, item.file_name)));
  } else {
    assert.strictEqual(item.sha256, null);
  }
}
for (const form of ['IT-201','IT-2','IT-201-ATT','IT-196','IT-225','IT-360.1','Y-203','IT-203','IT-203-ATT','IT-203-A','IT-203-B','NYC-1127','NYC-202','NYC-202S','NYC-204']) assert(seen.has(form), `missing ${form}`);
const dryRun = spawnSync(process.execPath, [path.join(root, 'scripts', 'sync-new-york-forms.js'), '--dry-run'], { encoding: 'utf8' });
assert.strictEqual(dryRun.status, 0, dryRun.stderr || dryRun.stdout);
assert.match(dryRun.stdout, /Validated 15 official New York form source records/);
const page = fs.readFileSync(path.join(root, 'public', 'free-tax-return-preparation.html'), 'utf8');
for (const marker of ['IT-201', 'IT-203', 'NYC-1127', 'No bait-and-switch pricing', 'Ordinary NYC resident income tax']) assert(page.includes(marker), `missing public marker: ${marker}`);
const pricing = fs.readFileSync(path.join(root, 'public', 'pricing.html'), 'utf8');
assert(pricing.includes('Free Self-Service — $0'));
assert(!pricing.includes('State return add-on: $99'));
assert(!pricing.includes('NYC/Yonkers/local add-on: $79'));
assert(!pricing.includes('AI Completion Only</td><td>$39'));
console.log('Justice Tax Solutions v0.1.88 New York form-library tests passed');
