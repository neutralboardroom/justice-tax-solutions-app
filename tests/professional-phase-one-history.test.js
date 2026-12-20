'use strict';
const assert=require('assert'); const fs=require('fs'); const path=require('path');
const root=path.join(__dirname,'..'); const directory=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-directory.json'),'utf8')); const links=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-firm-links.json'),'utf8'));
const legacy=directory.profiles.filter(p=>p.build_added_version==='0.1.101'&&p.profile_type==='individual'); assert.strictEqual(legacy.length,36,'v0.1.101 profile batch must remain intact');
const legacyLinks=links.links.filter(x=>x.build_added_version==='0.1.101'); assert.strictEqual(legacyLinks.length,36,'v0.1.101 firm links must remain intact');
for(const p of legacy) assert(legacyLinks.some(x=>x.professional_slug===p.slug&&x.firm_slug===p.firm_slug));
console.log('v0.1.101 Phase One profile and firm-link history remains intact.');
