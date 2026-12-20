'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');const root=path.join(__dirname,'..');
for(const rel of ['BUILDER_SELECTION_DECLARATION.json','PRODUCT_WORK_ORDER.json','COMPREHENSIVE_BUILD_IMPROVEMENT_RECEIPT.json','V29_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json']){const d=JSON.parse(fs.readFileSync(path.join(root,rel),'utf8'));assert.strictEqual(d.authorityPacketId,'SJP-LMP-UNIVERSAL-ONE-STEP-2026-08-05-V29-COMPACT-CONTINUATION-FULL-SOURCE');assert.strictEqual(d.ownerRuleCanonicalSha256,'ad05f8c4f5ae2eeb831b3dd2440623582cf998827308e46bd27c7ea8102f8653');assert.strictEqual(d.ownerRuleCount,111);}
const b=JSON.parse(fs.readFileSync(path.join(root,'BUILDER_SELECTION_DECLARATION.json'),'utf8'));assert.strictEqual(b.inputArtifacts[0].sha256,'206f43b1390b9719afd8697dec5618476f6ac24e4ef64b7835a6eb7217984950');assert.strictEqual(b.artifactMode,'FULL_PRODUCT_ZIP');
console.log('V29 binding v0.1.148: PASS');
