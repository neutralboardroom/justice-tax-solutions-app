'use strict';

const professionalDirectory = require('./professionalDirectory');

const SOURCE_REVIEW_WINDOW_DAYS = 365;
const DUE_SOON_DAYS = 45;
const CLAIM_EVIDENCE_TYPES = ['identity', 'authority'];
const CLAIM_EVIDENCE_STATUSES = ['pending', 'confirmed', 'could_not_confirm', 'rejected'];
const DRAFT_REVIEW_STATUSES = ['submitted', 'under_review', 'needs_more_information', 'approved_for_publication', 'declined'];

function clean(value = '', max = 1000) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function parseTime(value = '') {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? time : null;
}

function daysFromNow(value = '') {
  const time = parseTime(value);
  if (time === null) return null;
  return Math.ceil((time - Date.now()) / 86400000);
}

function newest(rows = [], fields = ['reviewed_at', 'updated_at', 'created_at', 'submitted_at']) {
  return [...rows].sort((a, b) => {
    const aTime = fields.map((field) => parseTime(a && a[field])).find((value) => value !== null) || 0;
    const bTime = fields.map((field) => parseTime(b && b[field])).find((value) => value !== null) || 0;
    return bTime - aTime;
  })[0] || null;
}

function recordsFor(store, table, predicate) {
  return store.list(table, (row) => row && !row.deleted_at && (!predicate || predicate(row)));
}

function latestForSlug(store, table, slug) {
  return newest(recordsFor(store, table, (row) => row.slug === slug));
}

function reviewDateState(record = {}, { fallbackDays = SOURCE_REVIEW_WINDOW_DAYS } = {}) {
  if (!record) return { state: 'not_recorded', days_until_due: null, due_at: '' };
  const dueAt = clean(record.expires_at || record.next_review_at || '', 40);
  let days = daysFromNow(dueAt);
  if (days === null && fallbackDays && record.reviewed_at) {
    const reviewed = parseTime(record.reviewed_at);
    if (reviewed !== null) days = Math.ceil(((reviewed + fallbackDays * 86400000) - Date.now()) / 86400000);
  }
  if (days === null) return { state: 'review_date_missing', days_until_due: null, due_at: dueAt };
  if (days < 0) return { state: 'overdue', days_until_due: days, due_at: dueAt };
  if (days <= DUE_SOON_DAYS) return { state: 'due_soon', days_until_due: days, due_at: dueAt };
  return { state: 'current', days_until_due: days, due_at: dueAt };
}

function sourceReviewState(review, seedDate = '') {
  if (!review) {
    const seed = seedDate ? { reviewed_at: seedDate } : null;
    const dateState = reviewDateState(seed);
    return {
      status: seed ? 'seed_source_snapshot' : 'not_recorded',
      publish_eligible: false,
      explicit_review_required: true,
      ...dateState
    };
  }
  const dateState = reviewDateState(review);
  const hasOfficialSource = /^https:\/\//i.test(String(review.source_url || ''));
  const publishEligible = review.status === 'current' && hasOfficialSource && !['overdue', 'review_date_missing'].includes(dateState.state);
  return {
    status: clean(review.status, 60),
    publish_eligible: publishEligible,
    explicit_review_required: false,
    source_url: hasOfficialSource ? review.source_url : '',
    reviewed_at: review.reviewed_at || '',
    next_review_at: review.next_review_at || '',
    ...dateState
  };
}

function credentialReviewState(review) {
  if (!review) return { status: 'not_recorded', acceptable_for_claim: false, public_confirmation: false, state: 'not_recorded', days_until_due: null };
  const dateState = reviewDateState(review, { fallbackDays: 0 });
  const hasOfficialSource = /^https:\/\//i.test(String(review.source_url || ''));
  const dateAcceptable = !['overdue', 'review_date_missing'].includes(dateState.state);
  const confirmed = review.status === 'confirmed' && hasOfficialSource && dateAcceptable;
  const notApplicable = review.status === 'not_applicable' && dateAcceptable;
  return {
    status: clean(review.status, 60),
    acceptable_for_claim: confirmed || notApplicable,
    public_confirmation: confirmed,
    credential_type: clean(review.credential_type, 120),
    jurisdiction: clean(review.jurisdiction, 120),
    source_url: hasOfficialSource ? review.source_url : '',
    reviewed_at: review.reviewed_at || '',
    expires_at: review.expires_at || '',
    next_review_at: review.next_review_at || '',
    ...dateState
  };
}

function evidenceState(record) {
  if (!record) return { status: 'not_recorded', confirmed: false, state: 'not_recorded', days_until_due: null };
  const dateState = reviewDateState(record, { fallbackDays: 0 });
  return {
    status: clean(record.status, 60),
    confirmed: record.status === 'confirmed' && !['overdue', 'review_date_missing'].includes(dateState.state),
    source_url: /^https:\/\//i.test(String(record.source_url || '')) ? record.source_url : '',
    reviewed_at: record.reviewed_at || '',
    next_review_at: record.next_review_at || '',
    ...dateState
  };
}

function claimEvidenceSummary(store, claim) {
  const rows = claim ? recordsFor(store, 'professional_profile_claim_evidence', (row) => row.claim_id === claim.id) : [];
  const byType = {};
  for (const type of CLAIM_EVIDENCE_TYPES) byType[type] = evidenceState(newest(rows.filter((row) => row.evidence_type === type)));
  return {
    identity: byType.identity,
    authority: byType.authority,
    confirmed: Boolean(byType.identity.confirmed && byType.authority.confirmed),
    records: rows
  };
}

function claimReviewChecks(store, claim) {
  if (!claim) return {
    identity_check_complete: false,
    authority_check_complete: false,
    credential_check_complete: false,
    public_source_check_complete: false,
    all_complete: false
  };
  const profile = professionalDirectory.getProfile(store, claim.slug);
  const evidence = claimEvidenceSummary(store, claim);
  const source = sourceReviewState(latestForSlug(store, 'professional_profile_source_reviews', claim.slug), profile && profile.source_review_date);
  const credential = credentialReviewState(latestForSlug(store, 'professional_profile_credential_reviews', claim.slug));
  const checks = {
    identity_check_complete: evidence.identity.confirmed,
    authority_check_complete: evidence.authority.confirmed,
    credential_check_complete: credential.acceptable_for_claim,
    public_source_check_complete: source.publish_eligible
  };
  return { ...checks, all_complete: Object.values(checks).every(Boolean), evidence, source, credential };
}

function publicationReadiness(store, profile, claim, draft, publication) {
  const checks = claimReviewChecks(store, claim);
  const blockers = [];
  if (!claim || claim.status !== 'approved') blockers.push('approved_claim_required');
  if (!checks.identity_check_complete) blockers.push('confirmed_identity_evidence_required');
  if (!checks.authority_check_complete) blockers.push('confirmed_authority_evidence_required');
  if (!checks.public_source_check_complete) blockers.push('current_explicit_public_source_review_required');
  if (!checks.credential_check_complete) blockers.push('current_credential_review_or_documented_not_applicable_required');
  if (!draft || draft.status !== 'approved_for_publication') blockers.push('approved_profile_draft_required');
  return {
    slug: profile.slug,
    published: Boolean(publication && publication.status === 'published'),
    publication_id: publication ? publication.id : '',
    ready_for_owner_publication: blockers.length === 0 && !(publication && publication.status === 'published'),
    owner_approval_required: true,
    blockers,
    checks
  };
}

function buildOperationsBoard(store, { limit = 250 } = {}) {
  const directory = professionalDirectory.listProfiles(store, {});
  const claims = recordsFor(store, 'professional_profile_claims');
  const drafts = recordsFor(store, 'professional_profile_drafts');
  const corrections = recordsFor(store, 'professional_profile_corrections');
  const sourceReviews = recordsFor(store, 'professional_profile_source_reviews');
  const credentialReviews = recordsFor(store, 'professional_profile_credential_reviews');
  const publications = recordsFor(store, 'professional_profile_publications');
  const evidence = recordsFor(store, 'professional_profile_claim_evidence');

  const packets = directory.profiles.map((profile) => {
    const claim = newest(claims.filter((row) => row.slug === profile.slug));
    const draft = newest(drafts.filter((row) => row.slug === profile.slug));
    const correctionRows = corrections.filter((row) => row.slug === profile.slug);
    const sourceReview = newest(sourceReviews.filter((row) => row.slug === profile.slug));
    const credentialReview = newest(credentialReviews.filter((row) => row.slug === profile.slug));
    const publication = newest(publications.filter((row) => row.slug === profile.slug && row.status === 'published'), ['published_at', 'updated_at', 'created_at']);
    const readiness = publicationReadiness(store, profile, claim, draft, publication);
    return {
      slug: profile.slug,
      name: profile.name,
      profile_type: profile.profile_type,
      professional_category: profile.professional_category,
      professional_category_label: profile.professional_category_label,
      public_source_url: profile.source_url || '',
      seed_source_review_date: profile.source_review_date || '',
      claim,
      draft,
      corrections: correctionRows,
      unresolved_correction_count: correctionRows.filter((row) => !['resolved', 'declined'].includes(row.status)).length,
      source_review: sourceReview,
      source_state: sourceReviewState(sourceReview, profile.source_review_date),
      credential_review: credentialReview,
      credential_state: credentialReviewState(credentialReview),
      evidence: claim ? claimEvidenceSummary(store, claim) : { identity: evidenceState(null), authority: evidenceState(null), confirmed: false, records: [] },
      publication,
      publication_readiness: readiness,
      has_activity: Boolean(claim || draft || correctionRows.length || sourceReview || credentialReview || publication)
    };
  }).sort((a, b) => Number(b.has_activity) - Number(a.has_activity) || a.name.localeCompare(b.name));

  const unresolvedCorrections = corrections.filter((row) => !['resolved', 'declined'].includes(row.status));
  const activeClaims = claims.filter((row) => ['pending', 'needs_more_information', 'approved'].includes(row.status));
  const publicationReady = packets.filter((packet) => packet.publication_readiness.ready_for_owner_publication);
  const sourceReviewQueue = packets.filter((packet) => ['overdue', 'due_soon'].includes(packet.source_state.state) || ['update_needed', 'unavailable', 'removed'].includes(packet.source_state.status));
  const credentialReviewQueue = packets.filter((packet) => packet.claim && (!packet.credential_state.acceptable_for_claim || ['overdue', 'due_soon'].includes(packet.credential_state.state)));

  return {
    version: '0.1.102',
    generated_at: new Date().toISOString(),
    policy: {
      publication_is_manual: true,
      owner_approval_required: true,
      automatic_profile_publication: false,
      automatic_inquiry_routing: false,
      sensitive_claim_documents_allowed: false,
      evidence_rule: 'Record only minimum-necessary review facts and public source references. Do not store identity-document numbers or taxpayer information in profile operations.'
    },
    summary: {
      profile_count: packets.length,
      profiles_with_activity: packets.filter((packet) => packet.has_activity).length,
      unresolved_corrections: unresolvedCorrections.length,
      removal_requests_open: unresolvedCorrections.filter((row) => row.request_type === 'removal').length,
      active_claims: activeClaims.length,
      claims_needing_information: activeClaims.filter((row) => row.status === 'needs_more_information').length,
      source_reviews_due: sourceReviewQueue.length,
      credential_reviews_due: credentialReviewQueue.length,
      ready_for_owner_publication: publicationReady.length,
      published_profiles: packets.filter((packet) => packet.publication).length
    },
    queues: {
      corrections: newest(unresolvedCorrections, ['submitted_at', 'updated_at', 'created_at']) ? [...unresolvedCorrections].sort((a, b) => (parseTime(b.submitted_at || b.created_at) || 0) - (parseTime(a.submitted_at || a.created_at) || 0)).slice(0, limit) : [],
      claims: [...activeClaims].sort((a, b) => (parseTime(b.created_at) || 0) - (parseTime(a.created_at) || 0)).slice(0, limit),
      source_reviews: sourceReviewQueue.slice(0, limit).map((packet) => ({ slug: packet.slug, name: packet.name, state: packet.source_state })),
      credential_reviews: credentialReviewQueue.slice(0, limit).map((packet) => ({ slug: packet.slug, name: packet.name, state: packet.credential_state })),
      publication_ready: publicationReady.slice(0, limit).map((packet) => ({ slug: packet.slug, name: packet.name, readiness: packet.publication_readiness }))
    },
    packets: packets.slice(0, limit),
    claims: claims.slice(0, limit),
    drafts: drafts.slice(0, limit),
    corrections: corrections.slice(0, limit),
    source_reviews: sourceReviews.slice(0, limit),
    credential_reviews: credentialReviews.slice(0, limit),
    claim_evidence: evidence.slice(0, limit),
    publications: publications.slice(0, limit),
    records: {
      claims: claims.slice(0, limit),
      drafts: drafts.slice(0, limit),
      corrections: corrections.slice(0, limit),
      source_reviews: sourceReviews.slice(0, limit),
      credential_reviews: credentialReviews.slice(0, limit),
      claim_evidence: evidence.slice(0, limit),
      publications: publications.slice(0, limit)
    }
  };
}

module.exports = {
  SOURCE_REVIEW_WINDOW_DAYS,
  DUE_SOON_DAYS,
  CLAIM_EVIDENCE_TYPES,
  CLAIM_EVIDENCE_STATUSES,
  DRAFT_REVIEW_STATUSES,
  clean,
  reviewDateState,
  sourceReviewState,
  credentialReviewState,
  claimEvidenceSummary,
  claimReviewChecks,
  publicationReadiness,
  buildOperationsBoard
};
