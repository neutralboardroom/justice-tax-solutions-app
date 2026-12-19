const crypto = require('crypto');

const VERSION = '0.1.88';
const SNAPSHOT_DATE = '2026-07-11';

const US_JURISDICTIONS = Object.freeze([
  ['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],['DE','Delaware'],['DC','District of Columbia'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming']
].map(([code, name]) => Object.freeze({ code, name })));

const PERMANENT_FREE_POLICY = Object.freeze({
  headline: 'Every U.S. customer can start free. Supported self-service stays free.',
  shortPromise: 'No bait-and-switch pricing. See what is free before you begin.',
  nationwideScope: 'The same free-first rules apply in every U.S. state, the District of Columbia, and U.S. cities and localities. Availability expands jurisdiction by jurisdiction only after each workflow passes its release gates.',
  preparationBoundary: 'Justice Tax Solutions currently promises preparation and organization, not government filing or e-file, unless a separately authorized and tested filing path is clearly shown.',
  rules: [
    'Show free eligibility, jurisdiction coverage, and material limitations before substantive preparation begins.',
    'Do not charge merely because another supported federal, state, city, county, or local form becomes necessary in a released self-service lane.',
    'Do not turn a released $0 self-service lane into a paid software tier because the customer has self-employment, investments, itemized deductions, dependents, or another supported form.',
    'Preserve customer work if an optional paid upgrade is declined.',
    'Allow every customer to continue with a free organizer and checklist when a filing-ready self-service lane is not released.',
    'Explain the exact factual, legal, calculation, security, or professional-responsibility reason when professional completion is required.',
    'Keep optional human or tax-professional review optional unless the matter cannot responsibly be completed unattended.',
    'Never use a late state or local fee as the hidden switch after a customer completes the federal interview.',
    'Never charge for ordinary account security, privacy controls, access to the customer’s own records, or declining an upgrade.',
    'Do not describe preparation as filing, e-file, submission, acceptance, or government approval until those functions are operational and verified.'
  ],
  freeNow: [
    'Nationwide free eligibility and supported-situation check',
    'Free federal, state, and local organizer',
    'Free Tax Problem Truth Check',
    'Free initial past-return and amendment-opportunity screening',
    'Free notice classification and document checklist',
    'Secure save and resume where production persistence and security gates are active'
  ],
  freeWhenReleased: [
    'Guided self-service interview',
    'Deterministic calculations',
    'Supported federal forms and schedules',
    'Supported state and local forms',
    'Customer review and correction screens',
    'Downloadable preparation result'
  ],
  paidAddOns: [
    'PTIN preparer review or full-service preparation',
    'Enrolled Agent review or representation',
    'CPA accounting, business-tax, or complex-return review',
    'Separately engaged tax-attorney advice or representation',
    'Notice-response and amendment preparation',
    'Priority phone, video, or in-person help',
    'Bookkeeping cleanup, payroll, sales-tax, and entity-return work',
    'Filing or e-file service when separately operational and clearly priced'
  ]
});

const COMPETITOR_SNAPSHOT = Object.freeze([
  {
    key: 'justice_tax_solutions',
    name: 'Justice Tax Solutions',
    kind: 'our_policy',
    freeFederal: 'Every customer can start free. Supported federal self-service preparation that is currently available stays $0.',
    freeStateLocal: 'Supported released state and local self-service preparation stays $0 nationwide. Unreleased jurisdictions still receive a free organizer.',
    formTriggers: 'No paid software upgrade merely because another supported form or schedule applies.',
    humanHelp: 'Optional paid PTIN preparer, EA, CPA, tax-attorney, full-service, notice, amendment, and representation help.',
    filingStatus: 'Preparation only until a separately authorized and tested filing/e-file path is operating.',
    qualification: 'Coverage is limited to individually released Green lanes; Yellow and Red lanes remain free to start and organize.',
    sourceUrl: '/free-tax-return-preparation.html',
    sourceLabel: 'Justice Tax Solutions permanent free-service policy'
  },
  {
    key: 'turbotax',
    name: 'TurboTax Free Edition',
    kind: 'competitor',
    freeFederal: '$0 federal for qualifying simple Form 1040 returns.',
    freeStateLocal: '$0 state for qualifying Free Edition returns.',
    formTriggers: 'TurboTax states that itemized deductions, unemployment, business or 1099-NEC income, investments, rentals, and many other forms require a paid product.',
    humanHelp: 'Expert assistance and full service are paid upgrades.',
    filingStatus: 'Federal and state filing are offered for qualifying Free Edition returns.',
    qualification: 'TurboTax states that roughly 37% of U.S. taxpayers qualify.',
    sourceUrl: 'https://turbotax.intuit.com/personal-taxes/online/free-edition.jsp',
    sourceLabel: 'TurboTax Free Edition official page'
  },
  {
    key: 'hr_block',
    name: 'H&R Block Free Online',
    kind: 'competitor',
    freeFederal: '$0 federal for qualifying simple tax situations.',
    freeStateLocal: '$0 per state for qualifying Free Online returns.',
    formTriggers: 'H&R Block states that certain tax forms and situations require an upgrade to a paid product.',
    humanHelp: 'Tax Pro Review and other professional services are paid options.',
    filingStatus: 'Federal and state filing are offered for qualifying Free Online returns.',
    qualification: 'H&R Block states that approximately 52% of filers qualify.',
    sourceUrl: 'https://www.hrblock.com/online-tax-filing/free-online-tax-filing/',
    sourceLabel: 'H&R Block Free Online official page'
  },
  {
    key: 'freetaxusa',
    name: 'FreeTaxUSA',
    kind: 'competitor',
    freeFederal: 'FreeTaxUSA states that every supported federal form is free, including complex federal situations.',
    freeStateLocal: 'State returns are listed at $15.99 each in the current published pricing snapshot.',
    formTriggers: 'Supported federal forms do not create a federal software charge.',
    humanHelp: 'Deluxe support, Pro Support, audit defense, and certain other services are optional paid products.',
    filingStatus: 'Federal e-file is listed at $0; state filing is a paid product.',
    qualification: 'Broad supported federal coverage; state and optional services are the primary paid model.',
    sourceUrl: 'https://www.freetaxusa.com/',
    sourceLabel: 'FreeTaxUSA official pricing page'
  },
  {
    key: 'taxact',
    name: 'TaxAct Free Federal',
    kind: 'competitor',
    freeFederal: 'Free federal filing is available only for qualifying taxpayers.',
    freeStateLocal: 'State treatment and price must be checked on TaxAct’s current checkout and product pages.',
    formTriggers: 'TaxAct states its Free Edition is limited to Form 1040 without attached forms or schedules.',
    humanHelp: 'Support and higher product tiers are separate offerings.',
    filingStatus: 'Federal filing is offered for qualifying Free Federal returns.',
    qualification: 'Only certain taxpayers qualify under the published Form 1040-only conditions.',
    sourceUrl: 'https://www.taxact.com/taxes-online/file-your-own-taxes/free-federal-tax-filing',
    sourceLabel: 'TaxAct Free Federal official page'
  }
]);

function bool(value) {
  return value === true || String(value || '').toLowerCase() === 'true' || String(value || '') === '1';
}

function stateName(code = '') {
  const normalized = String(code || '').toUpperCase();
  return US_JURISDICTIONS.find((item) => item.code === normalized)?.name || '';
}

function stateCoverage(env = process.env) {
  return US_JURISDICTIONS.map(({ code, name }) => {
    const released = bool(env[`FREE_STATE_${code}_RELEASED`]);
    const ownerApproved = bool(env[`OWNER_APPROVED_FREE_STATE_${code}`]);
    const green = released && ownerApproved && bool(env.OWNER_APPROVED_FREE_SELF_SERVICE);
    return {
      code,
      name,
      nationwide_policy_applies: true,
      free_start: true,
      free_organizer: true,
      released_self_service: green,
      readiness: green ? 'green' : 'yellow',
      customer_message: green
        ? `Supported ${name} self-service preparation is released at $0.`
        : `${name} customers can start and organize for $0. State filing obligations vary, and filing-ready state or local completion remains gated until the exact workflow is released.`,
      no_surprise_fee_policy: 'A supported released state or local form will not create a hidden software upgrade charge.'
    };
  });
}

function evaluateNationwideJurisdiction(input = {}, env = process.env) {
  const code = String(input.state || input.stateCode || '').toUpperCase();
  const state = stateCoverage(env).find((item) => item.code === code);
  const locality = String(input.city || input.locality || '').trim();
  const requestedHumanHelp = bool(input.requestedHumanHelp || input.humanReview || input.wants_human_help || input.professionalReview);
  const highRisk = bool(input.highRisk || input.professionalRequired || input.professional_required || input.high_risk);
  const stateResult = state || {
    code,
    name: stateName(code) || 'Selected jurisdiction',
    nationwide_policy_applies: true,
    free_start: true,
    free_organizer: true,
    released_self_service: false,
    readiness: 'yellow',
    customer_message: 'You can start and organize for $0. Jurisdiction-specific completion is not yet released.',
    no_surprise_fee_policy: 'A supported released state or local form will not create a hidden software upgrade charge.'
  };
  const status = highRisk ? 'professional_help_required' : (stateResult.released_self_service ? 'free_self_service_released' : 'free_organizer_only');
  return {
    ok: true,
    version: VERSION,
    state: stateResult,
    locality: locality || '',
    status,
    payment_required_to_start: false,
    paid_upgrade_selected_or_required: requestedHumanHelp || highRisk,
    preserve_work_if_upgrade_declined: true,
    nationwide_free_policy: PERMANENT_FREE_POLICY,
    state_local_treatment: locality
      ? `${stateResult.customer_message} The same no-surprise rule applies to supported ${locality} forms; specialty local taxes are disclosed before paid work.`
      : stateResult.customer_message,
    disclaimer: 'Preparation is not filing. State and local tax rules vary, and each jurisdiction-specific workflow must be released before it is represented as filing-ready.'
  };
}

function comparisonSnapshot() {
  return {
    ok: true,
    version: VERSION,
    snapshot_date: SNAPSHOT_DATE,
    title: 'Compare what “free” means before you begin',
    customerPromise: PERMANENT_FREE_POLICY.shortPromise,
    competitors: COMPETITOR_SNAPSHOT,
    safeguards: [
      'Comparisons use publicly stated product terms and prices, not assumptions about an individual customer’s checkout.',
      'Competitor offers, eligibility, and prices can change; the source date and official source are shown.',
      'Justice Tax Solutions does not claim that every federal, state, or local workflow is released today.',
      'Justice Tax Solutions’ permanent free policy is broader than the self-service options currently available: other situations remain free organizers until they have completed all required accuracy and professional checks.'
    ],
    legalNote: 'TurboTax, H&R Block, FreeTaxUSA, and TaxAct are trademarks of their respective owners. Justice Tax Solutions is independent and is not affiliated with or endorsed by them.'
  };
}

function buildNationwideFreemiumModel(env = process.env) {
  const coverage = stateCoverage(env);
  return {
    ok: true,
    version: VERSION,
    snapshot_date: SNAPSHOT_DATE,
    policy: PERMANENT_FREE_POLICY,
    jurisdictions: coverage,
    released_state_count: coverage.filter((item) => item.released_self_service).length,
    free_start_jurisdiction_count: coverage.filter((item) => item.free_start).length,
    comparison: comparisonSnapshot(),
    model_hash: crypto.createHash('sha256').update(JSON.stringify({ policy: PERMANENT_FREE_POLICY, coverage, competitors: COMPETITOR_SNAPSHOT })).digest('hex')
  };
}

module.exports = {
  VERSION,
  SNAPSHOT_DATE,
  US_JURISDICTIONS,
  PERMANENT_FREE_POLICY,
  COMPETITOR_SNAPSHOT,
  stateName,
  stateCoverage,
  evaluateNationwideJurisdiction,
  comparisonSnapshot,
  buildNationwideFreemiumModel
};
