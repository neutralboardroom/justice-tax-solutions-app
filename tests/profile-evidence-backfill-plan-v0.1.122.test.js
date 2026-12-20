'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const planner = require('../tools/build_profile_evidence_backfill_plan');

const root = path.join(__dirname, '..');
const directoryPath = path.join(root, 'assets', 'professional-directory.json');
const before = fs.readFileSync(directoryPath);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jts-backfill-plan-'));
const output = path.join(temp, 'plan.json');
const plan = planner.run({
  directory: directoryPath,
  output,
  generatedAt: '2026-08-02T14:39:00-04:00'
});
const after = fs.readFileSync(directoryPath);

assert.strictEqual(plan.summary.total_profiles, 776);
assert.strictEqual(plan.summary.profiles_already_classified, 386);
assert.strictEqual(plan.summary.profiles_needing_backfill, 390);
assert.strictEqual(plan.summary.by_type.individual, 293);
assert.strictEqual(plan.summary.by_type.firm, 97);
assert.strictEqual(plan.policy.public_profiles_mutated_by_plan, false);
assert.strictEqual(plan.policy.automatic_publication, false);
assert(plan.queue.every((item) => item.status === 'source-research-and-manual-review-required'));
assert(plan.queue.every((item) => item.suppression_check_required === true));
assert(before.equals(after));
assert(fs.existsSync(output));
console.log('v0.1.122 profile evidence backfill planner passed: 390 legacy profiles queued without public-data mutation or unsupported inference.');
