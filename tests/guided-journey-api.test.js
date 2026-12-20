'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const port = 22400 + Math.floor(Math.random() * 300);
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-guided-api-'));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port), NODE_ENV: 'test', PUBLIC_BASE_URL: base, DEFAULT_PUBLIC_BASE_URL: base,
  JWT_SECRET: 'guided-api-test-jwt-secret-long-enough', ADMIN_TOKEN: 'guided-api-admin-token',
  DATA_DIR: path.join(runtimeRoot, 'data'), UPLOAD_DIR: path.join(runtimeRoot, 'uploads'),
  AI_GUIDED_ASSISTANCE_READY: 'false', AI_STRUCTURED_CASE_ANALYSIS_READY: 'false',
  ALLOW_SAMPLE_UPLOADS: 'true', ALLOW_LIVE_SENSITIVE_UPLOADS: 'false', ACCEPT_LIVE_SENSITIVE_DOCUMENTS: 'false'
};
let child; let output = '';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = {}; try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { response, body };
}
async function waitForServer() {
  for (let i = 0; i < 100; i += 1) { try { const r = await fetch(`${base}/health`); if (r.ok) return; } catch {} await wait(100); }
  throw new Error(`Server did not start:\n${output}`);
}
function headers(token = '') { return { 'Content-Type': 'application/json', ...(token ? { 'x-journey-token': token } : {}) }; }

(async () => {
  try {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore','pipe','pipe'] });
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    await waitForServer();

    const model = await fetchJson(`${base}/api/platform/guided-tax-journey`);
    assert.strictEqual(model.response.status, 200);
    assert.strictEqual(model.body.version, '0.1.105');
    assert(model.body.modes.some((x) => x.key === 'human_only'));
    assert(model.body.customer_promises.some((x) => /AI is optional/i.test(x)));
    assert(model.body.customer_promises.some((x) => /not sure yet/i.test(x)));
    assert(model.body.uncertainty_choices.some((x) => x.key === 'need_document'));
    assert.match(model.body.uncertainty_policy, /never automatically treat them as “No/i);

    const create = await fetchJson(`${base}/api/guided-journeys`, {
      method: 'POST', headers: headers(), body: JSON.stringify({ language: 'English', assistance_mode: 'guided', ai_preference: 'off' })
    });
    assert.strictEqual(create.response.status, 201, JSON.stringify(create.body));
    const journeyId = create.body.journey.id;
    const token = create.body.access_token;
    assert(journeyId && token);
    assert.strictEqual(create.body.journey.current_question.id, 'goal');
    assert.strictEqual(create.body.journey.current_cost, '$0');

    const blocked = await fetchJson(`${base}/api/guided-journeys/${journeyId}`);
    assert.strictEqual(blocked.response.status, 404);
    const authorized = await fetchJson(`${base}/api/guided-journeys/${journeyId}`, { headers: { 'x-journey-token': token } });
    assert.strictEqual(authorized.response.status, 200);


    const uncertainCreate = await fetchJson(`${base}/api/guided-journeys`, {
      method: 'POST', headers: headers(), body: JSON.stringify({ language: 'English', assistance_mode: 'guided', ai_preference: 'off' })
    });
    assert.strictEqual(uncertainCreate.response.status, 201, JSON.stringify(uncertainCreate.body));
    const uncertainId = uncertainCreate.body.journey.id;
    const uncertainToken = uncertainCreate.body.access_token;
    let uncertainState = uncertainCreate.body.journey;
    for (const [questionId, answer] of [['goal','personal_return'],['tax_year','2025']]) {
      const result = await fetchJson(`${base}/api/guided-journeys/${uncertainId}/answers`, {
        method: 'POST', headers: headers(uncertainToken), body: JSON.stringify({ question_id: questionId, answer })
      });
      assert.strictEqual(result.response.status, 200, JSON.stringify(result.body));
      uncertainState = result.body.journey;
    }
    const uncertainAnswer = await fetchJson(`${base}/api/guided-journeys/${uncertainId}/answers`, {
      method: 'POST', headers: headers(uncertainToken), body: JSON.stringify({
        question_id: 'already_filed',
        answer: { value: 'not_sure', uncertainty_reason: 'need_document' }
      })
    });
    assert.strictEqual(uncertainAnswer.response.status, 200, JSON.stringify(uncertainAnswer.body));
    assert.strictEqual(uncertainAnswer.body.uncertainty_confirmation.reason, 'need_document');
    assert.strictEqual(uncertainAnswer.body.uncertainty_confirmation.document_follow_up, true);
    assert.strictEqual(uncertainAnswer.body.journey.progress.answers_to_confirm, 1);
    assert.strictEqual(uncertainAnswer.body.journey.progress.documents_to_find, 1);
    assert(uncertainAnswer.body.journey.missing_information.some((x) => x.question_id === 'already_filed' && x.type === 'document_to_find'));
    assert.strictEqual(uncertainAnswer.body.journey.current_question.id, 'marital_status');

    const helpOff = await fetchJson(`${base}/api/guided-journeys/${journeyId}/question-help`, {
      method: 'POST', headers: headers(token), body: JSON.stringify({ question: 'What does this mean?' })
    });
    assert.strictEqual(helpOff.response.status, 200);
    assert.strictEqual(helpOff.body.help.ai_used, false);
    assert.match(helpOff.body.help.explanation, /tax path/i);

    const answers = {
      goal: 'personal_return', tax_year: '2025', already_filed: 'no', marital_status: 'unmarried', dependents: 'no',
      residence_state: 'Florida', moved_states: 'no', worked_other_states: 'no', income_categories: ['w2'], w2_count: '1',
      childcare: 'no', education: 'no', marketplace_health: 'no', deduction_categories: ['none'], foreign_activity: 'no', preferred_next_step: 'continue_free'
    };
    let journey = create.body.journey;
    let guard = 0;
    while (journey.current_question && guard++ < 80) {
      const questionId = journey.current_question.id;
      assert(Object.prototype.hasOwnProperty.call(answers, questionId), `missing API answer ${questionId}`);
      const result = await fetchJson(`${base}/api/guided-journeys/${journeyId}/answers`, {
        method: 'POST', headers: headers(token), body: JSON.stringify({ question_id: questionId, answer: answers[questionId] })
      });
      assert.strictEqual(result.response.status, 200, JSON.stringify(result.body));
      journey = result.body.journey;
    }
    assert(guard < 80);
    assert.strictEqual(journey.current_question, null);
    assert(journey.tax_map.some((x) => x.key === '1040'));
    assert(!journey.tax_map.some((x) => x.key === 'schedule_c'));

    const complete = await fetchJson(`${base}/api/guided-journeys/${journeyId}/complete`, {
      method: 'POST', headers: headers(token), body: JSON.stringify({ name: 'Guided Client', email: 'guided@example.test', phone: '305-555-0100' })
    });
    assert.strictEqual(complete.response.status, 200, JSON.stringify(complete.body));
    assert(complete.body.case && complete.body.case.id);
    assert.strictEqual(complete.body.case.assistance_mode, 'guided');
    assert.strictEqual(complete.body.case.human_only_requested, true, 'AI-off guided case must not be analyzed by AI');
    assert.strictEqual(complete.body.case.ai_summary.mode, 'human_only_no_ai');

    const human = await fetchJson(`${base}/api/human-consultations`, {
      method: 'POST', headers: headers(), body: JSON.stringify({
        name: 'No AI Client', email: 'no-ai@example.test', phone: '646-555-0100', language: 'English', assistance_mode: 'human_only',
        preferred_person: 'tax_professional', meeting_mode: 'phone', preferred_times: 'Weekday afternoons',
        issue_summary: 'Need help understanding an older return.', contact_consent: true
      })
    });
    assert.strictEqual(human.response.status, 201, JSON.stringify(human.body));
    assert.strictEqual(human.body.free_introductory_consultation, true);
    assert.strictEqual(human.body.payment_required_now, false);
    assert.strictEqual(human.body.ai_assistance_active, false);
    assert.strictEqual(human.body.assistance_mode, 'human_only');

    const db = JSON.parse(fs.readFileSync(path.join(runtimeRoot, 'data', 'db.json'), 'utf8'));
    const noAiCase = db.cases.find((x) => x.id === human.body.case_id);
    assert(noAiCase);
    assert.strictEqual(noAiCase.ai_case_analysis_allowed, false);
    assert.strictEqual(noAiCase.human_only_requested, true);
    assert.strictEqual(noAiCase.payment_status, 'not_required_for_free_introductory_consultation');
    assert(db.human_consultation_requests.some((x) => x.case_id === noAiCase.id && x.no_ai_guarantee_for_request === true));
    assert(db.professional_session_requests.some((x) => x.case_id === noAiCase.id));
    assert(db.appointment_scheduling_events.some((x) => x.case_id === noAiCase.id && x.ai_assistance_allowed === false));

    for (const page of ['/guided-tax-journey.html','/human-only-tax-help.html']) {
      const response = await fetch(`${base}${page}`);
      assert.strictEqual(response.status, 200);
      const html = await response.text();
      assert.match(html, /free|gratis/i);
      assert.match(html, /AI/i);
    }

    console.log('Justice Tax Solutions v0.1.102 guided journey uncertainty API tests passed');
  } finally {
    if (child) child.kill('SIGTERM');
    await wait(120);
    fs.rmSync(runtimeRoot, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error.stack || error); if (child) child.kill('SIGKILL'); process.exitCode = 1; });
