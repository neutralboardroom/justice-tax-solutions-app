'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const matcher = require('../tools/nys_attorney_registration_matcher');

const root = path.join(__dirname, '..');
const fixtureRoot = path.join(__dirname, 'fixtures', 'profile-ingestion');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-attorney-match-'));
const output = path.join(temp, 'receipt.json');
const result = matcher.run({
  queue: path.join(fixtureRoot, 'nys-attorney-match-queue.json'),
  official: path.join(fixtureRoot, 'nys-attorney-match-official.csv'),
  output,
  checkedAt: '2026-08-02T14:39:00-04:00'
});

assert.strictEqual(result.queue_rows, 5);
assert.strictEqual(result.result_counts.MATCHED_UNIQUE_CURRENT, 2);
assert.strictEqual(result.result_counts.AMBIGUOUS_CURRENT_MATCH, 1);
assert.strictEqual(result.result_counts.BLOCKED_STATUS_ONLY, 1);
assert.strictEqual(result.result_counts.NO_CURRENT_OFFICIAL_MATCH, 1);
assert.strictEqual(result.controls.automatic_publication, false);
assert.strictEqual(result.controls.ambiguous_matches_remain_unpublished, true);

const current = result.matches.find((item) => item.candidate_id === 'fixture-current');
assert.strictEqual(current.official.registration_number, '1000001');
assert.strictEqual(current.practice_evidence_acceptable, true);
assert.strictEqual(current.publication_status, 'manual-profile-draft-eligible');

const ambiguous = result.matches.find((item) => item.candidate_id === 'fixture-ambiguous');
assert.strictEqual(ambiguous.result, 'AMBIGUOUS_CURRENT_MATCH');
assert.strictEqual(ambiguous.automatic_publication, false);
assert.strictEqual(ambiguous.official_match_count, 2);

const retired = result.matches.find((item) => item.candidate_id === 'fixture-retired');
assert.strictEqual(retired.result, 'BLOCKED_STATUS_ONLY');
assert.strictEqual(retired.blocked_status_rows[0].registration_status, 'Retired');

const location = result.matches.find((item) => item.candidate_id === 'fixture-location');
assert.strictEqual(location.result, 'MATCHED_UNIQUE_CURRENT');
assert.strictEqual(location.official.registration_number, '1000006');
assert(fs.existsSync(output));
assert.deepStrictEqual(JSON.parse(fs.readFileSync(output, 'utf8')), result);
console.log('v0.1.122 NYS attorney matcher passed: exact identity, current-status, ambiguity, location disambiguation, practice evidence, and no automatic publication.');
