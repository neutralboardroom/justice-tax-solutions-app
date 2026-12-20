'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const pkg=require(path.join(root,'package.json')),plan=require(path.join(root,'assets/profile-ingestion/profile-evidence-backfill-plan-v0.1.142.json')),batch=require(path.join(root,'assets/profile-ingestion/profile-evidence-backfill-batch-v0.1.142.json')),directory=require(path.join(root,'assets/professional-directory.json'));
assert.strictEqual(pkg.version,'0.1.142');assert.strictEqual(plan.version,'0.1.142');assert.strictEqual(batch.version,'0.1.142');assert.strictEqual(directory.version,'0.1.142');
assert.deepStrictEqual(batch.counts,{existing_profiles_classified:0,individual_profiles_classified:0,firm_profiles_classified:0,classified_before:386,classified_after:386,backfill_before:390,backfill_after:390,new_profiles:0,public_profiles:776});
assert.strictEqual(plan.summary.profiles_already_classified,386);assert.strictEqual(plan.summary.profiles_needing_backfill,390);assert.strictEqual(batch.controls.fresh_source_fetch_claimed,false);assert.strictEqual(batch.controls.automatic_publication,false);
console.log('v0.1.142 profile evidence continuity passed: 386 classified, 390 queued, and zero unsupported profile mutation for the V20 live-service release.');
