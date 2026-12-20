'use strict';
const assert = require('assert');
const eic = require('../src/eic2025');

assert.strictEqual(eic.VERSION, '0.1.94');
assert.strictEqual(eic.TAX_YEAR, 2025);
assert.strictEqual(eic.TABLE.rows.length, 1374);
assert.strictEqual(eic.TABLE.investment_income_limit, 11950);
assert.strictEqual(eic.incomeLimit('single', 0), 19104);
assert.strictEqual(eic.incomeLimit('married_filing_jointly', 3), 68675);
assert.strictEqual(eic.lookupTable(10000, 'single', 0), 649);
assert.strictEqual(eic.lookupTable(30000, 'head_of_household', 1), 3261);
assert.strictEqual(eic.lookupTable(50000, 'married_filing_jointly', 2), 3034);
assert.strictEqual(eic.lookupTable(68650, 'married_filing_jointly', 3), 3);
assert.strictEqual(eic.lookupTable(68675, 'married_filing_jointly', 3), 0);

const common = {
  filing_status: 'head_of_household', qualifying_children_with_valid_ssn: 1,
  earned_income: 30000, agi: 30000, investment_income: 0,
  taxpayer_valid_ssn: true, citizen_or_resident_all_year: true, form2555_filed: false,
  can_be_claimed_as_dependent: false, qualifying_child_of_another: false,
  prior_disallowance_resolved: true, child_tiebreaker_clear: true,
  taxpayer_age: 35, main_home_us_more_than_half_year: true
};
const eligible = eic.calculate(common);
assert.strictEqual(eligible.eligible, true);
assert.strictEqual(eligible.amount, 3261);
assert.strictEqual(eligible.table_lookup_used, 'earned_income_only');
assert(eligible.warnings.some((item) => /Schedule EIC/i.test(item)));

const smallerAgiLookup = eic.calculate({ ...common, earned_income: 20000, agi: 30000 });
assert.strictEqual(smallerAgiLookup.eligible, true);
assert.strictEqual(smallerAgiLookup.table_lookup_used, 'smaller_of_earned_income_and_agi_lookups');
assert.strictEqual(smallerAgiLookup.amount, Math.min(eic.lookupTable(20000, 'head_of_household', 1), eic.lookupTable(30000, 'head_of_household', 1)));

const overInvestment = eic.calculate({ ...common, investment_income: 11951 });
assert.strictEqual(overInvestment.eligible, false);
assert(overInvestment.reasons.includes('investment_income_over_limit'));

const noChildAgeFailure = eic.calculate({
  ...common, filing_status: 'single', qualifying_children_with_valid_ssn: 0,
  earned_income: 10000, agi: 10000, taxpayer_age: 24
});
assert.strictEqual(noChildAgeFailure.eligible, false);
assert(noChildAgeFailure.reasons.includes('age_test_not_met_for_self_only_eic'));

const separatedSpouse = eic.calculate({ ...common, filing_status: 'married_filing_separately', separated_spouse_rule_met: false });
assert.strictEqual(separatedSpouse.eligible, false);
assert(separatedSpouse.reasons.includes('separated_spouse_rule_not_met'));

console.log('Justice Tax Solutions v0.1.94 2025 Earned Income Credit table tests passed');
