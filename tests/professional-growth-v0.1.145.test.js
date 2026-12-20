'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const directory = JSON.parse(fs.readFileSync(path.join(root, 'assets/professional-directory.json'), 'utf8'));
const links = JSON.parse(fs.readFileSync(path.join(root, 'assets/professional-firm-links.json'), 'utf8'));
const growth = JSON.parse(fs.readFileSync(path.join(root, 'assets/professional-growth-v0.1.145.json'), 'utf8'));
assert.strictEqual(directory.version, '0.1.145');
assert.strictEqual(links.version, '0.1.145');
assert.strictEqual(directory.profiles.length, 794);
assert.strictEqual(links.links.length, 661);
for (const slug of growth.new_profile_slugs) {
  assert(directory.profiles.some((x) => x.slug === slug), `missing ${slug}`);
}
for (const slug of ['robert-levin-eisneramper', 'brian-thaw', 'john-ferraro-eisneramper', 'brian-karnofsky', 'mark-b-feldstein', 'ramya-bala', 'ana-hung', 'gerard-obeirne']) {
  const profile = directory.profiles.find((x) => x.slug === slug);
  assert(profile && !profile.official_licensing_data_supported);
  assert.strictEqual(profile.claim_status, 'unclaimed');
  assert.strictEqual(profile.automatic_publication, false);
}
const nicholas = directory.profiles.find((x) => x.slug === 'nicholas-montorio');
assert.strictEqual(nicholas.last_enriched_version, '0.1.145');
assert.strictEqual(nicholas.firm_slug, 'eisner-advisory-group-llc');
console.log('v0.1.145 professional growth and safeguards passed.');
