'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const directoryHtml = fs.readFileSync(path.join(root, 'public', 'professional-directory.html'), 'utf8');
const professionalHtml = fs.readFileSync(path.join(root, 'public', 'tax-professionals.html'), 'utf8');
const dashboardHtml = fs.readFileSync(path.join(root, 'public', 'professional-profile-dashboard.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');

assert.match(directoryHtml, /id="professional-directory-category"/);
assert.match(directoryHtml, /id="professional-directory-region"/);
assert.match(directoryHtml, /id="professional-directory-shortlist"/);
assert.match(directoryHtml, /Nothing is sent to a professional/);
assert.match(directoryHtml, /Browsing does not contact a professional/);
assert.match(professionalHtml, /name="plan_preference"/);
assert.match(professionalHtml, /name="professional_goals"/);
assert.match(professionalHtml, /Reduced annual plan/);
assert.match(professionalHtml, /does not activate a subscription, guarantee visibility or inquiries, create an engagement, or authorize the transfer of taxpayer information/);
assert.match(dashboardHtml, /Complete public profile information/);
assert.match(dashboardHtml, /name="professional_category"/);
assert.match(dashboardHtml, /name="credential_label"/);
assert.match(dashboardHtml, /name="languages"/);
assert.match(dashboardHtml, /name="service_methods"/);
assert.match(dashboardHtml, /name="contact_url"/);
assert.match(appJs, /jts_professional_shortlist_v1/);
assert.match(appJs, /getAll\('professional_goals'\)/);
assert.match(styles, /grid-template-columns:\s*repeat\(3,minmax\(190px,1fr\)\)/);
assert.match(styles, /@media \(max-width: 680px\)[\s\S]*\.directory-filter-grid[\s\S]*grid-template-columns: 1fr/);

const port = 23500 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-prof-growth-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: base,
  DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'professional-growth-test-secret-long-enough',
  ADMIN_TOKEN: 'professional-growth-admin-token',
  DATA_DIR: path.join(runtimeRoot, 'data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  PRIVILEGED_MFA_REQUIRED: 'false'
};
const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
    try { const response = await fetch(`${base}/health`); if (response.ok) return; } catch {}
    await wait(100);
  }
  throw new Error(output);
}
async function jsonFetch(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { response, body, text };
}

(async () => {
  try {
    await waitForServer();
    const filtered = await jsonFetch(`${base}/api/professional-directory?category=cpa&region=nyc-metro`);
    assert.strictEqual(filtered.response.status, 200, filtered.text);
    assert(filtered.body.profiles.length >= 5, 'expected multiple NYC-metro CPA profiles');
    assert(filtered.body.profiles.every((profile) => profile.professional_category === 'cpa'));
    assert(filtered.body.profiles.every((profile) => (profile.listed_regions || []).includes('nyc-metro')));
    assert((filtered.body.facets.categories || []).some((item) => item.key === 'tax-attorney'));
    assert((filtered.body.facets.regions || []).some((item) => item.key === 'new-jersey'));

    const inquiry = await jsonFetch(`${base}/api/professional-interest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic Tax Professional',
        email: 'growth-professional@example.test',
        credential: 'CPA',
        service_area: 'New York and New Jersey',
        firm_name: 'Synthetic Tax Advisory',
        professional_website: 'https://example.test/tax-professional',
        team_size: '2-5',
        plan_preference: 'compare',
        professional_goals: ['claim-profile', 'qualified-inquiries', 'paid-review-services', 'not-allowed'],
        practice_focus: 'Tax return review and tax controversy',
        experience: 'Synthetic test submission for professional workflow validation.',
        accuracy_acknowledgment: 'yes',
        source_page: '/tax-professionals.html'
      })
    });
    assert.strictEqual(inquiry.response.status, 200, inquiry.text);
    assert.match(inquiry.body.message, /received/i);

    const operations = await jsonFetch(`${base}/api/staff/professional-interest`, {
      headers: { 'x-admin-token': env.ADMIN_TOKEN }
    });
    assert.strictEqual(operations.response.status, 200, operations.text);
    const stored = operations.body.inquiries.find((item) => item.email === 'growth-professional@example.test');
    assert(stored, 'professional inquiry should be available to authorized operations');
    assert.strictEqual(stored.team_size, '2-5');
    assert.strictEqual(stored.plan_preference, 'compare');
    assert.deepStrictEqual(stored.professional_goals.sort(), ['claim-profile', 'paid-review-services', 'qualified-inquiries'].sort());
    assert.strictEqual(stored.status, 'new');

    const duplicate = await jsonFetch(`${base}/api/professional-interest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic Tax Professional',
        email: 'growth-professional@example.test',
        credential: 'CPA',
        accuracy_acknowledgment: 'yes'
      })
    });
    assert.strictEqual(duplicate.response.status, 200);
    assert.match(duplicate.body.message, /already been received/i);

    console.log('Justice Tax Solutions professional growth and discovery safeguards passed.');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), wait(1500)]);
    try { fs.rmSync(runtimeRoot, { recursive: true, force: true }); } catch {}
  }
})().catch((error) => {
  console.error(error.stack || error);
  console.error(output);
  child.kill('SIGKILL');
  process.exit(1);
});
