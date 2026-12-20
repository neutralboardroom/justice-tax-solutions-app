const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');
const directory=require('../assets/professional-directory.json');
const links=require('../assets/professional-firm-links.json');
const growth=require('../assets/professional-growth-v0.1.159.json');
const batch=require('../assets/profile-ingestion/profile-candidate-batch-v0.1.159.json');
const added=directory.profiles.filter(p=>p.profile_type==='individual'&&p.build_added_version==='0.1.159');
assert.strictEqual(added.length,25);
assert.strictEqual(directory.profiles.length,1107);
assert.strictEqual(directory.profiles.filter(p=>p.profile_type==='individual').length,979);
assert.strictEqual(directory.profiles.filter(p=>p.profile_type==='firm').length,128);
assert.strictEqual(links.links.length,959);
assert.strictEqual(growth.accepted_new_individuals,25);
assert.strictEqual(growth.accepted_new_firms_or_organizations,1);
assert.strictEqual(growth.accepted_new_professional_organization_links,25);
assert.strictEqual(growth.target_status,'MET');
assert.strictEqual(growth.floor_status,'MET');
assert.strictEqual(batch.duplicateCandidates.length,1);
assert.strictEqual(batch.automaticPublication,false);
const normalized=new Set();
for(const p of directory.profiles.filter(p=>p.profile_type==='individual')){
 const k=p.name.toLowerCase().replace(/[^a-z0-9]/g,'');
 assert(!normalized.has(k),`duplicate normalized name ${p.name}`); normalized.add(k);
}
for(const p of added){
 assert.strictEqual(p.firm_slug,'baker-tilly-us');
 assert(p.source_url.startsWith('https://www.bakertilly.com/contact/directory/'));
 assert.strictEqual(p.claim_status,'unclaimed');
 assert.strictEqual(p.automatic_publication,false);
 assert(fs.existsSync(path.join(root,'public/professionals',`${p.slug}.html`)));
 assert(fs.existsSync(path.join(root,'public/es/profesionales',`${p.slug}.html`)));
 assert(links.links.some(x=>x.professional_slug===p.slug&&x.firm_slug==='baker-tilly-us'&&x.build_added_version==='0.1.159'));
}
assert(directory.profiles.some(p=>p.slug==='baker-tilly-us'&&p.profile_type==='firm'&&p.professional_category==='accounting-advisory-firm'));
console.log('PASS V40 individual-first profile growth v0.1.159');
