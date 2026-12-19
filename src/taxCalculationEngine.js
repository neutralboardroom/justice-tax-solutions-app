const VERSION = '0.1.84';
const TAX_YEAR = 2025;
const SOCIAL_SECURITY_WAGE_BASE = 176100;

function money(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) throw new Error('All calculation inputs must be valid numbers.');
  return Math.round((number + Number.EPSILON) * 100) / 100;
}
function nonnegative(value, label) {
  const number = money(value);
  if (number < 0) throw new Error(`${label} cannot be negative in this controlled workflow.`);
  return number;
}
function roundDollar(value) { return Math.round(Number(value || 0)); }

function calculateScheduleC(input = {}) {
  const grossReceipts = nonnegative(input.gross_receipts, 'Gross receipts');
  const returnsAllowances = nonnegative(input.returns_and_allowances, 'Returns and allowances');
  const costOfGoodsSold = nonnegative(input.cost_of_goods_sold, 'Cost of goods sold');
  const otherIncome = money(input.other_business_income || 0);
  const expenseEntries = input.expenses && typeof input.expenses === 'object' ? input.expenses : {};
  const expenses = Object.entries(expenseEntries).map(([key, value]) => ({ key, amount: nonnegative(value, `Expense ${key}`) }));
  const totalExpenses = money(expenses.reduce((sum, row) => sum + row.amount, 0));
  const grossIncome = money(grossReceipts - returnsAllowances - costOfGoodsSold + otherIncome);
  const tentativeNetProfit = money(grossIncome - totalExpenses);
  const homeOfficeDeduction = nonnegative(input.home_office_deduction || 0, 'Home office deduction');
  const netProfit = money(tentativeNetProfit - homeOfficeDeduction);
  const warnings = [];
  if (costOfGoodsSold && !input.inventory_method_confirmed) warnings.push('Cost of goods sold was supplied, but inventory and accounting-method details require professional verification.');
  if (homeOfficeDeduction) warnings.push('Home-office eligibility, limitation, and carryover rules are not calculated by this narrow lane.');
  if (input.vehicle_expense && !input.vehicle_records_confirmed) warnings.push('Vehicle mileage, business-use percentage, commuting, depreciation, and substantiation require review.');
  return { version: VERSION, tax_year: TAX_YEAR, gross_receipts: grossReceipts, returns_and_allowances: returnsAllowances, cost_of_goods_sold: costOfGoodsSold, other_business_income: otherIncome, gross_income: grossIncome, expenses, total_expenses_before_home_office: totalExpenses, home_office_deduction: homeOfficeDeduction, schedule_c_line_31_net_profit_or_loss: netProfit, schedule_se_review_required: netProfit >= 400, warnings, supported_scope: 'Arithmetic organizer only; eligibility, substantiation, depreciation, inventory, passive activity, at-risk, hobby, and business-use rules require separate validation.' };
}

function calculateScheduleSE(input = {}) {
  const scheduleCNetProfit = money(input.schedule_c_net_profit || 0);
  const otherSelfEmploymentNet = money(input.other_self_employment_net || 0);
  const socialSecurityWages = nonnegative(input.social_security_wages || 0, 'Social Security wages');
  const combinedNetProfit = money(scheduleCNetProfit + otherSelfEmploymentNet);
  const netEarnings = combinedNetProfit > 0 ? money(combinedNetProfit * 0.9235) : 0;
  const remainingWageBase = Math.max(0, money(SOCIAL_SECURITY_WAGE_BASE - socialSecurityWages));
  const socialSecurityTax = netEarnings >= 400 ? money(Math.min(netEarnings, remainingWageBase) * 0.124) : 0;
  const medicareTax = netEarnings >= 400 ? money(netEarnings * 0.029) : 0;
  const selfEmploymentTax = money(socialSecurityTax + medicareTax);
  const deductibleHalf = money(selfEmploymentTax / 2);
  const warnings = [];
  if (combinedNetProfit < 0) warnings.push('Loss, optional-method, community-income, church-employee, farm, and multi-business rules are outside this narrow calculation.');
  if (socialSecurityWages + netEarnings > 200000) warnings.push('Additional Medicare Tax may require Form 8959 and filing-status-specific analysis; it is not included here.');
  return { version: VERSION, tax_year: TAX_YEAR, combined_schedule_c_and_other_net_profit: combinedNetProfit, net_earnings_factor: 0.9235, net_earnings_from_self_employment: netEarnings, social_security_wages: socialSecurityWages, social_security_wage_base: SOCIAL_SECURITY_WAGE_BASE, remaining_social_security_wage_base: remainingWageBase, social_security_component: socialSecurityTax, medicare_component: medicareTax, self_employment_tax: selfEmploymentTax, deductible_one_half_of_self_employment_tax: deductibleHalf, schedule_1_adjustment: deductibleHalf, schedule_2_self_employment_tax: selfEmploymentTax, form_1040_income_flow_from_schedule_c: scheduleCNetProfit, filing_required_by_this_test: netEarnings >= 400, warnings, supported_scope: '2025 regular-method arithmetic for an ordinary sole proprietor. Special methods and cross-border, clergy, farm, partnership, and community-property rules are excluded.' };
}

function calculateScheduleB(input = {}) {
  const interest = Array.isArray(input.interest_items) ? input.interest_items : [];
  const dividends = Array.isArray(input.dividend_items) ? input.dividend_items : [];
  const normalize = (items, label) => items.map((row, index) => ({ payer: String(row.payer || `${label} ${index + 1}`).slice(0,120), amount: nonnegative(row.amount, label) }));
  const interestItems = normalize(interest, 'Interest');
  const dividendItems = normalize(dividends, 'Dividend');
  const totalInterest = money(interestItems.reduce((sum,row)=>sum+row.amount,0));
  const totalDividends = money(dividendItems.reduce((sum,row)=>sum+row.amount,0));
  const foreignAccount = Boolean(input.foreign_account || input.foreign_trust);
  return { version: VERSION, tax_year: TAX_YEAR, interest_items: interestItems, ordinary_dividend_items: dividendItems, taxable_interest_total: totalInterest, ordinary_dividends_total: totalDividends, schedule_b_likely_required: totalInterest > 1500 || totalDividends > 1500 || foreignAccount, foreign_account_or_trust_review_required: foreignAccount, warnings: foreignAccount ? ['Foreign account, FBAR, Form 8938, and foreign-trust questions require specialized review.'] : [], supported_scope: 'Aggregation and routing only; tax-exempt interest, nominee distributions, accrued interest, OID, foreign accounts, and qualified dividends require separate rules.' };
}

function calculate1040X(input = {}) {
  const lines = Array.isArray(input.lines) ? input.lines : [];
  const normalized = lines.map((row, index) => {
    const original = money(row.original_amount || 0);
    const change = money(row.net_change != null ? row.net_change : money(row.corrected_amount || 0) - original);
    const corrected = money(original + change);
    return { line_key: String(row.line_key || `line_${index + 1}`).slice(0,80), description: String(row.description || '').slice(0,180), column_a_original_or_adjusted: original, column_b_net_change: change, column_c_corrected: corrected };
  });
  return { version: VERSION, lines: normalized, explanation_required: true, attachments_require_review: true, arithmetic_consistent: normalized.every((row) => money(row.column_a_original_or_adjusted + row.column_b_net_change) === row.column_c_corrected), warnings: ['Form 1040-X must use the correct tax-year law and supporting revised schedules. This arithmetic does not decide whether an amendment is beneficial, timely, complete, or legally advisable.'], supported_scope: 'Column A/B/C arithmetic organizer only.' };
}

function build9465Organizer(input = {}) {
  const balance = nonnegative(input.balance_due, 'Balance due');
  const proposed = nonnegative(input.proposed_monthly_payment || 0, 'Proposed monthly payment');
  const months = Math.max(1, Math.min(72, Number(input.target_months || 72)));
  const arithmeticMinimum = balance ? Math.ceil(balance / months) : 0;
  return { version: VERSION, balance_due: balance, target_months: months, simple_balance_divided_by_months: arithmeticMinimum, proposed_monthly_payment: proposed, proposed_payment_covers_simple_division: proposed >= arithmeticMinimum, direct_debit_selected: Boolean(input.direct_debit), bank_data_collected_here: false, warnings: ['Interest, penalties, user fees, collection status, filing compliance, direct-debit requirements, and IRS acceptance are not determined by this organizer.', 'Do not enter bank routing or account numbers until the secure authorized payment step is available.'], supported_scope: 'Installment-request organizer and arithmetic check only; not an IRS eligibility or approval determination.' };
}

function calculate433F(input = {}) {
  const income = input.monthly_income && typeof input.monthly_income === 'object' ? input.monthly_income : {};
  const expenses = input.monthly_expenses && typeof input.monthly_expenses === 'object' ? input.monthly_expenses : {};
  const normalizeMap = (map, label) => Object.fromEntries(Object.entries(map).map(([key,value]) => [key, nonnegative(value, `${label} ${key}`)]));
  const incomeMap = normalizeMap(income, 'Income');
  const expenseMap = normalizeMap(expenses, 'Expense');
  const totalIncome = money(Object.values(incomeMap).reduce((a,b)=>a+b,0));
  const totalExpenses = money(Object.values(expenseMap).reduce((a,b)=>a+b,0));
  return { version: VERSION, monthly_income: incomeMap, monthly_expenses: expenseMap, total_monthly_income: totalIncome, total_monthly_expenses: totalExpenses, arithmetic_monthly_difference: money(totalIncome-totalExpenses), collection_standard_adjustments_applied: false, equity_and_asset_analysis_applied: false, warnings: ['IRS allowable-expense standards, asset equity, dissipation, household allocation, secured debt, necessary-expense rules, and collection alternatives require professional review.'], supported_scope: 'Arithmetic financial organizer only; not an ability-to-pay or collection determination.' };
}

module.exports = { VERSION, TAX_YEAR, SOCIAL_SECURITY_WAGE_BASE, money, calculateScheduleC, calculateScheduleSE, calculateScheduleB, calculate1040X, build9465Organizer, calculate433F };
