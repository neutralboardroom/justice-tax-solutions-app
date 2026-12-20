'use strict';
const assert = require('assert');
const { PDFDocument } = require('pdf-lib');
const guidedReturn = require('../src/guidedReturnPreparation');
const creditsDependents = require('../src/creditsDependentsFormEngine');
const schedule8812 = require('../src/schedule8812_2025');

function journey(overrides = {}) {
  return {
    id: 'journey_test', language: 'English', assistance_mode: 'guided', ai_preference: 'off',
    answers: {
      goal: 'personal_return', tax_year: '2025', already_filed: 'no', marital_status: 'unmarried',
      moved_states: 'no', worked_other_states: 'no', income_categories: ['w2'], deduction_categories: ['none'],
      ...overrides
    }
  };
}

const baseline = {
  tax_year_confirm: 'yes', marital_status_dec31: 'never_married', filing_status: 'single', taxpayer_age: 35, taxpayer_blind: 'no', taxpayer_claimed_as_dependent: 'no',
  main_home_us: 'yes', taxpayer_first_name: 'Sample', taxpayer_last_name: 'Taxpayer', street: '100 Main Street', apartment: '', city: 'Albany', state: 'NY', zip: '12207',
  w2_count: 1, w2_1_employer: 'Sample Employer', w2_1_wages: 50000, w2_1_withholding: 5000, w2_1_ss_tax: 3100, w2_1_medicare_tax: 725, w2_1_verified: 'yes',
  interest_count: 0, dependent_count: 0, paid_more_than_half_home_cost: 'no', childcare_paid: 'no', education_paid: 'no', itemize_possible: 'no', marketplace_1095a: 'no',
  qualified_tips_possible: 'no', qualified_overtime_possible: 'no', qualified_vehicle_loan_interest_possible: 'no', digital_assets: 'no', other_income: 'no',
  eic_taxpayer_valid_ssn: 'yes', eic_spouse_valid_ssn: 'yes', eic_citizen_resident_all_year: 'yes', eic_form2555: 'no', eic_other_investment_income: 0, eic_taxpayer_qualifying_child_of_another: 'no', eic_prior_disallowed: 'no',
  education_prior_disallowed: 'no', documents_verified: 'yes', answers_truthful: 'yes', review_choice: 'continue_free'
};

function defaultFor(question) {
  if (question.type === 'choice') {
    if ((question.options || []).some((x) => x.id === 'no')) return 'no';
    return (question.options || []).find((x) => x.id !== 'not_sure')?.id || 'not_sure';
  }
  if (question.type === 'money') return 0;
  if (question.type === 'number') return question.min || 0;
  return question.required === false ? '' : 'Sample';
}

function complete(overrides = {}, guidedOverrides = {}) {
  let record = guidedReturn.createRecord({ journey: journey(guidedOverrides), sampleMode: true }).record;
  const answers = { ...baseline, ...overrides };
  let guard = 0;
  while (guidedReturn.nextQuestion(record) && guard++ < 160) {
    const question = guidedReturn.nextQuestion(record);
    const value = Object.prototype.hasOwnProperty.call(answers, question.id) ? answers[question.id] : defaultFor(question);
    const result = guidedReturn.applyAnswer(record, question.id, value);
    assert.strictEqual(result.ok, true, `${question.id}: ${result.error || ''}`);
    record = result.record;
  }
  assert(guard < 160, 'guided return did not complete');
  return record;
}

const created = guidedReturn.createRecord({ journey: journey(), sampleMode: true });
assert(created.accessToken && created.record.id);
assert.strictEqual(guidedReturn.nextQuestion(created.record).id, 'tax_year_confirm');
assert.strictEqual(guidedReturn.publicRecord(created.record).preparation_status, 'not_signed_not_filed_not_submitted');

const wrongOrder = guidedReturn.applyAnswer(created.record, 'filing_status', 'single');
assert.strictEqual(wrongOrder.ok, false);
assert.match(wrongOrder.error, /currently shown/i);

let uncertain = created.record;
uncertain = guidedReturn.applyAnswer(uncertain, 'tax_year_confirm', 'yes').record;
uncertain = guidedReturn.applyAnswer(uncertain, 'marital_status_dec31', 'never_married').record;
const uncertainResult = guidedReturn.applyAnswer(uncertain, 'filing_status', { value: 'not_sure', uncertainty_reason: 'need_document' });
assert.strictEqual(uncertainResult.ok, true);
assert.strictEqual(uncertainResult.record.answers.filing_status, 'not_sure');
assert.notStrictEqual(uncertainResult.record.answers.filing_status, 'no');
assert.strictEqual(uncertainResult.record.uncertainty_reasons.filing_status, 'need_document');
assert.match(uncertainResult.uncertainty_confirmation.message, /did not treat it as “No”/i);
const back = guidedReturn.goBack(uncertainResult.record).record;
assert.strictEqual(Object.prototype.hasOwnProperty.call(back.answers, 'filing_status'), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(back.uncertainty_reasons, 'filing_status'), false);

const simple = complete();
const simpleCalculation = guidedReturn.calculate(simple);
assert.strictEqual(guidedReturn.nextQuestion(simple), null);
assert.strictEqual(guidedReturn.progress(simple).complete, true);
assert.strictEqual(simple.answers.apartment, 'none', 'blank optional apartment should be recorded as answered');
assert.strictEqual(simpleCalculation.income.wages, 50000);
assert.strictEqual(simpleCalculation.deduction.amount, 15750);
assert.strictEqual(simpleCalculation.taxable_income, 34250);
assert.strictEqual(simpleCalculation.withholding.total, 5000);
assert.strictEqual(simpleCalculation.status, 'calculation_complete_pending_release_controls');
assert.strictEqual(simpleCalculation.blockers.length, 0);
assert(simpleCalculation.refund >= 0);

const withInterest = complete({
  interest_count: 1, interest_1_payer: 'Sample Bank', interest_1_taxable: 325, interest_1_tax_exempt: 75, interest_1_withholding: 20
}, { income_categories: ['w2','interest_dividends'] });
const interestCalculation = guidedReturn.calculate(withInterest);
assert.strictEqual(interestCalculation.income.taxable_interest, 325);
assert.strictEqual(interestCalculation.income.tax_exempt_interest, 75);
assert.strictEqual(interestCalculation.withholding.interest, 20);
assert.strictEqual(interestCalculation.income.adjusted_gross_income, 50325);

const scheduleBInterest = complete({
  interest_count: 1, interest_1_payer: 'Sample Bank', interest_1_taxable: 1600, interest_1_tax_exempt: 0, interest_1_withholding: 0
}, { income_categories: ['w2','interest_dividends'] });
assert(guidedReturn.calculate(scheduleBInterest).blockers.some((item) => /Schedule B is required/i.test(item)));

const mainHomeUnconfirmed = complete({ main_home_us: 'not_sure' });
assert(guidedReturn.calculate(mainHomeUnconfirmed).blockers.some((item) => /Main-home information/i.test(item)));

const older = complete({ taxpayer_age: 65 });
assert.strictEqual(guidedReturn.calculate(older).deduction.amount, 17750);
const jointOlder = complete({ marital_status_dec31: 'married', filing_jointly_with_spouse: 'yes', filing_status: 'married_filing_jointly', taxpayer_age: 40, spouse_age: 65, spouse_blind: 'no', spouse_main_home_us: 'yes', spouse_first_name: 'Sample', spouse_last_name: 'Spouse' });
assert.strictEqual(guidedReturn.calculate(jointOlder).deduction.amount, 33100);

const child = complete({
  filing_status: 'head_of_household', paid_more_than_half_home_cost: 'yes', w2_1_wages: 30000, w2_1_withholding: 1000,
  dependent_count: 1, ctc_filer_id_requirements: 'yes', dep_1_first_name: 'Sample', dep_1_last_name: 'Child', dep_1_relationship: 'child', dep_1_relationship_detail: 'daughter', dep_1_age: 6, dep_1_months: 12,
  dep_1_student: 'no', dep_1_disabled: 'no', dep_1_own_support: 'no', dep_1_citizen_resident: 'yes', dep_1_younger_than_taxpayer: 'yes', dep_1_joint_return: 'no', dep_1_valid_ssn: 'yes', dep_1_valid_tin: 'yes', dep_1_other_person_could_claim: 'no', dep_1_schedule_eic_us_months: 12, dep_1_schedule_eic_verified: 'yes'
});
const childCalculation = guidedReturn.calculate(child);
const spanishChildCalculation = guidedReturn.calculate({ ...child, language: 'Español' });
assert.strictEqual(spanishChildCalculation.filing_status_label, 'Cabeza de familia');
assert(spanishChildCalculation.blockers.some((item) => /Anexo EIC/i.test(item)), 'Spanish calculation blockers should be customer-readable');
assert.strictEqual(childCalculation.child_credit.qualifying_child_count, 1);
assert.strictEqual(childCalculation.child_credit.base_credit, 2200);
assert(childCalculation.child_credit.nonrefundable_credit >= 0);
assert(childCalculation.child_credit.additional_child_tax_credit >= 0);
assert.strictEqual(childCalculation.earned_income_credit.eligible, true);
assert.strictEqual(childCalculation.earned_income_credit.amount, 3261);
assert.strictEqual(childCalculation.eic_review_required, true);
assert(childCalculation.blockers.some((x) => /Schedule EIC/i.test(x)));
assert.strictEqual(childCalculation.schedule_eic.required, true);
assert.strictEqual(childCalculation.schedule_eic.source_verification_complete, true);
assert.strictEqual(childCalculation.schedule_eic.controlled_sample_available, true);
assert.strictEqual(guidedReturn.publicRecord(child).schedule_eic_sample_available, true);
const guidedEicPlan = guidedReturn.scheduleEicSampleInput(child);
assert.strictEqual(guidedEicPlan.ok, true, guidedEicPlan.error || 'guided Schedule EIC plan should pass');
assert.strictEqual(guidedEicPlan.plan.review.controlledGuidedCalculationUsed, true);
assert.strictEqual(guidedEicPlan.input.children[0].monthsEntry, 12);
assert.strictEqual(guidedEicPlan.input.children[0].relationship, 'daughter');
assert.strictEqual(childCalculation.schedule_8812.required, true);
assert.strictEqual(childCalculation.schedule_8812.calculation_supported, true);
assert.strictEqual(childCalculation.schedule_8812.controlled_sample_available, true);
assert.strictEqual(guidedReturn.publicRecord(child).schedule_8812_sample_available, true);
const guided8812Plan = guidedReturn.schedule8812SampleInput(child);
assert.strictEqual(guided8812Plan.ok, true, guided8812Plan.error || 'guided Schedule 8812 plan should pass');
assert.strictEqual(guided8812Plan.plan.calculation.lines.line5, 2200);
assert.strictEqual(guided8812Plan.plan.release.realIdentifiersAllowed, false);

const olderStudent = complete({
  filing_status: 'head_of_household', paid_more_than_half_home_cost: 'yes', w2_1_wages: 40000, dependent_count: 1,
  dep_1_first_name: 'Sample Student', dep_1_relationship: 'child', dep_1_age: 20, dep_1_months: 12,
  dep_1_student: 'yes', dep_1_disabled: 'no', dep_1_own_support: 'no', dep_1_citizen_resident: 'yes',
  dep_1_younger_than_taxpayer: 'yes', dep_1_joint_return: 'no', dep_1_valid_ssn: 'yes', dep_1_valid_tin: 'yes', dep_1_other_person_could_claim: 'no'
});
const olderStudentCalculation = guidedReturn.calculate(olderStudent);
assert.strictEqual(olderStudentCalculation.child_credit.qualifying_child_count, 0);
assert.strictEqual(olderStudentCalculation.child_credit.other_dependent_count, 1);
assert.strictEqual(olderStudentCalculation.eic_review_required, true, 'an older qualifying student must still trigger EIC review');

const parentOrganizer = complete({
  dependent_count: 1, ctc_filer_id_requirements: 'yes', dep_1_first_name: 'Sample Parent', dep_1_relationship: 'parent', dep_1_age: 70, dep_1_months: 0,
  dep_1_student: 'no', dep_1_disabled: 'no', dep_1_own_support: 'no', dep_1_citizen_resident: 'yes',
  dep_1_younger_than_taxpayer: 'no', dep_1_joint_return: 'no', dep_1_valid_ssn: 'yes', dep_1_valid_tin: 'yes', dep_1_other_person_could_claim: 'no'
});
const parentCalculation = guidedReturn.calculate(parentOrganizer);
assert.strictEqual(parentCalculation.child_credit.other_dependent_count, 0, 'qualifying-relative ODC must not be calculated without the full support and income tests');
assert(parentCalculation.blockers.some((item) => /dependent or child-credit classification/i.test(item)));

const childcare = complete({
  filing_status: 'head_of_household', paid_more_than_half_home_cost: 'yes', w2_1_wages: 50000, dependent_count: 1,
  dep_1_first_name: 'Sample Child', dep_1_relationship: 'child', dep_1_age: 6, dep_1_months: 12, dep_1_student: 'no', dep_1_disabled: 'no',
  dep_1_own_support: 'no', dep_1_citizen_resident: 'yes', dep_1_younger_than_taxpayer: 'yes', dep_1_joint_return: 'no', dep_1_valid_ssn: 'yes', dep_1_valid_tin: 'yes', dep_1_other_person_could_claim: 'no',
  childcare_paid: 'yes', childcare_expenses: 3000, childcare_person_count: 1, childcare_provider_info: 'yes'
});
const childcareCalculation = guidedReturn.calculate(childcare);
assert.strictEqual(childcareCalculation.childcare_credit.claimed, true);
assert.strictEqual(childcareCalculation.childcare_credit.rate, 0.20);
assert.strictEqual(childcareCalculation.childcare_credit.provisional_credit_before_tax_limit, 600);

const childcareWithoutQualifyingPerson = complete({
  w2_1_wages: 50000, dependent_count: 0, childcare_paid: 'yes', childcare_expenses: 3000, childcare_person_count: 1, childcare_provider_info: 'yes'
});
assert(guidedReturn.calculate(childcareWithoutQualifyingPerson).blockers.some((item) => /qualifying person for the childcare credit/i.test(item)));

const education = complete({
  w2_1_wages: 50000, education_paid: 'yes', education_student_count: 1, education_claimant_under24: 'no', education_tin_requirements: 'yes', edu_1_name: 'Sample Student', edu_1_expenses: 4000, edu_1_tax_free_assistance: 0,
  edu_1_1098t: 'yes', edu_1_claimed_by_other: 'no', edu_1_llc_eligible: 'yes', edu_1_llc_expenses: 4000, edu_1_half_time: 'yes', edu_1_first_four_complete: 'no', edu_1_four_prior_aotc: 'no', edu_1_felony: 'no'
});
const educationCalculation = guidedReturn.calculate(education);
assert.strictEqual(educationCalculation.education_credit.total_aotc_before_phaseout, 2500);
assert.strictEqual(educationCalculation.education_credit.refundable_aotc, 1000);
assert(educationCalculation.education_credit.nonrefundable_education_credit > 0);

const educationWithAssistance = complete({
  w2_1_wages: 50000, education_paid: 'yes', education_student_count: 1, education_claimant_under24: 'no', education_tin_requirements: 'yes',
  edu_1_name: 'Sample Student', edu_1_expenses: 4000, edu_1_tax_free_assistance: 1500,
  edu_1_1098t: 'yes', edu_1_claimed_by_other: 'no', edu_1_llc_eligible: 'yes', edu_1_llc_expenses: 4000, edu_1_half_time: 'yes', edu_1_first_four_complete: 'no', edu_1_four_prior_aotc: 'no', edu_1_felony: 'no'
});
assert.strictEqual(guidedReturn.calculate(educationWithAssistance).education_credit.total_aotc_before_phaseout, 2125);

const educationUnder24 = complete({
  w2_1_wages: 50000, education_paid: 'yes', education_student_count: 1, education_claimant_under24: 'yes', education_tin_requirements: 'yes',
  edu_1_name: 'Sample Student', edu_1_expenses: 4000, edu_1_tax_free_assistance: 0,
  edu_1_1098t: 'yes', edu_1_claimed_by_other: 'no', edu_1_llc_eligible: 'yes', edu_1_llc_expenses: 4000, edu_1_half_time: 'yes', edu_1_first_four_complete: 'no', edu_1_four_prior_aotc: 'no', edu_1_felony: 'no'
});
const under24Calculation = guidedReturn.calculate(educationUnder24);
assert.strictEqual(under24Calculation.education_credit.refundable_aotc, 0);
assert(under24Calculation.blockers.some((item) => /under age 24/i.test(item)));

const dependentTaxpayer = complete({ taxpayer_claimed_as_dependent: 'yes', w2_1_wages: 1000, w2_1_withholding: 0, w2_1_ss_tax: 62, w2_1_medicare_tax: 15 });
const dependentTaxpayerCalculation = guidedReturn.calculate(dependentTaxpayer);
assert.strictEqual(dependentTaxpayerCalculation.deduction.dependent_worksheet_used, true);
assert.strictEqual(dependentTaxpayerCalculation.deduction.amount, 1450);
assert.strictEqual(dependentTaxpayerCalculation.earned_income_credit.eligible, false);

const filingMismatch = complete({
  marital_status_dec31: 'married', filing_jointly_with_spouse: 'no', lived_apart_last_six_months: 'no',
  written_legal_separation: 'no', filing_status: 'single'
});
const filingMismatchCalculation = guidedReturn.calculate(filingMismatch);
assert.strictEqual(filingMismatchCalculation.filing_status_assessment.common_path_supported, false);
assert(filingMismatchCalculation.blockers.some((item) => /selected filing status does not match/i.test(item)));

const lifetimeLearning = complete({
  w2_1_wages: 50000, education_paid: 'yes', education_student_count: 1, education_claimant_under24: 'no', education_tin_requirements: 'yes', education_prior_disallowed: 'no',
  edu_1_name: 'Career Student', edu_1_expenses: 5000, edu_1_tax_free_assistance: 0,
  edu_1_1098t: 'yes', edu_1_half_time: 'no', edu_1_first_four_complete: 'yes', edu_1_four_prior_aotc: 'yes', edu_1_felony: 'no',
  edu_1_claimed_by_other: 'no', edu_1_llc_eligible: 'yes', edu_1_llc_expenses: 5000
});
const lifetimeLearningCalculation = guidedReturn.calculate(lifetimeLearning);
assert.strictEqual(lifetimeLearningCalculation.education_credit.selected_credit, 'llc');
assert.strictEqual(lifetimeLearningCalculation.education_credit.lifetime_learning_credit_before_phaseout, 1000);
assert.strictEqual(lifetimeLearningCalculation.education_credit.lifetime_learning_credit, 1000);

const sourceNotVerified = complete({ w2_1_verified: 'no' });
assert.strictEqual(guidedReturn.calculate(sourceNotVerified).source_verification.all_entered_sources_verified, false);
assert(guidedReturn.calculate(sourceNotVerified).blockers.some((item) => /compared with the original document/i.test(item)));

const threeChildren = complete({
  filing_status: 'head_of_household', paid_more_than_half_home_cost: 'yes', w2_1_wages: 30000, dependent_count: 3, ctc_filer_id_requirements: 'yes',
  ...Object.fromEntries([1,2,3].flatMap((i) => [
    [`dep_${i}_first_name`, `Child ${i}`], [`dep_${i}_relationship`, 'child'], [`dep_${i}_age`, 5 + i], [`dep_${i}_months`, 12],
    [`dep_${i}_student`, 'no'], [`dep_${i}_disabled`, 'no'], [`dep_${i}_own_support`, 'no'], [`dep_${i}_citizen_resident`, 'yes'], [`dep_${i}_younger_than_taxpayer`, 'yes'], [`dep_${i}_joint_return`, 'no'], [`dep_${i}_valid_ssn`, 'yes'], [`dep_${i}_valid_tin`, 'yes'], [`dep_${i}_other_person_could_claim`, 'no']
  ]))
});
const threeChildCalculation = guidedReturn.calculate(threeChildren);
assert.strictEqual(threeChildCalculation.child_credit.actc_status, 'three_or_more_children_comparison_calculated');
assert.strictEqual(threeChildCalculation.schedule_8812.calculation_supported, true);
assert.strictEqual(threeChildCalculation.schedule_8812.method, 'three_or_more_child_comparison');
assert(threeChildCalculation.child_credit.additional_child_tax_credit > 0);

const childWithOtherIncome = complete({
  filing_status: 'head_of_household', paid_more_than_half_home_cost: 'yes', w2_1_wages: 30000, dependent_count: 1, ctc_filer_id_requirements: 'yes', other_income: 'yes',
  dep_1_first_name: 'Sample', dep_1_last_name: 'Child', dep_1_relationship: 'child', dep_1_relationship_detail: 'daughter', dep_1_age: 6, dep_1_months: 12,
  dep_1_student: 'no', dep_1_disabled: 'no', dep_1_own_support: 'no', dep_1_citizen_resident: 'yes', dep_1_younger_than_taxpayer: 'yes', dep_1_joint_return: 'no', dep_1_valid_ssn: 'yes', dep_1_valid_tin: 'yes', dep_1_other_person_could_claim: 'no'
});
const childWithOtherIncomeCalculation = guidedReturn.calculate(childWithOtherIncome);
assert.strictEqual(childWithOtherIncomeCalculation.schedule_8812.calculation_supported, false);
assert.strictEqual(childWithOtherIncomeCalculation.schedule_8812.controlled_sample_available, false);
assert.strictEqual(guidedReturn.schedule8812SampleInput(childWithOtherIncome).ok, false);

const officialSample = complete({ w2_1_wages: 80000, w2_1_withholding: 9000 });
assert.strictEqual(guidedReturn.calculate(officialSample).eligible_for_official_simple_1040_sample, true);

(async () => {
  const reviewPdf = await guidedReturn.createReviewDraftPdf(simple);
  assert(Buffer.isBuffer(reviewPdf) && reviewPdf.length > 2000);
  assert.strictEqual(reviewPdf.subarray(0, 4).toString(), '%PDF');
  const spanishReviewPdf = await guidedReturn.createReviewDraftPdf({ ...simple, language: 'Español' });
  assert(Buffer.isBuffer(spanishReviewPdf) && spanishReviewPdf.length > 2000);
  assert.strictEqual(spanishReviewPdf.subarray(0, 4).toString(), '%PDF');
  const officialPdf = await guidedReturn.createOfficialSimple1040Sample(officialSample);
  assert(Buffer.isBuffer(officialPdf) && officialPdf.length > 10000);
  assert.strictEqual(officialPdf.subarray(0, 4).toString(), '%PDF');
  const scheduleEicPdf = await guidedReturn.createOfficialScheduleEicSample(child);
  assert(Buffer.isBuffer(scheduleEicPdf) && scheduleEicPdf.length > 50000);
  assert.strictEqual(scheduleEicPdf.subarray(0, 4).toString(), '%PDF');
  const scheduleEicLoaded = await PDFDocument.load(scheduleEicPdf);
  assert.strictEqual(scheduleEicLoaded.getPageCount(), 2);
  const scheduleEicForm = scheduleEicLoaded.getForm();
  assert.strictEqual(scheduleEicForm.getTextField(creditsDependents.EIC_FIELD_MAP.returnName).getText(), 'Sample Taxpayer');
  assert.strictEqual(scheduleEicForm.getTextField(creditsDependents.EIC_FIELD_MAP.children[0].name).getText(), 'Sample Child');
  assert.strictEqual(scheduleEicForm.getTextField(creditsDependents.EIC_FIELD_MAP.children[0].relationship).getText(), 'daughter');
  assert.strictEqual(scheduleEicForm.getTextField(creditsDependents.EIC_FIELD_MAP.children[0].months).getText(), '12');
  assert.match(scheduleEicLoaded.getTitle() || '', /SAMPLE.*Schedule EIC.*NOT FOR FILING/i);
  const request = guidedReturn.buildReviewRequest(simple, { email: 'sample@example.test', name: 'Sample Taxpayer' });
  assert.strictEqual(request.payment_status, 'not_requested_until_scope_and_price_are_approved');
  assert.strictEqual(request.final_label, 'Return Confidence Check');
  console.log('Justice Tax Solutions v0.1.99 guided federal return preparation regression tests passed');
})().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
