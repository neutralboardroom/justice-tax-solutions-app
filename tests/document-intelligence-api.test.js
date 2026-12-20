const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const port = 19800 + Math.floor(Math.random() * 400);
const scannerPort = 20250 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-document-api-'));
const scanner = http.createServer((req, res) => {
  let size = 0;
  req.on('data', (chunk) => { size += chunk.length; });
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: size > 0 ? 'clean' : 'error', clean: size > 0, provider: 'test-http-scanner' }));
  });
});

const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  DEFAULT_PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  JWT_SECRET: 'document-api-test-jwt-secret-long-enough',
  ADMIN_TOKEN: 'document-api-test-admin-token',
  STAFF_SIGNUP_CODE: 'document-api-test-staff-code',
  REQUIRE_STAFF_APPROVAL: 'false',
  DOCUMENT_ENCRYPTION_KEY: 'document-api-test-encryption-key-at-least-32-bytes',
  DATA_DIR: path.join(runtimeRoot, 'data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  DOCUMENT_STORAGE_PROVIDER: 'encrypted-local',
  MALWARE_SCANNING_PROVIDER: 'http',
  MALWARE_SCAN_HTTP_URL: `http://127.0.0.1:${scannerPort}/scan`,
  MALWARE_SCAN_CALLBACK_SECRET: 'document-api-scan-callback-secret',
  OCR_PROVIDER: 'disabled',
  AI_DOCUMENT_ANALYSIS_READY: 'false',
  AI_ALLOW_REDACTED_SAMPLE_DOCUMENTS: 'false',
  ALLOW_LIVE_SENSITIVE_UPLOADS: 'false',
  ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false',
  ALLOW_SAMPLE_UPLOADS: 'true',
  ALLOW_REDACTED_SAMPLE_UPLOADS: 'true',
  DOCUMENT_PROFESSIONAL_SUMMARY_APPROVAL_REQUIRED: 'true',
  OWNER_CAN_APPROVE_DOCUMENT_SUMMARIES: 'false'
};

let child;
let output = '';
const base = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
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

async function signup(name, email, role = 'client') {
  const body = { name, email, password: 'correct-horse-battery-staple' };
  if (role !== 'client') Object.assign(body, { role, staff_code: env.STAFF_SIGNUP_CODE });
  const result = await jsonFetch(`${base}/api/signup`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.strictEqual(result.response.status, 200, JSON.stringify(result.body));
  const cookie = String(result.response.headers.get('set-cookie') || '').split(';')[0];
  assert(cookie.startsWith('jts_session='));
  return { ...result.body.user, cookie };
}

(async () => {
  try {
    await new Promise((resolve) => scanner.listen(scannerPort, '127.0.0.1', resolve));
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    await waitForServer();

    const packageVersion = require('../package.json').version;
    const health = await jsonFetch(`${base}/health`);
    assert.strictEqual(health.response.status, 200);
    assert.strictEqual(health.body.version, packageVersion);

    const readiness = await jsonFetch(`${base}/api/platform/document-intelligence-readiness`);
    assert.strictEqual(readiness.response.status, 200);
    assert.strictEqual(readiness.body.readiness.original_documents_sent_to_ai, false);
    assert.strictEqual(readiness.body.readiness.customer_summary_requires_human_release, true);
    assert.strictEqual(readiness.body.readiness.ready_for_live_taxpayer_documents, false);

    const client = await signup('Document Client', 'document-client@example.com');
    const outsider = await signup('Other Client', 'other-client@example.com');
    const staff = await signup('Document Staff', 'document-staff@example.com', 'staff');
    const professional = await signup('Document Professional', 'document-pro@example.com', 'professional');

    const reviewPageClient = await fetch(`${base}/document-intelligence-review.html`, { headers: { Cookie: client.cookie }, redirect: 'manual' });
    assert.strictEqual(reviewPageClient.status, 302);
    const reviewPageStaff = await fetch(`${base}/document-intelligence-review.html`, { headers: { Cookie: staff.cookie }, redirect: 'manual' });
    assert.strictEqual(reviewPageStaff.status, 200);
    assert.match(reviewPageStaff.headers.get('x-robots-tag') || '', /noindex/);

    const syntheticNotice = [
      'Internal Revenue Service CP2000 Notice',
      'Taxpayer: Synthetic Document Client',
      'SSN: 123-45-6789',
      'Email: synthetic@example.test',
      'Bank account number: 123456789012',
      'Tax year: 2024',
      'Proposed amount: $4,280',
      'Response date: August 19, 2026'
    ].join('\n');
    const intake = new FormData();
    intake.set('name', 'Document Client');
    intake.set('email', 'document-client@example.com');
    intake.set('pathway', 'tax-problem');
    intake.set('description', 'Synthetic redacted/sample IRS notice for automated document pipeline testing only.');
    intake.set('taxYears', '2024');
    intake.set('terms_accepted', 'true');
    intake.set('not_government_acknowledged', 'true');
    intake.set('no_guarantee_acknowledged', 'true');
    intake.set('ai_limitations_acknowledged', 'true');
    intake.set('document_processing_authorized', 'true');
    intake.set('document_upload_acknowledged', 'true');
    intake.set('not_emergency_acknowledged', 'true');
    intake.set('sample_documents_only_acknowledged', 'true');
    intake.append('documents', new Blob([syntheticNotice], { type: 'text/plain' }), 'synthetic-cp2000.txt');

    const intakeResult = await jsonFetch(`${base}/api/intake`, { method: 'POST', headers: { Cookie: client.cookie }, body: intake });
    assert.strictEqual(intakeResult.response.status, 200, JSON.stringify(intakeResult.body));
    const caseId = intakeResult.body.case.id;
    const document = intakeResult.body.case.documents[0];
    assert(caseId && document && document.id);
    assert.strictEqual(document.malware_scan_status, 'clean');
    assert.strictEqual(document.redaction_status, 'passed');
    assert.strictEqual(document.staff_access_allowed, true);
    assert.strictEqual(document.filing_or_submission_status, 'not_submitted');
    assert.strictEqual(JSON.stringify(document).includes('123-45-6789'), false);

    const callbackPayload = { document_id: document.id, sha256: document.sha256, status: 'clean', provider: 'test-http-scanner' };
    const callbackTimestamp = String(Math.floor(Date.now() / 1000));
    const callbackSignature = require('crypto').createHmac('sha256', env.MALWARE_SCAN_CALLBACK_SECRET).update(`${callbackTimestamp}.${JSON.stringify(callbackPayload)}`).digest('hex');
    const callbackReplay = await jsonFetch(`${base}/api/internal/malware-scan/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-JTS-Scan-Timestamp': callbackTimestamp, 'X-JTS-Scan-Signature': callbackSignature },
      body: JSON.stringify(callbackPayload)
    });
    assert.strictEqual(callbackReplay.response.status, 200, JSON.stringify(callbackReplay.body));
    assert.strictEqual(callbackReplay.body.idempotent_replay, true);
    const expiredTimestamp = String(Number(callbackTimestamp) - 1000);
    const expiredSignature = require('crypto').createHmac('sha256', env.MALWARE_SCAN_CALLBACK_SECRET).update(`${expiredTimestamp}.${JSON.stringify(callbackPayload)}`).digest('hex');
    const expiredCallback = await jsonFetch(`${base}/api/internal/malware-scan/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-JTS-Scan-Timestamp': expiredTimestamp, 'X-JTS-Scan-Signature': expiredSignature },
      body: JSON.stringify(callbackPayload)
    });
    assert.strictEqual(expiredCallback.response.status, 401);

    const customerDocs = await jsonFetch(`${base}/api/cases/${caseId}/document-intelligence`, { headers: { Cookie: client.cookie } });
    assert.strictEqual(customerDocs.response.status, 200, JSON.stringify(customerDocs.body));
    assert.strictEqual(customerDocs.body.documents.length, 1);
    assert.strictEqual(JSON.stringify(customerDocs.body).includes('123-45-6789'), false);

    const outsiderDocs = await jsonFetch(`${base}/api/cases/${caseId}/document-intelligence`, { headers: { Cookie: outsider.cookie } });
    assert.strictEqual(outsiderDocs.response.status, 404);

    const dbPath = path.join(env.DATA_DIR, 'db.json');
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    db.cases.unshift({ id: 'case_legacy_unowned', name: 'Legacy Unowned Case', user_id: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
    const legacyBlocked = await jsonFetch(`${base}/api/cases/case_legacy_unowned/document-intelligence`, { headers: { Cookie: outsider.cookie } });
    assert.strictEqual(legacyBlocked.response.status, 404, 'Legacy cases without an owner must not be exposed to arbitrary authenticated users');

    const staffReview = await jsonFetch(`${base}/api/staff/cases/${caseId}/document-intelligence`, { headers: { Cookie: staff.cookie } });
    assert.strictEqual(staffReview.response.status, 200, JSON.stringify(staffReview.body));
    assert.strictEqual(staffReview.body.token_vaults_exposed, false);
    assert(staffReview.body.documents[0].extracted_text.includes('123-45-6789'));
    assert(!staffReview.body.documents[0].redacted_text.includes('123-45-6789'));
    assert.strictEqual(staffReview.body.documents[0].content_access_allowed, true);

    const staffApprovalBlocked = await jsonFetch(`${base}/api/staff/cases/${caseId}/documents/${document.id}/review`, {
      method: 'POST', headers: { Cookie: staff.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', corrections: { plain_language_summary: 'Staff-only approval must not pass.' } })
    });
    assert.strictEqual(staffApprovalBlocked.response.status, 400);
    assert.match(staffApprovalBlocked.body.error || '', /qualified professional/i);

    const proProfile = await jsonFetch(`${base}/api/staff/professionals`, {
      method: 'POST', headers: { Cookie: staff.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Document Professional', email: 'document-pro@example.com', role_key: 'ea', status: 'active',
        identity_verified: true, credential_status: 'verified', ea_number: 'SYNTHETIC-EA', ea_expires_at: '2035-12-31',
        engagement_scope: 'Synthetic automated document-intelligence test only.'
      })
    });
    assert.strictEqual(proProfile.response.status, 200, JSON.stringify(proProfile.body));
    const professionalId = proProfile.body.professional.id;
    const assignment = await jsonFetch(`${base}/api/staff/cases/${caseId}/assign-reviewer`, {
      method: 'POST', headers: { Cookie: staff.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ professional_id: professionalId, override_assignment_gate: true })
    });
    assert.strictEqual(assignment.response.status, 200, JSON.stringify(assignment.body));

    const proReviewData = await jsonFetch(`${base}/api/staff/cases/${caseId}/document-intelligence`, { headers: { Cookie: professional.cookie } });
    assert.strictEqual(proReviewData.response.status, 200, JSON.stringify(proReviewData.body));
    assert.strictEqual(proReviewData.body.documents.length, 1);

    const professionalApproval = await jsonFetch(`${base}/api/staff/cases/${caseId}/documents/${document.id}/review`, {
      method: 'POST', headers: { Cookie: professional.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'approved',
        corrections: {
          title: 'IRS notice review summary',
          plain_language_summary: 'This appears to be an IRS information-matching notice. Confirm all dates and amounts against the original notice.',
          why_it_may_matter: 'A response date may apply, and a qualified professional should review the filed return and supporting records.',
          next_steps: ['Compare the notice with the filed return', 'Gather the related income records', 'Review with a qualified tax professional before responding']
        },
        notes: 'Synthetic automated professional review test.'
      })
    });
    assert.strictEqual(professionalApproval.response.status, 200, JSON.stringify(professionalApproval.body));
    assert.strictEqual(professionalApproval.body.result.review.status, 'approved');

    const release = await jsonFetch(`${base}/api/staff/cases/${caseId}/documents/${document.id}/release-summary`, {
      method: 'POST', headers: { Cookie: staff.cookie, 'Content-Type': 'application/json' }, body: '{}'
    });
    assert.strictEqual(release.response.status, 200, JSON.stringify(release.body));
    assert.strictEqual(release.body.summary.status, 'released');

    const customerSummary = await jsonFetch(`${base}/api/cases/${caseId}/documents/${document.id}/customer-summary`, { headers: { Cookie: client.cookie } });
    assert.strictEqual(customerSummary.response.status, 200, JSON.stringify(customerSummary.body));
    assert.strictEqual(customerSummary.body.summary.professional_review_completed, true);
    assert.strictEqual(customerSummary.body.summary.filing_or_submission_status, 'not_submitted');
    assert(!JSON.stringify(customerSummary.body).includes('123-45-6789'));
    assert(!JSON.stringify(customerSummary.body).includes('123456789012'));

    const download = await fetch(`${base}/api/cases/${caseId}/documents/${document.id}/download`, { headers: { Cookie: client.cookie } });
    assert.strictEqual(download.status, 200);
    assert.strictEqual(await download.text(), syntheticNotice);

    const dbText = fs.readFileSync(dbPath, 'utf8');
    assert(!dbText.includes('123-45-6789'));
    assert(!dbText.includes('123456789012'));

    console.log('Justice Tax Solutions document-intelligence API checks passed');
  } finally {
    if (child) {
      child.kill('SIGTERM');
      await Promise.race([new Promise((resolve) => child.once('exit', resolve)), wait(1500)]);
    }
    await new Promise((resolve) => scanner.close(resolve));
    try { fs.rmSync(runtimeRoot, { recursive: true, force: true }); } catch {}
  }
})().catch((error) => {
  console.error(error.stack || error);
  console.error(output);
  if (child) child.kill('SIGKILL');
  try { scanner.close(); } catch {}
  process.exit(1);
});
