'use strict';
const VERSION = '0.1.94';
const LAST_REVIEWED_RELEASE = '0.1.99';

const DIMENSIONS = Object.freeze([
  'adaptive_interview', 'deterministic_rules', 'cross_form_calculations', 'official_form_mapping',
  'customer_verification', 'downloadable_output', 'professional_workflow', 'automated_tests',
  'human_semantic_review', 'human_visual_qa', 'professional_validation', 'owner_release',
  'public_self_service', 'filing_or_submission'
]);

const ITEMS = Object.freeze([
  { group: 'first_guided_journey', key: 'current_1040', label: 'Current-year federal Form 1040', status: 'integrated_first_lane', remaining: ['complete all supporting schedules and exception rules','professional validation','owner release','filing integration'] },
  { group: 'first_guided_journey', key: 'w2_income', label: 'W-2 income', status: 'integrated_common_lane', remaining: ['secure live document import','state and local box reconciliation','professional validation'] },
  { group: 'first_guided_journey', key: 'interest_income', label: 'Interest income', status: 'integrated_common_lane', remaining: ['full Schedule B exceptions','foreign account and nominee rules','state adjustments'] },
  { group: 'first_guided_journey', key: 'filing_status', label: 'Filing status', status: 'integrated_common_fact_tree', remaining: ['qualifying-person exceptions beyond common child paths','nonresident spouse and uncommon marital rules','professional validation'] },
  { group: 'first_guided_journey', key: 'standard_deduction', label: 'Standard deduction', status: 'integrated_common_and_dependent_lane', remaining: ['married-filing-separately spouse exception details','uncommon dependency exceptions','itemized comparison'] },
  { group: 'first_guided_journey', key: 'common_dependents', label: 'Common dependents', status: 'integrated_common_child_and_tiebreaker_lane', remaining: ['qualifying-relative income and support tests','custody and Form 8332 exceptions','professional validation'] },
  { group: 'first_guided_journey', key: 'child_credits', label: 'Common child credits', status: 'integrated_common_lane_with_controlled_schedule_eic_and_schedule_8812_samples', remaining: ['Credit Limit Worksheet B situations','nontaxable combat pay','Puerto Rico resident rules','self-employment and other earned-income sources','Additional Medicare and RRTA worksheet items','real-identifier Schedule EIC and Schedule 8812 workflows','human semantic and visual QA','professional validation','owner release'] },
  { group: 'first_guided_journey', key: 'education_childcare', label: 'Education and childcare branches', status: 'integrated_aotc_llc_and_common_childcare_lane', remaining: ['all Form 2441 deemed-income and benefit rules','education recapture and uncommon exceptions','full official-form mapping'] },
  { group: 'first_guided_journey', key: 'released_state', label: 'One released state module', status: 'not_complete', remaining: ['complete 2025 New York IT-201 and IT-2 calculations and mappings','visual QA','professional validation','owner release'] },
  { group: 'first_guided_journey', key: 'customer_verification', label: 'Customer verification', status: 'integrated_source_by_source_first_lane', remaining: ['imported-document field provenance','final signed customer approval'] },
  { group: 'first_guided_journey', key: 'downloadable_draft', label: 'Downloadable draft', status: 'integrated_review_draft', remaining: ['complete supporting official forms','professional validation','print-ready release'] },
  { group: 'first_guided_journey', key: 'optional_paid_review', label: 'Optional paid review', status: 'integrated_request_and_handoff', remaining: ['approved live price and scope','live Stripe test','staff capacity and professional assignment'] },
  { group: 'second_expansion', key: 'schedule_c_se', label: 'Schedule C and Schedule SE', status: 'organizer_and_narrow_arithmetic', remaining: ['complete interview','all calculations','cross-form output','professional validation'] },
  { group: 'second_expansion', key: 'retirement', label: 'Retirement income', status: 'identified_only', remaining: ['complete 1099-R and pension/IRA rules'] },
  { group: 'second_expansion', key: 'unemployment', label: 'Unemployment', status: 'identified_only', remaining: ['complete federal and state calculation and mapping'] },
  { group: 'second_expansion', key: 'investments', label: 'Investments', status: 'identified_only', remaining: ['Form 8949 and Schedule D transaction engine','basis and carryovers'] },
  { group: 'second_expansion', key: 'itemized', label: 'Itemized deductions', status: 'identified_only', remaining: ['complete Schedule A interview and calculations'] },
  { group: 'second_expansion', key: 'more_credits', label: 'More dependent and credit situations', status: 'common_2025_eic_and_schedule_8812_controlled_samples_integrated', remaining: ['real-user Schedule EIC and Schedule 8812 release','complete Forms 8862, 8332, 8880 and complex dependency rules'] },
  { group: 'second_expansion', key: 'carryovers', label: 'Prior-year return carryovers', status: 'not_complete', remaining: ['structured prior-year import and year-specific carryover engine'] },
  { group: 'second_expansion', key: 'more_states', label: 'More state modules', status: 'not_complete', remaining: ['build and release each jurisdiction separately'] },
  { group: 'third_expansion', key: 'rentals', label: 'Rentals', status: 'identified_only', remaining: ['complete Schedule E and passive activity workflow'] },
  { group: 'third_expansion', key: 'k1', label: 'K-1 income', status: 'identified_only', remaining: ['partnership, S corporation, trust and estate K-1 workflows'] },
  { group: 'third_expansion', key: 'multistate', label: 'Multi-state allocation', status: 'identified_only', remaining: ['residency, sourcing, reciprocity, credits and allocation engine'] },
  { group: 'third_expansion', key: 'complex_business', label: 'Complex business returns', status: 'organizer_only', remaining: ['complete entity return engines and professional workflows'] },
  { group: 'third_expansion', key: 'foreign', label: 'Foreign reporting', status: 'identified_high_risk', remaining: ['complete specialist-led foreign reporting workflows'] },
  { group: 'third_expansion', key: 'local_taxes', label: 'More local taxes', status: 'identified_only', remaining: ['jurisdiction-by-jurisdiction local modules'] },
  { group: 'third_expansion', key: 'full_amendment', label: 'Full amendment reconstruction', status: 'organizer_and_narrow_arithmetic', remaining: ['full original-versus-corrected return reconstruction and state amendments'] },
  { group: 'tax_problem_journey', key: 'notice_classification', label: 'IRS notice classification', status: 'partial', remaining: ['notice-family-specific adaptive trees and production document services'] },
  { group: 'tax_problem_journey', key: 'unfiled_returns', label: 'Unfiled returns', status: 'basic_routing', remaining: ['year-by-year transcript and preparation sequence'] },
  { group: 'tax_problem_journey', key: 'payment_plans', label: 'Payment plans', status: 'controlled_form_components', remaining: ['unified public adaptive interview and complete eligibility logic'] },
  { group: 'tax_problem_journey', key: 'form_433f', label: 'Form 433-F organization', status: 'controlled_organizer', remaining: ['adaptive interview, standards, reconciliation and professional decision support'] },
  { group: 'tax_problem_journey', key: 'penalty_abatement', label: 'Penalty-abatement screening', status: 'partial', remaining: ['complete penalty type, compliance, cause and evidence tree'] },
  { group: 'tax_problem_journey', key: 'appeals_deadlines', label: 'Appeals and collection deadlines', status: 'partial', remaining: ['notice-specific verified deadline and escalation paths'] },
  { group: 'tax_problem_journey', key: 'representation', label: 'Professional representation', status: 'operational_structure_partial', remaining: ['complete authority, scope, credentials, conflict and engagement journey'] }
]);

function summary() {
  const groups = {};
  for (const item of ITEMS) {
    groups[item.group] ||= [];
    groups[item.group].push({ ...item, complete: item.status === 'complete_release_ready' });
  }
  const complete = ITEMS.filter((item) => item.status === 'complete_release_ready').length;
  return {
    version: VERSION,
    last_reviewed_release: LAST_REVIEWED_RELEASE,
    tax_logic_changed_in_last_review: false,
    dimensions: DIMENSIONS,
    groups,
    totals: { items: ITEMS.length, fully_complete: complete, remaining: ITEMS.length - complete },
    all_agreed_expansions_complete: complete === ITEMS.length,
    completion_announcement_allowed: complete === ITEMS.length,
    policy: 'Do not announce that all agreed expansions are complete until every item is complete, tested, professionally validated where required, owner-released, and filing status is reported separately.'
  };
}

module.exports = { VERSION, LAST_REVIEWED_RELEASE, DIMENSIONS, ITEMS, summary };
