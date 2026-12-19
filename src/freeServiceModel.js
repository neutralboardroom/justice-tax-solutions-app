const crypto = require('crypto');
const { PERMANENT_FREE_POLICY, stateCoverage, stateName } = require('./nationwideFreemium');

const VERSION = '0.1.88';
const CURRENT_TAX_YEAR = 2025;

const FREE_SERVICE_PROMISE = Object.freeze({
  headline: 'Prepare many supported federal, state, and local returns and forms for free across the United States.',
  shortPromise: 'No bait-and-switch pricing. See what is free before you begin.',
  boundary: 'Every U.S. customer can start and organize for free. Self-service preparation that is currently available stays $0 without routine human review. Justice Tax Solutions platform access remains free. Filing, representation, and separately retained third-party professional services remain outside the platform and must be independently agreed.',
  nationwideScope: PERMANENT_FREE_POLICY.nationwideScope,
  noBaitSwitchRules: PERMANENT_FREE_POLICY.rules,
  freeIncludes: [
    'Nationwide free eligibility and supported-situation check',
    'Guided federal, state, and local return organizer',
    'Missing-document and missing-information checklist',
    'Secure save and resume',
    'Supported calculations and form selection when the self-service option is available',
    'Customer verification and correction screens',
    'Downloadable self-service preparation result when that option is available',
    'Free Tax Problem Truth Check',
    'Free initial past-return and amendment-opportunity screening'
  ],
  optionalPaidUpgrades: [],
  separateThirdPartyProfessionalServices: PERMANENT_FREE_POLICY.paidAddOns
});

const READINESS_LEVELS = Object.freeze({
  green: {
    key: 'green',
    label: 'Free self-service released',
    customerMeaning: 'The workflow may be completed at no charge without routine human review, subject to customer verification and the stated scope.',
    releaseRequirements: ['official source captured', 'semantic mapping complete', 'deterministic calculations complete', 'automated tests pass', 'page-by-page visual QA complete', 'professional validation recorded', 'owner release recorded']
  },
  yellow: {
    key: 'yellow',
    label: 'Free organizer or preliminary draft',
    customerMeaning: 'The customer can start, organize information, and preserve work for free, but the platform must not present the result as ready to file.',
    releaseRequirements: ['clear limitations', 'no filing-ready claim', 'professional escalation reason shown', 'customer work preserved']
  },
  red: {
    key: 'red',
    label: 'Professional assistance required for completion',
    customerMeaning: 'The customer may start and organize information for free, but final preparation or release requires an appropriately qualified professional.',
    releaseRequirements: ['qualified professional assigned', 'scope accepted', 'professional signoff', 'owner/form release where required']
  }
});

const NEW_YORK_FORM_LIBRARY = Object.freeze([
  {
    form: 'IT-201', agency: 'NYS', taxYear: 2025, title: 'Resident Income Tax Return', jurisdiction: 'New York State / New York City / Yonkers / MCTMT',
    officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it201_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/2025/inc/it201i_2025.pdf',
    readiness: 'yellow', freeTreatment: 'Free organizer now; intended free self-service for a released full-year resident lane.',
    notes: 'Ordinary New York City resident personal income tax is calculated and reported through IT-201; it is not a separate ordinary NYC resident income-tax return.'
  },
  { form: 'IT-2', agency: 'NYS', taxYear: 2025, title: 'Summary of W-2 Statements', jurisdiction: 'New York State', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it2_fill_in.pdf', instructionsUrl: '', readiness: 'yellow', freeTreatment: 'Included without a separate fee when required by a supported New York self-service lane.', notes: 'Required with a paper New York return when W-2 information applies.' },
  { form: 'IT-201-ATT', agency: 'NYS', taxYear: 2025, title: 'Other Tax Credits and Taxes', jurisdiction: 'New York State / New York City / Yonkers / MCTMT', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it201att_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/2025/inc/it201i_2025.pdf', readiness: 'yellow', freeTreatment: 'No form-trigger upgrade in a released self-service lane.', notes: 'Attachment to IT-201.' },
  { form: 'IT-196', agency: 'NYS', taxYear: 2025, title: 'Itemized Deductions', jurisdiction: 'New York State', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it196_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it196i.pdf', readiness: 'yellow', freeTreatment: 'No automatic charge merely because itemized deductions apply; completion remains gated until calculations and QA are released.', notes: '' },
  { form: 'IT-225', agency: 'NYS', taxYear: 2025, title: 'New York State Modifications', jurisdiction: 'New York State', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it225_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it225i.pdf', readiness: 'yellow', freeTreatment: 'Free organizer; self-service only for specifically released modification codes.', notes: 'Modification codes can materially change New York adjusted gross income.' },
  { form: 'IT-360.1', agency: 'NYS', taxYear: 2025, title: 'Change of City Resident Status', jurisdiction: 'New York City / Yonkers', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it360_1_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it360_1i.pdf', readiness: 'yellow', freeTreatment: 'Free organizer; professional review recommended for city residency changes until allocation logic is released.', notes: 'Filed with IT-201 or IT-203 when NYC or Yonkers resident status changed during the year.' },
  { form: 'Y-203', agency: 'NYS', taxYear: 2025, title: 'Yonkers Nonresident Earnings Tax Return', jurisdiction: 'Yonkers', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/y203_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/y203i.pdf', readiness: 'yellow', freeTreatment: 'Free organizer; calculation and source-income review required before self-service release.', notes: '' },
  { form: 'IT-203', agency: 'NYS', taxYear: 2025, title: 'Nonresident and Part-Year Resident Income Tax Return', jurisdiction: 'New York State / New York City / Yonkers / MCTMT', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it203_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/2025/inc/it203i_2025.pdf', readiness: 'yellow', freeTreatment: 'Free organizer and allocation questionnaire; final self-service completion remains blocked until residency and source-allocation logic is validated.', notes: 'Part-year and nonresident allocations are materially more complex than a full-year resident lane.' },
  { form: 'IT-203-ATT', agency: 'NYS', taxYear: 2025, title: 'Other Tax Credits and Taxes', jurisdiction: 'New York State / New York City / Yonkers / MCTMT', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it203att_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/2025/inc/it203i_2025.pdf', readiness: 'yellow', freeTreatment: 'Included without a form-trigger charge when the supported IT-203 self-service option is available.', notes: '' },
  { form: 'IT-203-A', agency: 'NYS', taxYear: 2025, title: 'Business Allocation Schedule', jurisdiction: 'New York State', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it203a_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it203ai.pdf', readiness: 'red', freeTreatment: 'Free organizer; qualified tax/accounting review required for completion.', notes: 'Business allocation is accounting-sensitive.' },
  { form: 'IT-203-B', agency: 'NYS', taxYear: 2025, title: 'Nonresident and Part-Year Resident Income Allocation', jurisdiction: 'New York State', officialUrl: 'https://www.tax.ny.gov/pdf/current_forms/it/it203b_fill_in.pdf', instructionsUrl: 'https://www.tax.ny.gov/pdf/2025/inc/it203i_2025.pdf', readiness: 'red', freeTreatment: 'Free organizer; professional review required for completion until allocation rules are fully released.', notes: '' },
  { form: 'NYC-1127', agency: 'NYC', taxYear: 2025, title: 'Nonresident Employees of the City of New York', jurisdiction: 'New York City', officialUrl: 'https://www.nyc.gov/assets/finance/downloads/pdf/25pdf/business_tax_forms/nyc-1127_2025.pdf', instructionsUrl: 'https://www.nyc.gov/assets/finance/downloads/pdf/25pdf/business_tax_forms/nyc-1127_2025.pdf', readiness: 'yellow', freeTreatment: 'Free specialty organizer; completion requires a separately released workflow.', notes: 'This is a special waiver-liability form for many NYC employees who live outside the five boroughs, not the ordinary NYC resident income-tax return.' },
  { form: 'NYC-202', agency: 'NYC', taxYear: 2025, title: 'Unincorporated Business Tax Return for Individuals and Single-Member LLCs', jurisdiction: 'New York City', officialUrl: 'https://www.nyc.gov/site/finance/business/business-forms/business-forms.page', instructionsUrl: 'https://www.nyc.gov/site/finance/business/business-forms/business-forms.page', readiness: 'red', freeTreatment: 'Free organizer; CPA-level or other qualified professional completion required.', notes: 'Business/local tax, not an ordinary resident personal income-tax add-on.' },
  { form: 'NYC-202S', agency: 'NYC', taxYear: 2025, title: 'Unincorporated Business Tax Short Form', jurisdiction: 'New York City', officialUrl: 'https://www.nyc.gov/site/finance/business/business-forms/business-forms.page', instructionsUrl: 'https://www.nyc.gov/site/finance/business/business-forms/business-forms.page', readiness: 'red', freeTreatment: 'Free organizer; eligibility and completion require professional review until released.', notes: '' },
  { form: 'NYC-204', agency: 'NYC', taxYear: 2025, title: 'Unincorporated Business Tax Return for Partnerships', jurisdiction: 'New York City', officialUrl: 'https://www.nyc.gov/site/finance/business/business-forms/business-forms.page', instructionsUrl: 'https://www.nyc.gov/site/finance/business/business-forms/business-forms.page', readiness: 'red', freeTreatment: 'Free organizer; professional completion required.', notes: 'Partnership/entity return.' }
]);

const FEDERAL_FREE_LANES = Object.freeze([
  { key: 'federal_1040_simple_w2', forms: ['1040', '1040-SR', 'Schedule 1', 'Schedule 2', 'Schedule 3'], readiness: 'yellow', description: 'Simple W-2/standard-deduction lane with controlled calculations and official-PDF draft evidence. Owner/professional release remains required before live self-service completion.' },
  { key: 'federal_credits_dependents', forms: ['Schedule EIC', 'Schedule 8812', '2441', '8862', '8863', '8880'], readiness: 'yellow', description: 'Organizer and controlled calculation support; each credit remains subject to form-specific eligibility, QA, professional validation, and owner release.' },
  { key: 'federal_schedule_c_self_employment', forms: ['Schedule C', 'Schedule SE', 'Schedule 1', '1040'], readiness: 'yellow', description: 'Free organizer and narrow deterministic arithmetic; full cross-form completion is not yet released.' },
  { key: 'federal_amendment', forms: ['1040-X'], readiness: 'yellow', description: 'Free amendment-opportunity screening and organizer; final preparation/review is a separately released or paid service.' },
  { key: 'federal_tax_problem_forms', forms: ['9465', '433-F', '2848', '8821', '656', '843', '12153', '9423'], readiness: 'yellow', description: 'Free organizer and preliminary path; representation, collection strategy, and high-risk completion require qualified review.' }
]);

const SIMPLE_INCOME_TYPES = new Set(['w2', 'interest', 'dividends', 'unemployment', 'social_security', 'ssa_1099', '1099_int', '1099_div']);
const HIGH_RISK_TOKENS = ['foreign', 'crypto', 'cryptocurrency', 'rental', 'k-1', 'partnership', 's corporation', 'c corporation', 'entity', 'trust', 'estate', 'farm', 'multi-state', 'multiple states', 'tax court', 'fraud', 'criminal', 'appeal', 'audit', 'levy', 'lien', 'offer in compromise'];

function bool(value) {
  if (typeof value === 'boolean') return value;
  return ['1', 'true', 'yes', 'on'].includes(String(value || '').trim().toLowerCase());
}

function list(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean);
  return String(value || '').split(/[;,|]/).map((item) => item.trim().toLowerCase()).filter(Boolean);
}

function normalizeResidence(value = '') {
  const text = String(value || '').toLowerCase();
  if (/part/.test(text)) return 'part_year';
  if (/non/.test(text)) return 'nonresident';
  if (/full|resident/.test(text)) return 'full_year';
  return 'unknown';
}

function normalizeCity(value = '') {
  const text = String(value || '').toLowerCase();
  if (/new york city|nyc|bronx|brooklyn|manhattan|queens|staten island/.test(text)) return 'nyc';
  if (/yonkers/.test(text)) return 'yonkers';
  return text ? 'other' : 'unknown';
}

function liveReleaseState(env = process.env) {
  return {
    policy_enabled: bool(env.FREE_SELF_SERVICE_MODE),
    owner_approved: bool(env.OWNER_APPROVED_FREE_SELF_SERVICE),
    federal_simple_w2_released: bool(env.FREE_FEDERAL_SIMPLE_W2_RELEASED),
    new_york_full_year_released: bool(env.FREE_NY_FULL_YEAR_MODE) && bool(env.FREE_NY_FULL_YEAR_RELEASED),
    state_local_no_surprise_fee_policy: env.FREE_STATE_LOCAL_NO_SURPRISE_FEE_POLICY === undefined ? true : bool(env.FREE_STATE_LOCAL_NO_SURPRISE_FEE_POLICY),
    efile_operational: bool(env.EFILE_OPERATIONAL_AND_TESTED)
  };
}

function newYorkFormsForFacts({ residenceStatus, city, cityStatusChanged, nycEmployeeNonresident, yonkersNonresidentIncome, selfEmployed } = {}) {
  const forms = [];
  if (residenceStatus === 'full_year') forms.push('IT-201', 'IT-2');
  if (['part_year', 'nonresident'].includes(residenceStatus)) forms.push('IT-203', 'IT-2');
  if (cityStatusChanged) forms.push('IT-360.1');
  if (yonkersNonresidentIncome) forms.push('Y-203');
  if (nycEmployeeNonresident) forms.push('NYC-1127');
  if (selfEmployed && city === 'nyc') forms.push('NYC-202/NYC-202S screening');
  return [...new Set(forms)];
}

function evaluateFreeEligibility(input = {}, env = process.env) {
  const taxYear = Number(input.taxYear || input.tax_year || CURRENT_TAX_YEAR);
  const state = String(input.state || input.stateCode || input.jurisdiction || '').trim().toUpperCase();
  const residenceStatus = normalizeResidence(input.residenceStatus || input.residency || input.nyResidency);
  const city = normalizeCity(input.city || input.cityResidence || input.locality);
  const incomeTypes = list(input.incomeTypes || input.income_types || input.incomeType);
  const requestedHumanHelp = bool(input.requestedHumanHelp || input.humanReview || input.professionalReview);
  const cityStatusChanged = bool(input.cityStatusChanged || input.changedCityResidence);
  const nycEmployeeNonresident = bool(input.nycEmployeeNonresident || input.nyc1127);
  const yonkersNonresidentIncome = bool(input.yonkersNonresidentIncome);
  const amended = bool(input.amended || input.amendedReturn || input.priorReturnReview);
  const priorYear = bool(input.priorYear || input.prior_year) || taxYear !== CURRENT_TAX_YEAR;
  const selfEmployed = bool(input.selfEmployed || input.scheduleC) || incomeTypes.some((x) => /1099|gig|self.employ|schedule c/.test(x));
  const factsText = [input.issueType, input.description, input.riskFlags, incomeTypes.join(' ')].flat().join(' ').toLowerCase();
  const highRisk = HIGH_RISK_TOKENS.some((token) => factsText.includes(token));
  const simpleIncome = incomeTypes.length === 0 || incomeTypes.every((item) => SIMPLE_INCOME_TYPES.has(item));
  const release = liveReleaseState(env);
  const nationalCoverage = stateCoverage(env);
  const selectedStateCoverage = nationalCoverage.find((item) => item.code === state) || null;
  const reasons = [];
  const blockers = [];
  let readiness = 'yellow';
  let status = 'free_organizer_only';
  let route = 'federal_free_organizer';

  const nyForms = state === 'NY' ? newYorkFormsForFacts({ residenceStatus, city, cityStatusChanged, nycEmployeeNonresident, yonkersNonresidentIncome, selfEmployed }) : [];

  if (highRisk) {
    readiness = 'red';
    status = 'professional_help_required';
    route = 'free_start_then_professional_completion';
    reasons.push('The facts include a higher-risk or professional-judgment issue. Starting and organizing remain free, but final completion requires qualified review.');
  } else if (amended) {
    readiness = 'yellow';
    status = 'free_organizer_only';
    route = 'free_amendment_screening';
    reasons.push('The initial past-return and amendment-opportunity screening is free; final amended-return preparation is released separately because original and corrected amounts must be reconciled.');
  } else if (state === 'NY' && residenceStatus === 'full_year' && simpleIncome && !selfEmployed && !cityStatusChanged && !nycEmployeeNonresident && !priorYear) {
    readiness = 'yellow';
    status = 'free_self_service_candidate';
    route = city === 'nyc' ? 'federal_ny_it201_integrated_nyc' : 'federal_ny_it201';
    reasons.push(city === 'nyc'
      ? 'A full-year New York City resident ordinarily reports New York City resident income tax through Form IT-201, so the supported NYC resident-tax calculation is included rather than sold as a separate ordinary personal-return add-on.'
      : 'A simple full-year New York resident lane can combine the supported federal return with IT-201 without a separate state form-trigger charge.');
    if (release.policy_enabled && release.owner_approved && release.federal_simple_w2_released && release.new_york_full_year_released) {
      readiness = 'green';
      status = 'free_self_service_released';
    } else {
      blockers.push('Live self-service completion remains gated until the federal and New York full-year lanes pass professional validation and owner release.');
    }
  } else if (nycEmployeeNonresident) {
    readiness = 'yellow';
    status = 'free_organizer_only';
    route = 'nyc_1127_specialty';
    reasons.push('NYC-1127 is a special nonresident NYC employee waiver-liability form, not the ordinary NYC resident income-tax return.');
    if (state === 'NY' && ['part_year', 'nonresident'].includes(residenceStatus)) reasons.push('An IT-203 residency and New York-source income allocation organizer may also apply and remains free.');
  } else if (state === 'NY' && ['part_year', 'nonresident'].includes(residenceStatus)) {
    readiness = selfEmployed ? 'red' : 'yellow';
    status = selfEmployed ? 'professional_help_required' : 'free_organizer_only';
    route = 'new_york_it203_allocation';
    reasons.push('IT-203 residency and New York-source income allocation require a dedicated validated workflow; the organizer remains free and the reason for any required review is shown before paid work.');
  } else if (selfEmployed) {
    readiness = 'yellow';
    status = 'free_organizer_only';
    route = state === 'NY' && city === 'nyc' ? 'federal_schedule_c_ny_nyc_business_screening' : 'federal_schedule_c_organizer';
    reasons.push('Self-employment can be organized for free, but the full federal, state, and local calculation chain remains gated until released. A supported Schedule C or jurisdiction form will not create a hidden software charge; accounting cleanup, business taxes, and professional review remain clearly separate services.');
  } else if (simpleIncome && !priorYear) {
    readiness = 'yellow';
    status = 'free_self_service_candidate';
    route = 'federal_simple_self_service';
    reasons.push('The facts appear suitable for the simple federal self-service lane once its release gates are active.');
    if (release.policy_enabled && release.owner_approved && release.federal_simple_w2_released) {
      readiness = 'green';
      status = 'free_self_service_released';
    } else {
      blockers.push('Live federal self-service completion remains gated until professional validation and owner release are recorded.');
    }
  } else {
    reasons.push('The customer can organize the return and preserve work for free while the platform determines whether a released self-service lane applies.');
  }

  if (priorYear) {
    readiness = readiness === 'red' ? 'red' : 'yellow';
    if (status === 'free_self_service_released') status = 'free_organizer_only';
    reasons.push('Prior-year forms and law must match the exact year, so self-service completion is released year by year.');
  }
  if (requestedHumanHelp) reasons.push('The customer requested human or professional help; the self-service preparation remains free where eligible, while the selected review service may be paid.');

  const canAdvertiseAsFreeCompletion = status === 'free_self_service_released';
  const noPaymentRequired = !requestedHumanHelp && status !== 'professional_help_required';
  const paidUpgrade = requestedHumanHelp || status === 'professional_help_required';

  return {
    ok: true,
    version: VERSION,
    tax_year: taxYear,
    status,
    readiness,
    readiness_label: READINESS_LEVELS[readiness].label,
    route,
    free_completion_currently_released: canAdvertiseAsFreeCompletion,
    free_start_available: true,
    free_organizer_available: true,
    payment_required_to_start: false,
    payment_required_for_self_service_when_released: false,
    paid_upgrade_selected_or_required: paidUpgrade,
    requested_human_help: requestedHumanHelp,
    preserve_work_if_upgrade_declined: true,
    federal_treatment: status === 'free_self_service_released' ? 'Supported federal self-service preparation is $0.' : 'Federal organizer, eligibility check, and supported preliminary work are $0; completion remains subject to lane release.',
    state_local_treatment: state === 'NY'
      ? (city === 'nyc' ? 'Supported New York State preparation and ordinary NYC resident income-tax calculations are included together at $0 when that self-service option is available. No separate ordinary NYC resident-return add-on.' : 'Supported New York State preparation is included at $0 when that self-service option is available. Specialty local or business taxes are disclosed separately.')
      : (selectedStateCoverage
        ? (selectedStateCoverage.released_self_service
          ? `Supported ${selectedStateCoverage.name} self-service preparation is released at $0. Supported local forms remain $0 when individually released.`
          : `${selectedStateCoverage.name} customers can start and organize for $0. Filing-ready state and local completion remains gated until the exact workflow is released; no paid choice is hidden until the end.`)
        : (state ? `${stateName(state) || state} customers can start and organize for $0. Jurisdiction coverage is shown before any paid choice.` : 'Select a state to see its free organizer and released self-service status.')),
    nationwide_policy_applies: true,
    state_coverage: selectedStateCoverage,
    likely_forms: [...new Set(['1040', ...nyForms])],
    reasons,
    blockers,
    free_includes: FREE_SERVICE_PROMISE.freeIncludes,
    optional_paid_upgrades: FREE_SERVICE_PROMISE.optionalPaidUpgrades,
    no_bait_switch_rules: FREE_SERVICE_PROMISE.noBaitSwitchRules,
    release_state: release,
    disclaimer: release.efile_operational
      ? 'Filing is available only through the separately verified operational filing path shown in the customer workflow.'
      : 'Justice Tax Solutions currently distinguishes preparation from filing. A prepared result is not filed or accepted by any government agency.'
  };
}

function buildFreeServiceModel(env = process.env) {
  const release = liveReleaseState(env);
  return {
    ok: true,
    version: VERSION,
    current_tax_year: CURRENT_TAX_YEAR,
    promise: FREE_SERVICE_PROMISE,
    readiness_levels: READINESS_LEVELS,
    federal_lanes: FEDERAL_FREE_LANES,
    new_york_forms: NEW_YORK_FORM_LIBRARY,
    nationwide_jurisdictions: stateCoverage(env),
    nationwide_policy: PERMANENT_FREE_POLICY,
    live_release_state: release,
    active_free_services: [
      'Free eligibility and supported-situation check',
      'Free nationwide federal, state, and local organizer',
      'Free Tax Problem Truth Check',
      'Free initial past-return and amendment-opportunity screening',
      'Secure save and resume where the production persistence/security gates are active'
    ],
    live_completion_message: release.policy_enabled && release.owner_approved
      ? 'Only individually released green lanes may be described as free completion.'
      : 'The free-service policy and organizer are active, while filing-ready self-service completion remains gated form by form.',
    model_hash: crypto.createHash('sha256').update(JSON.stringify({ promise: FREE_SERVICE_PROMISE, federal: FEDERAL_FREE_LANES, ny: NEW_YORK_FORM_LIBRARY, nationwide: stateCoverage(env) })).digest('hex')
  };
}

function newYorkReadinessCatalog() {
  return {
    ok: true,
    version: VERSION,
    tax_year: CURRENT_TAX_YEAR,
    forms: NEW_YORK_FORM_LIBRARY.map((item) => ({ ...item, readinessDetails: READINESS_LEVELS[item.readiness] })),
    ordinary_nyc_resident_treatment: 'New York City resident personal income tax is ordinarily reported on Form IT-201 for a full-year resident required to file a New York return. It is included in the supported New York lane rather than charged as a separate ordinary NYC personal-return add-on.',
    special_local_forms: ['IT-360.1', 'Y-203', 'NYC-1127', 'NYC-202', 'NYC-202S', 'NYC-204']
  };
}

module.exports = {
  VERSION,
  CURRENT_TAX_YEAR,
  FREE_SERVICE_PROMISE,
  READINESS_LEVELS,
  NEW_YORK_FORM_LIBRARY,
  FEDERAL_FREE_LANES,
  liveReleaseState,
  evaluateFreeEligibility,
  buildFreeServiceModel,
  newYorkReadinessCatalog
};
