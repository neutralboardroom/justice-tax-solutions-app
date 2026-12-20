const assert=require('assert');
const fs=require('fs');
const path=require('path');
const organizer=require('../public/refund-status-missing-refund-organizer.js');
const root=path.join(__dirname,'..');
const plan=organizer.buildPlan({language:'en',scopes:['federal','state-local'],situations:['delayed','issued-not-received'],questions:['official-status-route','trace-route','state-counterpart'],filingMethod:'e-filed',jurisdiction:'federal and New York',notes:'confirm official status route and records to keep'});
assert.strictEqual(plan.ok,true);
assert.strictEqual(plan.confirmations.noRefundCalculation,true);
assert.strictEqual(plan.confirmations.noRefundDatePrediction,true);
assert.strictEqual(plan.confirmations.noRefundTraceSubmission,true);
assert.strictEqual(plan.confirmations.noAgencyContact,true);
assert.strictEqual(plan.confirmations.noAccountAccess,true);
assert.strictEqual(plan.confirmations.noNetworkTransfer,true);
assert(plan.officialSources.includes('https://www.irs.gov/refunds'));
assert(plan.officialSources.some(x=>x.includes('state-government-websites')));
assert(organizer.text(plan).includes('does not calculate a refund'));
for(const bad of [
 {language:'en',scopes:['federal'],situations:['delayed'],questions:['official-status-route'],notes:'SSN 123-45-6789'},
 {language:'en',scopes:['federal'],situations:['delayed'],questions:['official-status-route'],notes:'refund is $2500.00'},
 {language:'en',scopes:['federal'],situations:['direct-deposit-issue'],questions:['bank-route'],notes:'routing number 123456789'}
]) assert.strictEqual(organizer.buildPlan(bad).ok,false);
for(const rel of ['public/refund-status-missing-refund-organizer.html','public/es/refund-status-missing-refund-organizer.html']){
 const html=fs.readFileSync(path.join(root,rel),'utf8');
 assert(html.includes('data-public-page="true"'));
 assert(html.includes('rel="canonical"'));
 assert(html.includes('hreflang="en"'));
 assert(html.includes('hreflang="es"'));
 assert(html.includes('/app.js'));
 assert(html.includes('/refund-status-missing-refund-organizer.js'));
 assert(html.includes('https://www.irs.gov/refunds'));
 assert(!/<input[^>]+type=["']file["']/i.test(html));
}
console.log('PASS refund status and missing refund organizer v0.1.160');
