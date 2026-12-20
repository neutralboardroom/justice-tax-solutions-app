'use strict';

const fs = require('fs');
const crypto = require('crypto');

const REQUIRED_CLASSIFICATION_FIELDS = [
  'county',
  'source_tier',
  'practice_evidence_status',
  'credential_evidence_status',
  'confidence_level',
  'official_licensing_data_supported'
];

function normalize(value = '') {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function sha256File(filename) {
  return crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

function missingFields(profile) {
  return REQUIRED_CLASSIFICATION_FIELDS.filter((field) => {
    const value = profile[field];
    return value === undefined || value === null || value === '';
  });
}

function profilePriority(profile, missing) {
  let score = missing.length * 10;
  if (profile.profile_type === 'individual') score += 20;
  if (profile.professional_category === 'tax-attorney') score += 20;
  if (!profile.field_provenance || !Object.keys(profile.field_provenance).length) score += 8;
  if (!normalize(profile.source_url)) score += 30;
  return score;
}

function buildPlan(directory, { generatedAt = new Date().toISOString() } = {}) {
  const profiles = directory.profiles || [];
  const queue = [];
  for (const profile of profiles) {
    const missing = missingFields(profile);
    if (!missing.length) continue;
    queue.push({
      slug: profile.slug,
      name: profile.name,
      profile_type: profile.profile_type,
      professional_category: profile.professional_category,
      source_url: profile.source_url || '',
      secondary_source_url: profile.secondary_source_url || '',
      source_review_date: profile.source_review_date || '',
      missing_fields: missing,
      missing_field_count: missing.length,
      priority_score: profilePriority(profile, missing),
      status: 'source-research-and-manual-review-required',
      automatic_publication: false,
      automatic_overwrite: false,
      conflict_handling: 'preserve-current-public-value-and-route-conflicts-to-review',
      suppression_check_required: true
    });
  }
  queue.sort((a, b) => b.priority_score - a.priority_score || a.slug.localeCompare(b.slug));
  const byType = {};
  const byCategory = {};
  const missingCounts = {};
  for (const item of queue) {
    byType[item.profile_type] = (byType[item.profile_type] || 0) + 1;
    byCategory[item.professional_category || 'unknown'] = (byCategory[item.professional_category || 'unknown'] || 0) + 1;
    for (const field of item.missing_fields) missingCounts[field] = (missingCounts[field] || 0) + 1;
  }
  return {
    schema: 'jts.profileEvidenceBackfillPlan.v1',
    version: directory.version || 'unversioned',
    generated_at: generatedAt,
    policy: {
      public_profiles_mutated_by_plan: false,
      source_research_required: true,
      field_level_provenance_required: true,
      conflicts_preserved_for_review: true,
      corrections_and_removals_take_priority: true,
      suppression_and_stale_restoration_checks_required: true,
      automatic_publication: false
    },
    summary: {
      total_profiles: profiles.length,
      profiles_already_classified: profiles.length - queue.length,
      profiles_needing_backfill: queue.length,
      by_type: byType,
      by_category: byCategory,
      missing_field_counts: missingCounts
    },
    acceptance: {
      field_set: REQUIRED_CLASSIFICATION_FIELDS,
      minimum_source_requirement: 'current first-party professional or firm page; official credential source additionally required for attorney credential claims',
      completion_rule: 'Every target field must have a supported value or an explicit unavailable/not-applicable disposition with source and review date.'
    },
    queue
  };
}

function run({ directory, output, generatedAt } = {}) {
  if (!directory) throw new Error('--directory is required');
  const parsed = JSON.parse(fs.readFileSync(directory, 'utf8'));
  if (!Array.isArray(parsed.profiles)) throw new Error('Directory must contain a profiles array.');
  const plan = buildPlan(parsed, { generatedAt });
  plan.directory_sha256 = sha256File(directory);
  if (output) fs.writeFileSync(output, `${JSON.stringify(plan, null, 2)}\n`);
  return plan;
}

function parseArgs(argv) {
  const out = {};
  for (let index = 2; index < argv.length; index += 1) {
    if (!argv[index].startsWith('--')) continue;
    const key = argv[index].slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
    out[key] = argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[++index] : true;
  }
  return out;
}

if (require.main === module) {
  try {
    const result = run(parseArgs(process.argv));
    process.stdout.write(`${JSON.stringify(result.summary)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { REQUIRED_CLASSIFICATION_FIELDS, missingFields, profilePriority, buildPlan, run };
