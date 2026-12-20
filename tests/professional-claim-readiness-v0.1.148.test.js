'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');const api=require('../public/professional-claim-readiness.js');
const root=path.join(__dirname,'..');
assert.strictEqual(api.VERSION,'0.1.148');
assert.strictEqual(api.CATEGORIES.length,15);assert.strictEqual(api.eligibleCategories('individual').length,11);assert.strictEqual(api.eligibleCategories('firm').length,4);
for(const key of ['tax-attorney','cpa','enrolled-agent','afsp-participant','ptin-return-preparer','acceptance-agent','tax-accountant','bookkeeping-payroll-professional','tax-professional','tax-law-firm','accounting-advisory-firm','tax-preparation-firm','acceptance-agent-organization'])assert(api.categoryFor(key));
let r=api.buildChecklist({language:'en',category:'cpa',relationship:'profile-subject',identity_confirmed:true,authority_confirmed:true,current_source_confirmed:true,credential_confirmed:true,scope_reviewed:true,no_taxpayer_information:true});
assert(r.ok&&r.ready_for_human_claim_review);assert(/\$15 per month/.test(r.membership_note));assert(/does not verify/.test(r.membership_note));
r=api.buildChecklist({language:'es',category:'tax-preparation-firm',relationship:'authorized-firm-representative',identity_confirmed:true,no_taxpayer_information:true});
assert(r.ok&&!r.ready_for_human_claim_review&&r.blockers.length===4);assert(/no requieren pago/.test(r.membership_note));
for(const rel of ['public/professional-claim-readiness.html','public/es/professional-claim-readiness.html']){const s=fs.readFileSync(path.join(root,rel),'utf8');assert(/Nothing is submitted|No se envía nada/.test(s));assert(!/<input[^>]+type="file"/i.test(s));assert(/professional-claim-readiness\.js/.test(s));assert(/hreflang="en"/.test(s)&&/hreflang="es"/.test(s));}
const sitemap=fs.readFileSync(path.join(root,'public/sitemap.xml'),'utf8');assert(sitemap.includes('/professional-claim-readiness.html'));assert(sitemap.includes('/es/professional-claim-readiness.html'));
console.log('professional claim readiness v0.1.148: PASS');
