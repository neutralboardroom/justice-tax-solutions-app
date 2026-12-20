const assert=require('assert');
const directory=require('../assets/professional-directory.json');
const batch=require('../assets/profile-ingestion/profile-evidence-backfill-batch-v0.1.129.json');
const plan=require('../assets/profile-ingestion/profile-evidence-backfill-plan-v0.1.129.json');
assert.strictEqual(directory.version,'0.1.142');assert.strictEqual(directory.profiles.length,776);
assert.strictEqual(batch.counts.existing_profiles_classified,20);assert.strictEqual(batch.counts.classified_before,186);assert.strictEqual(batch.counts.classified_after,206);assert.strictEqual(batch.counts.backfill_before,590);assert.strictEqual(batch.counts.backfill_after,570);assert.strictEqual(batch.counts.new_profiles,0);
assert.match(batch.zero_profile_growth_reason,/local packet interoperability and a reusable acceptance runner/i);
assert.strictEqual(plan.summary.total_profiles,776);assert.strictEqual(plan.summary.profiles_already_classified,206);assert.strictEqual(plan.summary.profiles_needing_backfill,570);assert.strictEqual(plan.queue.length,570);
assert.strictEqual(batch.controls.fresh_source_fetch_claimed,false);assert.strictEqual(batch.controls.source_currentness_reasserted,false);assert.strictEqual(batch.controls.official_registration_rechecked,false);assert.strictEqual(batch.controls.automatic_publication,false);
const slugs=new Set();
for(const r of batch.existing_profiles_classified){assert(!slugs.has(r.slug));slugs.add(r.slug);const p=directory.profiles.find(x=>x.slug===r.slug);assert(p);for(const k of ['county','source_tier','practice_evidence_status','credential_evidence_status','confidence_level'])assert(p[k]);assert.strictEqual(p.official_licensing_data_supported,false);assert.strictEqual(p.source_currentness_disposition,'retained-prior-review-not-refetched-in-v0.1.129');assert.strictEqual(p.evidence_backfill_version,'0.1.129');assert(p.field_provenance&&p.field_provenance.official_licensing_data_supported);assert(!plan.queue.some(x=>x.slug===r.slug));}
console.log('v0.1.129 profile-evidence gate passed: 20 retained-source classifications, 206 classified total, 570 queued, no currentness reassertion, and no public growth or automatic publication.');
