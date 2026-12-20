'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');const p=(...x)=>path.join(root,...x);
const snap=JSON.parse(fs.readFileSync(p('docs','cooperation','v0.1.114-capability-snapshot.json'),'utf8'));
const handoff=JSON.parse(fs.readFileSync(p('docs','cooperation','v0.1.114-control-center-handoff.json'),'utf8'));
const portfolio=JSON.parse(fs.readFileSync(p('docs','v0.1.114-innovation-portfolio.json'),'utf8'));
const schema=JSON.parse(fs.readFileSync(p('docs','cooperation','device-only-tax-source-question-cross-reference','input-output-schema.json'),'utf8'));
const fixtures=JSON.parse(fs.readFileSync(p('docs','cooperation','device-only-tax-source-question-cross-reference','synthetic-fixtures.json'),'utf8'));
assert.strictEqual(snap.target_portal,'Justice Tax Solutions');assert.strictEqual(snap.target_version,'0.1.114');assert.match(snap.scope,/legal portals only/i);
const levels=new Set(snap.evidence_levels);for(const x of ['EXACT_TARGET_VERIFIED','EXACT_SOURCE_VERIFIED','OWNER_RECORDED','PROPOSED','REJECTED','STALE_REVIEW_REQUIRED'])assert(levels.has(x));
for(const item of snap.inbound_review){assert(item.capability_id&&item.source_portal&&item.source_evidence_level&&item.decision&&item.target_adaptation&&item.next_review_trigger);assert(levels.has(item.source_evidence_level));}
assert(snap.outbound_contributions.some(x=>x.capability_id==='legal-device-only-source-question-cross-reference-v1'));for(const v of Object.values(snap.confidentiality_confirmation))assert.strictEqual(v,false);
const raw=JSON.stringify(snap).toLowerCase();for(const sector of ['smarter money','smarter health','smarter property'])assert(raw.includes(sector));assert(!raw.includes('123-45-6789'));assert(!raw.includes('bank account number'));
assert.strictEqual(handoff.directory_counts.profiles,585);assert.strictEqual(handoff.cooperation.confidential_data_included,false);
assert.deepStrictEqual(new Set(portfolio.candidates.map(x=>x.class)),new Set(['incremental','adjacent','foundational']));assert(portfolio.candidates.some(x=>x.decision==='implement'));assert(portfolio.candidates.some(x=>x.decision==='reject'));
assert.strictEqual(schema.capability_id,'legal-device-only-source-question-cross-reference-v1');assert(schema.prohibited_behaviors.includes('source authentication'));assert(fixtures.fixtures.some(x=>x.expected&&x.expected.blocked===true));
for(const f of ['README.md','input-output-schema.json','synthetic-fixtures.json','integration-checklist.md','privacy-accessibility-boundaries.md'])assert(fs.existsSync(p('docs','cooperation','device-only-tax-source-question-cross-reference',f)),`missing ${f}`);
console.log('v0.1.114 cooperative innovation gate passed: evidence levels, inbound decisions, outbound source-question package, legal-only scope, and confidentiality verified.');
