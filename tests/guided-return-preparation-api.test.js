'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const packageVersion = require('../package.json').version;

const root = path.join(__dirname, '..');
const port = 23100 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-guided-return-api-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port), NODE_ENV: 'test', PUBLIC_BASE_URL: base, DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'guided-return-test-jwt-secret-long-enough', ADMIN_TOKEN: 'guided-return-api-admin-token',
  DOCUMENT_ENCRYPTION_KEY: 'guided-return-test-document-key-long-enough',
  DATA_DIR: path.join(runtimeRoot, 'data'), UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  ALLOW_SAMPLE_UPLOADS: 'true', ALLOW_LIVE_SENSITIVE_UPLOADS: 'false', ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false',
  OFFICIAL_FORM_REAL_USER_MODE: 'false', OWNER_APPROVED_GUIDED_RETURN_REAL_USER_MODE: 'false'
};
let child; let output = '';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function fetchJson(url, options = {}) {
  const response = await fetch(url, options); const raw = await response.text(); let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = { raw }; }
  return { response, body };
}
async function waitForServer() {
  for (let i = 0; i < 120; i += 1) { try { if ((await fetch(`${base}/health`)).ok) return; } catch {} await wait(100); }
  throw new Error(`Server did not start:\n${output}`);
}
function journeyHeaders(token = '') { return { 'Content-Type': 'application/json', ...(token ? { 'x-journey-token': token } : {}) }; }
function prepHeaders(token = '') { return { 'Content-Type': 'application/json', ...(token ? { 'x-return-preparation-token': token } : {}) }; }

const guidedAnswers = {
  goal: 'personal_return', tax_year: '2025', already_filed: 'no', marital_status: 'unmarried', dependents: 'no',
  residence_state: 'New York', moved_states: 'no', worked_other_states: 'no', income_categories: ['w2'], w2_count: '1',
  childcare: 'no', education: 'no', marketplace_health: 'no', deduction_categories: ['none'], foreign_activity: 'no', preferred_next_step: 'continue_free'
};
const returnAnswers = {
  tax_year_confirm: 'yes', marital_status_dec31: 'never_married', filing_status: 'single', taxpayer_age: 35, taxpayer_blind: 'no', taxpayer_claimed_as_dependent: 'no',
  main_home_us: 'yes', taxpayer_first_name: 'Sample', taxpayer_last_name: 'Taxpayer', street: '100 Main Street', apartment: '', city: 'Albany', state: 'NY', zip: '12207',
  w2_count: 1, w2_1_employer: 'Sample Employer', w2_1_wages: 80000, w2_1_withholding: 9000, w2_1_ss_tax: 4960, w2_1_medicare_tax: 1160, w2_1_verified: 'yes',
  interest_count: 0, dependent_count: 0, paid_more_than_half_home_cost: 'no', childcare_paid: 'no', education_paid: 'no', itemize_possible: 'no', marketplace_1095a: 'no',
  qualified_tips_possible: 'no', qualified_overtime_possible: 'no', qualified_vehicle_loan_interest_possible: 'no', digital_assets: 'no', other_income: 'no', education_prior_disallowed: 'no', documents_verified: 'yes', answers_truthful: 'yes', review_choice: 'paid_review'
};

(async () => {
  try {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore','pipe','pipe'] });
    child.stdout.on('data', (chunk) => { output += chunk.toString(); }); child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    await waitForServer();

    const model = await fetchJson(`${base}/api/platform/guided-return-preparation`);
    assert.strictEqual(model.response.status, 200, JSON.stringify(model.body));
    assert.strictEqual(model.body.version, packageVersion);
    assert.strictEqual(model.body.first_lane.w2_income, true);
    assert.strictEqual(model.body.first_lane.downloadable_customer_review_draft, true);
    assert.strictEqual(model.body.first_lane.released_state_module, false);
    assert.strictEqual(model.body.real_user_data_entry_ready, false);
    assert.strictEqual(model.body.sample_mode_required, true);

    const createJourney = await fetchJson(`${base}/api/guided-journeys`, { method: 'POST', headers: journeyHeaders(), body: JSON.stringify({ language: 'English', assistance_mode: 'guided', ai_preference: 'off' }) });
    assert.strictEqual(createJourney.response.status, 201, JSON.stringify(createJourney.body));
    const journeyId = createJourney.body.journey.id; const journeyToken = createJourney.body.access_token;
    let journey = createJourney.body.journey; let journeyGuard = 0;
    while (journey.current_question && journeyGuard++ < 100) {
      const id = journey.current_question.id;
      assert(Object.prototype.hasOwnProperty.call(guidedAnswers, id), `missing initial answer ${id}`);
      const answer = await fetchJson(`${base}/api/guided-journeys/${journeyId}/answers`, { method: 'POST', headers: journeyHeaders(journeyToken), body: JSON.stringify({ question_id: id, answer: guidedAnswers[id] }) });
      assert.strictEqual(answer.response.status, 200, JSON.stringify(answer.body)); journey = answer.body.journey;
    }
    assert.strictEqual(journey.current_question, null);

    const createPrep = await fetchJson(`${base}/api/guided-journeys/${journeyId}/return-preparation`, { method: 'POST', headers: journeyHeaders(journeyToken), body: JSON.stringify({ sample_mode: true }) });
    assert.strictEqual(createPrep.response.status, 201, JSON.stringify(createPrep.body));
    const prepId = createPrep.body.preparation.id; const prepToken = createPrep.body.access_token;
    assert(prepId && prepToken); assert.strictEqual(createPrep.body.preparation.sample_mode, true);
    assert.strictEqual(createPrep.body.preparation.current_question.id, 'tax_year_confirm');

    const unauthorized = await fetchJson(`${base}/api/guided-return-preparations/${prepId}`);
    assert.strictEqual(unauthorized.response.status, 404);
    const authorized = await fetchJson(`${base}/api/guided-return-preparations/${prepId}`, { headers: { 'x-return-preparation-token': prepToken } });
    assert.strictEqual(authorized.response.status, 200, JSON.stringify(authorized.body));

    let prep = createPrep.body.preparation; let prepGuard = 0;
    while (prep.current_question && prepGuard++ < 180) {
      const id = prep.current_question.id;
      assert(Object.prototype.hasOwnProperty.call(returnAnswers, id), `missing return answer ${id}`);
      const answer = await fetchJson(`${base}/api/guided-return-preparations/${prepId}/answers`, { method: 'POST', headers: prepHeaders(prepToken), body: JSON.stringify({ question_id: id, answer: returnAnswers[id] }) });
      assert.strictEqual(answer.response.status, 200, `${id}: ${JSON.stringify(answer.body)}`); prep = answer.body.preparation;
    }
    assert(prepGuard < 180); assert.strictEqual(prep.current_question, null); assert.strictEqual(prep.progress.complete, true);
    assert.strictEqual(prep.calculation.income.wages, 80000);
    assert.strictEqual(prep.calculation.eligible_for_official_simple_1040_sample, true);
    assert.strictEqual(prep.review_draft_available, true);

    const reviewPdf = await fetch(`${base}/api/guided-return-preparations/${prepId}/review-draft.pdf`, { headers: { 'x-return-preparation-token': prepToken } });
    assert.strictEqual(reviewPdf.status, 200); assert.match(reviewPdf.headers.get('content-type') || '', /application\/pdf/);
    const reviewBytes = Buffer.from(await reviewPdf.arrayBuffer()); assert.strictEqual(reviewBytes.subarray(0,4).toString(), '%PDF');

    const officialPdf = await fetch(`${base}/api/guided-return-preparations/${prepId}/official-simple-1040-sample.pdf`, { headers: { 'x-return-preparation-token': prepToken } });
    assert.strictEqual(officialPdf.status, 200); const officialBytes = Buffer.from(await officialPdf.arrayBuffer()); assert.strictEqual(officialBytes.subarray(0,4).toString(), '%PDF');
    const inapplicableScheduleEic = await fetchJson(`${base}/api/guided-return-preparations/${prepId}/official-schedule-eic-sample.pdf`, { headers: { 'x-return-preparation-token': prepToken } });
    assert.strictEqual(inapplicableScheduleEic.response.status, 409);
    assert.match(inapplicableScheduleEic.body.error || '', /not required/i);

    const review = await fetchJson(`${base}/api/guided-return-preparations/${prepId}/request-review`, { method: 'POST', headers: prepHeaders(prepToken), body: JSON.stringify({}) });
    assert.strictEqual(review.response.status, 201, JSON.stringify(review.body));
    assert.strictEqual(review.body.payment_created, false);
    assert.strictEqual(review.body.request.payment_status, 'not_requested_until_scope_and_price_are_approved');
    const duplicate = await fetchJson(`${base}/api/guided-return-preparations/${prepId}/request-review`, { method: 'POST', headers: prepHeaders(prepToken), body: JSON.stringify({}) });
    assert.strictEqual(duplicate.response.status, 200); assert.strictEqual(duplicate.body.duplicate_prevented, true);

    await wait(250);
    const dbPath = path.join(runtimeRoot, 'data', 'db.json'); const rawDb = fs.readFileSync(dbPath, 'utf8'); const db = JSON.parse(rawDb);
    const stored = db.guided_return_preparations.find((row) => row.id === prepId); assert(stored);
    assert(stored.secure_payload && stored.secure_payload.ciphertext);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(stored, 'answers'), false);
    assert(!rawDb.includes('Sample Employer'), 'guided return answers must be encrypted at rest');
    assert(db.professional_session_requests.some((row) => row.preparation_id === prepId));
    assert(!db.payments.some((row) => row.preparation_id === prepId), 'review request must not create payment');

    const page = await fetch(`${base}/guided-return-preparation.html`); assert.strictEqual(page.status, 200); const html = await page.text();
    assert.match(html, /one clear question at a time/i); assert.match(html, /not filed/i); assert.match(html, /optional human review/i);

    console.log(`Justice Tax Solutions v${packageVersion} guided return preparation API tests passed`);
  } finally {
    if (child) child.kill('SIGTERM'); await wait(150); fs.rmSync(runtimeRoot, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error.stack || error); if (child) child.kill('SIGKILL'); process.exitCode = 1; });
