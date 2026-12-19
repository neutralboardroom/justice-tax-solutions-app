const crypto = require('crypto');
const { PRICING_TIERS, buildPublicPricingSchedule } = require('./pricingCatalog');

const TERMS_VERSION = '2026-07-v2-free-self-service';

// Historical/public aliases are accepted, but every quote, engagement and payment
// is stored under one canonical pricing key so pricing and scope cannot drift.
const SERVICE_KEY_ALIASES = Object.freeze({
  tax_notice_action_plan: 'notice_action_plan',
  tax_notice_quick_summary: 'notice_quick_summary',
  free_return: 'free_self_service_return',
  free_tax_return: 'free_self_service_return',
  free_supported_return: 'free_self_service_return',
  free_return_organizer: 'return_organizer',
  simple_return_review: 'simple_return_ptin_review',
  personal_return_review: 'simple_return_ptin_review',
  gig_worker_review: 'gig_worker_cpa_review',
  tax_debt_notice_review: 'tax_debt_ea_review',
  cpa_ea_tax_attorney_review: 'tax_attorney_review'
});

function normalizeServiceKey(value = '') {
  const key = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return SERVICE_KEY_ALIASES[key] || key;
}

const SERVICE_TERMS = {
  free_starting_point: {
    title: 'Free Starting Point and Truth Check',
    scope: ['Initial intake', 'Plain-language preliminary summary', 'Document and information checklist', 'Possible next-step and review-level guidance'],
    exclusions: ['No tax return preparation', 'No government filing or submission', 'No representation', 'No guaranteed result'],
    payment_required: false
  },
  free_self_service_return: {
    title: 'Free Supported Federal and New York Self-Service Preparation',
    scope: ['Up-front eligibility and supported-situation check', 'Guided self-service preparation for an available federal or New York option', 'Supported calculations and form selection', 'Secure save and resume', 'Customer verification and correction', 'Downloadable preparation result when that self-service option is available'],
    exclusions: ['No routine human or tax-professional review', 'No representation or legal advice', 'No e-file or agency submission unless a separately authorized and tested filing path is expressly shown', 'Situations not yet available for self-service, prior-year matters, allocation-sensitive facts, or higher-risk issues may remain a free organizer or require a clearly explained professional service'],
    payment_required: false,
    acceptance_required: true
  },
  notice_quick_summary: {
    title: 'Tax Notice Quick Summary',
    scope: ['Secure notice intake', 'Preliminary notice classification', 'Deadline and attention flags', 'Plain-language next-step checklist'],
    exclusions: ['No response sent to an agency', 'No representation', 'No guarantee that tax, penalties, or interest will change'],
    payment_required: false,
    acceptance_required: false
  },
  notice_action_plan: {
    title: 'Tax Notice Action Plan and Draft Response Preparation',
    scope: ['Secure notice processing', 'Deadline and issue extraction', 'Documents-to-gather list', 'Draft response plan where supported', 'Human review when required by the quote'],
    exclusions: ['No guarantee that collection will stop', 'No agency submission or representation unless separately engaged', 'Customer must confirm dates against the original notice'],
    payment_required: true
  },
  return_organizer: {
    title: 'Free Federal, State, and Local Return Organizer',
    scope: ['Up-front free-scope disclosure', 'Guided collection of federal, state, and local return information', 'Document checklist', 'Missing-information review', 'Free organizer and lane-readiness result', 'Preservation of work if an upgrade is declined'],
    exclusions: ['A filing-ready result is available only in a released self-service lane', 'Professional review, representation, and filing are separate unless expressly included'],
    payment_required: false,
    acceptance_required: false
  },
  simple_return_ai_draft: {
    title: 'Free Supported Return Self-Service',
    scope: ['Up-front eligibility disclosure', 'Defined supported federal and New York simple-return lane', 'Guided interview', 'Missing-information checks', 'Supported calculations and field preparation', 'Ordinary NYC resident income-tax calculation through the supported New York resident return', 'Customer verification checklist'],
    exclusions: ['No routine human or PTIN preparer review', 'No e-file or government submission unless separately operational and included', 'Unsupported schedules, years, or facts remain a free organizer or are escalated with the reason shown'],
    payment_required: false,
    acceptance_required: true
  },
  simple_return_ptin_review: {
    title: 'Simple Return Preparation with PTIN Preparer Review',
    scope: ['Defined supported simple-return lane', 'Draft preparation', 'Customer verification', 'PTIN preparer review stated in the quote'],
    exclusions: ['Unsupported schedules or years', 'Representation', 'Government acceptance guarantee', 'E-file unless separately operational and included'],
    payment_required: true
  },
  gig_worker_cpa_review: {
    title: 'Self-Employed or Gig-Worker CPA-Level Review',
    scope: ['Schedule C organizer', 'Income and expense review', 'Defined calculations and draft workflow where supported', 'CPA-level review stated in the quote'],
    exclusions: ['Bookkeeping reconstruction outside the quote', 'Payroll or sales-tax filings unless included', 'Audit or legal representation unless separately engaged'],
    payment_required: true
  },
  tax_debt_ai_screen: {
    title: 'Free Tax Debt Preliminary Screen',
    scope: ['Tax-debt intake', 'Missing-information checklist', 'Preliminary option and form screening', 'Recommended review level'],
    exclusions: ['No representation', 'No guarantee of installment agreement, hardship status, penalty relief, or Offer in Compromise', 'No agency submission'],
    payment_required: false,
    acceptance_required: false
  },
  tax_debt_ea_review: {
    title: 'Tax Debt or Notice Enrolled Agent Review',
    scope: ['Defined notice or debt intake', 'Financial organizer where applicable', 'Assigned EA-level professional review', 'Options and next-action explanation'],
    exclusions: ['No guaranteed installment agreement, hardship status, penalty removal, or Offer in Compromise', 'Representation requires separate authorization and engagement'],
    payment_required: true
  },
  tax_attorney_review: {
    title: 'Tax Attorney Review',
    scope: ['Review by the specifically assigned and verified licensed attorney', 'Defined questions and documents in the engagement', 'Written or session summary as specified'],
    exclusions: ['No attorney-client relationship until a separate attorney engagement is accepted', 'No IRS representation unless authorization and scope expressly say so', 'No outcome guarantee'],
    payment_required: true
  }
};

const COMMON_TERMS = {
  customer_responsibilities: ['Provide complete and accurate information', 'Review drafts and summaries', 'Respond to missing-information requests', 'Confirm deadlines against original notices', 'Do not upload documents through ordinary email', 'Notify us of changes before filing or action'],
  government_fees: 'Taxes, penalties, interest, filing fees, agency payments, and third-party professional or legal fees are separate unless a written quote expressly says otherwise.',
  results: 'No refund, savings, acceptance, amendment, penalty relief, payment plan, settlement, audit, collection, filing, or government result is guaranteed.',
  filing_boundary: 'Preparation, review, payment, or release of a draft does not mean anything was filed or submitted. Filing requires a separate authorized and operational step.',
  cancellation_refund: 'Cancellation and refund rights follow the approved refund policy, work completed, professional time used, third-party charges, and applicable law. A payment dispute does not erase recordkeeping obligations.',
  privacy: 'Sensitive documents must use the secure platform. Optional AI analysis uses minimized redacted text only after consent and provider approval; original files are not sent to AI providers.',
  free_service_fairness: 'Free eligibility and supported federal, state, and local scope are shown before substantive preparation. Declining an optional upgrade does not erase work or block an eligible free download. Ordinary NYC resident income tax is not sold as a separate personal-return add-on when it belongs in a supported IT-201 lane.'
};

function pricingSnapshot() {
  const schedule = buildPublicPricingSchedule();
  return { version: TERMS_VERSION, tiers: schedule.publicTiers, form_pricing: schedule.formPricingMatrix, rules: schedule.rules };
}
function snapshotHash(snapshot = pricingSnapshot()) { return crypto.createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'); }
function ensureTemplates(store) {
  const rows = [];
  for (const [key, terms] of Object.entries(SERVICE_TERMS)) {
    let row = store.find('engagement_templates', (item) => item.template_key === key && item.version === TERMS_VERSION && !item.deleted_at);
    if (!row) row = store.insert('engagement_templates', { template_key: key, version: TERMS_VERSION, title: terms.title, scope: terms.scope, exclusions: terms.exclusions, payment_required: terms.payment_required, common_terms: COMMON_TERMS, status: 'draft_pending_owner_and_professional_review', checksum: crypto.createHash('sha256').update(JSON.stringify({ terms, common: COMMON_TERMS })).digest('hex') });
    rows.push(row);
  }
  return rows;
}
function approveCommercialTerms(store, { actor = {}, notes = '' } = {}) {
  if (!['owner', 'admin'].includes(String(actor.role || '').toLowerCase())) throw new Error('Owner or administrator approval is required.');
  const templates = ensureTemplates(store);
  const snapshot = pricingSnapshot();
  const approval = store.insert('policy_approvals', { policy_key: 'commercial_pricing_and_engagement_terms', version: TERMS_VERSION, status: 'owner_approved_pending_professional_and_legal_review', actor_id: actor.id || '', actor_role: actor.role || '', notes: String(notes || '').slice(0, 2000), pricing_snapshot_hash: snapshotHash(snapshot), pricing_snapshot: snapshot, template_ids: templates.map((row) => row.id) });
  for (const template of templates) store.update('engagement_templates', template.id, { status: approval.status, owner_approved_at: new Date().toISOString(), owner_approval_id: approval.id });
  return approval;
}
function currentCommercialApproval(store) { return store.list('policy_approvals', (row) => row.policy_key === 'commercial_pricing_and_engagement_terms' && !row.deleted_at).sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))[0] || null; }
function buildEngagement(store, { caseData = {}, user = {}, serviceKey = '', quote = null } = {}) {
  const canonicalKey = normalizeServiceKey(serviceKey || (quote && quote.product_type) || 'free_starting_point');
  const templates = ensureTemplates(store);
  const template = templates.find((row) => row.template_key === canonicalKey);
  const tier = PRICING_TIERS[canonicalKey] || null;
  if (!template || !tier) throw new Error('The selected service does not have a current engagement template and pricing tier.');
  const priceCents = quote ? Number(quote.amount_total_cents || 0) : Number(tier.publicPriceCents || 0);
  return { template_key: template.template_key, requested_service_key: String(serviceKey || ''), template_version: template.version, template_status: template.status, title: template.title, scope: template.scope, exclusions: template.exclusions, common_terms: template.common_terms, case_id: caseData.id || '', user_id: user.id || caseData.user_id || '', quote_id: quote ? quote.id : '', price_cents: priceCents, price_label: `$${(priceCents / 100).toFixed(0)}`, government_fees_separate: true, filing_status: 'not_submitted', acceptance_required: SERVICE_TERMS[canonicalKey].acceptance_required === true || (SERVICE_TERMS[canonicalKey].payment_required === true && canonicalKey !== 'free_starting_point') };
}
function acceptEngagement(store, { engagement, user = {}, acknowledgments = {} } = {}) {
  if (!engagement || !engagement.case_id) throw new Error('A case-linked engagement is required.');
  const canonicalKey = normalizeServiceKey(engagement.template_key);
  if (!PRICING_TIERS[canonicalKey] || !SERVICE_TERMS[canonicalKey]) throw new Error('The engagement service is not recognized.');
  const required = ['scope', 'privacy', 'no_guarantee', 'filing_boundary', 'refund_policy'];
  const missing = required.filter((key) => acknowledgments[key] !== true);
  if (missing.length) throw new Error(`Required acknowledgments are missing: ${missing.join(', ')}.`);
  return store.insert('engagement_acceptances', { case_id: engagement.case_id, user_id: user.id || engagement.user_id || '', template_key: canonicalKey, template_version: engagement.template_version, price_cents: engagement.price_cents, quote_id: engagement.quote_id || '', status: 'accepted', acknowledgments, accepted_at: new Date().toISOString(), acceptance_hash: crypto.createHash('sha256').update(JSON.stringify({ engagement: { ...engagement, template_key: canonicalKey }, acknowledgments, user: user.id || '' })).digest('hex') });
}
function checkoutAllowed(store, { caseId, serviceKey, userId = '' } = {}) {
  const canonicalKey = normalizeServiceKey(serviceKey);
  return {
    allowed: false,
    blockers: ['Public-user platform access is free. Taxpayer case checkout is disabled under the current pricing model.'],
    canonical_service_key: canonicalKey,
    pricing_tier: PRICING_TIERS[canonicalKey] || null,
    pricing_approval: currentCommercialApproval(store),
    engagement_acceptance: store && typeof store.find === 'function' ? store.find('engagement_acceptances', (row) => row.case_id === caseId && row.user_id === userId && !row.deleted_at) : null
  };
}

module.exports = { TERMS_VERSION, SERVICE_KEY_ALIASES, normalizeServiceKey, SERVICE_TERMS, COMMON_TERMS, pricingSnapshot, snapshotHash, ensureTemplates, approveCommercialTerms, currentCommercialApproval, buildEngagement, acceptEngagement, checkoutAllowed };
