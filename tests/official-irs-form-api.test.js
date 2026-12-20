const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const port = 19000 + Math.floor(Math.random() * 800);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-official-irs-api-'));
const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  DEFAULT_PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
  JWT_SECRET: 'official-irs-api-test-jwt-secret-long-enough',
  ADMIN_TOKEN: 'official-irs-api-test-admin-token',
  STAFF_SIGNUP_CODE: 'official-irs-api-test-staff-code',
  REQUIRE_STAFF_APPROVAL: 'false',
  DOCUMENT_ENCRYPTION_KEY: 'official-irs-api-test-encryption-key-32-bytes-minimum',
  DATA_DIR: path.join(runtimeRoot, 'persistent-data'),
  UPLOAD_DIR: path.join(runtimeRoot, 'persistent-uploads'),
  ALLOW_LIVE_SENSITIVE_UPLOADS: 'false',
  ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false',
  ALLOW_SAMPLE_UPLOADS: 'true',
  OFFICIAL_FORM_REAL_USER_MODE: 'false',
  OWNER_APPROVED_CONTROLLED_PAID_FORM_PILOT: 'false',
  OFFICIAL_FORM_PROFESSIONAL_REVIEW_REQUIRED: 'true',
  STAFF_MFA_READY: 'false',
  WISP_APPROVED: 'false',
  RETENTION_POLICY_APPROVED: 'false',
  INCIDENT_RESPONSE_APPROVED: 'false',
  BACKUP_RESTORE_TESTED: 'false'
};

const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });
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

(async () => {
  try {
    await waitForServer();

    const health = await jsonFetch(`${base}/health`);
    assert.strictEqual(health.response.status, 200);
    assert.strictEqual(health.body.version, '0.1.105');

    const catalogResult = await jsonFetch(`${base}/api/tax/official-irs-forms/catalog`);
    assert.strictEqual(catalogResult.response.status, 200);
    assert.strictEqual(catalogResult.body.catalog.summary.fillableDocuments, 46);
    assert.strictEqual(catalogResult.body.catalog.forms.length, 46);
    const form = catalogResult.body.catalog.forms.find((item) => item.formNumber === '1040' && item.language === 'en') || catalogResult.body.catalog.forms[0];
    assert(form && form.key);

    const readiness = await jsonFetch(`${base}/api/tax/official-form-readiness-matrix`);
    assert.strictEqual(readiness.response.status, 200);
    assert.strictEqual(readiness.body.matrix.summary.totalFillableOfficialPdfs, 46);
    assert.strictEqual(readiness.body.matrix.summary.filedOrSubmitted, 0);

    const publicPilot = await jsonFetch(`${base}/api/tax/official-irs-forms/controlled-paid-pilot-status`);
    assert.strictEqual(publicPilot.response.status, 200);
    assert.strictEqual(publicPilot.body.ready_for_controlled_paid_real_user_drafts, false);
    assert(publicPilot.body.public_blocker_count > 0);

    const unauthWorkspace = await fetch(`${base}/official-irs-form-workspace.html`, { redirect: 'manual' });
    assert.strictEqual(unauthWorkspace.status, 302);
    assert.match(unauthWorkspace.headers.get('location') || '', /signin\.html/);

    const unauthCustomerWorkspace = await fetch(`${base}/official-irs-form-preparation.html`, { redirect: 'manual' });
    assert.strictEqual(unauthCustomerWorkspace.status, 302);
    assert.match(unauthCustomerWorkspace.headers.get('location') || '', /signin\.html/);
    assert.match(unauthCustomerWorkspace.headers.get('x-robots-tag') || '', /noindex/);

    const signup = await jsonFetch(`${base}/api/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Official Form API Client', email: 'official-form-client@example.com', password: 'correct-horse-battery-staple' })
    });
    assert.strictEqual(signup.response.status, 200, JSON.stringify(signup.body));
    const clientCookie = String(signup.response.headers.get('set-cookie') || '').split(';')[0];
    assert(clientCookie.startsWith('jts_session='));

    const customerWorkspace = await fetch(`${base}/official-irs-form-preparation.html`, { headers: { Cookie: clientCookie }, redirect: 'manual' });
    assert.strictEqual(customerWorkspace.status, 200);
    assert.match(customerWorkspace.headers.get('x-robots-tag') || '', /noindex/);

    const intakeBody = new FormData();
    intakeBody.set('name', 'Official Form API Client');
    intakeBody.set('email', 'official-form-client@example.com');
    intakeBody.set('pathway', 'file-personal-return');
    intakeBody.set('description', 'I need help organizing a personal tax return for controlled official form testing.');
    intakeBody.set('taxYears', '2025');
    intakeBody.set('terms_accepted', 'true');
    intakeBody.set('not_government_acknowledged', 'true');
    intakeBody.set('no_guarantee_acknowledged', 'true');
    intakeBody.set('ai_limitations_acknowledged', 'true');
    const intakeResponse = await jsonFetch(`${base}/api/intake`, { method: 'POST', headers: { Cookie: clientCookie }, body: intakeBody });
    assert.strictEqual(intakeResponse.response.status, 200, JSON.stringify(intakeResponse.body));
    const caseId = intakeResponse.body.case.id;
    assert(caseId);

    const schemaResult = await jsonFetch(`${base}/api/tax/official-irs-forms/${encodeURIComponent(form.key)}/guided-schema`, { headers: { Cookie: clientCookie } });
    assert.strictEqual(schemaResult.response.status, 200, JSON.stringify(schemaResult.body));
    const usableField = schemaResult.body.schema.fields.find((field) => !field.sensitive && field.editable && field.fieldType === 'text' && (!field.maxLength || Number(field.maxLength) >= 10)) || schemaResult.body.schema.fields.find((field) => !field.sensitive && field.editable && field.fieldType === 'text');
    assert(usableField, 'Expected at least one non-sensitive editable text field.');
    const uniqueValue = 'Encrypted API Sample Value';
    const storedValue = usableField.maxLength ? uniqueValue.slice(0, Number(usableField.maxLength)) : uniqueValue;

    const sampleSession = await jsonFetch(`${base}/api/cases/${caseId}/official-irs-forms/${encodeURIComponent(form.key)}/session`, {
      method: 'POST',
      headers: { Cookie: clientCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample_mode: true, answers: { [usableField.fieldKey]: storedValue } })
    });
    assert.strictEqual(sampleSession.response.status, 200, JSON.stringify(sampleSession.body));
    assert.strictEqual(sampleSession.body.session.sample_mode, true);

    const dbPath = path.join(env.DATA_DIR, 'db.json');
    const dbText = fs.readFileSync(dbPath, 'utf8');
    assert(!dbText.includes(uniqueValue), 'Official form answers must not be stored in clear text.');
    const db = JSON.parse(dbText);
    const storedSession = db.official_form_sessions.find((item) => item.case_id === caseId && item.form_key === form.key);
    assert(storedSession && storedSession.secure_payload && storedSession.secure_payload.ciphertext);

    const readSession = await jsonFetch(`${base}/api/cases/${caseId}/official-irs-forms/${encodeURIComponent(form.key)}/session`, { headers: { Cookie: clientCookie } });
    assert.strictEqual(readSession.response.status, 200);
    assert.strictEqual(readSession.body.session.answers[usableField.fieldKey], storedValue);

    const blockedRealSession = await jsonFetch(`${base}/api/cases/${caseId}/official-irs-forms/${encodeURIComponent(form.key)}/session`, {
      method: 'POST',
      headers: { Cookie: clientCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample_mode: false, answers: { [usableField.fieldKey]: 'Real taxpayer value' } })
    });
    assert.strictEqual(blockedRealSession.response.status, 503);
    assert(Array.isArray(blockedRealSession.body.blockers) && blockedRealSession.body.blockers.length > 0);

    const sampleDraft = await fetch(`${base}/api/cases/${caseId}/official-irs-forms/${encodeURIComponent(form.key)}/draft-pdf`, {
      method: 'POST',
      headers: { Cookie: clientCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample_mode: true, use_safe_sample: true })
    });
    assert.strictEqual(sampleDraft.status, 200);
    assert.strictEqual(sampleDraft.headers.get('content-type'), 'application/pdf');
    assert.match(sampleDraft.headers.get('content-disposition') || '', /not-filed\.pdf/);
    assert.match(sampleDraft.headers.get('x-jts-draft-sha256') || '', /^[a-f0-9]{64}$/);
    const artifactId = sampleDraft.headers.get('x-jts-artifact-id');
    const documentId = sampleDraft.headers.get('x-jts-document-id');
    assert(artifactId && documentId, 'Generated customer drafts must be linked to an encrypted stored artifact.');
    const draftBytes = Buffer.from(await sampleDraft.arrayBuffer());
    assert(draftBytes.length > 1000);

    const artifactsResult = await jsonFetch(`${base}/api/cases/${caseId}/official-irs-form-artifacts`, { headers: { Cookie: clientCookie } });
    assert.strictEqual(artifactsResult.response.status, 200);
    const artifact = artifactsResult.body.artifacts.find((item) => item.id === artifactId);
    assert(artifact && artifact.document_id === documentId);
    assert.strictEqual(artifact.not_filed, true);
    assert.strictEqual(artifact.filing_status, 'not_submitted');

    const dbAfterDraft = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    const storedDocument = dbAfterDraft.documents.find((item) => item.id === documentId);
    assert(storedDocument && storedDocument.encrypted && storedDocument.generated);
    const encryptedPdfBytes = fs.readFileSync(storedDocument.storage_path);
    assert.notStrictEqual(encryptedPdfBytes.subarray(0, 4).toString('utf8'), '%PDF', 'Stored generated PDF must be encrypted at rest.');

    const clientDownload = await fetch(`${base}/api/cases/${caseId}/documents/${documentId}/download`, { headers: { Cookie: clientCookie } });
    assert.strictEqual(clientDownload.status, 200);
    assert.strictEqual(clientDownload.headers.get('content-type'), 'application/pdf');
    const downloadedBytes = Buffer.from(await clientDownload.arrayBuffer());
    assert.strictEqual(downloadedBytes.subarray(0, 4).toString('utf8'), '%PDF');

    const staffSignup = await jsonFetch(`${base}/api/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Official Form API Staff', email: 'official-form-staff@example.com', password: 'correct-horse-battery-staple', role: 'staff', staff_code: env.STAFF_SIGNUP_CODE })
    });
    assert.strictEqual(staffSignup.response.status, 200, JSON.stringify(staffSignup.body));
    const staffCookie = String(staffSignup.response.headers.get('set-cookie') || '').split(';')[0];
    const workspace = await fetch(`${base}/official-irs-form-workspace.html`, { headers: { Cookie: staffCookie }, redirect: 'manual' });
    assert.strictEqual(workspace.status, 200);
    assert.match(workspace.headers.get('x-robots-tag') || '', /noindex/);

    const reviewWorkspace = await fetch(`${base}/official-irs-form-review.html`, { headers: { Cookie: staffCookie }, redirect: 'manual' });
    assert.strictEqual(reviewWorkspace.status, 200);
    assert.match(reviewWorkspace.headers.get('x-robots-tag') || '', /noindex/);

    const staffGate = await jsonFetch(`${base}/api/staff/official-irs-forms/controlled-paid-pilot-gate`, { headers: { Cookie: staffCookie } });
    assert.strictEqual(staffGate.response.status, 200);
    assert.strictEqual(staffGate.body.gate.readyForControlledPaidRealUserDrafts, false);

    const staffArtifactDownload = await fetch(`${base}/api/staff/official-irs-form-artifacts/${artifactId}/download`, { headers: { Cookie: staffCookie } });
    assert.strictEqual(staffArtifactDownload.status, 200);
    assert.strictEqual(staffArtifactDownload.headers.get('content-type'), 'application/pdf');

    const ownerReleaseBlocked = await jsonFetch(`${base}/api/admin/official-irs-form-artifacts/${artifactId}/owner-release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': env.ADMIN_TOKEN },
      body: JSON.stringify({ approve: true })
    });
    assert.strictEqual(ownerReleaseBlocked.response.status, 409, 'Owner release must remain blocked before professional approval.');

    const professionalSignup = await jsonFetch(`${base}/api/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unverified Form Reviewer', email: 'unverified-reviewer@example.com', password: 'correct-horse-battery-staple', role: 'professional', staff_code: env.STAFF_SIGNUP_CODE })
    });
    assert.strictEqual(professionalSignup.response.status, 200, JSON.stringify(professionalSignup.body));
    const professionalCookie = String(professionalSignup.response.headers.get('set-cookie') || '').split(';')[0];
    const unverifiedSignoff = await jsonFetch(`${base}/api/professional/official-irs-form-artifacts/${artifactId}/signoff`, {
      method: 'POST',
      headers: { Cookie: professionalCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'professionally_approved', scope_confirmed: true, official_instructions_checked: true, source_records_checked: true, visual_review_completed: true, signature_fields_confirmed_blank: true, government_fields_confirmed_blank: true })
    });
    assert.strictEqual(unverifiedSignoff.response.status, 403, 'Unverified professionals must not approve official forms.');

    const professionalProfile = await jsonFetch(`${base}/api/staff/professionals`, {
      method: 'POST',
      headers: { Cookie: staffCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Verified Form Reviewer',
        email: 'unverified-reviewer@example.com',
        role_key: 'cpa',
        status: 'active',
        identity_verified: true,
        license_jurisdiction: 'New York',
        license_number: 'SYNTHETIC-TEST-LICENSE',
        credential_status: 'verified',
        engagement_scope: 'Synthetic automated test profile for official-form review workflow only.',
        license_expires_at: '2035-12-31',
        ptin_expires_at: '2035-12-31',
        ptin_last4: '0000',
        ptin_status: 'current',
        background_review_status: 'reviewed'
      })
    });
    assert.strictEqual(professionalProfile.response.status, 200, JSON.stringify(professionalProfile.body));
    assert.strictEqual(professionalProfile.body.professional.verification_plan.approved_for_final_release, true, JSON.stringify(professionalProfile.body.professional.verification_plan));

    const verifiedSignoff = await jsonFetch(`${base}/api/professional/official-irs-form-artifacts/${artifactId}/signoff`, {
      method: 'POST',
      headers: { Cookie: professionalCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'professionally_approved',
        scope_confirmed: true,
        official_instructions_checked: true,
        source_records_checked: true,
        calculations_checked: true,
        visual_review_completed: true,
        signature_fields_confirmed_blank: true,
        government_fields_confirmed_blank: true,
        notes: 'Synthetic API workflow review only.'
      })
    });
    assert.strictEqual(verifiedSignoff.response.status, 200, JSON.stringify(verifiedSignoff.body));
    assert.strictEqual(verifiedSignoff.body.artifact.professional_review_status, 'professionally_approved');

    const ownerReleaseStillBlocked = await jsonFetch(`${base}/api/admin/official-irs-form-artifacts/${artifactId}/owner-release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': env.ADMIN_TOKEN },
      body: JSON.stringify({ approve: true })
    });
    assert.strictEqual(ownerReleaseStillBlocked.response.status, 503, 'Owner release must fail closed until all paid-pilot infrastructure and policy gates pass.');
    assert(Array.isArray(ownerReleaseStillBlocked.body.blockers) && ownerReleaseStillBlocked.body.blockers.length > 0);

    console.log('Official IRS form API and encrypted-session checks passed');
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
