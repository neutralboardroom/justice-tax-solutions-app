'use strict';

const VERSION = '0.1.148';

const IRS_SOURCES = Object.freeze({
  credentials: 'https://www.irs.gov/tax-professionals/understanding-tax-return-preparer-credentials-and-qualifications',
  afsp: 'https://www.irs.gov/tax-professionals/annual-filing-season-program',
  ptin: 'https://www.irs.gov/tax-professionals/ptin-requirements-for-tax-return-preparers',
  representation: 'https://www.irs.gov/businesses/small-businesses-self-employed/power-of-attorney-and-other-authorizations',
  erpa: 'https://www.irs.gov/tax-professionals/enrolled-retirement-plan-agent-frequently-asked-questions',
  acceptanceAgent: 'https://www.irs.gov/individuals/international-taxpayers/how-to-become-an-acceptance-agent-for-irs-itin-numbers'
});

const PROFESSIONAL_CATEGORIES = Object.freeze([
  {
    key: 'tax-attorney', label: 'Tax attorney', profile_types: ['individual'], claimable: true,
    credential_kind: 'regulated-professional', credential_review: 'state-attorney-licensing-and-current-public-source',
    representation_scope: 'Unlimited IRS representation only when the attorney is currently authorized and otherwise eligible to practice.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'cpa', label: 'CPA or accounting professional', profile_types: ['individual'], claimable: true,
    credential_kind: 'regulated-professional', credential_review: 'state-accountancy-license-or-documented-non-cpa-role',
    representation_scope: 'A currently licensed CPA generally has unlimited IRS representation rights; an accounting title alone does not establish those rights.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'enrolled-agent', label: 'Enrolled agent', profile_types: ['individual'], claimable: true,
    credential_kind: 'irs-enrollment', credential_review: 'current-irs-enrolled-agent-status',
    representation_scope: 'A currently enrolled agent generally has unlimited IRS representation rights.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'afsp-participant', label: 'Annual Filing Season Program participant', profile_types: ['individual'], claimable: true,
    credential_kind: 'irs-select-qualification', credential_review: 'current-year-afsp-record-of-completion-and-ptin',
    representation_scope: 'Limited representation may apply only for qualifying returns the participant prepared and signed, subject to current IRS rules.',
    source_url: IRS_SOURCES.afsp
  },
  {
    key: 'enrolled-retirement-plan-agent', label: 'Enrolled retirement plan agent', profile_types: ['individual'], claimable: true,
    credential_kind: 'irs-enrollment', credential_review: 'current-erpa-status-and-matter-scope',
    representation_scope: 'Representation is limited to retirement-plan matters within the ERPA scope.',
    source_url: IRS_SOURCES.erpa
  },
  {
    key: 'enrolled-actuary', label: 'Enrolled actuary', profile_types: ['individual'], claimable: true,
    credential_kind: 'federal-enrollment', credential_review: 'current-enrolled-actuary-status-and-matter-scope',
    representation_scope: 'Representation is limited to actuarial matters within the practitioner’s authorized scope.',
    source_url: IRS_SOURCES.representation
  },
  {
    key: 'ptin-return-preparer', label: 'PTIN tax return preparer', profile_types: ['individual'], claimable: true,
    credential_kind: 'tax-preparer-registration', credential_review: 'current-ptin-or-applicable-state-registration',
    representation_scope: 'A PTIN permits compensated federal return preparation; it does not by itself establish IRS representation rights.',
    source_url: IRS_SOURCES.ptin
  },
  {
    key: 'acceptance-agent', label: 'IRS acceptance agent or certified acceptance agent', profile_types: ['individual'], claimable: true,
    credential_kind: 'irs-agreement', credential_review: 'current-irs-acceptance-agent-agreement-and-listed-capacity',
    representation_scope: 'Acceptance-agent status concerns ITIN application assistance and does not by itself establish broader IRS representation rights.',
    source_url: IRS_SOURCES.acceptanceAgent
  },
  {
    key: 'tax-accountant', label: 'Tax accountant', profile_types: ['individual'], claimable: true,
    credential_kind: 'role-description', credential_review: 'identity-authority-current-role-source-and-any-separately-claimed-credential',
    representation_scope: 'No IRS representation rights are inferred from the title “tax accountant.”',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'bookkeeping-payroll-professional', label: 'Bookkeeping or payroll tax professional', profile_types: ['individual'], claimable: true,
    credential_kind: 'role-description', credential_review: 'identity-authority-current-role-source-and-any-separately-claimed-credential',
    representation_scope: 'No IRS representation rights are inferred from bookkeeping, payroll, or QuickBooks-related titles.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'tax-professional', label: 'Other tax professional', profile_types: ['individual'], claimable: true,
    credential_kind: 'role-description', credential_review: 'identity-authority-current-public-source-and-any-separately-claimed-credential',
    representation_scope: 'Representation rights depend on the person’s separately verified credential or qualification; none are inferred from this general category.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'tax-law-firm', label: 'Tax law firm', profile_types: ['firm'], claimable: true,
    credential_kind: 'organization', credential_review: 'authorized-representative-and-current-firm-source',
    representation_scope: 'The organization profile does not itself establish any individual professional’s credential or authority.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'accounting-advisory-firm', label: 'Accounting or tax advisory firm', profile_types: ['firm'], claimable: true,
    credential_kind: 'organization', credential_review: 'authorized-representative-and-current-firm-source',
    representation_scope: 'The organization profile does not itself establish any individual professional’s credential or authority.',
    source_url: IRS_SOURCES.credentials
  },
  {
    key: 'tax-preparation-firm', label: 'Tax preparation firm', profile_types: ['firm'], claimable: true,
    credential_kind: 'organization', credential_review: 'authorized-representative-current-firm-source-and-applicable-business-registration',
    representation_scope: 'The firm category does not imply that every preparer has a PTIN, AFSP record, or representation rights; individual qualifications require separate review.',
    source_url: IRS_SOURCES.ptin
  },
  {
    key: 'acceptance-agent-organization', label: 'IRS acceptance-agent organization', profile_types: ['firm'], claimable: true,
    credential_kind: 'irs-agreement-organization', credential_review: 'current-irs-acceptance-agent-agreement-and-authorized-representative',
    representation_scope: 'Acceptance-agent organization status concerns ITIN application assistance and does not establish broader representation rights.',
    source_url: IRS_SOURCES.acceptanceAgent
  }
]);

function categoryFor(key = '') {
  return PROFESSIONAL_CATEGORIES.find((item) => item.key === String(key || '').trim().toLowerCase()) || null;
}

function isSupportedCategory(key = '', profileType = '') {
  const category = categoryFor(key);
  if (!category) return false;
  return !profileType || category.profile_types.includes(String(profileType).trim().toLowerCase());
}

function publicCategoryPolicy(key = '', profileType = '') {
  const category = categoryFor(key);
  if (!category || (profileType && !category.profile_types.includes(String(profileType).trim().toLowerCase()))) return null;
  return {
    key: category.key,
    label: category.label,
    claimable: category.claimable,
    credential_kind: category.credential_kind,
    credential_review: category.credential_review,
    representation_scope: category.representation_scope,
    source_url: category.source_url
  };
}

module.exports = { VERSION, IRS_SOURCES, PROFESSIONAL_CATEGORIES, categoryFor, isSupportedCategory, publicCategoryPolicy };
