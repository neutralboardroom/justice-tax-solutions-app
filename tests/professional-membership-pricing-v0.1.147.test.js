'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const pricing = require('../src/professionalMembershipPricing');

assert.strictEqual(pricing.VERSION, '0.1.147');
assert.strictEqual(pricing.USER_PLATFORM_PRICE_CENTS, 0);
assert.strictEqual(pricing.INDIVIDUAL_MONTHLY_CENTS, 1500);
assert.strictEqual(pricing.INDIVIDUAL_ANNUAL_CENTS, 15000);
assert.strictEqual(pricing.membershipQuote({ seats: 1, interval: 'monthly' }).total_cents, 1500);
assert.strictEqual(pricing.membershipQuote({ seats: 1, interval: 'annual' }).total_cents, 15000);
const closed = pricing.publicPricingModel({});
assert.strictEqual(closed.professionals.checkout_enabled, false);
assert.strictEqual(closed.attorneys, closed.professionals);
assert(closed.professionals.supported_claimable_categories.length >= 15);
assert(closed.professionals.supported_claimable_categories.some((item) => item.key === 'afsp-participant'));
assert(closed.professionals.supported_claimable_categories.some((item) => item.key === 'acceptance-agent-organization'));
const opened = pricing.publicPricingModel({ STRIPE_SECRET_KEY:'x', STRIPE_WEBHOOK_SECRET:'y', PRODUCTION_PAYMENT_CONFIGURED:'true', PROFESSIONAL_MEMBERSHIP_CHECKOUT_ENABLED:'true', OWNER_APPROVED_PROFESSIONAL_MEMBERSHIP_PRICING:'true' });
assert.strictEqual(opened.professionals.checkout_enabled, true);
const root = path.join(__dirname, '..');
const asset = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'professional-plan-readiness.json'), 'utf8'));
assert.strictEqual(asset.approved_model.individual_tax_professional.monthly_cents, 1500);
assert.strictEqual(asset.claimable_category_policy.all_supported_categories_claimable, true);
assert.strictEqual(asset.claimable_category_policy.payment_required_to_claim_or_correct, false);
for (const file of ['pricing.html','professional-plans.html']) {
  const html = fs.readFileSync(path.join(root, 'public', file), 'utf8');
  assert.match(html, /\$15\/month|\$15 per month/);
  assert.match(html, /tax professional/i);
  assert.match(html, /Payment does not verify|payment does not verify/i);
}
console.log('v0.1.147 professional membership pricing passed.');
