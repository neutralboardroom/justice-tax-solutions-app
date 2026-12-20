const assert = require('assert');
const fs = require('fs');
const path = require('path');
const organizer = require('../public/filing-extension-payment-coordination-organizer.js');
const root = path.join(__dirname, '..');
const plan = organizer.buildPlan({language:'en',filingTypes:['individual'],questions:['extension-method','payment-separation'],jurisdiction:'federal and New York',notes:'confirm separate records'});
assert.strictEqual(plan.ok, true);
assert.strictEqual(plan.confirmations.noTaxCalculation, true);
assert.strictEqual(plan.confirmations.noDeadlineDecision, true);
assert.strictEqual(plan.confirmations.noExtensionSubmission, true);
assert.strictEqual(plan.confirmations.noPaymentSubmission, true);
assert.strictEqual(plan.confirmations.noAccountAccess, true);
assert.strictEqual(plan.confirmations.noNetworkTransfer, true);
assert(plan.officialSources.includes('https://www.irs.gov/taxtopics/tc304'));
assert(organizer.text(plan).includes('separate issues'));
const unsafe = organizer.buildPlan({language:'en',filingTypes:['individual'],questions:['payment-separation'],notes:'SSN 123-45-6789 and $500.00'});
assert.strictEqual(unsafe.ok, false);
for (const rel of ['public/filing-extension-payment-coordination-organizer.html','public/es/filing-extension-payment-coordination-organizer.html']) {
  const html=fs.readFileSync(path.join(root,rel),'utf8');
  assert(html.includes('data-public-page="true"'));
  assert(html.includes('rel="canonical"'));
  assert(html.includes('hreflang="en"'));
  assert(html.includes('hreflang="es"'));
  assert(html.includes('/app.js'));
  assert(html.includes('/filing-extension-payment-coordination-organizer.js'));
  assert(html.includes('https://www.irs.gov/taxtopics/tc304'));
  assert(!/<input[^>]+type=["']file["']/i.test(html));
}
console.log('PASS filing extension and payment coordination organizer v0.1.159');
