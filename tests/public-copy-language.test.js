const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function decodeEntities(value) {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘',
    rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™'
  };
  return value
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (all, name) => named[name.toLowerCase()] ?? all);
}

function visibleText(html) {
  return decodeEntities(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function customerFacingAttributes(html) {
  const values = [];
  const attributePattern = /\b(?:title|aria-label|placeholder|alt|content)\s*=\s*(["'])([\s\S]*?)\1/gi;
  let match;
  while ((match = attributePattern.exec(html))) values.push(decodeEntities(match[2]));
  return values.join(' ');
}

const publicFiles = fs.readdirSync(PUBLIC_DIR)
  .filter((name) => name.endsWith('.html'))
  .filter((name) => /data-public-page=["']true["']/i.test(fs.readFileSync(path.join(PUBLIC_DIR, name), 'utf8')))
  .sort();

assert(publicFiles.length >= 63, `expected at least 63 customer-facing pages, found ${publicFiles.length}`);

const forbiddenVisiblePatterns = [
  /\bworkspace\b/i,
  /\bintake\b/i,
  /\breleased lane\b/i,
  /\breleased self-service\b/i,
  /\brouting\b/i,
  /\breadiness\b/i,
  /\bowner release\b/i,
  /\bfield names?\b/i,
  /\bcoordinates?\b/i,
  /\boverlay\b/i,
  /\blogical forms?\b/i,
  /\bconfiguration\b/i,
  /\benvironment variables?\b/i,
  /\bevidence records?\b/i,
  /\bpostgres(?:ql)?\b/i,
  /\bobject storage\b/i,
  /\bpersistent disk\b/i,
  /\bquarantine\b/i,
  /\bmalware\b/i,
  /\bocr\b/i,
  /\bxfa\b/i,
  /\bmfa\b/i,
  /\btotp\b/i,
  /\btoken (?:map|vault)\b/i,
  /\bai providers?\b/i,
  /\bcommercial providers?\b/i,
  /\bidentifier removal\b/i,
  /\bextraction confidence\b/i,
  /\bactive content\b/i,
  /\bstaff\b/i,
  /\bproduction\b/i,
  /\bpilot\b/i,
  /\bcampaign\b/i,
  /\bconversion\b/i,
  /\brelease gates?\b/i,
  /\bpayment gates?\b/i,
  /\bmapped fields?\b/i,
  /\bfinal irs output\b/i,
  /\boutput gates?\b/i,
  /\bclient output\b/i,
  /\boperational\b/i
];

const pageIssues = [];
for (const name of publicFiles) {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, name), 'utf8');
  const text = `${visibleText(html)} ${customerFacingAttributes(html)}`;
  for (const pattern of forbiddenVisiblePatterns) {
    const match = text.match(pattern);
    if (match) pageIssues.push(`${name}: ${match[0]}`);
  }
}
assert.deepStrictEqual(pageIssues, [], `customer-facing copy contains internal or technical language:\n${pageIssues.join('\n')}`);

const app = read('public/app.js');
const css = read('public/styles.css');
assert(!app.includes('language-globe'), 'language icon class must not be rendered');
assert(!app.includes('◎'), 'language icon glyph must not be rendered');
assert(app.includes('>English</a>') && app.includes('>Español</a>'), 'English/Español toggle must remain');
assert(app.includes('language-bar-inner'), 'language bar placement container must remain');
assert((css.match(/\.language-bar-inner[\s\S]{0,180}?justify-content:\s*flex-end/g) || []).length >= 2,
  'language toggle must remain right-aligned on desktop and mobile');
assert(!/\.language-bar-inner\s*\{[^}]*justify-content:\s*space-between/i.test(css),
  'language-bar alignment must not be overridden to space-between');

function functionSlice(startName, endName) {
  const start = app.indexOf(`async function ${startName}`) >= 0
    ? app.indexOf(`async function ${startName}`)
    : app.indexOf(`function ${startName}`);
  assert(start >= 0, `missing ${startName}`);
  const asyncEnd = app.indexOf(`async function ${endName}`, start + 1);
  const normalEnd = app.indexOf(`function ${endName}`, start + 1);
  const candidates = [asyncEnd, normalEnd].filter((n) => n >= 0);
  assert(candidates.length, `missing end marker ${endName}`);
  return app.slice(start, Math.min(...candidates));
}

const dynamicSlices = [
  ['loadLiveConsultationProducts', 'loadCalendarIntegrationGuide'],
  ['loadCalendarIntegrationGuide', 'showAppointmentOptions'],
  ['loadTaxpayerActionCenter', 'submitReviewSelfCheck'],
  ['loadTaxUrgencyTriageGuide', 'submitTaxUrgencyTriage'],
  ['submitTaxUrgencyTriage', 'loadDocumentSafetyCenter'],
  ['loadDocumentSafetyCenter', 'loadPublicLaunchRoadmap'],
  ['loadSafeTaxSummaryBuilderGuide', 'submitSafeTaxSummary'],
  ['submitSafeTaxSummary', 'loadAfterYouStartGuide'],
  ['loadAfterYouStartGuide', 'submitPostSubmitExpectationCheck'],
  ['loadFirstPublicUserStart', 'loadRealUserGoLiveGate'],
  ['submitPreSubmitRealUserCheck', 'loadFirstUserFeedbackGuide'],
  ['loadFirstUserFeedbackGuide', 'submitFirstUserFeedback'],
  ['submitFirstUserFeedback', 'loadSpanishLanguageAudit'],
  ['showSimpleStatus', 'showCustomerStatus'],
  ['showCustomerStatus', 'humanizeCustomerStatus'],
  ['showActionPlan', 'showClientJourney'],
  ['showClientJourney', 'sendCaseMessage'],
  ['sendCaseMessage', 'loadFormsUploadChecklist'],
  ['showPaymentSummary', 'requestQuote'],
  ['requestQuote', 'showPreSessionReadiness'],
  ['loadForm433FWorkspace', 'render433FSection'],
  ['renderProfessionalDirectoryCard', 'loadProfessionalDirectory'],
  ['loadProfessionalProfile', 'submitProfessionalProfileClaim'],
  ['submitProfessionalProfileCorrection', 'populateProfessionalDraftForm'],
  ['loadProfessionalProfileDashboard', 'submitProfessionalProfileDraft']
];

const forbiddenDynamicPatterns = [
  /Staff action:/i,
  /What staff/i,
  /<strong>Lane:/i,
  /Recommended lane:/i,
  /Current mode:/i,
  /Launch gate/i,
  /Future configuration/i,
  /environment placeholders?/i,
  /mapped fields?/i,
  /logical fields?/i,
  /final IRS output/i,
  /client output/i,
  /release gates?/i,
  /pilot start/i,
  /pilot mode/i,
  /controlled launch/i,
  /production controls?/i,
  /staff checklist/i,
  /AI-only/i,
  /workpaper/i,
  /source-linked/i,
  /field map/i,
  /First public user/i,
  /Good first-user/i,
  /Matched playbooks/i,
  /Staff\/pro tasks/i,
  /Client journey/i,
  /Next customer action/i,
  /client blockers/i,
  /No blockers reported/i,
  /Submitted for review:/i,
  /Message to staff/i,
  /Risk:/i
];

const dynamicIssues = [];
for (const [start, end] of dynamicSlices) {
  const slice = functionSlice(start, end);
  for (const pattern of forbiddenDynamicPatterns) {
    const match = slice.match(pattern);
    if (match) dynamicIssues.push(`${start}: ${match[0]}`);
  }
}
assert.deepStrictEqual(dynamicIssues, [], `customer-facing dynamic copy contains internal language:\n${dynamicIssues.join('\n')}`);

const pilotWorkflow = read('src/pilotWorkflow.js');
const liveLaunch = read('src/liveLaunch.js');
for (const phrase of [
  'Documents received — staff can classify and verify sources.',
  'Staff will confirm missing items after review.',
  'Watch for a staff/professional follow-up',
  'compliance gate are complete.'
]) {
  assert(!pilotWorkflow.includes(phrase), `customer status source still exposes internal wording: ${phrase}`);
}
for (const phrase of [
  'needs staff/professional attention before paid release',
  'OCR/manual document review',
  'Escalate before selling ordinary software-style help',
  'professional/compliance gates pass'
]) {
  assert(!liveLaunch.includes(phrase), `customer journey source still exposes internal wording: ${phrase}`);
}


const guidedPage = read('public/guided-tax-journey.html');
const guidedBrowser = read('public/guided-journey.js');
const guidedEngine = read('src/guidedJourney.js');
for (const marker of ['You do not have to know every answer right now', "I'm not sure yet", 'What would help?', 'never automatically treat that answer as “No.”']) {
  assert(guidedPage.includes(marker), `guided page is missing uncertainty reassurance: ${marker}`);
}
for (const marker of ['guided_uncertainty_reason','need_explanation','human_help','showUncertaintyConfirmation','isUncertainValue']) {
  assert(guidedBrowser.includes(marker), `guided browser experience is missing uncertainty behavior: ${marker}`);
}
for (const marker of ['UNCERTAINTY_REASONS','uncertainty_reasons','answers_to_confirm','documents_to_find','never automatically treat it as “No.”']) {
  assert(guidedEngine.includes(marker), `guided engine is missing uncertainty protection: ${marker}`);
}

console.log(`Justice Tax Solutions customer-copy audit passed across ${publicFiles.length} public pages and customer dashboard flows; language toggle remains icon-free and right-aligned.`);
