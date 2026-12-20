'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const pages = fs.readdirSync(PUBLIC).filter((name) => name.endsWith('.html')).sort();
const publicPages = pages.filter((name) => /data-public-page=["']true["']/i.test(fs.readFileSync(path.join(PUBLIC, name), 'utf8')));
const issues = [];

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  return out;
}
function localPath(value = '') {
  const clean = String(value || '').split('#')[0].split('?')[0];
  if (!clean || clean === '/' || clean.startsWith('#') || /^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(clean)) return '';
  return clean.startsWith('/') ? clean.slice(1) : clean;
}

for (const name of publicPages) {
  const html = fs.readFileSync(path.join(PUBLIC, name), 'utf8');
  if (/data-internal-workspace=["']true["']/i.test(html)) issues.push(`${name}: public page also marked as an internal workspace`);
  if (!/<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']{30,}["']/i.test(html) && !/<meta\b[^>]*content=["'][^"']{30,}["'][^>]*name=["']description["']/i.test(html)) issues.push(`${name}: missing useful description`);
  for (const match of html.matchAll(/<a\b[^>]*>/gi)) {
    const a = attrs(match[0]);
    const item = localPath(a.href);
    if (item && item.endsWith('.html') && !fs.existsSync(path.join(PUBLIC, item))) issues.push(`${name}: broken local page link ${a.href}`);
    if (String(a.target || '').toLowerCase() === '_blank' && !/\bnoopener\b/i.test(a.rel || '')) issues.push(`${name}: target=_blank link missing noopener`);
  }
  for (const match of html.matchAll(/<(?:script|img|link)\b[^>]*>/gi)) {
    const a = attrs(match[0]);
    const item = localPath(a.src || a.href || '');
    if (item && /\.(?:js|css|svg|png|jpg|jpeg|webp|json|webmanifest)$/i.test(item) && !fs.existsSync(path.join(PUBLIC, item))) issues.push(`${name}: missing local asset ${item}`);
  }
}

const directory = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'professional-directory.json'), 'utf8'));
assert(directory.profiles.length >= 40, 'predeployment directory should include at least 40 relevant profiles');
for (const profile of directory.profiles) {
  if (profile.claim_status !== 'unclaimed') issues.push(`${profile.slug}: seeded profile must remain unclaimed`);
  if (!/^https:\/\//i.test(profile.source_url || '')) issues.push(`${profile.slug}: official source must use https`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(profile.source_review_date || '')) issues.push(`${profile.slug}: missing source review date`);
  if (profile.email || profile.phone) issues.push(`${profile.slug}: copied contact details are not allowed in seed data`);
}

const directoryHtml = fs.readFileSync(path.join(PUBLIC, 'professional-directory.html'), 'utf8');
for (const id of ['professional-directory-search','professional-directory-type','professional-directory-category','professional-directory-service','professional-directory-region','professional-directory-state']) assert(directoryHtml.includes(`id="${id}"`), `directory is missing ${id}`);
assert(/alphabetical, not ranked or endorsed/i.test(directoryHtml), 'directory must disclose neutral alphabetical presentation');
assert(/Browsing does not contact a professional or create an engagement/i.test(directoryHtml), 'directory must disclose that browsing does not contact a professional');

const profileHtml = fs.readFileSync(path.join(PUBLIC, 'professional-profile.html'), 'utf8');
for (const id of ['professional-profile-claim-form','professional-profile-correction-form','profile-correction-accuracy']) assert(profileHtml.includes(`id="${id}"`), `profile page is missing ${id}`);
assert(/request a correction or removal/i.test(profileHtml), 'profile page must provide a correction or removal path');

const dashboardHtml = fs.readFileSync(path.join(PUBLIC, 'professional-profile-dashboard.html'), 'utf8');
for (const id of ['professional-profile-dashboard','professional-profile-draft-form','profile-dashboard-source','profile-dashboard-secondary-source']) assert(dashboardHtml.includes(`id="${id}"`), `profile dashboard is missing ${id}`);
assert(/Public information does not change until all required checks and final approval are complete/i.test(dashboardHtml), 'profile dashboard must preserve fail-closed publication language');

const app = fs.readFileSync(path.join(PUBLIC, 'app.js'), 'utf8');
assert(app.includes('submitProfessionalProfileCorrection'), 'profile correction submission must remain wired');
assert(app.includes("'Claimed and approved profile'"), 'claimed profile wording must state approval');
const guidedReturnHtml = fs.readFileSync(path.join(PUBLIC, 'guided-return-preparation.html'), 'utf8');
assert(!guidedReturnHtml.includes('<h1 id="return-prep-question-heading"'), 'guided-return question must not create an extra h1');
assert(guidedReturnHtml.includes('<h2 id="return-prep-question-heading"'), 'guided-return question should use h2');

assert.deepStrictEqual(issues, [], `predeployment platform audit failed:\n${issues.join('\n')}`);
console.log(`Justice Tax Solutions predeployment platform audit passed across ${publicPages.length} customer-facing pages, local links/assets, professional discovery, claim/correction controls, and publication safeguards.`);
