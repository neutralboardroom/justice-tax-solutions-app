'use strict';

const fs = require('fs');
const path = require('path');

const VERSION = '0.1.94';
const TAX_YEAR = 2025;
const TABLE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'tax-rules', '2025-earned-income-credit-table.json'), 'utf8'));

const SUPPORTED_NONJOINT = new Set(['single', 'head_of_household', 'qualifying_surviving_spouse', 'married_filing_separately']);

function number(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function childIndex(count) {
  const n = Math.max(0, Math.trunc(number(count, 0)));
  return Math.min(3, n);
}

function filingColumn(status) {
  if (status === 'married_filing_jointly') return 'married_joint';
  if (SUPPORTED_NONJOINT.has(status)) return 'single_hoh_qss';
  return '';
}

function incomeLimit(status, qualifyingChildrenWithValidSsn = 0) {
  const column = status === 'married_filing_jointly' ? 'married_joint' : 'nonjoint';
  return TABLE.income_limits[column][childIndex(qualifyingChildrenWithValidSsn)];
}

function lookupTable(amount, filingStatus, qualifyingChildrenWithValidSsn = 0) {
  const income = Math.floor(number(amount, -1));
  const column = filingColumn(filingStatus);
  const children = childIndex(qualifyingChildrenWithValidSsn);
  if (!column || income < 1) return 0;
  const limit = incomeLimit(filingStatus, children);
  if (income >= limit) return 0;
  let low = 0;
  let high = TABLE.rows.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const row = TABLE.rows[mid];
    if (income < row.at_least) high = mid - 1;
    else if (income >= row.less_than) low = mid + 1;
    else return Number(row[column][children] || 0);
  }
  return 0;
}

function secondLookupThreshold(status, qualifyingChildrenWithValidSsn = 0) {
  const column = status === 'married_filing_jointly' ? 'married_joint' : 'nonjoint';
  return qualifyingChildrenWithValidSsn > 0
    ? TABLE.agi_second_lookup_thresholds[column].one_or_more_children
    : TABLE.agi_second_lookup_thresholds[column].no_child;
}

function calculate(input = {}) {
  const filingStatus = String(input.filing_status || '');
  const children = childIndex(input.qualifying_children_with_valid_ssn);
  const earnedIncome = Math.max(0, Math.round(number(input.earned_income, 0)));
  const agi = Math.max(0, Math.round(number(input.agi, 0)));
  const investmentIncome = Math.max(0, Math.round(number(input.investment_income, 0)));
  const reasons = [];
  const warnings = [];

  if (!filingColumn(filingStatus)) reasons.push('unsupported_filing_status');
  if (filingStatus === 'married_filing_separately' && input.separated_spouse_rule_met !== true) reasons.push('separated_spouse_rule_not_met');
  if (input.taxpayer_valid_ssn !== true) reasons.push('taxpayer_valid_ssn_not_confirmed');
  if (filingStatus === 'married_filing_jointly' && input.spouse_valid_ssn !== true) reasons.push('spouse_valid_ssn_not_confirmed');
  if (input.citizen_or_resident_all_year !== true) reasons.push('citizen_or_resident_all_year_not_confirmed');
  if (input.form2555_filed !== false) reasons.push('form_2555_must_not_be_filed');
  if (investmentIncome > TABLE.investment_income_limit) reasons.push('investment_income_over_limit');
  if (earnedIncome < 1) reasons.push('earned_income_required');
  if (input.can_be_claimed_as_dependent !== false) reasons.push('dependent_status_not_clear');
  if (input.qualifying_child_of_another !== false) reasons.push('taxpayer_may_be_qualifying_child_of_another');
  if (input.prior_disallowance_resolved !== true) reasons.push('prior_disallowance_not_resolved');
  if (input.child_tiebreaker_clear !== true) reasons.push('qualifying_child_tiebreaker_not_clear');

  const noChildAgeTest = children > 0 || (
    (number(input.taxpayer_age, -1) >= 25 && number(input.taxpayer_age, 999) < 65) ||
    (filingStatus === 'married_filing_jointly' && number(input.spouse_age, -1) >= 25 && number(input.spouse_age, 999) < 65)
  );
  if (!noChildAgeTest) reasons.push('age_test_not_met_for_self_only_eic');
  if (children === 0 && input.main_home_us_more_than_half_year !== true) reasons.push('main_home_test_not_met_for_self_only_eic');

  const limit = incomeLimit(filingStatus, children);
  if (earnedIncome >= limit) reasons.push('earned_income_over_limit');
  if (agi >= limit) reasons.push('agi_over_limit');

  if (reasons.length) {
    return {
      version: VERSION,
      tax_year: TAX_YEAR,
      eligible: false,
      amount: 0,
      qualifying_children_with_valid_ssn: children,
      earned_income: earnedIncome,
      agi,
      investment_income: investmentIncome,
      income_limit: limit || null,
      reasons: [...new Set(reasons)],
      warnings
    };
  }

  const earnedIncomeCredit = lookupTable(earnedIncome, filingStatus, children);
  const threshold = secondLookupThreshold(filingStatus, children);
  let agiCredit = null;
  let amount = earnedIncomeCredit;
  if (agi !== earnedIncome && agi >= threshold) {
    agiCredit = lookupTable(agi, filingStatus, children);
    amount = Math.min(earnedIncomeCredit, agiCredit);
  }
  if (amount <= 0) reasons.push('table_amount_zero');
  if (children > 0) warnings.push('Schedule EIC is required when claiming the EIC with a qualifying child.');

  return {
    version: VERSION,
    tax_year: TAX_YEAR,
    eligible: amount > 0,
    amount: Math.max(0, amount),
    qualifying_children_with_valid_ssn: children,
    earned_income: earnedIncome,
    agi,
    investment_income: investmentIncome,
    investment_income_limit: TABLE.investment_income_limit,
    income_limit: limit,
    earned_income_table_credit: earnedIncomeCredit,
    agi_second_lookup_threshold: threshold,
    agi_table_credit: agiCredit,
    table_lookup_used: agiCredit === null ? 'earned_income_only' : 'smaller_of_earned_income_and_agi_lookups',
    reasons: [...new Set(reasons)],
    warnings
  };
}

module.exports = {
  VERSION,
  TAX_YEAR,
  TABLE,
  incomeLimit,
  lookupTable,
  secondLookupThreshold,
  calculate
};
