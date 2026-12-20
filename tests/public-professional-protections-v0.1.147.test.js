'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pricing = fs.readFileSync(path.join(root, 'public', 'pricing.html'), 'utf8');
const plans = fs.readFileSync(path.join(root, 'public', 'professional-plans.html'), 'utf8');
const terms = fs.readFileSync(path.join(root, 'public', 'terms.html'), 'utf8');
const professionals = fs.readFileSync(path.join(root, 'public', 'tax-professionals.html'), 'utf8');
assert.match(pricing, /Free for public users/i);
assert.match(pricing, /Tax professionals and organizations pay for membership/i);
assert.match(plans, /AFSP participants/);
assert.match(plans, /PTIN preparers/);
assert.match(plans, /acceptance agents/);
assert.match(terms, /does not by itself create an attorney-client, accountant-client, preparer-client/i);
assert.match(terms, /Payment does not verify identity, authority/i);
assert.match(terms, /Nothing in these terms excludes liability that cannot lawfully be excluded/i);
for (const label of ['Annual Filing Season Program Participant','PTIN Tax Return Preparer','Enrolled Retirement Plan Agent','Enrolled Actuary','IRS Acceptance Agent or Certified Acceptance Agent','Bookkeeping or Payroll Tax Professional']) {
  assert(professionals.includes(label), `missing public role option ${label}`);
}
console.log('v0.1.147 public pricing, category, and protection copy passed.');
