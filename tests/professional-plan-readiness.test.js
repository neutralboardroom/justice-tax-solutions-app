'use strict';
const assert=require('assert'); const fs=require('fs'); const path=require('path');
const root=path.join(__dirname,'..'); const p=JSON.parse(fs.readFileSync(path.join(root,'assets','professional-plan-readiness.json'),'utf8'));
assert.strictEqual(p.version,'0.1.147'); assert.strictEqual(p.pricing_approved,true); assert.strictEqual(p.checkout_enabled,false); assert.strictEqual(p.subscriptions_enabled,false); assert.strictEqual(p.inquiry_routing_enabled,false); assert.strictEqual(p.paid_ranking_enabled,false); assert.strictEqual(p.public_user_platform_price_cents,0);
assert.strictEqual(p.approved_model.individual_attorney.monthly_cents,1500); assert.strictEqual(p.approved_model.individual_attorney.annual_cents,15000); assert.deepStrictEqual(p.approved_model.firm.discounts.map(x=>x.discount_percent),[10,15,20,25]);
const html=fs.readFileSync(path.join(root,'public','professional-plans.html'),'utf8'); assert.match(html,/\$15\/month/); assert.match(html,/\$150\/year/); assert.match(html,/Checkout and subscriptions are not active until provider evidence passes/); assert.match(html,/No inquiry, client, ranking, revenue, or result is guaranteed/i);
console.log('Professional pricing is approved and provider activation remains fail-closed.');
