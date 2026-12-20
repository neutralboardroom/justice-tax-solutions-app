'use strict';
const assert = require('assert');
const { evaluateFreeEligibility, buildFreeServiceModel, NEW_YORK_FORM_LIBRARY } = require('../src/freeServiceModel');
const { RETURN_ADD_ONS, PRICING_TIERS, FORM_PRICING_MATRIX, FREEMIUM_SERVICE_LADDER, estimatePrice } = require('../src/pricingCatalog');
const { checkoutAllowed } = require('../src/commercialTerms');

const liveEnv = {
  FREE_SELF_SERVICE_MODE: 'true',
  OWNER_APPROVED_FREE_SELF_SERVICE: 'true',
  FREE_FEDERAL_SIMPLE_W2_RELEASED: 'true',
  FREE_NY_FULL_YEAR_MODE: 'true',
  FREE_NY_FULL_YEAR_RELEASED: 'true',
  FREE_STATE_LOCAL_NO_SURPRISE_FEE_POLICY: 'true',
  EFILE_OPERATIONAL_AND_TESTED: 'false'
};

const nyc = evaluateFreeEligibility({ taxYear: 2025, state: 'NY', nyResidency: 'full_year', city: 'nyc', incomeTypes: ['w2'] }, liveEnv);
assert.strictEqual(nyc.status, 'free_self_service_released');
assert.strictEqual(nyc.readiness, 'green');
assert(nyc.likely_forms.includes('1040'));
assert(nyc.likely_forms.includes('IT-201'));
assert(nyc.likely_forms.includes('IT-2'));
assert.match(nyc.state_local_treatment, /No separate ordinary NYC resident-return add-on/i);
assert.strictEqual(nyc.payment_required_to_start, false);
assert.strictEqual(nyc.payment_required_for_self_service_when_released, false);
assert.strictEqual(nyc.preserve_work_if_upgrade_declined, true);
assert.match(nyc.disclaimer, /not filed or accepted/i);

const partYear = evaluateFreeEligibility({ taxYear: 2025, state: 'NY', nyResidency: 'part_year', city: 'nyc', incomeTypes: ['w2'] }, liveEnv);
assert.strictEqual(partYear.status, 'free_organizer_only');
assert.strictEqual(partYear.readiness, 'yellow');
assert(partYear.likely_forms.includes('IT-203'));
assert.match(partYear.reasons.join(' '), /allocation/i);

const nyc1127 = evaluateFreeEligibility({ taxYear: 2025, state: 'NY', nyResidency: 'nonresident', city: 'other', incomeTypes: ['w2'], nycEmployeeNonresident: true }, liveEnv);
assert(nyc1127.likely_forms.includes('NYC-1127'));
assert.match(nyc1127.reasons.join(' '), /special/i);
assert.match(nyc1127.reasons.join(' '), /not the ordinary NYC resident/i);

const nycBusiness = evaluateFreeEligibility({ taxYear: 2025, state: 'NY', nyResidency: 'full_year', city: 'nyc', selfEmployed: true, incomeTypes: ['w2'] }, liveEnv);
assert.strictEqual(nycBusiness.status, 'free_organizer_only');
assert.match(nycBusiness.route, /ny_nyc_business_screening/);
assert(nycBusiness.likely_forms.some((form) => /NYC-202/.test(form)));
assert.match(nycBusiness.reasons.join(' '), /business taxes.*separate services/i);

const declinedUpgrade = evaluateFreeEligibility({ taxYear: 2025, state: 'NY', nyResidency: 'full_year', city: 'nyc', incomeTypes: ['w2'], requestedHumanHelp: false }, {});
assert.strictEqual(declinedUpgrade.preserve_work_if_upgrade_declined, true);
assert.strictEqual(declinedUpgrade.payment_required_to_start, false);

assert.strictEqual(FREEMIUM_SERVICE_LADDER.length, 8);
assert.strictEqual(FREEMIUM_SERVICE_LADDER[0].brandName, 'Free Self-Service');
assert(FREEMIUM_SERVICE_LADDER.some((item) => item.brandName === 'Return Confidence Check'));
assert(FREEMIUM_SERVICE_LADDER.some((item) => item.brandName === 'Review & Finish'));
assert.strictEqual(PRICING_TIERS.free_self_service_return.publicPriceCents, 0);
for (const key of ['supported_state_return', 'supported_nyc_resident_tax', 'schedule_c_self_service_organizer', 'itemized_deductions_supported', 'prior_year_organizer']) {
  const addOn = RETURN_ADD_ONS.find((row) => row.key === key);
  assert(addOn, `missing add-on ${key}`);
  assert.strictEqual(addOn.cents, 0, `${key} must not create a surprise fee`);
}
for (const form of ['1040', 'IT-201', 'IT-203', 'Schedule C']) {
  const row = FORM_PRICING_MATRIX.find((item) => item.form === form);
  assert(row, `missing pricing row ${form}`);
  assert.strictEqual(row.aiCompletionCents, 0, `${form} self-service/organizer entry must be $0`);
}
const estimate = estimatePrice({ productType: 'free_self_service_return', formNumber: 'IT-201', serviceLevel: 'ai_completion_only' });
assert.strictEqual(estimate.estimatedTotalCents, 0);
const checkout = checkoutAllowed({ list: () => [] }, { caseId: 'case-1', serviceKey: 'free_self_service_return', userId: 'user-1' });
assert.strictEqual(checkout.allowed, false);
assert(checkout.blockers.some((message) => /Public-user platform access is free/i.test(message)));

const model = buildFreeServiceModel(liveEnv);
assert.strictEqual(model.version, '0.1.88');
assert.strictEqual(model.nationwide_jurisdictions.length, 51);
assert(model.promise.shortPromise.includes('No bait-and-switch pricing'));
const california = evaluateFreeEligibility({ taxYear: 2025, state: 'CA', incomeTypes: ['w2'] }, liveEnv);
assert.strictEqual(california.payment_required_to_start, false);
assert.strictEqual(california.nationwide_policy_applies, true);
assert.match(california.state_local_treatment, /California customers can start and organize for \$0/i);
assert.strictEqual(NEW_YORK_FORM_LIBRARY.length, 15);
assert(model.promise.noBaitSwitchRules.some((rule) => /Preserve customer work/i.test(rule)));
console.log('Justice Tax Solutions v0.1.88 free-service model tests passed');
