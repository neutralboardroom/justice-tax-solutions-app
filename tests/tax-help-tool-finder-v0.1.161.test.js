const assert=require('assert');
const fs=require('fs');
const path=require('path');
const finder=require('../public/tax-help-tool-finder.js');
const root=path.join(__dirname,'..');
assert(finder.TOOLS.length>=18,'tool catalog should materially consolidate the existing organizer set');
for(const t of finder.TOOLS){assert(t.id&&t.cat&&t.en&&t.es&&t.href&&t.descEn&&t.descEs);assert(t.href.startsWith('/'));assert(!/https?:\/\//.test(t.href));}
assert(finder.listTools({language:'en',goal:'refund'}).some(x=>x.id==='refund'));
assert(finder.listTools({language:'es',category:'professional'}).every(x=>x.categoryLabel==='Revisión profesional'));
assert(finder.listTools({language:'en',query:'transcript'}).some(x=>x.id==='transcript'));
const plan=finder.safePlan(['refund','records','refund','bogus'],'en');
assert.deepStrictEqual(plan.tools.map(x=>x.id),['refund','records']);
assert.strictEqual(plan.schema,'jts-tax-tool-plan-v1');
assert.match(plan.privacy,/Do not add SSNs/i);
assert.match(finder.planText(plan),/Local tax-tool plan/);
for(const rel of ['public/tax-help-tool-finder.html','public/es/tax-help-tool-finder.html']){
 const html=fs.readFileSync(path.join(root,rel),'utf8');
 for(const marker of ['data-public-page="true"','data-tax-tool-finder','rel="canonical"','hreflang="en"','hreflang="es"','/app.js','/tax-help-tool-finder.js']) assert(html.includes(marker),`${rel} missing ${marker}`);
 assert(!/<input[^>]+type=["']file["']/i.test(html));
 assert(!/name=["'](?:ssn|itin|ein|amount|password|account)/i.test(html));
}
const center=fs.readFileSync(path.join(root,'public/taxpayer-action-center.html'),'utf8');
assert(center.includes('/tax-help-tool-finder.html'));
assert(center.includes('/es/tax-help-tool-finder.html'));
console.log('PASS tax help tool finder v0.1.161');
