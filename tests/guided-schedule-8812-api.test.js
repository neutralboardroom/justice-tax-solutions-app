'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { PDFDocument } = require('pdf-lib');
const schedule8812 = require('../src/schedule8812_2025');
const packageVersion = require('../package.json').version;

const root = path.join(__dirname, '..');
const port = 23500 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-guided-schedule-8812-api-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port), NODE_ENV: 'test', PUBLIC_BASE_URL: base, DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'guided-schedule-8812-test-jwt-secret-long-enough', ADMIN_TOKEN: 'guided-schedule-8812-admin-token',
  DOCUMENT_ENCRYPTION_KEY: 'guided-schedule-8812-document-key-long-enough',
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
function defaultAnswer(question) {
  if (question.type === 'multi_choice') return [(question.options || []).find((item) => item.id !== 'not_sure')?.id || 'not_sure'];
  if ((question.options || []).length) {
    if ((question.options || []).some((item) => item.id === 'no')) return 'no';
    return (question.options || []).find((item) => item.id !== 'not_sure')?.id || 'not_sure';
  }
  if (question.type === 'money') return 0;
  if (question.type === 'number') return question.min || 0;
  return question.required === false ? '' : 'Sample';
}
const guidedAnswers = {
  goal: 'personal_return', tax_year: '2025', already_filed: 'no', marital_status: 'unmarried', dependents: 'yes', dependent_count: '1',
  residence_state: 'New York', moved_states: 'no', worked_other_states: 'no', income_categories: ['w2'], w2_count: '1',
  childcare: 'no', education: 'no', marketplace_health: 'no', deduction_categories: ['none'], foreign_activity: 'no', preferred_next_step: 'continue_free'
};
const returnAnswers = {
  tax_year_confirm: 'yes', marital_status_dec31: 'never_married', filing_status: 'head_of_household', taxpayer_age: 35, taxpayer_blind: 'no', taxpayer_claimed_as_dependent: 'no',
  main_home_us: 'yes', taxpayer_first_name: 'Sample', taxpayer_last_name: 'Taxpayer', street: '100 Main Street', apartment: '', city: 'Albany', state: 'NY', zip: '12207',
  w2_count: 1, w2_1_employer: 'Sample Employer', w2_1_wages: 30000, w2_1_withholding: 1000, w2_1_ss_tax: 1860, w2_1_medicare_tax: 435, w2_1_verified: 'yes',
  interest_count: 0, dependent_count: 1, ctc_filer_id_requirements: 'yes', actc_nontaxable_combat_pay: 'no', actc_bona_fide_puerto_rico: 'no', actc_credit_limit_b_items: 'no', actc_additional_medicare_rrta: 'no',
  dep_1_first_name: 'Sample', dep_1_last_name: 'Child', dep_1_relationship: 'child', dep_1_relationship_detail: 'daughter', dep_1_age: 6, dep_1_months: 12,
  dep_1_student: 'no', dep_1_disabled: 'no', dep_1_own_support: 'no', dep_1_citizen_resident: 'yes', dep_1_younger_than_taxpayer: 'yes', dep_1_joint_return: 'no',
  dep_1_valid_ssn: 'yes', dep_1_valid_tin: 'yes', dep_1_other_person_could_claim: 'no', dep_1_schedule_eic_us_months: 12, dep_1_schedule_eic_verified: 'yes',
  paid_more_than_half_home_cost: 'yes', eic_taxpayer_valid_ssn: 'yes', eic_citizen_resident_all_year: 'yes', eic_form2555: 'no', eic_other_investment_income: 0,
  eic_taxpayer_qualifying_child_of_another: 'no', eic_prior_disallowed: 'no', childcare_paid: 'no', education_paid: 'no', education_prior_disallowed: 'no',
  itemize_possible: 'no', marketplace_1095a: 'no', qualified_tips_possible: 'no', qualified_overtime_possible: 'no', qualified_vehicle_loan_interest_possible: 'no',
  digital_assets: 'no', other_income: 'no', documents_verified: 'yes', answers_truthful: 'yes', review_choice: 'continue_free'
};

(async () => {
  try {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore','pipe','pipe'] });
    child.stdout.on('data', (chunk) => { output += chunk.toString(); }); child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    await waitForServer();
    const model = await fetchJson(`${base}/api/platform/guided-return-preparation`);
    assert.strictEqual(model.response.status, 200, JSON.stringify(model.body));
    assert.strictEqual(model.body.version, packageVersion);
    assert.strictEqual(model.body.first_lane.controlled_schedule_eic_sample, true);
    assert.strictEqual(model.body.first_lane.controlled_schedule_8812_sample, true);

    const createJourney = await fetchJson(`${base}/api/guided-journeys`, { method: 'POST', headers: journeyHeaders(), body: JSON.stringify({ language: 'English', assistance_mode: 'guided', ai_preference: 'off' }) });
    assert.strictEqual(createJourney.response.status, 201, JSON.stringify(createJourney.body));
    const journeyId = createJourney.body.journey.id; const journeyToken = createJourney.body.access_token;
    let journey = createJourney.body.journey; let journeyGuard = 0;
    while (journey.current_question && journeyGuard++ < 120) {
      const q = journey.current_question;
      const answerValue = Object.prototype.hasOwnProperty.call(guidedAnswers, q.id) ? guidedAnswers[q.id] : defaultAnswer(q);
      const answer = await fetchJson(`${base}/api/guided-journeys/${journeyId}/answers`, { method: 'POST', headers: journeyHeaders(journeyToken), body: JSON.stringify({ question_id: q.id, answer: answerValue }) });
      assert.strictEqual(answer.response.status, 200, `${q.id}: ${JSON.stringify(answer.body)}`); journey = answer.body.journey;
    }
    assert(journeyGuard < 120); assert.strictEqual(journey.current_question, null);

    const createPrep = await fetchJson(`${base}/api/guided-journeys/${journeyId}/return-preparation`, { method: 'POST', headers: journeyHeaders(journeyToken), body: JSON.stringify({ sample_mode: true }) });
    assert.strictEqual(createPrep.response.status, 201, JSON.stringify(createPrep.body));
    const prepId = createPrep.body.preparation.id; const prepToken = createPrep.body.access_token;
    let prep = createPrep.body.preparation; let prepGuard = 0;
    while (prep.current_question && prepGuard++ < 220) {
      const q = prep.current_question;
      const answerValue = Object.prototype.hasOwnProperty.call(returnAnswers, q.id) ? returnAnswers[q.id] : defaultAnswer(q);
      const answer = await fetchJson(`${base}/api/guided-return-preparations/${prepId}/answers`, { method: 'POST', headers: prepHeaders(prepToken), body: JSON.stringify({ question_id: q.id, answer: answerValue }) });
      assert.strictEqual(answer.response.status, 200, `${q.id}: ${JSON.stringify(answer.body)}`); prep = answer.body.preparation;
    }
    assert(prepGuard < 220); assert.strictEqual(prep.current_question, null);
    assert.strictEqual(prep.calculation.schedule_8812.required, true);
    assert.strictEqual(prep.calculation.schedule_8812.calculation_supported, true);
    assert.strictEqual(prep.calculation.schedule_8812.source_verification_complete, true);
    assert.strictEqual(prep.schedule_8812_sample_available, true);
    assert.strictEqual(prep.calculation.schedule_8812.real_identifiers_collected, false);
    assert.strictEqual(prep.calculation.schedule_8812.professional_verification_complete, false);

    const unauthorized = await fetch(`${base}/api/guided-return-preparations/${prepId}/official-schedule-8812-sample.pdf`);
    assert.strictEqual(unauthorized.status, 404);
    const response = await fetch(`${base}/api/guided-return-preparations/${prepId}/official-schedule-8812-sample.pdf`, { headers: { 'x-return-preparation-token': prepToken } });
    assert.strictEqual(response.status, 200); assert.match(response.headers.get('content-type') || '', /application\/pdf/);
    const bytes = Buffer.from(await response.arrayBuffer()); assert.strictEqual(bytes.subarray(0,4).toString(), '%PDF');
    const pdf = await PDFDocument.load(bytes); assert.strictEqual(pdf.getPageCount(), 2);
    const form = pdf.getForm();
    assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.returnName).getText(), 'Sample Taxpayer');
    assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.returnSsn).getText(), '000-00-0000');
    assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.line4).getText(), '1');
    assert.strictEqual(form.getTextField(schedule8812.FIELD_MAP.line5).getText(), '2200');
    assert(Number(form.getTextField(schedule8812.FIELD_MAP.line27).getText()) >= 0);
    assert.match(pdf.getTitle() || '', /SAMPLE.*Schedule 8812.*NOT FOR FILING/i);

    await wait(150);
    const db = JSON.parse(fs.readFileSync(path.join(runtimeRoot, 'data', 'db.json'), 'utf8'));
    const event = db.guided_return_preparation_events.find((row) => row.preparation_id === prepId && row.event_type === 'official_schedule_8812_sample_downloaded');
    assert(event, 'Schedule 8812 download event should be recorded');
    assert.strictEqual(event.real_identifiers_included, false);
    assert.strictEqual(event.professional_verification_complete, false);

    console.log(`Justice Tax Solutions v${packageVersion} guided Schedule 8812 API tests passed`);
  } finally {
    if (child) child.kill('SIGTERM'); await wait(150); fs.rmSync(runtimeRoot, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error.stack || error); if (child) child.kill('SIGKILL'); process.exitCode = 1; });
