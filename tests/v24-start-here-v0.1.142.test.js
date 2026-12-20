'use strict';
const assert=require('assert'); const fs=require('fs'); const path=require('path'); const {buildStartHere,PRODUCT}=require('../src/v24StartHere');
assert.strictEqual(PRODUCT.productId,'justice-tax-solutions');
const model=buildStartHere({env:{},language:'en'}); assert.strictEqual(model.version,'0.1.142'); assert.strictEqual(model.role,'PRODUCT_WORKER'); assert.strictEqual(model.workflow,'EXISTING_LIVE_PRODUCT_UPGRADE'); assert.strictEqual(model.public_user_platform_price_cents,0); assert(model.paths.length>=6); assert(Object.values(model.provider_capabilities_closed).every(Boolean));
const es=buildStartHere({env:{},language:'es'}); assert.strictEqual(es.language,'es'); assert.match(es.rule,/cerrados/);
const html=fs.readFileSync(path.join(__dirname,'..','public','start-here.html'),'utf8'); assert.match(html,/Public-user platform access is free/); assert.match(html,/\$15\/month/); assert.match(html,/Pagos, IA/);
console.log('v0.1.142 V24 Start Here tests passed');
