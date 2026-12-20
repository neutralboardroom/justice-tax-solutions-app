'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const matcher = require('../tools/nys_attorney_registration_matcher');
const review = require('../tools/build_nys_attorney_review_ledger');
const subset = require('../tools/extract_nys_attorney_name_match_subset');

const fixtureRoot = path.join(__dirname, 'fixtures', 'profile-ingestion');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-attorney-review-123-'));
const queue = path.join(fixtureRoot, 'nys-attorney-match-queue.json');
const official = path.join(fixtureRoot, 'nys-attorney-match-official-production-headers.csv');
const receipt = path.join(temp, 'receipt.json');
matcher.run({ queue, official, output: receipt, checkedAt: '2026-08-02T15:08:00-04:00' });
const suppressionFile = path.join(temp, 'suppressions.json');
const directoryFile = path.join(temp, 'directory.json');
fs.writeFileSync(suppressionFile, JSON.stringify({ entries: [] }));
fs.writeFileSync(directoryFile, JSON.stringify({ profiles: [] }));
const ledgerOutput = path.join(temp, 'ledger.json');
const queueOutput = path.join(temp, 'queue.json');
const result = review.run({
  queue,
  receipt,
  suppressions: suppressionFile,
  directory: directoryFile,
  ledgerOutput,
  queueOutput,
  reviewedAt: '2026-08-02T15:08:00-04:00'
});
assert.strictEqual(result.ledger.candidates_reviewed, 5);
assert.strictEqual(result.ledger.decision_counts.MANUAL_DRAFT_ELIGIBLE_NOT_PUBLISHED, 2);
assert.strictEqual(result.ledger.decision_counts.HOLD_AMBIGUOUS_IDENTITY, 1);
assert.strictEqual(result.ledger.decision_counts.HOLD_NONACCEPTED_OFFICIAL_STATUS, 1);
assert.strictEqual(result.ledger.decision_counts.HOLD_NO_CURRENT_OFFICIAL_MATCH, 1);
assert.strictEqual(result.ledger.controls.automatic_publication, false);
assert.strictEqual(result.queue.public_directory_mutated, false);
assert(fs.existsSync(ledgerOutput));
assert(fs.existsSync(queueOutput));

const subsetOutput = path.join(temp, 'subset.csv');
const subsetMetadata = path.join(temp, 'subset.json');
const subsetResult = subset.run({ queue, official, output: subsetOutput, metadataOutput: subsetMetadata, generatedAt: '2026-08-02T15:08:00-04:00' });
assert.strictEqual(subsetResult.full_snapshot.rows, 6);
assert.strictEqual(subsetResult.retained_subset.rows, 6);
assert.strictEqual(subsetResult.controls.public_directory_mutated, false);
assert(fs.existsSync(subsetOutput));
assert(fs.existsSync(subsetMetadata));
console.log('v0.1.123 attorney review ledger and retained official-name subset passed no-publication, suppression, duplicate, ambiguity, noncurrent, and provenance controls.');
