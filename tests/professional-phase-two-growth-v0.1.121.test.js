'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),read=(p)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const directory=read('assets/professional-directory.json'),links=read('assets/professional-firm-links.json'),priority=read('assets/professional-growth-current-priority.json'),phase=read('assets/professional-growth-phase-two.json'),records=read('docs/v0.1.121-professional-source-records.json'),currentVersion=require(path.join(root,'package.json')).version;
const newProfiles=directory.profiles.filter(x=>x.build_added_version==='0.1.121'), people=newProfiles.filter(x=>x.profile_type==='individual'), firms=newProfiles.filter(x=>x.profile_type==='firm'), newLinks=links.links.filter(x=>x.build_added_version==='0.1.121');
assert.strictEqual(directory.version,currentVersion); assert.strictEqual(links.version,currentVersion); assert.strictEqual(priority.version,currentVersion); assert.strictEqual(phase.version,currentVersion);
assert.strictEqual(people.length,25); assert.strictEqual(firms.length,3); assert.strictEqual(newLinks.length,25);
assert.strictEqual(directory.profiles.filter(x=>x.profile_type==='individual').length,662); assert.strictEqual(directory.profiles.filter(x=>x.profile_type==='firm').length,114); assert.strictEqual(directory.profiles.length,776); assert.strictEqual(links.links.length,643);
const slugs=new Set(directory.profiles.map(x=>x.slug)); assert.strictEqual(slugs.size,directory.profiles.length);
for(const p of people){
 assert.strictEqual(p.primary_region_key,'new-york-statewide'); assert.strictEqual(p.claim_status,'unclaimed'); assert.strictEqual(p.verification_status,'not independently verified'); assert.strictEqual(p.firm_link_status,'linked');
 assert.strictEqual(p.source_tier,'tier-2-first-party'); assert.strictEqual(p.practice_evidence_status,'individual-specific-first-party'); assert.strictEqual(p.confidence_level,'high'); assert.strictEqual(p.official_licensing_data_supported,false);
 assert(p.county); assert(/^https:\/\//.test(p.source_url)); assert(p.practice_evidence_url); assert(p.field_provenance&&p.field_provenance.practice_evidence); assert(!/participating|available for inquiries/i.test(p.summary));
 assert(newLinks.some(x=>x.professional_slug===p.slug&&x.firm_slug===p.firm_slug));
}
for(const f of firms){ assert.strictEqual(f.source_tier,'tier-2-first-party'); assert.strictEqual(f.practice_evidence_status,'firm-specific-first-party'); assert(f.county); }
assert.strictEqual(priority.version,currentVersion); assert.strictEqual(priority.out_of_phase_profiles_added,0);
assert.strictEqual(records.included_individuals,25); assert.strictEqual(records.included_firms,3); assert.strictEqual(records.duplicates_prevented_or_merged,2); assert.strictEqual(records.individual_specific_practice_evidence_percent_new_public_profiles,100); assert.strictEqual(records.official_licensing_data_support_percent_new_public_profiles,0);
assert.strictEqual(phase.individuals_added,195); assert.strictEqual(phase.firms_added,24); assert.strictEqual(phase.relationships_added,195);
assert.strictEqual(directory.profiles.find(x=>x.slug==='cara-e-rossi').firm_slug,'freed-maxick-rochester-office'); assert.strictEqual(directory.profiles.find(x=>x.slug==='cara-e-rossi').county,'Monroe County');
const directoryHtml=fs.readFileSync(path.join(root,'public','professional-directory.html'),'utf8');
const appJs=fs.readFileSync(path.join(root,'public','app.js'),'utf8');
const directoryModule=fs.readFileSync(path.join(root,'src','professionalDirectory.js'),'utf8');
assert(/id="professional-directory-county"/.test(directoryHtml)); assert(/id="professional-directory-evidence"/.test(directoryHtml));
assert(/county/.test(appJs)&&/practice_evidence_status/.test(appJs));
assert(/source-derived-not-classified/.test(directoryModule));
const queue=read('assets/profile-ingestion/attorney-enrichment-queue-v0.1.121.json'); assert(queue.candidates.length>=15); assert(queue.candidates.every(x=>x.publication_status==='review'));
console.log('v0.1.121 Phase Two profile gate passed: 25 source-complete individuals, 3 office firms, 25 links, 100% individual practice evidence, zero unsupported attorney publication, and preserved historical batch evidence within current cumulative totals.');
