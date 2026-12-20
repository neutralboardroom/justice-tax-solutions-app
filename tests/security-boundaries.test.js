const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const port = 18000 + Math.floor(Math.random() * 1000);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-security-test-'));
const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  DEFAULT_PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  CORS_ALLOWED_ORIGINS: 'https://allowed.example',
  JWT_SECRET: 'test-jwt-secret-with-enough-length-for-security-tests',
  ADMIN_TOKEN: 'test-admin-header-token',
  STAFF_SIGNUP_CODE: 'test-staff-code',
  REQUIRE_STAFF_APPROVAL: 'false',
  DATA_DIR: path.join(runtimeRoot, 'data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  ALLOW_LIVE_SENSITIVE_UPLOADS: 'false',
  ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false',
  ALLOW_SAMPLE_UPLOADS: 'true'
};

const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });

const base = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(`${base}/health`);
      if (response.ok) return;
    } catch {}
    await wait(100);
  }
  throw new Error(`Server did not start. Output:\n${output}`);
}

async function jsonFetch(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { response, body };
}

(async () => {
  try {
    await waitForServer();

    const health = await fetch(`${base}/health`);
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.headers.get('x-powered-by'), null, 'Express signature should be disabled');
    assert.match(health.headers.get('permissions-policy') || '', /camera=\(\)/);

    const allowedCors = await fetch(`${base}/health`, { headers: { Origin: 'https://allowed.example' } });
    assert.strictEqual(allowedCors.headers.get('access-control-allow-origin'), 'https://allowed.example');
    assert.strictEqual(allowedCors.headers.get('access-control-allow-credentials'), 'true');

    const blockedCors = await fetch(`${base}/health`, { headers: { Origin: 'https://evil.example' } });
    assert.strictEqual(blockedCors.headers.get('access-control-allow-origin'), null, 'Unapproved origins must not receive credentialed CORS access');

    const unauthStaffPage = await fetch(`${base}/staff.html`, { redirect: 'manual' });
    assert.strictEqual(unauthStaffPage.status, 302);
    assert.match(unauthStaffPage.headers.get('location') || '', /signin\.html/);
    assert.match(unauthStaffPage.headers.get('x-robots-tag') || '', /noindex/);
    assert.match(unauthStaffPage.headers.get('cache-control') || '', /no-store/);

    const dashboard = await fetch(`${base}/dashboard.html`, { redirect: 'manual' });
    assert.strictEqual(dashboard.status, 200);
    assert.match(dashboard.headers.get('x-robots-tag') || '', /noindex/);

    const signup = await jsonFetch(`${base}/api/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://allowed.example' },
      body: JSON.stringify({ name: 'Security Test Staff', email: 'security-staff@example.com', password: 'correct-horse-battery-staple', role: 'staff', staff_code: 'test-staff-code' })
    });
    assert.strictEqual(signup.response.status, 200, JSON.stringify(signup.body));
    assert.strictEqual(signup.body.user.role, 'staff');
    const cookie = String(signup.response.headers.get('set-cookie') || '').split(';')[0];
    assert.ok(cookie.startsWith('jts_session='), 'Signup should issue a secure session cookie');

    const staffPage = await fetch(`${base}/staff.html`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.strictEqual(staffPage.status, 200);

    const adminPageAsStaff = await fetch(`${base}/admin.html`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.strictEqual(adminPageAsStaff.status, 302);
    assert.match(adminPageAsStaff.headers.get('location') || '', /owner-admin-access-required/);

    const queryToken = await jsonFetch(`${base}/api/admin/cases?admin_token=test-admin-header-token`);
    assert.strictEqual(queryToken.response.status, 400);
    assert.match(queryToken.body.error || '', /header/i);

    const headerToken = await jsonFetch(`${base}/api/admin/cases`, { headers: { 'x-admin-token': 'test-admin-header-token' } });
    assert.strictEqual(headerToken.response.status, 200, JSON.stringify(headerToken.body));
    assert.match(headerToken.response.headers.get('cache-control') || '', /no-store/);
    assert.match(headerToken.response.headers.get('x-robots-tag') || '', /noindex/);

    const promote = await jsonFetch(`${base}/api/admin/users/${encodeURIComponent(signup.body.user.id)}/role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': 'test-admin-header-token' },
      body: JSON.stringify({ role: 'owner', staff_status: 'active' })
    });
    assert.strictEqual(promote.response.status, 200, JSON.stringify(promote.body));
    assert.strictEqual(promote.body.user.role, 'owner');

    const adminPageAsOwner = await fetch(`${base}/admin.html`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.strictEqual(adminPageAsOwner.status, 200);

    const blockedAuthenticatedCrossSite = await jsonFetch(`${base}/api/logout`, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.strictEqual(blockedAuthenticatedCrossSite.response.status, 403);
    assert.match(blockedAuthenticatedCrossSite.body.error || '', /cross-site/i);

    const honeypot = await jsonFetch(`${base}/api/professional-interest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bot Person', email: 'bot@example.com', credential: 'CPA', accuracy_acknowledgment: 'yes', website: 'https://spam.example' })
    });
    assert.strictEqual(honeypot.response.status, 200);

    const inquiryPayload = { name: 'Qualified Professional', email: 'qualified@example.com', credential: 'CPA', service_area: 'New York', experience: 'Individual and small-business tax preparation.', accuracy_acknowledgment: 'yes' };
    const inquiry = await jsonFetch(`${base}/api/professional-interest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inquiryPayload)
    });
    assert.strictEqual(inquiry.response.status, 200, JSON.stringify(inquiry.body));
    const duplicate = await jsonFetch(`${base}/api/professional-interest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inquiryPayload)
    });
    assert.strictEqual(duplicate.response.status, 200);
    assert.match(duplicate.body.message || '', /already been received/i);

    const inquiryList = await jsonFetch(`${base}/api/staff/professional-interest`, { headers: { Cookie: cookie } });
    assert.strictEqual(inquiryList.response.status, 200, JSON.stringify(inquiryList.body));
    assert.strictEqual(inquiryList.body.inquiries.length, 1, 'Honeypot and duplicate submissions must not create extra inquiry records');

    const robots = await fetch(`${base}/robots.txt`);
    assert.strictEqual(robots.status, 200);
    const robotsText = await robots.text();
    assert.match(robotsText, /Disallow: \/api\//);
    assert.match(robotsText, /Disallow: \/admin\.html/);

    const sitemap = await fetch(`${base}/sitemap.xml`);
    assert.strictEqual(sitemap.status, 200);
    const sitemapText = await sitemap.text();
    assert.ok(!sitemapText.includes('/admin.html'));
    assert.ok(!sitemapText.includes('/dashboard.html'));
    assert.ok(sitemapText.includes('https://justicetaxsolutions.com/'));

    console.log('Justice Tax Solutions security-boundary checks passed');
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
