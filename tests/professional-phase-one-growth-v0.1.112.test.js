'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const directory=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-directory.json'),'utf8'));
const links=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-firm-links.json'),'utf8'));
const growth=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-growth-current-priority.json'),'utf8'));
const sources=JSON.parse(fs.readFileSync(path.join(root,'docs','v0.1.112-professional-source-records.json'),'utf8'));
assert.strictEqual(directory.version,require(path.join(root,'package.json')).version);assert.strictEqual(links.version,require(path.join(root,'package.json')).version);assert.strictEqual(growth.version,require(path.join(root,'package.json')).version);
const added=directory.profiles.filter(p=>p.build_added_version==='0.1.112'),individuals=added.filter(p=>p.profile_type==='individual'),firms=added.filter(p=>p.profile_type==='firm'),newLinks=links.links.filter(x=>x.build_added_version==='0.1.112');
assert.strictEqual(individuals.length,28);assert.strictEqual(firms.length,8);assert.strictEqual(newLinks.length,28);
for(const p of added){assert.strictEqual(p.primary_region_key,'northern-metro-new-jersey');for(const k of ['name','business_address','public_contact_method','practice_evidence_url','source_url','source_review_date','claim_path','correction_path','dispute_path','removal_path','field_provenance'])assert(p[k],`${p.slug} missing ${k}`);}
assert.strictEqual(sources.profiles.length,28);assert.strictEqual(sources.firms.length,8);assert.strictEqual(sources.excluded_or_deferred.length,8);
assert(directory.profiles.filter(p=>p.profile_type==='individual').length>=467);assert(directory.profiles.filter(p=>p.profile_type==='firm').length>=90);assert(directory.profiles.length>=557);assert(links.links.length>=448);
console.log('Historical v0.1.112 Northern Metro New Jersey batch remains intact: 28 professionals, 8 firms, 28 links.');
