'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');const root=path.join(__dirname,'..');
const pricing=fs.readFileSync(path.join(root,'public/pricing.html'),'utf8');const plans=fs.readFileSync(path.join(root,'public/professional-plans.html'),'utf8');const claim=fs.readFileSync(path.join(root,'public/professional-claim-readiness.html'),'utf8');const es=fs.readFileSync(path.join(root,'public/es/professional-claim-readiness.html'),'utf8');
for(const s of [pricing,plans,claim]){assert(/\$15/.test(s));assert(/\$150/.test(s));}
assert(/Public guidance, supported self-service and AI-assisted tools when enabled, organizers, and professional discovery cost users \$0/.test(pricing));
assert(/Claiming, correcting, disputing, or removing a profile does not require membership/.test(claim));assert(/Reclamar, corregir, disputar o eliminar un perfil no requiere membresía/.test(es));
assert(/Payment does not verify|El pago no verifica/.test(pricing));assert(/Checkout remains closed|pago permanece cerrado/.test(pricing));
console.log('public pricing boundaries v0.1.148: PASS');
