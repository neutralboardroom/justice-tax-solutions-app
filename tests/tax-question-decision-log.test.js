'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const tool=require('../public/tax-question-decision-log.js');
const packet=tool.buildPacket({
  language:'en',topic:'2025 notice questions',tax_years:'2025',agency:'IRS',
  entry_question_1:'Which transcript should I request?',entry_status_1:'open',entry_basis_1:'official_source',entry_source_1:'IRS transcript page',entry_options_1:'Account transcript\nReturn transcript',entry_reviewer_1:'agency',entry_next_1:'Check the official transcript description',
  entry_question_2:'Should I amend the return?',entry_status_2:'review',entry_basis_2:'user_assumption',entry_source_2:'My notes',entry_reviewer_2:'cpa',entry_decision_2:'Wait until the wage transcript is reviewed',entry_next_2:'Bring the transcript to a CPA'
});
assert.strictEqual(packet.ok,true);
assert.strictEqual(packet.packet_schema,'jts.taxQuestionDecisionLog.v1');
assert.deepStrictEqual(packet.tax_years,[2025]);
assert.strictEqual(packet.question_entry_details.length,2);
assert(packet.questions_to_resolve.includes('Which transcript should I request?'));
assert(packet.decisions_recorded.some(x=>x.includes('Wait until')));
assert(packet.professional_review_flags.some(x=>x.includes('CPA')));
assert(tool.packetText(packet).includes('Tax Question & Decision Log'));
const es=tool.buildPacket({language:'es',entry_question_1:'¿Qué falta?',entry_status_1:'open',entry_basis_1:'unknown',entry_reviewer_1:'self'});
assert.strictEqual(es.ok,true);assert(tool.packetText(es).includes('Registro de preguntas y decisiones tributarias'));
assert.strictEqual(tool.buildPacket({entry_question_1:'SSN: 123-45-6789'}).ok,false);
assert.strictEqual(tool.buildPacket({entry_question_1:''}).ok,false);
const html=fs.readFileSync(path.join(__dirname,'../public/tax-question-decision-log.html'),'utf8');
for(const id of ['tax-question-decision-form','tax-question-decision-status','tax-question-decision-output','tax-question-decision-save','tax-question-decision-load','tax-question-decision-clear','tax-question-decision-download-text','tax-question-decision-download-json','tax-question-decision-print'])assert(html.includes(`id="${id}"`),`missing ${id}`);
assert(html.includes('data-public-page="true"'));assert(html.includes('/app.js'));assert(html.includes('/tax-question-decision-log.js'));assert(html.includes('does not answer'));
console.log('Tax Question & Decision Log tests passed.');
