'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');const root=path.join(__dirname,'..');const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
for(const file of ['docs/v0.1.143-current-research-evidence.json','docs/v0.1.143-language-audit.json','docs/v0.1.143-next-version-improvement-list.json'])assert.ok(fs.existsSync(path.join(root,file)),`${file} must remain`);
const b=read('V27_ARTIFACT_BINDING_AND_ROUTING_RECEIPT.json');assert.strictEqual(b.inputArtifact.filename,'justice-tax-solutions-v0.1.143.zip');assert.strictEqual(b.predecessorVersion,'0.1.143');assert.strictEqual(b.productVersion,'0.1.144');assert.strictEqual(b.result,'PASS');
assert.strictEqual(read('package.json').version,'0.1.145');
console.log('Historical v0.1.143 evidence and its exact V27 transition to v0.1.144 remain preserved.');
