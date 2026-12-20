const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const files = fs.readdirSync(PUBLIC)
  .filter((name) => name.endsWith('.html'))
  .filter((name) => /data-public-page=["']true["']/i.test(fs.readFileSync(path.join(PUBLIC, name), 'utf8')))
  .sort();

assert(files.length >= 63, `expected at least 63 customer-facing pages, found ${files.length}`);
const issues = [];

function attrs(tag) {
  const out = {};
  for (const match of tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  return out;
}
function stripTags(value) { return String(value || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim(); }

for (const name of files) {
  const html = fs.readFileSync(path.join(PUBLIC, name), 'utf8');
  const ids = [...html.matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)].map((m) => m[1] || m[2]);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicateIds.length) issues.push(`${name}: duplicate ids ${duplicateIds.join(', ')}`);

  const mainCount = (html.match(/<main\b/gi) || []).length;
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  if (mainCount !== 1) issues.push(`${name}: expected exactly one main element, found ${mainCount}`);
  if (h1Count < 1) issues.push(`${name}: expected at least one h1, found ${h1Count}`);

  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt\s*=/i.test(match[0])) issues.push(`${name}: image missing alt text`);
  }

  for (const match of html.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
    const tag = match[0];
    const a = attrs(tag);
    const type = String(a.type || 'text').toLowerCase();
    if (match[1].toLowerCase() === 'input' && ['hidden','submit','button','reset','image','checkbox','radio','file'].includes(type)) continue;
    if (String(a.name || '').includes('${')) continue;
    if (!a.id) { issues.push(`${name}: ${match[1]} named ${a.name || '(unnamed)'} has no id`); continue; }
    const escapedId = a.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const labelPattern = new RegExp(`<label\\b[^>]*\\bfor\\s*=\\s*(?:"${escapedId}"|'${escapedId}')`, 'i');
    const before = html.slice(0, match.index);
    const insideLabel = before.lastIndexOf('<label') > before.lastIndexOf('</label>') && html.indexOf('</label>', match.index) >= 0;
    if (!labelPattern.test(html) && !insideLabel) issues.push(`${name}: control #${a.id} has no associated label`);
  }

  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => ({ level: Number(m[1]), text: stripTags(m[2]) }));
  for (let i = 1; i < headings.length; i += 1) {
    if (headings[i].level > headings[i - 1].level + 1) issues.push(`${name}: heading skips h${headings[i - 1].level} to h${headings[i].level} near “${headings[i].text.slice(0, 60)}”`);
  }

  for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const a = attrs(`<button ${match[1]}>`);
    if (!stripTags(match[2]) && !a['aria-label']) issues.push(`${name}: button has no accessible name`);
  }
}

assert.deepStrictEqual(issues, [], `customer-facing accessibility audit failed:\n${issues.join('\n')}`);

const app = fs.readFileSync(path.join(PUBLIC, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(PUBLIC, 'styles.css'), 'utf8');
for (const marker of ['initPublicAccessibility', 'Skip to main content', "output.setAttribute('aria-live', 'polite')", "link.setAttribute('aria-current', 'page')", 'displayErrorMessage']) {
  assert(app.includes(marker), `missing accessibility/customer-safety behavior: ${marker}`);
}
assert(css.includes('.skip-link') && css.includes('.skip-link:focus'), 'skip-link focus styling must exist');
assert(!app.includes('${error.message}'), 'customer UI must not interpolate raw technical errors');

const profilePage = fs.readFileSync(path.join(PUBLIC, 'professional-profile.html'), 'utf8');
for (const id of ['profile-correction-type','profile-correction-relationship','profile-correction-source','profile-correction-explanation','profile-correction-email','profile-correction-accuracy']) {
  assert(new RegExp(`<label\\b[^>]*for=["']${id}["']`, 'i').test(profilePage), `professional profile correction control ${id} must have an explicit label`);
}
const dashboardPage = fs.readFileSync(path.join(PUBLIC, 'professional-profile-dashboard.html'), 'utf8');
assert(/for=["']profile-dashboard-secondary-source["']/i.test(dashboardPage), 'additional profile source must have an explicit label');
const guidedReturnPage = fs.readFileSync(path.join(PUBLIC, 'guided-return-preparation.html'), 'utf8');
assert(!/<h1\b[^>]*id=["']return-prep-question-heading["']/i.test(guidedReturnPage), 'guided-return question must not create an extra h1');
assert(/<h2\b[^>]*id=["']return-prep-question-heading["']/i.test(guidedReturnPage), 'guided-return question must use h2');
const homePage = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
for (const id of ['upload-consent-combined','core-acknowledgments']) assert(new RegExp(`<label\\b[^>]*for=["']${id}["']`, 'i').test(homePage), `homepage checkbox ${id} must have an explicit label`);

console.log(`Justice Tax Solutions public accessibility audit passed across ${files.length} customer-facing pages.`);
