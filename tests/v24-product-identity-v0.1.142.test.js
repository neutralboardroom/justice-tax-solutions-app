'use strict';
const assert=require('assert'); const cp=require('child_process'); const fs=require('fs'); const path=require('path'); const root=path.join(__dirname,'..');
const dec=JSON.parse(fs.readFileSync(path.join(root,'BUILDER_SELECTION_DECLARATION.json'),'utf8')); assert.strictEqual(dec.selected_role,'PRODUCT_WORKER'); assert.strictEqual(dec.selected_product_id,'justice-tax-solutions'); assert.strictEqual(dec.selected_workflow,'EXISTING_LIVE_PRODUCT_UPGRADE'); assert.strictEqual(dec.routing_confidence,'HIGH'); assert.deepStrictEqual(dec.ambiguities,[]);
const clo=JSON.parse(fs.readFileSync(path.join(root,'V24_PRODUCT_IDENTITY_CLOSURE.json'),'utf8')); assert.strictEqual(clo.predecessor.sha256,'24e5cfd9510f62a77b5b7f77bffc889f76cf2575f82a3379745408544b128253'); assert.strictEqual(clo.authority.sha256,'3246e0cfb62aa75ecca4d18fe1a907fbbde2f1d98a5872f0545b1524330207c7');
cp.execFileSync('python3',[path.join(root,'tools','validate_v24_product_identity.py')],{stdio:'pipe'});
console.log('v0.1.142 V24 product identity tests passed');
