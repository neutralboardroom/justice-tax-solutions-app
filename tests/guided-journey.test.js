'use strict';
const assert = require('assert');
const guided = require('../src/guidedJourney');

function answerAll(record, answers) {
  let journey = record;
  let guard = 0;
  while (guided.nextQuestion(journey) && guard++ < 100) {
    const question = guided.nextQuestion(journey);
    assert(Object.prototype.hasOwnProperty.call(answers, question.id), `missing test answer for ${question.id}`);
    const result = guided.applyAnswer(journey, question.id, answers[question.id]);
    assert.strictEqual(result.ok, true, `${question.id}: ${result.error || ''}`);
    journey = result.journey;
  }
  assert(guard < 100, 'journey did not complete');
  return journey;
}

const created = guided.createJourneyRecord({ language: 'English', assistanceMode: 'guided', aiPreference: 'off' });
assert(created.accessToken && created.record.id);
assert.strictEqual(created.record.ai_preference, 'off');
assert.strictEqual(guided.nextQuestion(created.record).id, 'goal');

const answers = {
  goal: 'personal_return', tax_year: '2025', already_filed: 'no', marital_status: 'unmarried',
  dependents: 'yes', dependent_count: '1', residence_state: 'New York', moved_states: 'no', worked_other_states: 'no',
  income_categories: ['w2','self_employment'], w2_count: '1', self_employment_activity: 'Weekend rideshare driving',
  self_employment_documents: ['1099_k','mileage','expense_records'], childcare: 'yes', education: 'no', marketplace_health: 'no',
  deduction_categories: ['none'], foreign_activity: 'no', preferred_next_step: 'continue_free'
};
const completed = answerAll(created.record, answers);
const publicState = guided.publicJourney(completed);
assert.strictEqual(publicState.current_question, null);
assert.strictEqual(publicState.progress.complete, true);
assert.strictEqual(publicState.current_cost, '$0');
assert(publicState.tax_map.some((x) => x.key === '1040'));
assert(publicState.tax_map.some((x) => x.key === 'schedule_c'));
assert(publicState.tax_map.some((x) => x.key === 'schedule_se'));
assert(publicState.tax_map.some((x) => x.key === 'form_2441'));
assert(publicState.tax_map.some((x) => x.key === 'state_return'));
assert(!publicState.tax_map.some((x) => x.key === 'schedule_e'));
assert(publicState.missing_information.some((x) => x.key === 'w2_forms'));
assert(publicState.missing_information.some((x) => x.key === 'business_income'));
assert(publicState.missing_information.some((x) => x.key === 'care_provider'));
assert.match(publicState.summary.free_message, /guided start is free/i);
assert.strictEqual(publicState.summary.preparation_status, 'not_filed_or_submitted');

const wrongOrder = guided.applyAnswer(created.record, 'tax_year', '2025');
assert.strictEqual(wrongOrder.ok, false);
assert.match(wrongOrder.error, /current question/i);


const firstPublicQuestion = guided.publicJourney(created.record).current_question;
assert.strictEqual(firstPublicQuestion.allows_uncertainty, true);
assert(firstPublicQuestion.options.some((x) => x.id === 'not_sure' && /not sure yet/i.test(x.label)));
assert(firstPublicQuestion.uncertainty_reasons.some((x) => x.key === 'need_document'));
assert.match(guided.publicJourney(created.record).uncertainty_policy.message, /never automatically treat it as “No/i);

let uncertainJourney = guided.createJourneyRecord({ language: 'English' }).record;
let uncertainResult = guided.applyAnswer(uncertainJourney, 'goal', 'personal_return');
assert.strictEqual(uncertainResult.ok, true); uncertainJourney = uncertainResult.journey;
uncertainResult = guided.applyAnswer(uncertainJourney, 'tax_year', '2025');
assert.strictEqual(uncertainResult.ok, true); uncertainJourney = uncertainResult.journey;
uncertainResult = guided.applyAnswer(uncertainJourney, 'already_filed', { value: 'not_sure', uncertainty_reason: 'need_document' });
assert.strictEqual(uncertainResult.ok, true);
assert.strictEqual(uncertainResult.journey.answers.already_filed, 'not_sure');
assert.strictEqual(uncertainResult.journey.uncertainty_reasons.already_filed, 'need_document');
assert.strictEqual(uncertainResult.uncertainty_confirmation.document_follow_up, true);
assert.match(uncertainResult.uncertainty_confirmation.message, /document checklist/i);
const uncertainPublic = guided.publicJourney(uncertainResult.journey);
assert.strictEqual(uncertainPublic.progress.answers_to_confirm, 1);
assert.strictEqual(uncertainPublic.progress.documents_to_find, 1);
assert(uncertainPublic.missing_information.some((x) => x.question_id === 'already_filed' && x.type === 'document_to_find'));
assert.notStrictEqual(uncertainResult.journey.answers.already_filed, 'no');

let textUncertainty = guided.createJourneyRecord({ language: 'English' }).record;
textUncertainty = guided.applyAnswer(textUncertainty, 'goal', 'personal_return').journey;
textUncertainty = guided.applyAnswer(textUncertainty, 'tax_year', 'multiple_years').journey;
textUncertainty = guided.applyAnswer(textUncertainty, 'already_filed', 'no').journey;
const textQuestion = guided.publicJourney(textUncertainty).current_question;
assert.strictEqual(textQuestion.id, 'multiple_year_list');
assert.strictEqual(textQuestion.allows_uncertainty, true);
const textUncertainResult = guided.applyAnswer(textUncertainty, 'multiple_year_list', { value: 'not_sure', uncertainty_reason: 'human_help' });
assert.strictEqual(textUncertainResult.ok, true);
assert.strictEqual(textUncertainResult.uncertainty_confirmation.human_help_suggested, true);
const backed = guided.goBack(textUncertainResult.journey).journey;
assert.strictEqual(Object.prototype.hasOwnProperty.call(backed.answers, 'multiple_year_list'), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(backed.uncertainty_reasons, 'multiple_year_list'), false);

const humanOnly = guided.createJourneyRecord({ assistanceMode: 'human_only', aiPreference: 'question_help_only' }).record;
assert.strictEqual(humanOnly.ai_preference, 'none');
assert.strictEqual(guided.publicJourney(humanOnly).no_ai_active, true);
const enableAiBlocked = guided.setAiPreference(humanOnly, 'question_help_only', true);
assert.strictEqual(enableAiBlocked.ok, false);
assert.match(enableAiBlocked.error, /no AI/i);

const humanRecords = guided.buildHumanConsultationCase({
  name: 'Synthetic Human Client', email: 'human@example.test', phone: '212-555-0100', language: 'English',
  assistance_mode: 'human_only', preferred_person: 'tax_professional', meeting_mode: 'phone', preferred_times: 'Weekdays',
  issue_summary: 'Need help with a prior-year return.', contact_consent: true
});
assert.strictEqual(humanRecords.caseRecord.selected_tier, 'free_human_consultation');
assert.strictEqual(humanRecords.caseRecord.ai_case_analysis_allowed, false);
assert.strictEqual(humanRecords.caseRecord.human_only_requested, true);
assert.strictEqual(humanRecords.caseRecord.payment_status, 'not_required_for_free_introductory_consultation');
assert.strictEqual(humanRecords.requestRecord.no_ai_guarantee_for_request, true);
assert.strictEqual(humanRecords.requestRecord.paid_work_requires_separate_scope_and_approval, true);
assert.strictEqual(humanRecords.appointmentRecord.ai_assistance_allowed, false);

assert.strictEqual(guided.validateConsultationPayload({ name: 'A', email: 'a@example.test', phone: '1', contact_consent: true }).ok, true);
assert.strictEqual(guided.validateConsultationPayload({ name: '', email: 'bad', phone: '', contact_consent: false }).ok, false);

const spanish = guided.createJourneyRecord({ language: 'Español' }).record;
assert.strictEqual(guided.publicJourney(spanish).current_question.text, '¿Qué desea hacer?');
assert.match(guided.publicJourney(spanish).free_status, /gratis/i);

console.log('Justice Tax Solutions v0.1.99 guided journey uncertainty and human-choice regression tests passed');
