'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const categories = require('../src/taxProfessionalCategories');
const directoryApi = require('../src/professionalDirectory');

const root = path.join(__dirname, '..');
const directory = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'professional-directory.json'), 'utf8'));
assert(Number(categories.VERSION.split('.').pop()) >= 147, 'successor category policy must preserve v0.1.147 safeguards');
assert(categories.PROFESSIONAL_CATEGORIES.length >= 15);
assert(categories.PROFESSIONAL_CATEGORIES.every((item) => item.claimable === true));
assert(categories.PROFESSIONAL_CATEGORIES.every((item) => /^https:\/\/www\.irs\.gov\//.test(item.source_url)));
for (const key of ['tax-attorney','cpa','enrolled-agent','afsp-participant','enrolled-retirement-plan-agent','enrolled-actuary','ptin-return-preparer','acceptance-agent','tax-accountant','bookkeeping-payroll-professional','tax-professional','tax-law-firm','accounting-advisory-firm','tax-preparation-firm','acceptance-agent-organization']) {
  assert(categories.categoryFor(key), `missing category ${key}`);
  assert.strictEqual(categories.categoryFor(key).claimable, true);
}
for (const key of ['afsp-participant','ptin-return-preparer','tax-accountant','bookkeeping-payroll-professional','acceptance-agent-organization','tax-preparation-firm']) {
  assert(directory.profiles.some((profile) => profile.professional_category === key), `no seeded profile for ${key}`);
}
const fakeStore = { list: () => [] };
for (const slug of ['jennifer-ambler','hesson-williams-moore','matthew-bland','melissa-ohara','atp-tax-llc']) {
  const profile = directoryApi.getProfile(fakeStore, slug);
  assert(profile, `missing public profile ${slug}`);
  assert.strictEqual(profile.claimable, true);
  assert(profile.category_policy);
  assert(profile.category_policy.credential_review);
  assert(profile.category_policy.representation_scope);
}
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
assert.match(server, /claimable_category:\s*true/);
assert.match(server, /professional_category:\s*profile\.professional_category/);
assert.match(server, /credential_policy:\s*profile\.category_policy\.credential_review/);
assert.match(server, /Payment does not verify a profile or expand representation rights|profile\.claimable/);
console.log('v0.1.147 category-wide claimability safeguards passed.');
