'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const directory=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-directory.json'),'utf8'));
const links=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-firm-links.json'),'utf8'));
const growth=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-growth-current-priority.json'),'utf8'));
const sources=JSON.parse(fs.readFileSync(path.join(root,'docs','v0.1.113-professional-source-records.json'),'utf8'));
assert.strictEqual(directory.version,require(path.join(root,'package.json')).version);assert.strictEqual(links.version,require(path.join(root,'package.json')).version);assert.strictEqual(growth.version,require(path.join(root,'package.json')).version);assert.match(growth.phase,/Phase Two/);assert.strictEqual(growth.lead_region,'new-york-statewide');
const added=directory.profiles.filter(p=>p.build_added_version==='0.1.113'),individuals=added.filter(p=>p.profile_type==='individual'),firms=added.filter(p=>p.profile_type==='firm'),newLinks=links.links.filter(x=>x.build_added_version==='0.1.113');
assert.strictEqual(individuals.length,25);assert.strictEqual(firms.length,2);assert.strictEqual(newLinks.length,25);
const slugs=new Set();for(const p of directory.profiles){assert(!slugs.has(p.slug),`duplicate ${p.slug}`);slugs.add(p.slug);}
for(const p of added){assert.strictEqual(p.primary_region_key,'nyc-connected-connecticut');for(const k of ['name','business_address','public_contact_method','practice_evidence_url','source_url','source_review_date','claim_path','correction_path','dispute_path','removal_path','field_provenance'])assert(p[k],`${p.slug} missing ${k}`);assert(/^https:\/\//.test(p.public_contact_method));assert(/^https:\/\//.test(p.practice_evidence_url));assert.strictEqual(p.claim_status,'unclaimed');assert.strictEqual(p.verification_status,'not independently verified');assert.strictEqual(p.claimability_status,'claim-ready public-information profile');}
for(const p of individuals){assert(p.firm_slug);assert(newLinks.some(x=>x.professional_slug===p.slug&&x.firm_slug===p.firm_slug),`${p.slug} missing link`);}
assert(directory.profiles.filter(p=>p.profile_type==='individual').length>=467);assert(directory.profiles.filter(p=>p.profile_type==='firm').length>=90);assert(directory.profiles.length>=557);assert(links.links.length>=448);assert.strictEqual(sources.profiles.length,25);assert.strictEqual(sources.firms.length,2);assert.strictEqual(sources.excluded_or_deferred.length,7);
console.log('v0.1.113 Phase One completion profile gate passed: 25 NYC-connected Connecticut professionals, 2 firms, 25 links, no out-of-phase additions.');
