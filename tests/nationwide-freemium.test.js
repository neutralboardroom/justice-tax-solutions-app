'use strict';
const assert = require('assert');
const {
  VERSION,
  SNAPSHOT_DATE,
  US_JURISDICTIONS,
  PERMANENT_FREE_POLICY,
  COMPETITOR_SNAPSHOT,
  stateCoverage,
  evaluateNationwideJurisdiction,
  comparisonSnapshot,
  buildNationwideFreemiumModel
} = require('../src/nationwideFreemium');

assert.strictEqual(VERSION, '0.1.88');
assert.strictEqual(SNAPSHOT_DATE, '2026-07-11');
assert.strictEqual(US_JURISDICTIONS.length, 51, 'all 50 states plus DC must be represented');
assert.strictEqual(new Set(US_JURISDICTIONS.map((x) => x.code)).size, 51);
assert.match(PERMANENT_FREE_POLICY.shortPromise, /No bait-and-switch pricing/i);
assert(PERMANENT_FREE_POLICY.rules.some((rule) => /Preserve customer work/i.test(rule)));
assert(PERMANENT_FREE_POLICY.rules.some((rule) => /state, city, county, or local/i.test(rule)));

const coverage = stateCoverage({});
assert.strictEqual(coverage.length, 51);
for (const jurisdiction of coverage) {
  assert.strictEqual(jurisdiction.free_start, true, `${jurisdiction.code} must allow a free start`);
  assert.strictEqual(jurisdiction.free_organizer, true, `${jurisdiction.code} must allow a free organizer`);
  assert.strictEqual(jurisdiction.released_self_service, false, `${jurisdiction.code} must fail closed without release flags`);
  assert.match(jurisdiction.no_surprise_fee_policy, /hidden software upgrade/i);
}

const releasedCa = stateCoverage({
  OWNER_APPROVED_FREE_SELF_SERVICE: 'true',
  FREE_STATE_CA_RELEASED: 'true',
  OWNER_APPROVED_FREE_STATE_CA: 'true'
}).find((x) => x.code === 'CA');
assert.strictEqual(releasedCa.released_self_service, true);
assert.strictEqual(releasedCa.readiness, 'green');

const florida = evaluateNationwideJurisdiction({ state: 'FL', city: 'Miami' }, {});
assert.strictEqual(florida.payment_required_to_start, false);
assert.strictEqual(florida.preserve_work_if_upgrade_declined, true);
assert.match(florida.state_local_treatment, /Miami/);
assert.match(florida.disclaimer, /Preparation is not filing/i);

const risky = evaluateNationwideJurisdiction({ state: 'TX', highRisk: true }, {});
assert.strictEqual(risky.status, 'professional_help_required');
assert.strictEqual(risky.state.free_start, true);

const names = COMPETITOR_SNAPSHOT.map((x) => x.name);
for (const expected of ['Justice Tax Solutions','TurboTax Free Edition','H&R Block Free Online','FreeTaxUSA','TaxAct Free Federal']) {
  assert(names.includes(expected), `missing comparison entry ${expected}`);
}
for (const row of COMPETITOR_SNAPSHOT.filter((x) => x.kind === 'competitor')) {
  assert(/^https:\/\//.test(row.sourceUrl), `${row.name} must use an official HTTPS source`);
}
const ours = COMPETITOR_SNAPSHOT.find((x) => x.kind === 'our_policy');
assert.match(ours.filingStatus, /Preparation only/i);
assert.match(ours.qualification, /Green lanes/i);

const snapshot = comparisonSnapshot();
assert.strictEqual(snapshot.snapshot_date, '2026-07-11');
assert.strictEqual(snapshot.competitors.length, 5);
assert(snapshot.safeguards.some((x) => /Offers.*can change/i.test(x)));
assert.match(snapshot.legalNote, /trademarks/i);

const model = buildNationwideFreemiumModel({});
assert.strictEqual(model.free_start_jurisdiction_count, 51);
assert.strictEqual(model.released_state_count, 0);
assert.strictEqual(model.jurisdictions.length, 51);
assert(/^[a-f0-9]{64}$/.test(model.model_hash));
console.log('Justice Tax Solutions v0.1.88 nationwide freemium tests passed');
