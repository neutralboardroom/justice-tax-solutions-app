'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const directory=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-directory.json'),'utf8'));
const links=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-firm-links.json'),'utf8'));
const sources=JSON.parse(fs.readFileSync(path.join(root,'docs','v0.1.108-professional-source-records.json'),'utf8'));
assert.strictEqual(directory.version,require(path.join(root,'package.json')).version);assert.strictEqual(links.version,require(path.join(root,'package.json')).version);
const added=directory.profiles.filter(p=>p.build_added_version==='0.1.108'),individuals=added.filter(p=>p.profile_type==='individual'),firms=added.filter(p=>p.profile_type==='firm'),newLinks=links.links.filter(x=>x.build_added_version==='0.1.108');
assert.strictEqual(individuals.length,42);assert.strictEqual(firms.length,9);assert.strictEqual(newLinks.length,42);
for(const p of added){assert.strictEqual(p.primary_region_key,'brooklyn');for(const k of ['name','business_address','public_contact_method','practice_evidence_url','source_url','source_review_date','claim_path','correction_path','dispute_path','removal_path','field_provenance'])assert(p[k],`${p.slug} missing ${k}`);assert(/^https:\/\//.test(p.public_contact_method));assert(/^https:\/\//.test(p.practice_evidence_url));assert.strictEqual(p.claim_status,'unclaimed');assert.strictEqual(p.verification_status,'not independently verified');}
for(const p of individuals){assert(p.firm_slug,`${p.slug} missing firm_slug`);assert(newLinks.some(x=>x.professional_slug===p.slug&&x.firm_slug===p.firm_slug),`${p.slug} missing link`);}
assert.strictEqual(sources.version,'0.1.108');assert.strictEqual(sources.profiles.length,42);assert.strictEqual(sources.firms.length,9);
console.log('v0.1.108 Phase One historical profile gate passed: 42 Brooklyn professionals, 9 firms, 42 links.');
