const REVIEW_LEVELS = [
  {
    key: 'ai_completion_only',
    label: 'Free Self-Service',
    publicLabel: 'free self-service',
    startingAtCents: 0,
    displayRange: '$0',
    reviewer: 'Guided platform workflow with customer verification and no routine human review',
    humanWork: 'No routine human review. The workflow remains free where its form, tax-year, calculation, security, and release gates are complete; exception flags can still require a free organizer or a clearly explained professional upgrade.',
    bestFor: 'Released low-risk federal, state, and local return lanes, forms, organizers, extensions, and known facts where the customer wants to complete supported self-service work without staff or tax-professional review.',
    releaseRule: 'May prepare a customer-verification result only after the official source, semantic mapping, calculations, testing, visual QA, professional validation, and owner release are recorded. Preparation is not filing or agency submission.',
    complianceNote: 'Free customer self-preparation is distinct from paid preparation. If the customer selects paid preparation or professional review, route to a valid PTIN preparer or other appropriate professional where required.'
  },
  {
    key: 'ptin_preparer_review',
    label: 'PTIN Preparer Review',
    publicLabel: 'PTIN preparer review',
    startingAtCents: 7900,
    displayRange: '$79–$499',
    reviewer: 'Valid PTIN preparer / trained tax preparer workflow',
    humanWork: 'Targeted preparer review of AI-completed fields, required documents, signature/preparer areas, and client verification checklist.',
    bestFor: 'Simple and moderate return-prep support, extensions, amended-return basics, and low-to-medium risk print packages.',
    releaseRule: 'Reviewer signoff is required before the platform presents a paid-preparer-reviewed return package or filing-support package.',
    complianceNote: 'Paid federal return preparation requires valid PTIN involvement where required; state requirements such as NYTPRIN should also be checked.'
  },
  {
    key: 'enrolled_agent_review',
    label: 'Enrolled Agent Review',
    publicLabel: 'EA review',
    startingAtCents: 12900,
    displayRange: '$129–$799+',
    reviewer: 'Enrolled Agent review / tax controversy and IRS collection-aware review',
    humanWork: 'EA reviews tax debt, IRS notice, collection, installment agreement, OIC, transcript/authorization, and representation-sensitive workflows.',
    bestFor: 'IRS tax debt, notices, payment plans, penalty relief screening, OIC screening, transcript authorization, audit/collection concerns, and multi-year IRS issues.',
    releaseRule: 'EA review is recommended or required when the workflow involves IRS controversy, collection options, representation-sensitive decisions, or high-risk agency response strategy.',
    complianceNote: 'EAs are federally authorized tax practitioners; do not imply they are IRS employees or guarantee agency outcomes.'
  },
  {
    key: 'cpa_review',
    label: 'CPA Review',
    publicLabel: 'CPA review',
    startingAtCents: 14900,
    displayRange: '$149–$899+',
    reviewer: 'CPA review / accounting and complex return review',
    humanWork: 'CPA reviews higher-complexity return items, accounting classification, Schedule C/business income, entity issues, multi-state issues, and higher-dollar tax consequences.',
    bestFor: 'Self-employed/gig-worker returns, business income, bookkeeping cleanup flags, rentals, K-1s, entity returns, state/local business tax, and high-dollar amendments.',
    releaseRule: 'CPA review is recommended for complex accounting, business, entity, or multi-jurisdiction tax issues before release.',
    complianceNote: 'CPA review is not legal advice unless the reviewer is separately licensed and engaged as an attorney.'
  },
  {
    key: 'tax_attorney_review',
    label: 'Tax Attorney Review',
    publicLabel: 'Tax attorney review',
    startingAtCents: 24900,
    displayRange: '$249–$1,299+ / quote',
    reviewer: 'Licensed tax attorney review where separately arranged',
    humanWork: 'Attorney reviews legal-advice-sensitive issues, privilege/representation questions, tax court/appeals, fraud/criminal exposure, levies/liens with legal risk, and disputed legal positions.',
    bestFor: 'Legal advice, tax controversy with legal exposure, appeals/tax court, fraud/criminal indicators, complex settlement strategy, and issues requiring attorney-client engagement.',
    releaseRule: 'Tax attorney review is required before the platform suggests legal strategy or representation-sensitive communications.',
    complianceNote: 'Justice Tax Solutions should not imply it is a law firm. Attorney services require a separately arranged attorney relationship.'
  }
];

const LEVEL_ORDER = REVIEW_LEVELS.map((level) => level.key);
const LEVEL_LABEL_BY_KEY = Object.fromEntries(REVIEW_LEVELS.map((level) => [level.key, level.label]));

const PRICING_TIERS = {
  free_starting_point: {
    key: 'free_starting_point',
    label: 'Free Tax Starting Point',
    publicPriceCents: 0,
    referralRewardCents: 0,
    rewardRank: 0,
    reviewLevel: 'starter_only',
    customerPromise: 'Initial tax concern summary, risk flags, missing-item checklist, and recommended next path.',
    includes: ['AI-guided starting interview', 'Plain-English issue summary', 'Missing item checklist', 'No sensitive live document handling until production gates are complete'],
    exclusions: ['No filing', 'No agency submission', 'No guaranteed tax outcome']
  },
  free_self_service_return: {
    key: 'free_self_service_return',
    label: 'Free Supported Federal + State/Local Self-Service',
    publicPriceCents: 0,
    referralRewardCents: 0,
    rewardRank: 0,
    reviewLevel: 'ai_completion_only',
    customerPromise: 'Prepare supported federal, state, and local returns and forms that are currently available for free nationwide without routine human review. A supported jurisdiction or form does not become a hidden software-upgrade charge.',
    includes: ['Up-front free eligibility and jurisdiction check', 'Guided interview', 'Supported deterministic calculations', 'Supported federal, state, and local form selection', 'Secure save and resume', 'Customer verification', 'Downloadable result when that self-service option is available'],
    exclusions: ['Only released tax years and situations', 'No human or tax-professional review', 'No representation', 'No e-file or agency submission until separately operational and disclosed']
  },
  notice_quick_summary: {
    key: 'notice_quick_summary',
    label: 'Free Tax Notice Quick Summary',
    publicPriceCents: 0,
    referralRewardCents: 0,
    rewardRank: 0,
    reviewLevel: 'ai_completion_only',
    customerPromise: 'Plain-English explanation of an IRS, state, city, county, or local tax notice, likely urgency, and next-step checklist.',
    includes: ['Notice type classification', 'Deadline/risk flags', 'Questions to answer before responding'],
    exclusions: ['No response sent to agency', 'No representation', 'No guarantee that penalties, interest, or tax will be reduced']
  },
  notice_action_plan: {
    key: 'notice_action_plan',
    label: 'Tax Notice Action Plan + Draft Response Prep',
    publicPriceCents: 9900,
    referralRewardCents: 2500,
    rewardRank: 20,
    reviewLevel: 'ai_completion_only',
    customerPromise: 'Notice workflow with draft response checklist and form/document plan when appropriate.',
    includes: ['Notice issue tree', 'Follow-up questions', 'Draft response plan', 'Document checklist', 'Exception review only when risk is high'],
    exclusions: ['No same-day representation', 'No agency submission without client/professional verification']
  },
  return_organizer: {
    key: 'return_organizer',
    label: 'Free Federal + State Return Organizer',
    publicPriceCents: 0,
    referralRewardCents: 0,
    rewardRank: 0,
    reviewLevel: 'ai_completion_only',
    customerPromise: 'Free federal, state, and local return-readiness organizer before any optional paid human or professional help.',
    includes: ['Income/document checklist', 'Filing status/dependent screening', 'Federal/state path recommendation'],
    exclusions: ['A filing-ready result is available only in a released self-service lane; unsupported matters remain a free organizer until completed or reviewed']
  },
  simple_return_ai_draft: {
    key: 'simple_return_ai_draft',
    label: 'Free Supported Return Self-Service',
    publicPriceCents: 0,
    referralRewardCents: 0,
    rewardRank: 0,
    reviewLevel: 'ai_completion_only',
    customerPromise: 'Free guided preparation for a supported simple federal return and any supported released state or local path.',
    includes: ['Up-front eligibility and jurisdiction disclosure', 'Dynamic interview', 'Missing-info follow-up', 'Supported calculations and field completion', 'Supported federal, state, and local treatment', 'Customer verification checklist'],
    exclusions: ['No human or tax-professional review', 'No e-file under our operation until an authorized filing path is configured and tested', 'Unsupported forms or facts remain a free organizer or require a clearly explained upgrade']
  },
  simple_return_ptin_review: {
    key: 'simple_return_ptin_review',
    label: 'Simple Return PTIN Preparer Review',
    publicPriceCents: 19900,
    referralRewardCents: 5000,
    rewardRank: 35,
    reviewLevel: 'ptin_preparer_review',
    customerPromise: 'PTIN preparer/accountant review for simple W-2/standard-deduction return workflows.',
    includes: ['AI-prepared draft where available', 'PTIN preparer or qualified staff review', 'Client approval gate', 'Print/signature or e-file partner path when configured'],
    exclusions: ['Government filing fees and taxes are separate']
  },
  gig_worker_cpa_review: {
    key: 'gig_worker_cpa_review',
    label: 'Self-Employed / Gig Worker CPA-Level Review',
    publicPriceCents: 49900,
    referralRewardCents: 5000,
    rewardRank: 55,
    reviewLevel: 'cpa_review',
    customerPromise: 'Schedule C, 1099, mileage, expense, state/local screening, and accounting-sensitive review for gig workers and freelancers.',
    includes: ['Income/expense interview', 'Mileage/vehicle follow-up', 'Schedule C readiness review', 'State/local business-tax screening', 'CPA-level exception review when facts are complex'],
    exclusions: ['Bookkeeping cleanup and entity returns may require quote']
  },
  tax_debt_ai_screen: {
    key: 'tax_debt_ai_screen',
    label: 'Free Tax Debt Screening + Options Map',
    publicPriceCents: 0,
    referralRewardCents: 0,
    rewardRank: 0,
    reviewLevel: 'ai_completion_only',
    customerPromise: 'Payment-plan, hardship, penalty-relief, and OIC possibility screening without overpromising results.',
    includes: ['Debt/agency issue tree', 'Cannot-pay interview', 'Likely missing records list', 'Professional escalation flags'],
    exclusions: ['No agency negotiation', 'No guaranteed payment plan, hardship, penalty relief, or OIC']
  },
  tax_debt_ea_review: {
    key: 'tax_debt_ea_review',
    label: 'Tax Debt / Notice EA Review',
    publicPriceCents: 39900,
    referralRewardCents: 5000,
    rewardRank: 50,
    reviewLevel: 'enrolled_agent_review',
    customerPromise: 'EA-level review for IRS, state, and local tax debt, payment-plan, hardship, OIC, notice, or agency response workflows.',
    includes: ['AI-generated issue summary', 'Form/action plan', 'Document checklist', 'EA-level tax-resolution review when needed'],
    exclusions: ['Government payments, taxes, penalties, interest, transcripts, and third-party professional fees are separate']
  },
  tax_attorney_review: {
    key: 'tax_attorney_review',
    label: 'Tax Attorney Review',
    publicPriceCents: 59900,
    referralRewardCents: 5000,
    rewardRank: 65,
    reviewLevel: 'tax_attorney_review',
    customerPromise: 'Attorney escalation for legal-advice-sensitive tax controversy, appeals, tax court, fraud/criminal exposure, or representation strategy.',
    includes: ['Attorney routing', 'Issue summary', 'Complexity/risk notes', 'Client approval before attorney-level release'],
    exclusions: ['Separate attorney engagement may be required for legal advice or representation']
  }
};

const SERVICE_LEVELS = REVIEW_LEVELS.map((level) => ({
  key: level.key,
  label: level.label,
  startingAtCents: level.startingAtCents,
  publicDisplay: level.displayRange,
  bestFor: level.bestFor,
  humanWork: level.humanWork,
  reviewer: level.reviewer,
  releaseRule: level.releaseRule
}));

const FORM_PRICING_MATRIX = [
  { form: '9465', agency: 'IRS', title: 'Installment Agreement Request', category: 'tax_debt', aiCompletionCents: 0, ptinReviewCents: 19900, enrolledAgentReviewCents: 29900, cpaReviewCents: 39900, taxAttorneyReviewCents: 59900, referralRewardCents: 2500, complexity: 'low_to_medium', defaultLevel: 'ai_completion_only', minimumLevel: 'ai_completion_only', outputGate: 'verified_pdf_map_required', notes: 'Good first paid AI-form product once field map and sample-fill QA are complete; EA review if tax debt facts become complex.' },
  { form: '433-F', agency: 'IRS', title: 'Collection Information Statement', category: 'tax_debt_financial', aiCompletionCents: 0, ptinReviewCents: 29900, enrolledAgentReviewCents: 39900, cpaReviewCents: 49900, taxAttorneyReviewCents: 79900, referralRewardCents: 5000, complexity: 'medium_to_high', defaultLevel: 'enrolled_agent_review', minimumLevel: 'ptin_preparer_review', outputGate: 'professional_exception_review_common', notes: 'Financial disclosure; escalate asset transfers, business income, equity, or hardship claims.' },
  { form: '2848', agency: 'IRS', title: 'Power of Attorney and Declaration of Representative', category: 'authorization', aiCompletionCents: 0, ptinReviewCents: 14900, enrolledAgentReviewCents: 24900, cpaReviewCents: 29900, taxAttorneyReviewCents: 49900, referralRewardCents: 2500, complexity: 'medium', defaultLevel: 'enrolled_agent_review', minimumLevel: 'ptin_preparer_review', outputGate: 'representative_credentials_required', notes: 'Only use when a valid representative relationship and scope are verified.' },
  { form: '8821', agency: 'IRS', title: 'Tax Information Authorization', category: 'authorization', aiCompletionCents: 0, ptinReviewCents: 12900, enrolledAgentReviewCents: 19900, cpaReviewCents: 24900, taxAttorneyReviewCents: 39900, referralRewardCents: 2500, complexity: 'low_to_medium', defaultLevel: 'ai_completion_only', minimumLevel: 'ai_completion_only', outputGate: 'scope_and_period_verification_required', notes: 'Useful for transcript/information access workflow; verify tax matters and years.' },
  { form: '1040-X', agency: 'IRS', title: 'Amended U.S. Individual Income Tax Return', category: 'amended_return', aiCompletionCents: 0, ptinReviewCents: 29900, enrolledAgentReviewCents: 39900, cpaReviewCents: 49900, taxAttorneyReviewCents: 79900, referralRewardCents: 5000, complexity: 'medium_to_high', defaultLevel: 'ptin_preparer_review', minimumLevel: 'ptin_preparer_review', outputGate: 'original_and_corrected_amounts_required', notes: 'Price depends heavily on reason for amendment and schedules affected.' },
  { form: '4868', agency: 'IRS', title: 'Application for Automatic Extension of Time To File', category: 'extension', aiCompletionCents: 0, ptinReviewCents: 7900, enrolledAgentReviewCents: 12900, cpaReviewCents: 14900, taxAttorneyReviewCents: 24900, referralRewardCents: 1000, complexity: 'low', defaultLevel: 'ai_completion_only', minimumLevel: 'ai_completion_only', outputGate: 'tax_estimate_warning_required', notes: 'Must explain extension to file is not extension to pay.' },
  { form: '656', agency: 'IRS', title: 'Offer in Compromise', category: 'tax_resolution', aiCompletionCents: 0, ptinReviewCents: 49900, enrolledAgentReviewCents: 79900, cpaReviewCents: 89900, taxAttorneyReviewCents: 129900, referralRewardCents: 5000, complexity: 'high', defaultLevel: 'enrolled_agent_review', minimumLevel: 'enrolled_agent_review', outputGate: 'qualified_professional_review_required', notes: 'Never promise acceptance or pennies-on-the-dollar result.' },
  { form: '1040', agency: 'IRS', title: 'U.S. Individual Income Tax Return', category: 'return_prep', aiCompletionCents: 0, ptinReviewCents: 19900, enrolledAgentReviewCents: 29900, cpaReviewCents: 34900, taxAttorneyReviewCents: 59900, referralRewardCents: 5000, complexity: 'simple_to_high', defaultLevel: 'ai_completion_only', minimumLevel: 'ai_completion_only', selfServiceReadiness: 'yellow', freeStartMode: 'self_service_when_released', outputGate: 'year_specific_release_and_customer_verification_required', notes: 'Supported federal self-service is free. Optional paid PTIN/EA/CPA/attorney help is based on the customer’s choice or the facts, not a hidden schedule trigger.' },
  { form: 'Schedule C', agency: 'IRS', title: 'Profit or Loss From Business', category: 'self_employed', aiCompletionCents: 0, ptinReviewCents: 29900, enrolledAgentReviewCents: 39900, cpaReviewCents: 49900, taxAttorneyReviewCents: 79900, referralRewardCents: 5000, complexity: 'medium_to_high', defaultLevel: 'cpa_review', minimumLevel: 'ptin_preparer_review', selfServiceReadiness: 'yellow', freeStartMode: 'organizer_only', outputGate: 'income_expense_documentation_required', notes: 'Critical gig-worker workflow; mileage, platform statements, and expense support needed.' },
  { form: 'IT-201', agency: 'NYS', title: 'Resident Income Tax Return', category: 'state_return', aiCompletionCents: 0, ptinReviewCents: 14900, enrolledAgentReviewCents: 24900, cpaReviewCents: 29900, taxAttorneyReviewCents: 49900, referralRewardCents: 2500, complexity: 'low_to_medium', defaultLevel: 'ai_completion_only', minimumLevel: 'ai_completion_only', selfServiceReadiness: 'yellow', freeStartMode: 'self_service_when_released', outputGate: 'federal_dependency_ny_calculations_visual_qa_and_release_required', notes: 'Supported full-year New York preparation is included at $0. Ordinary NYC resident income tax is part of IT-201 and is not a separate ordinary personal-return add-on.' },
  { form: 'IT-203', agency: 'NYS', title: 'Nonresident and Part-Year Resident Income Tax Return', category: 'state_return', aiCompletionCents: 0, ptinReviewCents: 24900, enrolledAgentReviewCents: 34900, cpaReviewCents: 39900, taxAttorneyReviewCents: 69900, referralRewardCents: 5000, complexity: 'medium_to_high', defaultLevel: 'cpa_review', minimumLevel: 'ptin_preparer_review', selfServiceReadiness: 'yellow', freeStartMode: 'organizer_only', outputGate: 'residency_allocation_review_required', notes: 'Higher review need due to residency/source-income allocation.' },
  { form: 'IT-201-X', agency: 'NYS', title: 'Amended Resident Income Tax Return', category: 'amended_state_return', aiCompletionCents: 0, ptinReviewCents: 24900, enrolledAgentReviewCents: 34900, cpaReviewCents: 39900, taxAttorneyReviewCents: 69900, referralRewardCents: 5000, complexity: 'medium', defaultLevel: 'ptin_preparer_review', minimumLevel: 'ptin_preparer_review', outputGate: 'federal_or_state_change_reason_required', notes: 'Coordinate with federal 1040-X when applicable.' },
  { form: 'NYC-202', agency: 'NYC', title: 'UBT Return for Individuals', category: 'nyc_business_tax', aiCompletionCents: 0, ptinReviewCents: 34900, enrolledAgentReviewCents: 44900, cpaReviewCents: 59900, taxAttorneyReviewCents: 89900, referralRewardCents: 5000, complexity: 'medium_to_high', defaultLevel: 'cpa_review', minimumLevel: 'ptin_preparer_review', outputGate: 'business_income_allocation_review_required', notes: 'Freelancer/self-employed NYC workflow; allocation and estimated tax issues common.' },
  { form: 'NYC-202S', agency: 'NYC', title: 'UBT Return for Individuals - Short Form', category: 'nyc_business_tax', aiCompletionCents: 0, ptinReviewCents: 24900, enrolledAgentReviewCents: 34900, cpaReviewCents: 44900, taxAttorneyReviewCents: 69900, referralRewardCents: 5000, complexity: 'medium', defaultLevel: 'cpa_review', minimumLevel: 'ptin_preparer_review', outputGate: 'eligibility_for_short_form_required', notes: 'Must screen whether short-form eligibility applies.' },
  { form: 'NYC-204', agency: 'NYC', title: 'UBT Return for Partnerships', category: 'nyc_business_tax', aiCompletionCents: 0, ptinReviewCents: 49900, enrolledAgentReviewCents: 69900, cpaReviewCents: 79900, taxAttorneyReviewCents: 119900, referralRewardCents: 5000, complexity: 'high', defaultLevel: 'cpa_review', minimumLevel: 'cpa_review', outputGate: 'professional_review_required', notes: 'Partnership/entity work should be quote-controlled.' }
];


const FREEMIUM_SERVICE_LADDER = Object.freeze([
  {
    key: 'free_self_service',
    brandName: 'Free Self-Service',
    startingAtCents: 0,
    priceLabel: '$0',
    promise: 'Prepare supported federal, state, and local returns and forms that are currently available without routine human review.',
    customerChooses: 'Use the guided interview, calculations, checklists, save/resume, and customer verification.',
    boundary: 'Only self-service options that have completed all required accuracy and professional checks can produce a filing-ready preparation result. Preparation is not filing or e-file.'
  },
  {
    key: 'return_confidence_check',
    brandName: 'Return Confidence Check',
    startingAtCents: 7900,
    priceLabel: '$79+',
    promise: 'A PTIN preparer checks a supported self-service return for missing information, obvious inconsistencies, and required corrections.',
    customerChooses: 'Best when the customer wants reassurance without full-service preparation.',
    boundary: 'Scope and final price depend on forms, tax year, documents, and whether paid preparation/signature work is requested.'
  },
  {
    key: 'review_and_finish',
    brandName: 'Review & Finish',
    startingAtCents: 19900,
    priceLabel: '$199+',
    promise: 'A qualified preparer reviews the organized file, resolves supported exceptions, and helps finish the return within the agreed scope.',
    customerChooses: 'Best for customers who start free but later want full-service help.',
    boundary: 'Complex business, multi-state, foreign, rental, K-1, legal, or representation work may require a higher review level or custom quote.'
  },
  {
    key: 'notice_action_plan',
    brandName: 'Tax Notice Action Plan',
    startingAtCents: 9900,
    priceLabel: '$99+',
    promise: 'A reviewed issue summary, deadline checklist, documents-to-gather plan, and draft response preparation path.',
    customerChooses: 'Best after the free notice classification when the customer wants concrete human-reviewed next steps.',
    boundary: 'Does not include agency representation, guaranteed relief, or automatic submission.'
  },
  {
    key: 'amendment_review',
    brandName: 'Amendment Review & Preparation',
    startingAtCents: 29900,
    priceLabel: '$299+',
    promise: 'Review the original return, corrected facts, affected schedules, explanation, and supporting records for a possible amended return.',
    customerChooses: 'Best after the free past-return and amendment-opportunity screening.',
    boundary: 'No refund, savings, acceptance, or amendment outcome is guaranteed.'
  },
  {
    key: 'tax_resolution_review',
    brandName: 'Tax Resolution Review',
    startingAtCents: 12900,
    priceLabel: '$129+',
    promise: 'EA-level or other qualified review for IRS notices, collection, payment plans, penalties, transcripts, and representation-sensitive choices.',
    customerChooses: 'Best when the customer has tax debt, collection activity, or an agency response question.',
    boundary: 'Representation and complex resolution work require a separately defined scope and may be quoted.'
  },
  {
    key: 'business_complex_review',
    brandName: 'Business & Complex Tax Review',
    startingAtCents: 14900,
    priceLabel: '$149+',
    promise: 'CPA-level or appropriate professional review for Schedule C, bookkeeping, rentals, K-1s, entities, and multi-jurisdiction issues.',
    customerChooses: 'Best when accounting classifications or business records require judgment.',
    boundary: 'Bookkeeping cleanup, entity returns, payroll, sales tax, and local business taxes may be separately scoped.'
  },
  {
    key: 'tax_legal_strategy',
    brandName: 'Tax Legal Strategy Review',
    startingAtCents: 24900,
    priceLabel: '$249+ / quote',
    promise: 'Separately arranged licensed tax-attorney review for legal advice, appeals, Tax Court, privilege, fraud/criminal exposure, or legal strategy.',
    customerChooses: 'Best only when the issue actually requires legal advice or attorney representation.',
    boundary: 'Justice Tax Solutions is not a law firm; attorney services require a separate attorney engagement.'
  }
]);

const RETURN_ADD_ONS = [
  { key: 'supported_state_return', label: 'Supported state self-service return', cents: 0, trigger: 'A released state lane applies', rule: 'No separate form-trigger charge.' },
  { key: 'supported_nyc_resident_tax', label: 'Supported NYC resident income-tax calculation through NY return', cents: 0, trigger: 'Full-year NYC resident in a released IT-201 lane', rule: 'Included with the supported New York return; not a separate ordinary NYC return fee.' },
  { key: 'schedule_c_self_service_organizer', label: 'Schedule C / gig-work organizer', cents: 0, trigger: '1099/gig/self-employment income', rule: 'Organizer is free; optional or required professional completion is disclosed separately.' },
  { key: 'itemized_deductions_supported', label: 'Supported itemized-deduction workflow', cents: 0, trigger: 'Itemized deductions apply in an available self-service option', rule: 'No surprise upgrade merely because a supported schedule applies.' },
  { key: 'prior_year_organizer', label: 'Prior-year organizer and year check', cents: 0, trigger: 'Unfiled/prior year', rule: 'Year-specific completion may require a released historical lane or paid professional help.' },
  { key: 'rush_review_addon', label: 'Rush / urgent human review', cents: 9900, trigger: 'Customer selects priority human review and staff capacity allows; no same-day guarantee' }
];

const PRICING_RULES = {
  noGuarantee: 'No refund amount, tax debt reduction, payment plan, penalty relief, offer-in-compromise, audit result, or agency outcome is guaranteed.',
  separateCosts: 'Taxes, penalties, interest, government payments, filing charges, transcript fees, refunds, chargebacks, and separate third-party professional/legal fees are not included.',
  freeSelfServiceFirst: 'Released self-service federal, state, and local workflows are $0 nationwide when the customer does not select human or professional help.',
  noBaitSwitch: 'No bait-and-switch pricing: show free eligibility, jurisdiction coverage, and limitations before substantive preparation. Do not impose a surprise state, city, county, local, or supported-form fee after the customer has started. Preserve work when an upgrade is declined.',
  aiFirstHumanMinimal: 'The guided platform should ask the full interview, request missing information, prepare field candidates, run validation checks, and escalate only exception/high-risk items.',
  clientVerification: 'Every client-facing draft requires client verification before signing, filing, or agency response.',
  professionalGate: 'Paid federal return preparation requires valid PTIN involvement where required; IRS controversy/collection workflows should route to EA/CPA/attorney when facts require it; legal advice requires licensed attorney involvement if separately arranged.',
  aiOnlyBoundary: 'Free Self-Service is not professional review, representation, legal advice, guaranteed filing, or a guaranteed tax result. Unsupported or unreleased situations remain a free organizer until a safe completion path is available.',
  customQuoteTriggers: ['multiple tax years', 'business/entity return', 'large tax debt', 'lien/levy/garnishment', 'audit/exam', 'appeals/tax court', 'foreign income/assets', 'cryptocurrency', 'complex rental or partnership/K-1 issues', 'missing records/bookkeeping cleanup', 'urgent deadline without enough facts', 'fraud/criminal exposure']
};

const REVIEW_ROUTING_RULES = [
  { trigger: 'customer selects paid federal return preparation or human preparer review', recommendedLevel: 'ptin_preparer_review', reason: 'Paid federal return preparation generally requires valid PTIN involvement where required; free self-preparation does not become paid merely because a supported schedule applies.' },
  { trigger: 'IRS tax debt, collection, payment plan, OIC, penalty relief, transcript representation', recommendedLevel: 'enrolled_agent_review', reason: 'IRS collection/controversy work should be routed to an EA-level or higher reviewer when it goes beyond draft screening.' },
  { trigger: 'business income, Schedule C complexity, bookkeeping cleanup, rental, K-1, entity, or state/local business tax', recommendedLevel: 'cpa_review', reason: 'Accounting-sensitive or business-tax facts need CPA-level review when complexity is more than simple.' },
  { trigger: 'appeals, tax court, fraud/criminal, legal advice, lien/levy legal strategy, attorney-client privilege', recommendedLevel: 'tax_attorney_review', reason: 'Legal-advice-sensitive matters require attorney review and possibly a separate attorney engagement.' }
];

function centsToLabel(cents = 0) {
  const value = Number(cents || 0);
  if (!value) return '$0';
  return `$${Math.round(value / 100)}`;
}

function normalizeLevel(level = '') {
  const clean = String(level || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (['ai','ai_only','ai_draft','ai_assisted_draft','ai_completion','ai_completion_only'].includes(clean)) return 'ai_completion_only';
  if (['human','human_review','ptin','ptin_review','preparer','preparer_review','ptin_preparer_review'].includes(clean)) return 'ptin_preparer_review';
  if (['ea','ea_review','enrolled_agent','enrolled_agent_review'].includes(clean)) return 'enrolled_agent_review';
  if (['cpa','cpa_review'].includes(clean)) return 'cpa_review';
  if (['attorney','lawyer','tax_attorney','tax_attorney_review','legal'].includes(clean)) return 'tax_attorney_review';
  if (LEVEL_ORDER.includes(clean)) return clean;
  return 'ai_completion_only';
}

function levelRank(level = '') {
  const idx = LEVEL_ORDER.indexOf(normalizeLevel(level));
  return idx === -1 ? 0 : idx;
}

function enforceMinimumLevel(requestedLevel, minimumLevel) {
  const requested = normalizeLevel(requestedLevel);
  const minimum = normalizeLevel(minimumLevel || 'ai_completion_only');
  return levelRank(requested) < levelRank(minimum) ? minimum : requested;
}

function priceForLevel(row, level) {
  const clean = normalizeLevel(level);
  if (clean === 'ptin_preparer_review') return row.ptinReviewCents;
  if (clean === 'enrolled_agent_review') return row.enrolledAgentReviewCents;
  if (clean === 'cpa_review') return row.cpaReviewCents;
  if (clean === 'tax_attorney_review') return row.taxAttorneyReviewCents;
  return row.aiCompletionCents;
}

function pricingTierForProduct(key = '') {
  return PRICING_TIERS[String(key || '').trim()] || null;
}

function formPricingFor(form = '') {
  const clean = String(form || '').trim().toUpperCase();
  return FORM_PRICING_MATRIX.find((row) => row.form.toUpperCase() === clean) || null;
}

function decorateFormPricing(row) {
  return {
    ...row,
    aiCompletionLabel: centsToLabel(row.aiCompletionCents),
    ptinReviewLabel: centsToLabel(row.ptinReviewCents),
    enrolledAgentReviewLabel: centsToLabel(row.enrolledAgentReviewCents),
    cpaReviewLabel: centsToLabel(row.cpaReviewCents),
    taxAttorneyReviewLabel: `${centsToLabel(row.taxAttorneyReviewCents)}+`,
    aiDraftLabel: centsToLabel(row.aiCompletionCents),
    reviewLabel: centsToLabel(row.ptinReviewCents),
    complexLabel: `${centsToLabel(row.taxAttorneyReviewCents)}+`,
    defaultLevelLabel: LEVEL_LABEL_BY_KEY[row.defaultLevel] || row.defaultLevel,
    minimumLevelLabel: LEVEL_LABEL_BY_KEY[row.minimumLevel] || row.minimumLevel,
    referralRewardLabel: centsToLabel(row.referralRewardCents)
  };
}

function buildReviewLevelPricing() {
  return {
    version: 'v0.1.88',
    model: 'Five service/review levels: free self-service, PTIN preparer review, enrolled agent review, CPA review, and tax attorney review. Use free self-service wherever that option is available and charge only when the customer selects human help or the facts require professional completion.',
    levels: REVIEW_LEVELS.map((level) => ({ ...level, startingAtLabel: centsToLabel(level.startingAtCents) })),
    routingRules: REVIEW_ROUTING_RULES,
    escalationPrinciple: 'Show the reason for any upgrade, credit prior eligible platform payments when appropriate, and request client approval before collecting a higher-tier fee.'
  };
}

function buildPublicPricingSchedule() {
  return {
    version: 'v0.1.88',
    philosophy: 'Supported federal, state, and local self-service preparation that is currently available is free nationwide. Customers pay for human work, professional responsibility, representation, priority service, or services that are not yet available for self-service—not for a surprise supported form or jurisdiction charge.',
    serviceLevels: SERVICE_LEVELS.map((level) => ({ ...level, startingAtLabel: centsToLabel(level.startingAtCents) })),
    reviewLevelPricing: buildReviewLevelPricing(),
    publicTiers: Object.values(PRICING_TIERS).map((tier) => ({ ...tier, priceLabel: centsToLabel(tier.publicPriceCents), referralRewardLabel: centsToLabel(tier.referralRewardCents) })),
    formPricingMatrix: FORM_PRICING_MATRIX.map(decorateFormPricing),
    returnAddOns: RETURN_ADD_ONS.map((addon) => ({ ...addon, priceLabel: centsToLabel(addon.cents) })),
    rules: PRICING_RULES,
    freemiumServiceLadder: FREEMIUM_SERVICE_LADDER
  };
}

function recommendReviewLevel({ formNumber = '', issueType = '', riskFlags = [], requestedLevel = 'ai_completion_only', complexity = 'standard', paidPreparation = false, humanReviewRequested = false } = {}) {
  const form = formPricingFor(formNumber);
  const requested = normalizeLevel(requestedLevel);
  let recommended = form ? (levelRank(requested) > levelRank(form.defaultLevel) ? requested : form.defaultLevel) : requested;
  const reasons = [];
  if (form) reasons.push(`Default for ${form.agency} ${form.form}: ${LEVEL_LABEL_BY_KEY[form.defaultLevel] || form.defaultLevel}.`);
  if (levelRank(requested) > levelRank(form ? form.defaultLevel : 'ai_completion_only')) reasons.push(`Client/staff requested ${LEVEL_LABEL_BY_KEY[requested] || requested}, so the estimate will not downgrade below that level.`);
  const text = `${issueType} ${complexity} ${(Array.isArray(riskFlags) ? riskFlags.join(' ') : String(riskFlags || ''))}`.toLowerCase();
  function set(level, reason) {
    if (levelRank(level) > levelRank(recommended)) {
      recommended = normalizeLevel(level);
      reasons.push(reason);
    }
  }
  if (paidPreparation || humanReviewRequested || /paid prepar|preparer review|human review|full.service preparation/.test(text)) set('ptin_preparer_review', 'The customer selected paid preparation or human preparer review, which triggers PTIN preparer review where required.');
  if (/amended/.test(text)) set('ptin_preparer_review', 'Final amended-return preparation requires preparer review unless a separately validated free self-service amendment option is available.');
  if (/tax debt|collection|installment|oic|offer in compromise|penalty|transcript|irs notice|levy|lien/.test(text)) set('enrolled_agent_review', 'IRS collection/controversy facts trigger EA-level review.');
  if (/schedule c|gig|self.employ|business|bookkeeping|rental|k-1|partnership|entity|nyc-202|nyc-204|ubt/.test(text)) set('cpa_review', 'Business/accounting-sensitive facts trigger CPA-level review.');
  if (/attorney|legal|tax court|appeal|fraud|criminal|privilege|summons/.test(text)) set('tax_attorney_review', 'Legal-advice-sensitive facts trigger tax attorney review.');
  if (complexity === 'high') set(form && form.category.includes('return') ? 'cpa_review' : 'enrolled_agent_review', 'High complexity triggers professional review above AI-only.');
  if (form) recommended = enforceMinimumLevel(recommended, form.minimumLevel);
  return {
    ok: true,
    requestedLevel: requested,
    recommendedLevel: recommended,
    recommendedLevelLabel: LEVEL_LABEL_BY_KEY[recommended],
    reasons: reasons.length ? reasons : ['No higher-risk facts were detected from the supplied inputs.'],
    requiresClientApprovalForUpgrade: levelRank(recommended) > levelRank(requestedLevel),
    professionalDisclaimer: PRICING_RULES.professionalGate
  };
}

function estimatePrice({ productType = '', formNumber = '', serviceLevel = 'ai_completion_only', reviewLevel = '', addOns = [], complexity = 'standard', issueType = '', riskFlags = [], paidPreparation = false, humanReviewRequested = false } = {}) {
  const tier = pricingTierForProduct(productType);
  const form = formPricingFor(formNumber);
  let baseCents = 0;
  let basis = 'free_starting_point';
  const requestedLevel = normalizeLevel(reviewLevel || serviceLevel);
  const routing = recommendReviewLevel({ formNumber, issueType, riskFlags, requestedLevel, complexity, paidPreparation, humanReviewRequested });
  const finalLevel = routing.recommendedLevel;
  if (tier) {
    baseCents = Number(tier.publicPriceCents || 0);
    basis = tier.key;
    if (baseCents === 0 && finalLevel !== 'ai_completion_only') {
      const reviewLevelRecord = REVIEW_LEVELS.find((level) => level.key === finalLevel);
      baseCents = form ? priceForLevel(form, finalLevel) : Number(reviewLevelRecord && reviewLevelRecord.startingAtCents || 0);
      basis = `${tier.key} + ${LEVEL_LABEL_BY_KEY[finalLevel] || finalLevel}`;
    }
  } else if (form) {
    baseCents = priceForLevel(form, finalLevel);
    basis = `${form.agency} ${form.form} ${LEVEL_LABEL_BY_KEY[finalLevel] || finalLevel}`;
  }
  const cleanAddOns = Array.isArray(addOns) ? addOns : String(addOns || '').split(',');
  const selectedAddOns = cleanAddOns.map((key) => RETURN_ADD_ONS.find((addon) => addon.key === String(key || '').trim())).filter(Boolean);
  const addOnCents = selectedAddOns.reduce((sum, addon) => sum + Number(addon.cents || 0), 0);
  const customQuote = PRICING_RULES.customQuoteTriggers.some((trigger) => String(complexity || '').toLowerCase().includes(trigger.split(' ')[0])) || String(complexity || '').toLowerCase() === 'high';
  return {
    ok: true,
    basis,
    requestedLevel,
    finalReviewLevel: finalLevel,
    finalReviewLevelLabel: LEVEL_LABEL_BY_KEY[finalLevel],
    routing,
    baseCents,
    addOnCents,
    estimatedTotalCents: baseCents + addOnCents,
    estimatedTotalLabel: centsToLabel(baseCents + addOnCents),
    selectedAddOns: selectedAddOns.map((addon) => ({ ...addon, priceLabel: centsToLabel(addon.cents) })),
    customQuoteRecommended: Boolean(customQuote || finalLevel === 'tax_attorney_review'),
    disclaimer: 'Estimate only. Final price can change if facts reveal missing years, business/entity issues, complex schedules, agency deadlines, representation needs, or professional/legal review.'
  };
}

function buildStaffPricingGuide() {
  return {
    objective: 'Use broad free self-service as the customer-acquisition foundation. Charge for human work, professional responsibility, representation, priority service, and unsupported/high-risk completion—not for surprise supported forms.',
    defaultOrder: ['Free eligibility check', 'Free organizer', 'Free self-service completion when that option is available', 'PTIN preparer review only when selected or required', 'EA review for IRS collection/controversy', 'CPA review for accounting/business complexity', 'Tax attorney review for legal-advice-sensitive matters'],
    reviewLevels: buildReviewLevelPricing(),
    customQuoteTriggers: PRICING_RULES.customQuoteTriggers,
    referralPolicy: 'Referral rewards apply only to eligible paid platform/professional-review fees and generally credit the highest eligible service for the referred customer, minus prior credited rewards. Higher professional tiers do not automatically increase the standard reward unless the referral policy is changed.',
    priceChangeControl: 'Do not surprise the client. If the case must move from a lower tier to a higher tier, show the reason, credit prior eligible payments when appropriate, and ask for approval before paid upgrade.',
    staffRules: [
      'Do not sell free self-service as professional review.',
      'Show federal, state, and local free scope before the customer begins and never erase work when an upgrade is declined.',
      'Do not add a separate ordinary NYC resident income-tax fee when the calculation belongs in a supported IT-201 lane.',
      'Do not add a hidden state, city, county, or local software fee when the form is part of a supported released self-service lane.',
      'Use the phrase “No bait-and-switch pricing” only as a promise about Justice Tax Solutions conduct, not as an unsupported accusation against a competitor.',
      'Do not let paid federal return-prep output bypass PTIN requirements where they apply.',
      'Do not let IRS collection or OIC strategy be marketed as guaranteed relief.',
      'Do not let legal-advice-sensitive issues bypass tax attorney routing.',
      'Keep government payments, taxes, penalties, interest, and separate professional/legal fees separate from platform fees.'
    ]
  };
}

module.exports = {
  REVIEW_LEVELS,
  FREEMIUM_SERVICE_LADDER,
  PRICING_TIERS,
  SERVICE_LEVELS,
  FORM_PRICING_MATRIX,
  RETURN_ADD_ONS,
  PRICING_RULES,
  REVIEW_ROUTING_RULES,
  centsToLabel,
  pricingTierForProduct,
  formPricingFor,
  buildPublicPricingSchedule,
  buildReviewLevelPricing,
  recommendReviewLevel,
  estimatePrice,
  buildStaffPricingGuide
};
