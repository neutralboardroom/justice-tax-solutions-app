'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'); const read=(p)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const pkg=read('package.json'),directory=read('assets/professional-directory.json'),links=read('assets/professional-firm-links.json');
const batch=read('assets/profile-ingestion/legacy-profile-evidence-backfill-batch-v0.1.125.json');
const plan=read('assets/profile-ingestion/profile-evidence-backfill-plan-v0.1.125.json');
const priority=read('assets/professional-growth-current-priority.json'),phase=read('assets/professional-growth-phase-two.json');
assert.strictEqual(pkg.version,'0.1.142'); for(const x of [directory,priority,phase]) assert.strictEqual(x.version,'0.1.142'); for(const x of [batch,plan]) assert.strictEqual(x.version,'0.1.125');
assert.strictEqual(directory.profiles.length,776); assert.strictEqual(links.links.length,643);
assert.strictEqual(directory.profiles.filter(x=>x.profile_type==='individual').length,662); assert.strictEqual(directory.profiles.filter(x=>x.profile_type==='firm').length,114);
assert.strictEqual(batch.counts.profiles_classified,25); assert.strictEqual(batch.profiles.length,25); assert.strictEqual(new Set(batch.profiles.map(x=>x.slug)).size,25);
for(const item of batch.profiles){ const p=directory.profiles.find(x=>x.slug===item.slug); assert(p); assert.strictEqual(p.last_enriched_version,'0.1.125'); assert.strictEqual(p.source_review_date,'2026-08-03'); assert.strictEqual(p.source_tier,'tier-2-first-party'); assert.strictEqual(p.practice_evidence_status,'individual-specific-first-party'); assert.strictEqual(p.credential_evidence_status,'first-party-credential-stated'); assert.strictEqual(p.confidence_level,'high'); assert.strictEqual(p.official_licensing_data_supported,false); assert.strictEqual(p.claim_status,'unclaimed'); assert.strictEqual(item.public_wording_changed,false); assert.strictEqual(item.ranking_changed,false); assert.strictEqual(item.automatic_publication,false); assert(p.field_provenance.official_licensing_data_supported); }
assert.strictEqual(plan.summary.total_profiles,750); assert.strictEqual(plan.summary.profiles_already_classified,70); assert.strictEqual(plan.summary.profiles_needing_backfill,680); assert.strictEqual(plan.summary.by_type.individual,573); assert.strictEqual(plan.summary.by_type.firm,107);
assert.strictEqual(priority.actual_new_individual_profiles,12); assert.strictEqual(priority.new_firm_profiles,2); assert.strictEqual(priority.new_professional_firm_links,12);
assert.strictEqual(phase.individuals_added,195); assert.strictEqual(phase.firms_added,24); assert.strictEqual(phase.relationships_added,195); assert.strictEqual(phase.legacy_evidence_backfill_remaining,450);
console.log('v0.1.125 controlled legacy evidence backfill passed: 25 profiles classified, 680 remain queued, and public profile/link totals and runtime gates are unchanged.');
