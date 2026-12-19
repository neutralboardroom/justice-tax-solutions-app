const fs = require('fs');
const path = require('path');
const { PROFESSIONAL_CATEGORIES, categoryFor, isSupportedCategory, publicCategoryPolicy } = require('./taxProfessionalCategories');

const DIRECTORY_PATH = path.join(__dirname, '..', 'assets', 'professional-directory.json');
const EDITABLE_FIELDS = new Set(['name','firm_name','title','location_label','business_address','summary','focus_areas','professional_category','credential_label','languages','service_methods','contact_url','source_url','secondary_source_url']);


const LISTED_REGIONS = [
  { key: 'brooklyn', label: 'Brooklyn' },
  { key: 'manhattan', label: 'Manhattan' },
  { key: 'queens', label: 'Queens' },
  { key: 'bronx', label: 'Bronx' },
  { key: 'northern-metro-new-jersey', label: 'Northern Metro New Jersey' },
  { key: 'nyc-connected-connecticut', label: 'Fairfield County, Connecticut' },
  { key: 'new-york-city', label: 'New York City (all boroughs)' },
  { key: 'long-island', label: 'Long Island' },
  { key: 'westchester-hudson-valley', label: 'Westchester and Hudson Valley' },
  { key: 'new-jersey', label: 'New Jersey' },
  { key: 'nyc-metro', label: 'Greater New York City metro' },
  { key: 'national', label: 'National or multi-state listing' },
  { key: 'new-york-statewide', label: 'New York State — statewide' },
  { key: 'western-new-york', label: 'Western New York' },
  { key: 'rochester-region', label: 'Rochester region' },
  { key: 'central-new-york', label: 'Central New York' },
  { key: 'mohawk-valley', label: 'Mohawk Valley' },
  { key: 'southern-tier', label: 'Southern Tier' },
  { key: 'north-country', label: 'North Country' }
];

const SERVICE_CATEGORIES = [
  { key: 'audits-appeals', label: 'IRS or tax-agency audits and appeals', pattern: /audit|appeal|examination|administrative/i },
  { key: 'tax-litigation', label: 'Tax litigation and court disputes', pattern: /litigation|tax court|court dispute|refund suit/i },
  { key: 'collection-resolution', label: 'Tax collection and resolution', pattern: /collection|installment|offer in compromise|lien|levy|resolution|penalty abatement|trust fund/i },
  { key: 'criminal-tax', label: 'Criminal tax and investigations', pattern: /criminal tax|white-collar|investigation|tax fraud/i },
  { key: 'state-local-tax', label: 'State and local tax', pattern: /state and local|state tax|sales tax|residency|franchise tax|new york|california tax|city tax/i },
  { key: 'international-tax', label: 'International and cross-border tax', pattern: /international|offshore|foreign|fbar|transfer pricing|cross-border/i },
  { key: 'business-tax', label: 'Business, payroll, and employment tax', pattern: /business tax|payroll|employment tax|corporate|partnership|tax accounting|research tax credit/i },
  { key: 'estate-tax', label: 'Estate, gift, and tax planning', pattern: /estate|gift|tax planning|private client/i }
];

function loadDirectory() {
  const data = JSON.parse(fs.readFileSync(DIRECTORY_PATH, 'utf8'));
  if (!Array.isArray(data.profiles)) throw new Error('Professional directory is unavailable.');
  return data;
}

function normalizeText(value = '', max = 500) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function sanitizeDraft(body = {}) {
  const draft = {};
  for (const key of EDITABLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
    if (['focus_areas','languages','service_methods'].includes(key)) {
      const source = Array.isArray(body[key]) ? body[key] : String(body[key] || '').split(',');
      draft[key] = source.map((item) => normalizeText(item, 100)).filter(Boolean).slice(0, key === 'focus_areas' ? 12 : 8);
    } else if (key === 'professional_category') {
      const value = normalizeText(body[key], 80).toLowerCase();
      if (value && !isSupportedCategory(value, normalizeText(body.profile_type || '', 20))) throw new Error('Choose a supported professional category.');
      draft[key] = value;
    } else if (key.endsWith('_url')) {
      const value = normalizeText(body[key], 500);
      if (value && !/^https:\/\//i.test(value)) throw new Error('Use an https link from the professional or firm website.');
      draft[key] = value;
    } else draft[key] = normalizeText(body[key], key === 'summary' ? 1200 : 200);
  }
  return draft;
}

function publicationFor(store, slug) {
  return store.list('professional_profile_publications', (row) => !row.deleted_at && row.slug === slug && row.status === 'published')
    .sort((a,b) => Date.parse(b.published_at || b.created_at || 0) - Date.parse(a.published_at || a.created_at || 0))[0] || null;
}

function latestCredentialReview(store, slug) {
  const review = store.list('professional_profile_credential_reviews', (row) => !row.deleted_at && row.slug === slug)
    .sort((a,b) => Date.parse(b.reviewed_at || b.updated_at || b.created_at || 0) - Date.parse(a.reviewed_at || a.updated_at || a.created_at || 0))[0] || null;
  if (!review || review.status !== 'confirmed') return null;
  const sourceUrl = /^https:\/\//i.test(String(review.source_url || '')) ? review.source_url : '';
  if (!sourceUrl) return null;
  const dueAt = review.expires_at || review.next_review_at || '';
  if (!dueAt || !Number.isFinite(Date.parse(dueAt)) || Date.parse(dueAt) <= Date.now()) return null;
  return {
    status: 'confirmed',
    public_label: normalizeText(review.public_label || 'Credential information reviewed', 120),
    reviewed_at: review.reviewed_at || review.updated_at || review.created_at || '',
    expires_at: review.expires_at || '',
    next_review_at: review.next_review_at || '',
    source_url: sourceUrl
  };
}


function latestSourceReview(store, slug) {
  const review = store.list('professional_profile_source_reviews', (row) => !row.deleted_at && row.slug === slug)
    .sort((a,b) => Date.parse(b.reviewed_at || b.updated_at || b.created_at || 0) - Date.parse(a.reviewed_at || a.updated_at || a.created_at || 0))[0] || null;
  if (!review || review.status !== 'current') return null;
  return {
    status: 'current',
    reviewed_at: review.reviewed_at || review.updated_at || review.created_at || '',
    source_url: /^https:\/\//i.test(String(review.source_url || '')) ? review.source_url : ''
  };
}

function serviceCategoriesFor(profile = {}) {
  const haystack = [profile.title, profile.summary, ...(profile.focus_areas || [])].join(' ');
  return SERVICE_CATEGORIES.filter((item) => item.pattern.test(haystack)).map((item) => item.key);
}


function listedRegionsFor(profile = {}) {
  const explicit = Array.isArray(profile.region_keys) ? profile.region_keys.filter((key) => LISTED_REGIONS.some((item) => item.key === key)) : [];
  if (explicit.length) return [...new Set(explicit)];
  const location = String(profile.location_label || '').toLowerCase();
  const states = profile.state_codes || [];
  const keys = [];
  if (/new york, new york|manhattan|brooklyn|queens|bronx|staten island/.test(location)) keys.push('new-york-city','nyc-metro');
  if (/hauppauge|long island|nassau|suffolk/.test(location)) keys.push('long-island','nyc-metro');
  if (/harrison|westchester|newburgh|orange county|rockland|putnam|hudson valley/.test(location)) keys.push('westchester-hudson-valley','nyc-metro');
  if (states.includes('NJ')) keys.push('new-jersey','nyc-metro');
  if (/united states|national|nationwide|multiple|other united states offices/.test(location) || states.length > 2) keys.push('national');
  return [...new Set(keys)];
}

function categoryLabel(key = '') {
  return (categoryFor(key) || {}).label || 'Tax professional or firm';
}


function publicProfile(profile, store, directory) {
  const publication = publicationFor(store, profile.slug);
  const overrides = publication && publication.approved_changes && typeof publication.approved_changes === 'object' ? publication.approved_changes : {};
  const merged = {
    ...profile,
    ...overrides,
    focus_areas: Array.isArray(overrides.focus_areas) ? overrides.focus_areas : profile.focus_areas,
    languages: Array.isArray(overrides.languages) ? overrides.languages : (profile.languages || []),
    service_methods: Array.isArray(overrides.service_methods) ? overrides.service_methods : (profile.service_methods || [])
  };
  const sourceReview = latestSourceReview(store, profile.slug);
  return {
    ...merged,
    service_categories: serviceCategoriesFor(merged),
    professional_category: merged.professional_category || (merged.profile_type === 'firm' ? 'accounting-advisory-firm' : 'tax-professional'),
    professional_category_label: categoryLabel(merged.professional_category || (merged.profile_type === 'firm' ? 'accounting-advisory-firm' : 'tax-professional')),
    category_policy: publicCategoryPolicy(merged.professional_category || (merged.profile_type === 'firm' ? 'accounting-advisory-firm' : 'tax-professional'), merged.profile_type),
    claimable: Boolean((categoryFor(merged.professional_category || (merged.profile_type === 'firm' ? 'accounting-advisory-firm' : 'tax-professional')) || {}).claimable),
    listed_regions: listedRegionsFor(merged),
    claim_status: publication ? 'claimed and owner-approved' : 'unclaimed',
    credential_review: latestCredentialReview(store, profile.slug),
    source_review_date: (sourceReview && sourceReview.reviewed_at ? String(sourceReview.reviewed_at).slice(0,10) : '') || profile.source_review_date || directory.source_review_date,
    directory_notice: directory.directory_notice,
    provenance: {
      source_label: merged.source_label || 'Official professional or firm website',
      official_source_url: merged.source_url || '',
      additional_official_source_url: merged.secondary_source_url || '',
      source_review_date: (sourceReview && sourceReview.reviewed_at ? String(sourceReview.reviewed_at).slice(0,10) : '') || profile.source_review_date || directory.source_review_date,
      independently_credential_verified: Boolean(latestCredentialReview(store, profile.slug)),
      material_field_sources: merged.field_provenance || {}
    },
    profile_page: profile.profile_type === 'individual' ? `/professionals/${encodeURIComponent(profile.slug)}.html` : `/professional-profile.html?profile=${encodeURIComponent(profile.slug)}`,
    spanish_profile_page: profile.profile_type === 'individual' ? `/es/profesionales/${encodeURIComponent(profile.slug)}.html` : '',
    firm_profile_page: merged.firm_slug ? `/professional-profile.html?profile=${encodeURIComponent(merged.firm_slug)}` : '',
    primary_region_key: merged.primary_region_key || '',
    county: merged.county || '',
    source_tier: merged.source_tier || 'source-derived-not-classified',
    practice_evidence_status: merged.practice_evidence_status || 'source-derived-not-classified',
    credential_evidence_status: merged.credential_evidence_status || (latestCredentialReview(store, profile.slug) ? 'independently-reviewed' : 'not-independently-verified'),
    confidence_level: merged.confidence_level || 'source-derived',
    official_licensing_data_supported: merged.official_licensing_data_supported === true
  };
}

function buildFacets(profiles = []) {
  const stateCounts = new Map();
  const serviceCounts = new Map();
  const categoryCounts = new Map();
  const regionCounts = new Map();
  const countyCounts = new Map();
  const evidenceCounts = new Map();
  for (const profile of profiles) {
    for (const code of profile.state_codes || []) stateCounts.set(code, (stateCounts.get(code) || 0) + 1);
    for (const key of profile.service_categories || []) serviceCounts.set(key, (serviceCounts.get(key) || 0) + 1);
    if (profile.professional_category) categoryCounts.set(profile.professional_category, (categoryCounts.get(profile.professional_category) || 0) + 1);
    for (const key of profile.listed_regions || []) regionCounts.set(key, (regionCounts.get(key) || 0) + 1);
    if (profile.county) countyCounts.set(profile.county, (countyCounts.get(profile.county) || 0) + 1);
    const evidenceKey = profile.practice_evidence_status || 'source-derived-not-classified';
    evidenceCounts.set(evidenceKey, (evidenceCounts.get(evidenceKey) || 0) + 1);
  }
  return {
    states: [...stateCounts.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([code,count]) => ({ code, count })),
    services: SERVICE_CATEGORIES.filter((item) => serviceCounts.has(item.key)).map((item) => ({ key: item.key, label: item.label, count: serviceCounts.get(item.key) })),
    categories: PROFESSIONAL_CATEGORIES.filter((item) => categoryCounts.has(item.key)).map((item) => ({ key: item.key, label: item.label, count: categoryCounts.get(item.key) })),
    regions: LISTED_REGIONS.filter((item, index) => index < 6 || regionCounts.has(item.key)).map((item) => ({ key: item.key, label: item.label, count: regionCounts.get(item.key) || 0 })),
    counties: [...countyCounts.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([name,count]) => ({ name, count })),
    evidence: [...evidenceCounts.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([key,count]) => ({ key, label: key === 'individual-specific-first-party' ? 'Individual-specific first-party evidence' : key === 'firm-specific-first-party' ? 'Firm-specific first-party evidence' : 'Source-derived evidence not yet classified', count }))
  };
}

function listProfiles(store, query = {}) {
  const directory = loadDirectory();
  const q = normalizeText(query.q || '', 120).toLowerCase();
  const type = normalizeText(query.type || '', 30).toLowerCase();
  const state = normalizeText(query.state || '', 4).toUpperCase();
  const focus = normalizeText(query.focus || '', 100).toLowerCase();
  const service = normalizeText(query.service || '', 80).toLowerCase();
  const category = normalizeText(query.category || '', 80).toLowerCase();
  const region = normalizeText(query.region || '', 80).toLowerCase();
  const county = normalizeText(query.county || '', 100).toLowerCase();
  const evidence = normalizeText(query.evidence || '', 100).toLowerCase();
  const allProfiles = directory.profiles.map((profile) => publicProfile(profile, store, directory));
  const profiles = allProfiles
    .filter((profile) => !type || profile.profile_type === type)
    .filter((profile) => !state || (profile.state_codes || []).includes(state))
    .filter((profile) => !service || (profile.service_categories || []).includes(service))
    .filter((profile) => !category || profile.professional_category === category)
    .filter((profile) => !region || (profile.listed_regions || []).includes(region))
    .filter((profile) => !county || String(profile.county || '').toLowerCase() === county)
    .filter((profile) => !evidence || String(profile.practice_evidence_status || '').toLowerCase() === evidence)
    .filter((profile) => !focus || (profile.focus_areas || []).some((item) => item.toLowerCase().includes(focus)))
    .filter((profile) => !q || [profile.name, profile.firm_name, profile.title, profile.location_label, profile.summary, ...(profile.focus_areas || [])].join(' ').toLowerCase().includes(q))
    .sort((a,b) => a.name.localeCompare(b.name));
  return { version: directory.version, source_review_date: directory.source_review_date, directory_notice: directory.directory_notice, facets: buildFacets(allProfiles), profiles };
}

function getProfile(store, slug) {
  const directory = loadDirectory();
  const profile = directory.profiles.find((item) => item.slug === normalizeText(slug, 120));
  return profile ? publicProfile(profile, store, directory) : null;
}

function claimForUser(store, userId, slug) {
  return store.list('professional_profile_claims', (row) => !row.deleted_at && row.user_id === userId && row.slug === slug)
    .sort((a,b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))[0] || null;
}

module.exports = { loadDirectory, listProfiles, getProfile, sanitizeDraft, claimForUser, publicationFor, latestCredentialReview, latestSourceReview, serviceCategoriesFor, listedRegionsFor, categoryLabel, buildFacets, SERVICE_CATEGORIES, PROFESSIONAL_CATEGORIES, LISTED_REGIONS, categoryFor, publicCategoryPolicy };
