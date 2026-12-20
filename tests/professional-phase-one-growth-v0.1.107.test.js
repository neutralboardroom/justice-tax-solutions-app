'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const directory=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-directory.json'),'utf8')),links=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-firm-links.json'),'utf8'));
assert.strictEqual(directory.version,require(path.join(root,'package.json')).version);assert.strictEqual(links.version,require(path.join(root,'package.json')).version);
const added=directory.profiles.filter(p=>p.build_added_version==='0.1.107'),individuals=added.filter(p=>p.profile_type==='individual'),firms=added.filter(p=>p.profile_type==='firm'),newLinks=links.links.filter(x=>x.build_added_version==='0.1.107');
assert.strictEqual(individuals.length,36);assert.strictEqual(firms.length,5);assert.strictEqual(newLinks.length,36);
const allowed=new Set(['brooklyn','manhattan','queens','bronx','northern-metro-new-jersey','nyc-connected-connecticut']),counts={};
for(const p of individuals){assert(allowed.has(p.primary_region_key));counts[p.primary_region_key]=(counts[p.primary_region_key]||0)+1;for(const k of ['name','credential_label','business_address','public_contact_method','practice_evidence_url','source_url','source_review_date','photo_position','claim_path','correction_path','dispute_path','removal_path','field_provenance'])assert(p[k],`${p.slug} missing ${k}`);assert(/^https:\/\//.test(p.public_contact_method));assert(/^https:\/\//.test(p.practice_evidence_url));assert.strictEqual(p.claim_status,'unclaimed');assert.strictEqual(p.verification_status,'not independently verified');assert(newLinks.some(x=>x.professional_slug===p.slug&&x.firm_slug===p.firm_slug));}
assert.deepStrictEqual(counts,{bronx:3,manhattan:32,queens:1});
assert(directory.profiles.filter(p=>p.profile_type==='individual').length>=292);assert(directory.profiles.filter(p=>p.profile_type==='firm').length>=50);assert(directory.profiles.length>=342);assert(links.links.length>=273);
console.log('v0.1.107 historical Phase One gate passed: 36 professionals, 5 firms, 36 links, no historical batch drift.');
