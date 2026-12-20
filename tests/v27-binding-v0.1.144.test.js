'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');const root=path.join(__dirname,'..');const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const b=read('V27_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json');const AUTH='SJP-LMP-UNIVERSAL-ONE-STEP-2026-08-05-V27-RISK-BOUNDED-CURRENT-RESEARCH',SHA='8342318ae279cd98f37e4fb035e7643cf5f362ef50a9e041e20b8c4629a96e2e';
assert.strictEqual(b.authorityPacketId,AUTH);assert.strictEqual(b.ownerRuleCanonicalSha256,SHA);assert.strictEqual(b.ownerRuleCount,92);assert.strictEqual(b.predecessorVersion,'0.1.143');assert.strictEqual(b.productVersion,'0.1.144');assert.strictEqual(b.result,'PASS');
for(const f of ['docs/v0.1.144-release-notes.md','docs/v0.1.144-qualification-report.json','assets/professional-growth-v0.1.144.json'])assert(fs.existsSync(path.join(root,f)),`${f} missing`);
assert.strictEqual(read('package.json').version,'0.1.145');assert.strictEqual(read('COMPREHENSIVE_BUILD_IMPROVEMENT_RECEIPT.json').authorityPacketId,'SJP-LMP-UNIVERSAL-ONE-STEP-2026-08-05-V29-COMPACT-CONTINUATION-FULL-SOURCE');
console.log('Historical V27 v0.1.144 authority and release evidence remain preserved under current V29 authority.');
