'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const directory=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-directory.json'),'utf8'));
const links=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-firm-links.json'),'utf8'));
const growth=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-growth-current-priority.json'),'utf8'));
const sources=JSON.parse(fs.readFileSync(path.join(root,'docs','v0.1.114-professional-source-records.json'),'utf8'));
assert.strictEqual(directory.version,require(path.join(root,'package.json')).version);assert.strictEqual(links.version,require(path.join(root,'package.json')).version);assert.strictEqual(growth.version,require(path.join(root,'package.json')).version);assert.match(growth.phase,/Phase Two/);assert.strictEqual(growth.lead_region,'new-york-statewide');
const added=directory.profiles.filter(p=>p.build_added_version==='0.1.114'),individuals=added.filter(p=>p.profile_type==='individual'),firms=added.filter(p=>p.profile_type==='firm'),newLinks=links.links.filter(x=>x.build_added_version==='0.1.114');
assert.strictEqual(individuals.length,24);assert.strictEqual(firms.length,4);assert.strictEqual(newLinks.length,24);
for(const p of added){assert.strictEqual(p.primary_region_key,'new-york-statewide');for(const k of ['name','business_address','public_contact_method','practice_evidence_url','source_url','source_review_date','claim_path','correction_path','dispute_path','removal_path','field_provenance'])assert(p[k],`${p.slug} missing ${k}`);assert.strictEqual(p.claim_status,'unclaimed');assert.strictEqual(p.verification_status,'not independently verified');assert.strictEqual(p.claimability_status,'claim-ready public-information profile');assert((p.state_codes||[]).includes('NY'));}
for(const p of individuals){assert(p.firm_slug);assert(newLinks.some(x=>x.professional_slug===p.slug&&x.firm_slug===p.firm_slug),`${p.slug} missing link`);}
assert.match(growth.phase,/Phase Two/);assert.strictEqual(growth.lead_region,'new-york-statewide');assert.strictEqual(growth.out_of_phase_profiles_added,0);
assert(directory.profiles.filter(p=>p.profile_type==='individual').length>=491);assert(directory.profiles.filter(p=>p.profile_type==='firm').length>=94);assert(directory.profiles.length>=585);assert(links.links.length>=472);assert.strictEqual(sources.profiles.length,24);assert.strictEqual(sources.firms.length,4);assert.strictEqual(sources.excluded_or_deferred.length,7);
console.log('v0.1.114 Phase Two statewide New York profile gate passed: 24 professionals, 4 office-specific firms, 24 links, no out-of-phase additions.');
