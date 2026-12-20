'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const accessPolicy = require('../src/accessPolicy');
const operations = require('../src/professionalProfileOperations');
const professionalDirectory = require('../src/professionalDirectory');

const root = path.join(__dirname, '..');
const pagePath = path.join(root, 'public', 'professional-profile-operations.html');
const pageScriptPath = path.join(root, 'public', 'professional-profile-operations.js');
assert(fs.existsSync(pagePath), 'protected profile operations page must exist');
assert(fs.existsSync(pageScriptPath), 'profile operations browser controller must exist');
assert.strictEqual(accessPolicy.htmlAccessLevel('/professional-profile-operations.html'), 'staff');
assert(accessPolicy.isNoindexHtmlPath('/professional-profile-operations.html'));
assert.match(fs.readFileSync(pagePath, 'utf8'), /Minimum necessary evidence/);
assert.match(fs.readFileSync(pageScriptPath, 'utf8'), /owner_approval/);

class FakeStore {
  constructor(data = {}) { this.data = data; }
  list(table, predicate) {
    const rows = this.data[table] || [];
    return predicate ? rows.filter(predicate) : [...rows];
  }
}

const slug = 'frank-agostino';
const future = '2099-01-01';
const claim = { id: 'claim_1', slug, status: 'approved', created_at: '2026-07-22T12:00:00Z' };
const draft = { id: 'draft_1', claim_id: claim.id, slug, status: 'approved_for_publication', approved_changes: { title: 'Synthetic approved title' }, reviewed_at: '2026-07-22T12:10:00Z' };
const fake = new FakeStore({
  professional_profile_claims: [claim],
  professional_profile_drafts: [draft],
  professional_profile_claim_evidence: [
    { id: 'ev_identity', claim_id: claim.id, slug, evidence_type: 'identity', status: 'confirmed', reviewed_at: '2026-07-22T12:01:00Z', next_review_at: future, notes: 'Synthetic identity evidence review.' },
    { id: 'ev_authority', claim_id: claim.id, slug, evidence_type: 'authority', status: 'confirmed', reviewed_at: '2026-07-22T12:02:00Z', next_review_at: future, notes: 'Synthetic authority evidence review.' }
  ],
  professional_profile_source_reviews: [
    { id: 'src_1', slug, status: 'current', source_url: 'https://example.test/professional', reviewed_at: '2026-07-22T12:03:00Z', next_review_at: future }
  ],
  professional_profile_credential_reviews: [
    { id: 'cred_1', slug, status: 'confirmed', source_url: 'https://example.gov/credential', reviewed_at: '2026-07-22T12:04:00Z', next_review_at: future, public_label: 'Credential information reviewed' }
  ],
  professional_profile_corrections: [],
  professional_profile_publications: []
});
const fakeProfile = professionalDirectory.getProfile(fake, slug);
assert(fakeProfile, 'seeded professional profile should exist');
const checks = operations.claimReviewChecks(fake, claim);
assert.strictEqual(checks.all_complete, true, 'recorded evidence and current reviews should complete claim checks');
const readiness = operations.publicationReadiness(fake, fakeProfile, claim, draft, null);
assert.strictEqual(readiness.ready_for_owner_publication, true);
assert.deepStrictEqual(readiness.blockers, []);
const board = operations.buildOperationsBoard(fake, { limit: 250 });
assert.strictEqual(board.summary.ready_for_owner_publication, 1);
assert(board.queues.publication_ready.some((item) => item.slug === slug));
assert.strictEqual(board.policy.automatic_profile_publication, false);
assert.strictEqual(board.policy.automatic_inquiry_routing, false);

const expiredFake = new FakeStore({ ...fake.data, professional_profile_credential_reviews: [{ ...fake.data.professional_profile_credential_reviews[0], next_review_at: '2020-01-01' }] });
const expiredChecks = operations.claimReviewChecks(expiredFake, claim);
assert.strictEqual(expiredChecks.credential_check_complete, false);
assert.strictEqual(expiredChecks.all_complete, false);

if (process.env.JTS_UNIT_ONLY === 'true') {
  console.log('Justice Tax Solutions v0.1.101 professional profile operations module tests passed.');
  process.exit(0);
}

const port = 23900 + Math.floor(Math.random() * 250);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-profile-ops-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port),
  NODE_ENV: 'test',
  PUBLIC_BASE_URL: base,
  DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'professional-profile-operations-test-secret-long-enough',
  ADMIN_TOKEN: 'professional-profile-operations-admin-token',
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
    const protectedPage = await fetch(`${base}/professional-profile-operations.html`, { redirect: 'manual' });
    assert.strictEqual(protectedPage.status, 302);
    assert.match(protectedPage.headers.get('location') || '', /signin\.html/);

    const unauthenticated = await jsonFetch(`${base}/api/staff/professional-profile-operations`);
    assert.strictEqual(unauthenticated.response.status, 401);

    const initialBoard = await jsonFetch(`${base}/api/staff/professional-profile-operations`, { headers: { 'x-admin-token': env.ADMIN_TOKEN } });
    assert.strictEqual(initialBoard.response.status, 200, initialBoard.text);
    assert(initialBoard.body.summary.profile_count >= 64);
    assert(Array.isArray(initialBoard.body.packets));
    assert(Array.isArray(initialBoard.body.corrections), 'legacy top-level queue fields must remain available');
    assert.strictEqual(initialBoard.body.policy.automatic_profile_publication, false);

    const correction = await jsonFetch(`${base}/api/professional-directory/${slug}/correction-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        request_type: 'removal',
        relationship: 'Synthetic public reviewer',
        explanation: 'This synthetic request verifies that removal requests appear in the protected operations queue.',
        source_url: 'https://example.test/removal-source',
        contact_email: 'reviewer@example.test',
        accuracy_acknowledgment: 'yes'
      })
    });
    assert.strictEqual(correction.response.status, 200, correction.text);

    const updatedBoard = await jsonFetch(`${base}/api/staff/professional-profile-operations`, { headers: { 'x-admin-token': env.ADMIN_TOKEN } });
    assert.strictEqual(updatedBoard.response.status, 200, updatedBoard.text);
    assert(updatedBoard.body.summary.unresolved_corrections >= 1);
    assert(updatedBoard.body.summary.removal_requests_open >= 1);
    assert(updatedBoard.body.queues.corrections.some((item) => item.id === correction.body.request.id));

    const tokenWrite = await jsonFetch(`${base}/api/admin/professional-profile-corrections/${correction.body.request.id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': env.ADMIN_TOKEN },
      body: JSON.stringify({ status: 'resolved', action_taken: 'Synthetic action.' })
    });
    assert.notStrictEqual(tokenWrite.response.status, 200, 'admin token alone must not bypass authenticated recent-MFA write controls');

    console.log('Justice Tax Solutions protected professional profile operations passed queue, evidence, expiration, access, and fail-closed publication tests.');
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
