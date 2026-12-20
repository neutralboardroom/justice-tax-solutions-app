const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const publicFiles = fs.readdirSync(PUBLIC)
  .filter((name) => name.endsWith('.html'))
  .filter((name) => /data-public-page=["']true["']/i.test(read(`public/${name}`)))
  .sort();

assert(publicFiles.length >= 66, `expected at least 66 customer-facing pages, found ${publicFiles.length}`);

function stripCustomerText(html) {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ');
  const attrs = [...html.matchAll(/\b(?:title|aria-label|placeholder|alt|content)\s*=\s*(["'])([\s\S]*?)\1/gi)]
    .map((m) => m[2]).join(' ');
  return `${text} ${attrs}`.replace(/\s+/g, ' ').trim();
}

const structuralIssues = [];
for (const name of publicFiles) {
  const html = read(`public/${name}`);
  const metaTags = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const hasDescription = metaTags.some((tag) => /name=["']description["']/i.test(tag) && /content=["'][^"']{20,}["']/i.test(tag));
  if (!hasDescription) structuralIssues.push(`${name}: missing useful meta description`);
  const firstHeading = html.match(/<h([1-6])\b/i);
  if (!firstHeading || firstHeading[1] !== '1') structuralIssues.push(`${name}: first heading is not h1`);
  if (/href=["']\/#start\?/i.test(html)) structuralIssues.push(`${name}: query string appears after fragment`);
  if (/\bintake\b/i.test(stripCustomerText(html))) structuralIssues.push(`${name}: customer-facing intake language remains`);
}
assert.deepStrictEqual(structuralIssues, [], `public UX structure issues:\n${structuralIssues.join('\n')}`);

const serviceFunnels = {
  'amended-return-help.html': 'past-return-review',
  'back-taxes-unfiled-returns.html': 'fix-tax-problem',
  'cpa-ea-tax-attorney-review.html': 'not-sure',
  'irs-form-1040x-help.html': 'past-return-review',
  'irs-form-9465-help.html': 'fix-tax-problem',
  'irs-notice-help.html': 'free-truth-check',
  'live-online-tax-help.html': 'not-sure',
  'nyc-tax-notice-help.html': 'free-truth-check',
  'nys-tax-notice-help.html': 'free-truth-check',
  'self-employed-gig-worker-tax-help.html': 'personal-return-filing',
  'tax-debt-payment-plan-help.html': 'fix-tax-problem'
};
for (const [name, expectedPath] of Object.entries(serviceFunnels)) {
  const html = read(`public/${name}`);
  assert(html.includes(`/?path=${expectedPath}`), `${name} must route to the correct starting path`);
  assert(html.includes('utm_source=service-page'), `${name} must preserve service-page attribution`);
  assert(/href=["'][^"']+\?[^"']+#start["']/i.test(html), `${name} must put the query before the #start fragment`);
}

const index = read('public/index.html');
assert(index.includes('id="index-selectedtier"') && /id="index-selectedtier"[^>]*type="hidden"/i.test(index), 'homepage service tier must remain derived, not customer-selected');
assert(index.includes('id="index-optional-details"'), 'homepage must progressively disclose optional details');
assert(index.indexOf('id="index-description"') < index.indexOf('id="index-optional-details"'), 'core situation description must appear before optional details');
const documentChoiceTag = index.match(/<fieldset\b[^>]*id="document-review-choice"[^>]*>|<fieldset\b[^>]*class="[^"]*hidden[^"]*"[^>]*id="document-review-choice"[^>]*>/i)?.[0] || '';
assert(documentChoiceTag && /class="[^"]*hidden/i.test(documentChoiceTag), 'document-review choice must stay hidden until a file is selected');
assert(index.includes('Start with only what you know.'), 'homepage must reassure users that a short start is enough');

const human = read('public/human-only-tax-help.html');
assert(human.includes('id="human-scheduling-preferences"'), 'human-only form must progressively disclose optional scheduling preferences');
assert(human.indexOf('id="human-issue-summary"') < human.indexOf('id="human-scheduling-preferences"'), 'issue summary must appear before optional scheduling preferences');

const dashboard = read('public/dashboard.html');
assert(dashboard.indexOf('<h1>') < dashboard.indexOf('IRS tax debt help'), 'dashboard identity and matters must precede specialized tax-debt content');
assert(dashboard.indexOf('id="case-dashboard"') < dashboard.indexOf('id="official-form-preparation-card"'), 'saved matters must appear before specialized form tools');
assert(dashboard.includes('Your next useful action'), 'dashboard must guide the next step');


const directoryPage = read('public/professional-directory.html');
for (const id of ['professional-directory-search','professional-directory-type','professional-directory-category','professional-directory-service','professional-directory-region','professional-directory-state']) assert(directoryPage.includes(`id="${id}"`), `professional directory must include ${id}`);
assert(/alphabetical, not ranked or endorsed/i.test(directoryPage), 'professional directory must disclose neutral alphabetical presentation');
assert(/Browsing does not contact a professional or create an engagement/i.test(directoryPage), 'professional directory must disclose that browsing does not contact a professional');
const profilePage = read('public/professional-profile.html');
assert(profilePage.includes('id="professional-profile-correction-form"'), 'professional profile must provide correction/removal form');
assert(/Used only to follow up about this profile request/i.test(profilePage), 'optional correction email must explain its use');
const profileDashboard = read('public/professional-profile-dashboard.html');
assert(profileDashboard.includes('id="profile-dashboard-secondary-source"'), 'profile dashboard must support an additional public source');
assert(/Public information does not change until all required checks and final approval are complete/i.test(profileDashboard), 'profile dashboard must explain fail-closed publication');

const app = read('public/app.js');
const renderStart = app.indexOf('function renderCaseCard');
const renderEnd = app.indexOf('\nasync function', renderStart);
assert(renderStart >= 0 && renderEnd > renderStart, 'renderCaseCard function must exist');
const renderCase = app.slice(renderStart, renderEnd);
assert(renderCase.includes('case-primary-actions'), 'case cards must have a focused primary-action group');
assert(renderCase.includes('case-more-actions'), 'secondary case actions must be progressively disclosed');
assert((renderCase.match(/class="secondary"/g) || []).length >= 3, 'case cards should preserve useful secondary actions');
assert(!renderCase.includes('Plain status'), 'customer case cards must not expose internal status terminology');
assert(app.includes("documentReviewChoice.classList.toggle('hidden', !hasFiles)"), 'document privacy choices must appear only when a file is selected');
assert(!/Information gathered[^\n]*%/.test(app), 'customer copy must not use an unexplained information-gathered percentage');
assert(!/Appointment preparation[^\n]*%/.test(app), 'customer copy must not use an unexplained appointment-preparation percentage');

const css = read('public/styles.css');
for (const marker of ['.progressive-details', '.case-more-actions-grid', '.case-primary-actions']) {
  assert(css.includes(marker), `missing ${marker} responsive UX styling`);
}
assert(/@media \(max-width: 680px\)[\s\S]*?\.case-more-actions-grid\s*\{\s*grid-template-columns:\s*1fr/i.test(css), 'secondary case actions must become one column on phones');
assert(/\.progressive-details\s*>\s*summary[^{]*\{[^}]*min-height:\s*48px/i.test(css), 'progressive disclosure controls must remain touch-friendly');
assert(/@media \(max-width: 680px\)[\s\S]*?\.professional-directory-card \.button[^}]*width:\s*100%/i.test(css), 'professional directory actions must become full-width on phones');

for (const [file, heading] of Object.entries({
  'contact.html': 'How can we help?',
  'disclaimer.html': 'What this service can and cannot do',
  'refund.html': 'Refunds and cancellations',
  'terms.html': 'Terms for using Justice Tax Solutions'
})) {
  assert(read(`public/${file}`).includes(`<h1>${heading}</h1>`), `${file} must use a clear public heading`);
}

console.log(`Justice Tax Solutions public UX and conversion audit passed across ${publicFiles.length} customer-facing pages, service funnels, dashboard actions, forms, and mobile safeguards.`);
