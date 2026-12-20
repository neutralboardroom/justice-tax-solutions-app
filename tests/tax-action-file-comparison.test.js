'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const tool=require('../public/tax-action-file-builder.js');
const older={
  action_file_schema:'jts.taxActionFile.v1',language:'en',title:'Earlier file',general_note:'First review',created_at:'2026-07-01T12:00:00.000Z',
  tax_years:[2024],agencies:['IRS'],topics:['Notice'],available_records:['W-2'],missing_records:['1099-INT','Payment receipt'],
  questions:['Was payment credited?'],actions_already_recorded:['Called IRS'],stated_dates:['July 31, 2026'],timeline_entries:['2026-07-31 | Planned | Review notice | Copied from a source'],communication_entries:['2026-07-10 | Phone call | Called IRS | Waiting'],decision_entries:['Open question | Which transcript? | Source: IRS page'],evidence_entries:['Available | W-2 | Source: Employer'],reconciliation_entries:['Difference to review | Withholding | W-2: $1,250.00 | Return: $1,200.00 | Difference: $50.00'],cross_reference_entries:['Open question | Which record supports the payment? | Sources: Receipt'],professional_review_flags:['Payment mismatch'],
  conflicts:['Confirm whether “Payment receipt” is available or still missing.'],ordered_next_steps:['Gather missing records'],source_packets:[{label:'Notice packet',type:'notice',created_at:''}],limitations:[]
};
const later={...older,title:'Later file',general_note:'Second review',created_at:'2026-07-20T12:00:00.000Z',tax_years:[2024,2025],
  available_records:['W-2','Payment receipt'],missing_records:['1099-INT','Transcript'],questions:['Was payment credited?','Which transcript is needed?'],
  timeline_entries:['2026-07-31 | Completed | Review notice | Copied from a source','2026-08-05 | Planned | Call IRS | User-planned date'],communication_entries:['2026-07-10 | Phone call | Called IRS | Completed','2026-08-05 | Portal message | Sent follow-up | Waiting'],decision_entries:['Resolved by the user | Which transcript? | Decision: Account transcript','Open question | Should I amend? | Reviewer: CPA'],evidence_entries:['Available | W-2 | Source: Employer','Missing | Payment receipt | Source: Bank records'],reconciliation_entries:['Match recorded | Withholding | W-2: $1,250.00 | Corrected return: $1,250.00 | Difference: $0.00','Difference to review | Estimated payment | Receipt: $500.00 | Account transcript: $450.00 | Difference: $50.00'],cross_reference_entries:['Needs source review | Which record supports the payment? | Sources: Receipt / Transcript','Open question | Which source supports withholding? | Sources: W-2 / Return'],conflicts:[],ordered_next_steps:['Gather transcript','Verify payment'],source_packets:[...older.source_packets,{label:'Proof packet',type:'proof',created_at:''},{label:'Timeline packet',type:'timeline',created_at:''}]};
const result=tool.compareActionFiles(older,later,{language:'en',title:'Progress check'});
assert.strictEqual(result.ok,true);
assert(result.added_by_section.available_records.items.includes('Payment receipt'));
assert(result.added_by_section.missing_records.items.includes('Transcript'));assert(result.added_by_section.evidence_entries.items.some(x=>x.includes('Payment receipt')));assert(result.added_by_section.timeline_entries.items.some(x=>x.includes('Call IRS')));assert(result.added_by_section.communication_entries.items.some(x=>x.includes('Sent follow-up')));assert(result.added_by_section.decision_entries.items.some(x=>x.includes('Should I amend')));assert(result.added_by_section.reconciliation_entries.items.some(x=>x.includes('Estimated payment')));assert(result.added_by_section.cross_reference_entries.items.some(x=>x.includes('withholding')));assert(result.removed_by_section.timeline_entries.items.some(x=>x.includes('Planned | Review notice')));
assert(result.removed_by_section.missing_records.items.includes('Payment receipt'));assert(result.removed_by_section.decision_entries.items.some(x=>x.includes('Open question')));assert(result.removed_by_section.communication_entries.items.some(x=>x.includes('Waiting')));assert(result.removed_by_section.reconciliation_entries.items.some(x=>x.includes('Return: $1,200.00')));assert(result.removed_by_section.cross_reference_entries.items.some(x=>x.includes('Sources: Receipt')));
assert(result.resolved.missing_records_now_available.includes('Payment receipt'));
assert(result.resolved.conflicts_no_longer_listed.length===1);
assert.deepStrictEqual(result.still_missing,['1099-INT']);
assert.deepStrictEqual(result.newly_missing,['Transcript']);
assert(result.changed_fields.some(x=>x.field==='title'));
assert(tool.comparisonText(result).includes('Tax Action File Comparison'));
const es=tool.compareActionFiles(older,later,{language:'es'});
assert.strictEqual(es.ok,true);assert(tool.comparisonText(es).includes('Comparación de archivos de acciones tributarias'));
assert.strictEqual(tool.validateActionFile({random:'data'}).ok,false);
assert.strictEqual(tool.compareActionFiles(older,{...later,questions:['SSN: 123-45-6789']}).ok,false);
const html=fs.readFileSync(path.join(__dirname,'../public/tax-action-file-builder.html'),'utf8');
for(const id of ['tax-action-compare-form','tax-action-compare-earlier','tax-action-compare-later','tax-action-compare-status','tax-action-compare-download-text','tax-action-compare-download-json'])assert(html.includes(`id="${id}"`),`missing ${id}`);
assert(html.includes('does not upload or retain either file'));
console.log('Tax Action File comparison tests passed.');
