const assert = require('assert');
const email = require('../src/transactionalEmail');
const privacy = require('../src/privacyAssurance');
const commercial = require('../src/commercialTerms');
const policies = require('../src/operationalPolicies');

function memoryStore() {
  const data = {}; let n = 0;
  return {
    hashForAudit(v){ return `hash_${String(v).length}`; },
    list(c,p=null){ const rows=data[c]||[]; return p?rows.filter(p):rows; },
    find(c,p){ return this.list(c).find(p)||null; },
    insert(c,item){ data[c]||=[]; const row={...item,id:item.id||`${c}_${++n}`,created_at:new Date().toISOString(),updated_at:new Date().toISOString()}; data[c].unshift(row); return row; },
    update(c,id,patch){ const row=this.find(c,r=>r.id===id); if(!row) return null; Object.assign(row,patch,{updated_at:new Date().toISOString()}); return row; }
  };
}
(async()=>{
  const store=memoryStore();
  const assurance=privacy.publicAssurance('English');
  assert.ok(assurance.plainDisclosure.includes('original document is not released'));
  const choice=privacy.recordPrivacyChoice(store,{userId:'u1',caseId:'c1',consented:true});
  assert.strictEqual(choice.ai_redacted_analysis_authorized,true);
  assert.strictEqual(privacy.activePrivacyChoice(store,{caseId:'c1'}).id,choice.id);
  const emailResult=await email.sendTransactionalEmail({store,to:'person@example.com',templateKey:'payment_confirmation',portalPath:'/dashboard.html',env:{PUBLIC_BASE_URL:'https://example.com'},fetchImpl:async()=>{throw new Error('must not call fetch without configured provider');}});
  assert.strictEqual(emailResult.result.queued,true);
  const templates=commercial.ensureTemplates(store);
  assert.ok(templates.length>=7);
  const owner={id:'owner1',role:'owner'};
  commercial.approveCommercialTerms(store,{actor:owner,notes:'approved for controlled review'});
  const engagement=commercial.buildEngagement(store,{caseData:{id:'c1',user_id:'u1'},user:{id:'u1'},serviceKey:'tax_notice_action_plan'});
  commercial.acceptEngagement(store,{engagement,user:{id:'u1'},acknowledgments:{scope:true,privacy:true,no_guarantee:true,filing_boundary:true,refund_policy:true}});
  const gate=commercial.checkoutAllowed(store,{caseId:'c1',serviceKey:'tax_notice_action_plan',userId:'u1'}); assert.strictEqual(gate.allowed,false); assert(gate.blockers.some((m)=>/Public-user platform access is free/i.test(m)));
  const readiness=policies.readiness(store);
  assert.strictEqual(readiness.policies.length,5);
  for(const policy of readiness.policies) policies.approvePolicy(store,{policyKey:policy.policy_key,actor:owner});
  assert.strictEqual(policies.readiness(store).all_owner_approved,true);
  console.log('production-foundation tests passed');
})().catch((e)=>{console.error(e);process.exit(1)});
