'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function sha256File(filename) {
  return crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

function readJson(filename) {
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
}

function suppressionKeys(data = {}) {
  const keys = new Set();
  for (const entry of data.entries || []) {
    for (const value of [entry.stable_id, entry.candidate_id, entry.registration_number]) {
      if (value) keys.add(String(value));
    }
  }
  return keys;
}

function directoryRegistrationNumbers(data = {}) {
  const values = new Set();
  for (const profile of data.profiles || []) {
    const registration = profile.official_registration || profile.registration || {};
    const number = registration.registration_number || profile.registration_number;
    if (number) values.add(String(number));
  }
  return values;
}

function run({ queue, receipt, suppressions, directory, ledgerOutput, queueOutput, reviewedAt } = {}) {
  if (!queue || !receipt || !suppressions || !directory) throw new Error('--queue, --receipt, --suppressions, and --directory are required');
  const queueData = readJson(queue);
  const receiptData = readJson(receipt);
  const suppressionSet = suppressionKeys(readJson(suppressions));
  const existingRegistrations = directoryRegistrationNumbers(readJson(directory));
  const matchById = new Map((receiptData.matches || []).map((item) => [item.candidate_id, item]));
  const reviewed = [];
  const updatedCandidates = [];

  for (const candidate of queueData.candidates || []) {
    const match = matchById.get(candidate.candidate_id);
    if (!match) throw new Error(`Missing receipt row for ${candidate.candidate_id}.`);
    const registrationNumber = match.official && match.official.registration_number;
    const suppressed = suppressionSet.has(candidate.candidate_id)
      || (registrationNumber && (suppressionSet.has(registrationNumber) || suppressionSet.has(`NY:${registrationNumber}`)));
    const duplicate = Boolean(registrationNumber && existingRegistrations.has(String(registrationNumber)));
    let decision;
    let publicationStatus;
    let reason;

    if (match.result === 'MATCHED_UNIQUE_CURRENT' && match.practice_evidence_acceptable && !suppressed && !duplicate) {
      decision = 'MANUAL_DRAFT_ELIGIBLE_NOT_PUBLISHED';
      publicationStatus = 'manual-profile-draft-eligible-not-published';
      reason = 'Unique accepted-current official row and retained first-party tax-practice evidence are present. Publication remains closed pending controlled profile drafting, correction/removal review, and owner/staff approval.';
    } else if (match.result === 'MATCHED_UNIQUE_CURRENT' && duplicate) {
      decision = 'HOLD_EXISTING_REGISTRATION_DUPLICATE';
      publicationStatus = 'review-held';
      reason = 'The official registration number is already present in the public directory; no duplicate profile may be created.';
    } else if (suppressed) {
      decision = 'HOLD_SUPPRESSION_OR_REMOVAL';
      publicationStatus = 'suppressed';
      reason = 'A suppression, correction, removal, opt-out, or safety control blocks restoration or publication.';
    } else if (match.result === 'BLOCKED_STATUS_ONLY') {
      decision = 'HOLD_NONACCEPTED_OFFICIAL_STATUS';
      publicationStatus = 'review-held';
      reason = 'The exact official name row does not carry an accepted current-registration label. Recheck a later official snapshot before drafting or publication.';
    } else if (match.result === 'AMBIGUOUS_CURRENT_MATCH') {
      decision = 'HOLD_AMBIGUOUS_IDENTITY';
      publicationStatus = 'review-held';
      reason = 'More than one current official row remains equally supported; identity must be resolved manually.';
    } else {
      decision = 'HOLD_NO_CURRENT_OFFICIAL_MATCH';
      publicationStatus = 'review-held';
      reason = 'No accepted unique current official row is available.';
    }

    const row = {
      candidate_id: candidate.candidate_id,
      name: candidate.name,
      decision,
      publication_status: publicationStatus,
      automatic_publication: false,
      public_directory_mutated: false,
      suppression_check: suppressed ? 'blocked' : 'clear-at-review-time',
      duplicate_registration_check: duplicate ? 'existing-registration-found' : 'not-found',
      official_result: match.result,
      official: match.official || null,
      blocked_status_rows: match.blocked_status_rows || [],
      practice_evidence_url: candidate.practice_evidence_url,
      practice_evidence_status: candidate.practice_evidence_status,
      reviewed_at: reviewedAt || new Date().toISOString(),
      reason
    };
    reviewed.push(row);
    updatedCandidates.push({
      ...candidate,
      reason,
      official_registration_match_status: match.result.toLowerCase().replace(/_/g, '-'),
      publication_status: publicationStatus,
      official_registration: match.official || null,
      official_status_rows: match.blocked_status_rows || [],
      review_decision: decision,
      review_reason: reason,
      review_checked_at: row.reviewed_at,
      automatic_publication: false
    });
  }

  const summary = reviewed.reduce((acc, item) => {
    acc[item.decision] = (acc[item.decision] || 0) + 1;
    return acc;
  }, {});
  const ledger = {
    schema: 'jts.nysAttorneyManualReviewLedger.v1',
    version: '0.1.123',
    generated_at: reviewedAt || new Date().toISOString(),
    input_evidence: {
      queue: { filename: path.basename(queue), sha256: sha256File(queue) },
      official_match_receipt: { filename: path.basename(receipt), sha256: sha256File(receipt) },
      suppression_list: { filename: path.basename(suppressions), sha256: sha256File(suppressions) },
      public_directory: { filename: path.basename(directory), sha256: sha256File(directory) }
    },
    controls: {
      automatic_publication: false,
      public_directory_mutated: false,
      correction_removal_and_suppression_priority: true,
      owner_or_staff_approval_required_before_publication: true
    },
    candidates_reviewed: reviewed.length,
    decision_counts: summary,
    reviews: reviewed
  };
  const nextQueue = {
    ...queueData,
    version: '0.1.123',
    reviewed_at: (reviewedAt || new Date().toISOString()).slice(0, 10),
    official_source: {
      ...queueData.official_source,
      retrieval_status: 'exact-official-export-retrieved-hashed-and-matched',
      required_before_publication: true,
      dataset_last_updated_observed: receiptData.official_source.source_metadata && receiptData.official_source.source_metadata.dataset_last_updated,
      dataset_rows_observed: receiptData.official_source.snapshot_rows,
      dataset_columns_observed: 20,
      exact_snapshot_sha256: receiptData.official_source.snapshot_sha256,
      exact_snapshot_rows: receiptData.official_source.snapshot_rows,
      exact_snapshot_bytes: receiptData.official_source.snapshot_bytes,
      retrieved_at: receiptData.official_source.source_metadata && receiptData.official_source.source_metadata.retrieved_at,
      match_receipt: path.relative(path.dirname(queueOutput || queue), receipt).replace(/\\/g, '/')
    },
    candidates: updatedCandidates,
    review_summary: summary,
    automatic_publication: false,
    public_directory_mutated: false
  };
  if (ledgerOutput) fs.writeFileSync(ledgerOutput, `${JSON.stringify(ledger, null, 2)}\n`);
  if (queueOutput) fs.writeFileSync(queueOutput, `${JSON.stringify(nextQueue, null, 2)}\n`);
  return { ledger, queue: nextQueue };
}

function parseArgs(argv) {
  const out = {};
  for (let index = 2; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith('--')) continue;
    const name = key.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
    const value = argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[++index] : true;
    out[name] = value;
  }
  return out;
}

if (require.main === module) {
  try {
    const result = run(parseArgs(process.argv));
    process.stdout.write(`${JSON.stringify({ candidates_reviewed: result.ledger.candidates_reviewed, decision_counts: result.ledger.decision_counts })}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { suppressionKeys, directoryRegistrationNumbers, run };
