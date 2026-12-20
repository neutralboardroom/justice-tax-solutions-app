const assert=require('assert');
const fs=require('fs');
const path=require('path');
const tool=require('../public/tax-case-readiness-snapshot.js');

const action={action_file_schema:'jts.taxActionFile.v1',title:'Action file',tax_years:['2024'],agencies:['IRS'],topics:['Notice review'],available_records:['Filed return'],missing_records:['Wage statement'],questions:['Which amount controls?'],stated_dates:['2026-08-20'],evidence_entries:['Payment receipt'],communication_entries:['Agency call follow-up'],decision_entries:['Whether to amend'],professional_review_flags:['Review penalty issue'],conflicts:['Record conflict'],ordered_next_steps:['Verify notice date'],actions_already_recorded:['Saved envelope'],source_packets:[]};
const a=tool.adaptLocalPacket(action,'action.json');
assert.strictEqual(a.ok,true);assert.strictEqual(a.adapter.id,'tax-action-file-v1');assert.deepStrictEqual(a.prefill.tax_years,['2024']);assert(a.prefill.records_missing.includes('Wage statement'));assert(a.prefill.professional_review_flags.includes('Record conflict'));assert.strictEqual(a.source.import_disposition,'labels-prefilled-for-user-review-not-verified');

const handoff={handoff_schema:'jts.taxPreparationHandoffSummary.v1',title:'Handoff',tax_years:['2023'],agencies:['NYS DTF'],topics:['State notice'],purpose:'Prepare for review',context:'General context',unresolved_questions:['What record is missing?'],missing_records:['IT-201 copy'],review_flags:['Professional review'],next_actions:['Find return']};
const h=tool.adaptLocalPacket(handoff,'handoff.json');assert.strictEqual(h.ok,true);assert.strictEqual(h.adapter.id,'tax-preparation-handoff-v1');assert(h.prefill.objectives.includes('Prepare for review'));

const evidence={packet_schema:'jts.taxDocumentEvidenceIndex.v1',topic:'Evidence index',tax_years:['2022'],agency:'IRS',available_records:['Transcript'],missing_records:['Receipt'],questions_to_verify:['Which period?'],stated_dates:['2026-08-01'],document_entries:['Transcript — available'],follow_up_actions:['Request receipt'],professional_review_flags:['Verify source']};
const e=tool.adaptLocalPacket(evidence,'evidence.json');assert.strictEqual(e.ok,true);assert.strictEqual(e.adapter.id,'tax-document-evidence-index-v1');assert(e.prefill.proof_items.includes('Transcript — available'));

const question={packet_schema:'jts.taxQuestionDecisionLog.v1',topic:'Decision log',tax_years:['2025'],questions_to_resolve:['Is an amendment needed?'],decisions_recorded:['No final decision'],follow_up_actions:['Review return'],professional_review_flags:['Confirm treatment']};
const q=tool.adaptLocalPacket(question,'questions.json');assert.strictEqual(q.ok,true);assert.strictEqual(q.adapter.id,'tax-question-decision-log-v1');assert(q.prefill.open_decisions.includes('No final decision'));

const records={generated_at:'2026-08-03T00:00:00Z',tax_years:['2021'],readiness:{key:'needs-work'},available_records:['Return'],missing_records:['W-2'],questions_to_resolve:['Which employer?'],action_steps:['Request W-2'],professional_review_flags:['Multiple years'],input:{path:'Individual return'}};
const r=tool.adaptLocalPacket(records,'records.json');assert.strictEqual(r.ok,true);assert.strictEqual(r.adapter.id,'tax-records-readiness-v1');assert(r.prefill.next_actions.includes('Request W-2'));

const notice={generated_at:'2026-08-03T00:00:00Z',input:{notice_date:'2026-07-20',response_date:'2026-08-20'},date_assessment:{label:'Plan now',detail:'Verify the original notice.'},summary:{agency:'IRS',tax_period:'2024',issue:'Balance question',requested_action:'Prepare response'},checklist:['Read every page'],documents:['Return copy'],questions:['Which amount?'],response_outline:['State supported facts']};
const n=tool.adaptLocalPacket(notice,'notice.json');assert.strictEqual(n.ok,true);assert.strictEqual(n.adapter.id,'tax-notice-response-v1');assert(n.prefill.important_dates.includes('2026-08-20'));

assert.strictEqual(tool.adaptLocalPacket({schema:'unknown'},'x.json').ok,false);
assert.strictEqual(tool.adaptLocalPacket({...action,questions:['SSN: 123-45-6789']},'unsafe.json').ok,false);
const merged=tool.mergeLineValues('Return\nReceipt',['receipt','Transcript']);assert.strictEqual(merged,'Return\nReceipt\nTranscript');
const snapshot=tool.buildSnapshot({...a.prefill,imported_sources:JSON.stringify([a.source])});assert.strictEqual(snapshot.ok,true);assert.strictEqual(snapshot.summary.imported_source_packet_count,1);assert(snapshot.attention_groups.some(x=>x.id==='import-review'));assert(snapshot.limitations.some(x=>/imported packets/i.test(x)));
const html=fs.readFileSync(path.join(__dirname,'../public/tax-case-readiness-snapshot.html'),'utf8');assert.match(html,/Import local JTS packet/);assert.match(html,/Nothing is uploaded, verified, or treated as complete/);assert.match(html,/id="imported_sources"/);
const registry=require('../assets/tax-case-readiness-snapshot-sources.json');assert.strictEqual(registry.version,'0.1.142');assert.strictEqual(registry.adapter_controls.prefill_only,true);assert.strictEqual(registry.adapter_controls.automatic_snapshot_creation,false);assert.strictEqual(registry.supported_local_packet_adapters.length,22);
console.log('v0.1.129 readiness-adapter gate passed: six local packet adapters prefill reviewable labels only, reject sensitive identifiers, retain source labels, and do not imply completeness or upload data.');
