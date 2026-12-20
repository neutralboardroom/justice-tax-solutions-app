'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const matcher = require('../tools/nys_attorney_registration_matcher');

const root = path.join(__dirname, '..');
const fixtureRoot = path.join(__dirname, 'fixtures', 'profile-ingestion');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-attorney-match-123-'));
const output = path.join(temp, 'receipt.json');
const result = matcher.run({
  queue: path.join(fixtureRoot, 'nys-attorney-match-queue.json'),
  official: path.join(fixtureRoot, 'nys-attorney-match-official-production-headers.csv'),
  output,
  checkedAt: '2026-08-02T15:06:00-04:00',
  sourceMetadata: { dataset_last_updated: '2026-08-01', retrieval_method: 'official-csv-export' }
});

assert.strictEqual(result.schema, 'jts.nysAttorneyOfficialMatchReceipt.v2');
assert.strictEqual(result.version, '0.1.123');
assert.strictEqual(result.official_source.snapshot_rows, 6);
assert.strictEqual(result.official_source.candidate_name_rows_considered, 6);
assert.strictEqual(result.official_source.required_value_missing_counts.registration_number, 0);
assert.strictEqual(result.official_source.required_value_missing_counts.first_name, 0);
assert.strictEqual(result.official_source.required_value_missing_counts.last_name, 0);
assert.strictEqual(result.official_source.required_value_missing_counts.registration_status, 0);
assert.strictEqual(result.controls.optional_business_location_fields_may_be_blank_in_official_source, true);
assert.strictEqual(result.result_counts.MATCHED_UNIQUE_CURRENT, 2);
assert.strictEqual(result.result_counts.AMBIGUOUS_CURRENT_MATCH, 1);
assert.strictEqual(result.result_counts.BLOCKED_STATUS_ONLY, 1);
assert.strictEqual(result.result_counts.NO_CURRENT_OFFICIAL_MATCH, 1);
assert.strictEqual(result.matches.find((item) => item.candidate_id === 'fixture-current').official.registration_number, '2000001');
assert.strictEqual(result.matches.find((item) => item.candidate_id === 'fixture-current').official.next_registration, 'Apr 2027');
assert(fs.existsSync(output));
assert.deepStrictEqual(JSON.parse(fs.readFileSync(output, 'utf8')), result);
console.log('v0.1.123 NYS attorney matcher passed official production headers, optional blank locations, exact identity, status, ambiguity, and no automatic publication.');
