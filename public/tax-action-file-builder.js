(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document)root.addEventListener('DOMContentLoaded',()=>api.mount(root.document));
})(typeof window!=='undefined'?window:null,function(){
'use strict';

const STORAGE_KEY='jts.taxActionFile.v1';
const SOURCE_KEYS=[
  ['Tax notice response packet','justice-tax-solutions.notice-response-planner.v1'],
  ['Prior return review packet','justice-tax-solutions.prior-return-review.v1'],
  ['Tax records packet','jts.taxRecordsReadiness.v1'],
  ['Filing and payment proof packet','jts.taxFilingPaymentProof.v1'],
  ['Tax professional consultation packet','jts.taxProfessionalConsultation.v1'],
  ['Tax date and follow-up timeline','jts.taxDateFollowUpTimeline.v1'],
  ['Tax contact and communication log','jts.taxContactCommunicationLog.v1'],
  ['Tax question and decision log','jts.taxQuestionDecisionLog.v1'],
  ['Tax document and evidence index','jts.taxDocumentEvidenceIndex.v1'],
  ['Tax amount reconciliation worksheet','jts.taxAmountReconciliation.v1'],
  ['Tax source and question cross-reference','jts.taxSourceQuestionCrossReference.v1'],
  ['IRS account and transcript organizer','jts.irsAccountTranscriptOrganizer.v1']
];
const MAX_FILES=13;
const MAX_BYTES=160000;
const MAX_COMPARE_BYTES=240000;
const sensitive=[
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b\d{2}-\d{7}\b/,
  /\b(?:\d[ -]*?){9,18}\b/,
  /\b(?:ssn|itin|ein|account number|routing number|password|pin|access code|notice number|confirmation number|reference number|case number)\s*[:#-]?\s*[a-z0-9-]{4,}/i
];
const COMPARISON_SECTIONS=[
  ['tax_years','Tax years','Años fiscales'],
  ['agencies','Agencies','Agencias'],
  ['topics','Topics','Temas'],
  ['available_records','Available records','Registros disponibles'],
  ['missing_records','Missing records','Registros faltantes'],
  ['questions','Questions','Preguntas'],
  ['actions_already_recorded','Actions already recorded','Acciones ya registradas'],
  ['stated_dates','Stated dates','Fechas indicadas'],
  ['timeline_entries','Timeline entries','Entradas de la cronología'],
  ['communication_entries','Communication entries','Entradas de comunicación'],
  ['decision_entries','Question and decision entries','Entradas de preguntas y decisiones'],
  ['evidence_entries','Document and evidence entries','Entradas de documentos y evidencia'],
  ['reconciliation_entries','Amount reconciliation entries','Entradas de conciliación de montos'],
  ['cross_reference_entries','Source and question cross-reference entries','Entradas de referencia cruzada de fuentes y preguntas'],
  ['professional_review_flags','Professional-review flags','Indicadores para revisión profesional'],
  ['conflicts','Conflicts','Conflictos'],
  ['ordered_next_steps','Ordered next steps','Próximos pasos ordenados'],
  ['source_packets','Source packets','Paquetes de origen']
];

function text(v){return String(v==null?'':v).trim();}
function list(v){if(Array.isArray(v))return v.map(text).filter(Boolean);return text(v).split(/[\n;,]+/).map(x=>x.trim()).filter(Boolean);}
function normKey(v){return text(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function unique(items){const seen=new Set();return items.filter(x=>{const k=normKey(x);if(!k||seen.has(k))return false;seen.add(k);return true;});}
function years(v){const values=Array.isArray(v)?v:[v];return [...new Set(values.flatMap(x=>(text(x).match(/\b(?:19|20)\d{2}\b/g)||[]).map(Number)))].sort();}
function containsSensitive(v){let body='';try{body=JSON.stringify(v);}catch(e){body=text(v);}return sensitive.some(r=>r.test(body));}
function unwrap(value){if(value&&typeof value==='object'&&value.packet&&typeof value.packet==='object')return value.packet;return value;}
function escapeHtml(v){return text(v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
function identify(p){
  if(!p||typeof p!=='object')return'';
  if(p.schema==='jts.irsAccountTranscriptOrganizer.v1')return'transcript-organizer';
  if(p.packet_schema==='jts.taxSourceQuestionCrossReference.v1'||Array.isArray(p.cross_reference_entry_details))return'cross-reference';
  if(p.packet_schema==='jts.taxAmountReconciliation.v1'||Array.isArray(p.reconciliation_entry_details))return'reconciliation';
  if(p.packet_schema==='jts.taxDocumentEvidenceIndex.v1'||Array.isArray(p.document_entry_details))return'evidence';
  if(p.packet_schema==='jts.taxQuestionDecisionLog.v1'||Array.isArray(p.question_entry_details))return'decision';
  if(p.packet_schema==='jts.taxContactCommunicationLog.v1'||Array.isArray(p.communication_entry_details))return'communication';
  if(p.packet_schema==='jts.taxDateFollowUpTimeline.v1'||Array.isArray(p.timeline_entry_details))return'timeline';
  if(p.notice_number!==undefined||p.response_outline)return'notice';
  if(p.available_proof||p.missing_proof)return'proof';
  if(p.records_to_consider&&p.situation_summary!==undefined)return'consultation';
  if(p.available_records||p.missing_records)return'records';
  if(p.original_return||p.possible_changes||p.amendment_questions)return'prior-return';
  if(p.topic&&p.tax_years)return'consultation';
  return'';
}
function timelineText(p){
  const details=Array.isArray(p.timeline_entry_details)?p.timeline_entry_details:[];
  if(details.length)return unique(details.map(x=>[text(x.date),text(x.status_label||x.status),text(x.event),text(x.follow_up)?`Follow-up: ${text(x.follow_up)}`:'',text(x.certainty_label||x.certainty)].filter(Boolean).join(' | ')));
  return unique(list(p.timeline_entries));
}
function communicationText(p){
  const details=Array.isArray(p.communication_entry_details)?p.communication_entry_details:[];
  if(details.length)return unique(details.map(x=>[text(x.date),text(x.method_label||x.method),text(x.direction_label||x.direction),text(x.office),text(x.summary),text(x.outcome)?`Outcome: ${text(x.outcome)}`:'',text(x.next_action)?`Next step: ${text(x.next_action)}`:'',text(x.follow_up_date)?`Follow-up: ${text(x.follow_up_date)}`:'',text(x.status_label||x.status)].filter(Boolean).join(' | ')));
  return unique(list(p.communication_entries));
}
function decisionText(p){
  const details=Array.isArray(p.question_entry_details)?p.question_entry_details:[];
  if(details.length)return unique(details.map(x=>[text(x.status_label||x.status),text(x.question),text(x.source_label)?`Source: ${text(x.source_label)}`:'',text(x.assumption)?`Assumption: ${text(x.assumption)}`:'',text(x.options)?`Options: ${text(x.options)}`:'',text(x.decision)?`Decision: ${text(x.decision)}`:'',text(x.next_action)?`Next step: ${text(x.next_action)}`:'',text(x.review_label||x.review_needed)].filter(Boolean).join(' | ')));
  return unique(list(p.question_entries));
}
function evidenceText(p){
  const details=Array.isArray(p.document_entry_details)?p.document_entry_details:[];
  if(details.length)return unique(details.map(x=>[text(x.status_label||x.status),text(x.category_label||x.category),text(x.label),text(x.source)?`Source: ${text(x.source)}`:'',text(x.document_date)?`Date: ${text(x.document_date)}`:'',Array.isArray(x.tax_years)&&x.tax_years.length?`Tax years: ${x.tax_years.join(', ')}`:'',text(x.period_or_pages)?`Period/pages: ${text(x.period_or_pages)}`:'',Array.isArray(x.supports)&&x.supports.length?`Supports: ${x.supports.map(text).filter(Boolean).join(' / ')}`:'',text(x.next_action)?`Next step: ${text(x.next_action)}`:''].filter(Boolean).join(' | ')));
  return unique(list(p.document_entries));
}
function reconciliationText(p){
  const details=Array.isArray(p.reconciliation_entry_details)?p.reconciliation_entry_details:[];
  if(details.length)return unique(details.map(x=>[text(x.status_label||x.status),text(x.category_label||x.category),text(x.label),text(x.source_label)&&text(x.source_amount)?`${text(x.source_label)}: ${text(x.source_amount)}`:'',text(x.compared_label)&&text(x.compared_amount)?`${text(x.compared_label)}: ${text(x.compared_amount)}`:'',text(x.difference)!==''?`Difference: ${text(x.difference)}`:'',text(x.next_action)?`Next step: ${text(x.next_action)}`:''].filter(Boolean).join(' | ')));
  return unique(list(p.reconciliation_entries));
}

function crossReferenceText(p){
  const details=Array.isArray(p.cross_reference_entry_details)?p.cross_reference_entry_details:[];
  if(details.length)return unique(details.map(x=>[text(x.status_label||x.status),text(x.question),text(x.issue_label)?`Issue: ${text(x.issue_label)}`:'',Array.isArray(x.source_labels)&&x.source_labels.length?`Sources: ${x.source_labels.map(text).filter(Boolean).join(' / ')}`:'',text(x.relation_label||x.relation),text(x.verification_needed)?`Verify: ${text(x.verification_needed)}`:'',text(x.next_action)?`Next step: ${text(x.next_action)}`:''].filter(Boolean).join(' | ')));
  return unique(list(p.cross_reference_entries));
}
function normalize(value,label){
  const p=unwrap(value),kind=identify(p);
  if(!kind)return{ok:false,error:`${label}: this is not a recognized Justice Tax Solutions packet.`};
  if(containsSensitive(p))return{ok:false,error:`${label}: remove sensitive identifiers before combining this packet.`};
  const available=unique([].concat(list(p.records_available),list(p.available_records),list(p.available_proof),list(p.documents_available),list(p.original_return_records)));
  const missing=unique([].concat(list(p.records_missing),list(p.missing_records),list(p.missing_proof),list(p.documents_needed),list(p.checklist_missing)));
  const questions=unique([].concat(list(p.questions),list(p.amendment_questions),list(p.questions_to_resolve),list(p.questions_to_verify)));
  const actions=unique([].concat(list(p.actions_taken),list(p.checklist),list(p.action_items),list(p.next_steps),list(p.follow_up_actions)));
  const dates=unique([].concat(list(p.stated_dates),list(p.response_date),list(p.notice_date),list(p.dates_recorded)));
  let flags=unique([].concat(list(p.professional_review_flags),list(p.review_flags),list(p.flags)));
  let topics=unique([text(p.topic),text(p.issue),text(p.return_type),text(p.path),text(p.goal)].filter(Boolean));
  let agency=text(p.agency||p.jurisdiction);
  if(kind==='transcript-organizer'){
    agency='IRS';
    topics=unique(['IRS account and transcript request planning',...topics]);
    const planned=(Array.isArray(p.transcript_types)?p.transcript_types:[]).map(x=>text(x&&x.label)).filter(Boolean).map(x=>`User-entered record request plan: ${x}`);
    missing.push(...planned.filter(x=>!missing.some(y=>normKey(y)===normKey(x))));
    questions.push(...list(p.user_notes).map(x=>`User note to verify: ${x}`).filter(x=>!questions.some(y=>normKey(y)===normKey(x))));
    flags=unique([...flags,'Organizer data is user-entered planning information, not a verified IRS record.','Confirm transcript availability and coverage on the current official IRS page before acting.','Do not infer filing status, balances, deadlines, or transcript availability from this organizer.']);
  }
  const timeline=timelineText(p);
  const communications=communicationText(p);
  const decisions=decisionText(p);
  const evidence=evidenceText(p);
  const reconciliation=reconciliationText(p);
  const crossReference=crossReferenceText(p);
  return{ok:true,packet:{
    source_label:label,
    source_kind:kind,
    tax_years:years([p.tax_years,p.years,p.tax_period]),
    agency,
    topics,
    available_records:available,
    missing_records:missing,
    questions,
    actions,
    stated_dates:dates,
    timeline_entries:timeline,
    communication_entries:communications,
    decision_entries:decisions,
    evidence_entries:evidence,
    reconciliation_entries:reconciliation,
    cross_reference_entries:crossReference,
    review_flags:flags,
    created_at:text(p.created_at)
  }};
}
function combinePackets(values,options={}){
  if(!Array.isArray(values)||!values.length)return{ok:false,error:'Add at least one recognized packet before creating a combined file.'};
  if(values.length>MAX_FILES)return{ok:false,error:`Use no more than ${MAX_FILES} packets at one time.`};
  const normalized=[];
  for(let i=0;i<values.length;i++){
    const item=values[i]&&values[i].value!==undefined?values[i]:{value:values[i],label:`Packet ${i+1}`};
    const result=normalize(item.value,item.label||`Packet ${i+1}`);
    if(!result.ok)return result;
    normalized.push(result.packet);
  }
  const available=unique(normalized.flatMap(x=>x.available_records));
  const missing=unique(normalized.flatMap(x=>x.missing_records));
  const availableKeys=new Map(available.map(x=>[normKey(x),x]));
  const conflicts=unique(missing.filter(x=>availableKeys.has(normKey(x))).map(x=>`Confirm whether “${x}” is available or still missing.`));
  const ordered=[];
  if(normalized.some(x=>x.stated_dates.length))ordered.push('Verify every stated date against the original notice, return, receipt, or agency record.');
  if(conflicts.length)ordered.push('Resolve records that appear as both available and missing.');
  if(missing.length)ordered.push('Gather or request the missing records that matter to the next step.');
  ordered.push('Confirm the correct agency instructions and submission method from an official source.');
  if(normalized.some(x=>x.questions.length))ordered.push('Review and prioritize the questions before contacting a tax professional or agency.');
  if(normalized.some(x=>x.decision_entries.length))ordered.push('Verify every recorded decision against the original source and note any assumption that still needs review.');
  if(normalized.some(x=>x.reconciliation_entries.length))ordered.push('Recheck every amount difference against the original records before changing a return, payment, or response.');
  if(normalized.some(x=>x.cross_reference_entries.length))ordered.push('Verify every source-to-question connection against the original record before treating it as support or a conflict.');
  ordered.push('Keep proof of filing, payment, delivery, and follow-up actions.');
  const language=options.language==='es'?'es':'en';
  return{
    ok:true,
    action_file_schema:'jts.taxActionFile.v1',
    language,
    title:text(options.title)||'My tax action file',
    general_note:text(options.general_note),
    tax_years:unique(normalized.flatMap(x=>x.tax_years)).sort(),
    agencies:unique(normalized.map(x=>x.agency).filter(Boolean)),
    topics:unique(normalized.flatMap(x=>x.topics)),
    available_records:available,
    missing_records:missing,
    questions:unique(normalized.flatMap(x=>x.questions)),
    actions_already_recorded:unique(normalized.flatMap(x=>x.actions)),
    stated_dates:unique(normalized.flatMap(x=>x.stated_dates)),
    timeline_entries:unique(normalized.flatMap(x=>x.timeline_entries)),
    communication_entries:unique(normalized.flatMap(x=>x.communication_entries)),
    decision_entries:unique(normalized.flatMap(x=>x.decision_entries)),
    evidence_entries:unique(normalized.flatMap(x=>x.evidence_entries)),
    reconciliation_entries:unique(normalized.flatMap(x=>x.reconciliation_entries)),
    cross_reference_entries:unique(normalized.flatMap(x=>x.cross_reference_entries)),
    professional_review_flags:unique(normalized.flatMap(x=>x.review_flags)),
    conflicts,
    ordered_next_steps:ordered,
    source_packets:normalized.map(x=>({label:x.source_label,type:x.source_kind,created_at:x.created_at||''})),
    created_at:new Date().toISOString(),
    limitations:[
      'Browser-only preparation file',
      'No document upload or transmission',
      'No tax, legal, filing, deadline, agency-contact, inquiry, or representation determination'
    ]
  };
}
function sourcePacketLabel(v){
  if(v&&typeof v==='object')return unique([text(v.label),text(v.type),text(v.created_at)].filter(Boolean)).join(' — ');
  return text(v);
}
function actionArray(p,key){
  if(key==='tax_years')return unique((Array.isArray(p[key])?p[key]:[]).map(text));
  if(key==='source_packets')return unique((Array.isArray(p[key])?p[key]:[]).map(sourcePacketLabel));
  return unique(Array.isArray(p[key])?p[key].map(text):[]);
}
function validateActionFile(value,label='Action file'){
  const p=unwrap(value);
  if(!p||typeof p!=='object'||Array.isArray(p))return{ok:false,error:`${label}: this is not a recognized Justice Tax Solutions action file.`};
  if(containsSensitive(p))return{ok:false,error:`${label}: remove sensitive identifiers before comparing this file.`};
  const hasCore=Array.isArray(p.source_packets)&&Array.isArray(p.available_records)&&Array.isArray(p.missing_records)&&Array.isArray(p.ordered_next_steps);
  if(!hasCore)return{ok:false,error:`${label}: this is not a recognized Justice Tax Solutions action file.`};
  const safe={
    action_file_schema:text(p.action_file_schema)||'jts.taxActionFile.v1',
    language:p.language==='es'?'es':'en',
    title:text(p.title)||label,
    general_note:text(p.general_note),
    created_at:text(p.created_at),
    limitations:unique(Array.isArray(p.limitations)?p.limitations.map(text):[])
  };
  for(const [key] of COMPARISON_SECTIONS)safe[key]=actionArray(p,key);
  return{ok:true,file:safe};
}
function keyed(items){return new Map(items.map(x=>[normKey(x),x]));}
function addedItems(oldItems,newItems){const old=keyed(oldItems);return newItems.filter(x=>!old.has(normKey(x)));}
function commonItems(oldItems,newItems){const newer=keyed(newItems);return oldItems.filter(x=>newer.has(normKey(x)));}
function sectionChanges(oldFile,newFile){
  const added={},removed={};
  for(const [key,en,es] of COMPARISON_SECTIONS){
    const add=addedItems(oldFile[key],newFile[key]);
    const drop=addedItems(newFile[key],oldFile[key]);
    if(add.length)added[key]={label_en:en,label_es:es,items:add};
    if(drop.length)removed[key]={label_en:en,label_es:es,items:drop};
  }
  return{added,removed};
}
function compareActionFiles(olderValue,newerValue,options={}){
  const older=validateActionFile(olderValue,'Earlier file');
  if(!older.ok)return older;
  const newer=validateActionFile(newerValue,'Later file');
  if(!newer.ok)return newer;
  const oldFile=older.file,newFile=newer.file;
  const changes=sectionChanges(oldFile,newFile);
  const newAvailable=keyed(newFile.available_records);
  const resolvedRecords=oldFile.missing_records.filter(x=>newAvailable.has(normKey(x)));
  const newConflicts=keyed(newFile.conflicts);
  const resolvedConflicts=oldFile.conflicts.filter(x=>!newConflicts.has(normKey(x)));
  const stillMissing=commonItems(oldFile.missing_records,newFile.missing_records);
  const newlyMissing=addedItems(oldFile.missing_records,newFile.missing_records);
  const changedFields=[];
  for(const [key,en,es] of [['title','Title','Título'],['general_note','General note','Nota general'],['language','Language','Idioma']]){
    if(text(oldFile[key])!==text(newFile[key]))changedFields.push({field:key,label_en:en,label_es:es,before:text(oldFile[key]),after:text(newFile[key])});
  }
  const addedCount=Object.values(changes.added).reduce((n,x)=>n+x.items.length,0);
  const removedCount=Object.values(changes.removed).reduce((n,x)=>n+x.items.length,0);
  const language=options.language==='es'?'es':(options.language==='en'?'en':newFile.language);
  const nextSteps=[];
  if(newlyMissing.length)nextSteps.push(language==='es'?'Revise los registros que aparecen como nuevos faltantes y confirme si realmente se necesitan.':'Review records newly listed as missing and confirm whether they are actually needed.');
  if(stillMissing.length)nextSteps.push(language==='es'?'Priorice los registros que siguen faltando en ambas versiones.':'Prioritize records that remain missing in both versions.');
  if(resolvedRecords.length||resolvedConflicts.length)nextSteps.push(language==='es'?'Verifique cada elemento posiblemente resuelto con el documento o registro original.':'Verify every potentially resolved item against the original document or record.');
  nextSteps.push(language==='es'?'Confirme las instrucciones, fechas y método de presentación con una fuente oficial antes de actuar.':'Confirm instructions, dates, and submission method with an official source before acting.');
  return{
    ok:true,
    comparison_schema:'jts.taxActionFileComparison.v1',
    language,
    title:text(options.title)||(language==='es'?'Comparación de archivos de acciones tributarias':'Tax action file comparison'),
    earlier_file:{title:oldFile.title,created_at:oldFile.created_at,source_packet_count:oldFile.source_packets.length},
    later_file:{title:newFile.title,created_at:newFile.created_at,source_packet_count:newFile.source_packets.length},
    added_by_section:changes.added,
    removed_by_section:changes.removed,
    changed_fields:changedFields,
    resolved:{missing_records_now_available:resolvedRecords,conflicts_no_longer_listed:resolvedConflicts},
    still_missing:stillMissing,
    newly_missing:newlyMissing,
    summary:{added_items:addedCount,removed_items:removedCount,changed_fields:changedFields.length,resolved_items:resolvedRecords.length+resolvedConflicts.length,still_missing:stillMissing.length,newly_missing:newlyMissing.length},
    ordered_next_steps:nextSteps,
    created_at:new Date().toISOString(),
    limitations:[
      language==='es'?'Comparación local en el navegador; no se cargan ni transmiten archivos.':'Browser-only local comparison; files are not uploaded or transmitted.',
      language==='es'?'Que un elemento ya no aparezca no prueba que se haya resuelto.':'An item disappearing from a later file does not prove that it was resolved.',
      language==='es'?'La comparación no calcula impuestos ni fechas límite y no presenta ni envía nada.':'The comparison does not calculate tax or deadlines and does not file or submit anything.'
    ]
  };
}
function packetText(p){
  const es=p.language==='es',h=(en,sp)=>es?sp:en;
  const lines=[es?'Archivo de acciones tributarias':'Tax Action File','',`${h('Title','Título')}: ${p.title}`,`${h('Tax years','Años fiscales')}: ${p.tax_years.join(', ')||h('Not identified','No identificados')}`,`${h('Agencies','Agencias')}: ${p.agencies.join(', ')||h('Not identified','No identificadas')}`,`${h('Topics','Temas')}: ${p.topics.join(', ')||h('Not identified','No identificados')}`,''];
  if(p.general_note)lines.push(h('General note','Nota general')+':',p.general_note,'');
  for(const [label,items] of [
    [h('Available records','Registros disponibles'),p.available_records],
    [h('Missing records','Registros faltantes'),p.missing_records],
    [h('Conflicts to resolve','Conflictos por resolver'),p.conflicts],
    [h('Questions','Preguntas'),p.questions],
    [h('Actions already recorded','Acciones ya registradas'),p.actions_already_recorded],
    [h('Stated dates to verify','Fechas indicadas por verificar'),p.stated_dates],
    [h('Timeline entries','Entradas de la cronología'),p.timeline_entries],
    [h('Communication entries','Entradas de comunicación'),p.communication_entries],
    [h('Question and decision entries','Entradas de preguntas y decisiones'),p.decision_entries],
    [h('Document and evidence entries','Entradas de documentos y evidencia'),p.evidence_entries],
    [h('Amount reconciliation entries','Entradas de conciliación de montos'),p.reconciliation_entries],
    [h('Source and question cross-reference entries','Entradas de referencia cruzada de fuentes y preguntas'),p.cross_reference_entries],
    [h('Professional-review flags','Indicadores para revisión profesional'),p.professional_review_flags],
    [h('Ordered next steps','Próximos pasos ordenados'),p.ordered_next_steps]
  ]){
    lines.push(label+':');
    lines.push(...(items.length?items.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]));
    lines.push('');
  }
  lines.push(h('Source packets','Paquetes de origen')+':');
  lines.push(...p.source_packets.map(x=>`• ${sourcePacketLabel(x)}`));
  lines.push('',h('Limits','Límites')+':',...p.limitations.map(x=>'• '+x));
  return lines.join('\n');
}
function comparisonText(c){
  const es=c.language==='es',h=(en,sp)=>es?sp:en;
  const lines=[h('Tax Action File Comparison','Comparación de archivos de acciones tributarias'),'',`${h('Title','Título')}: ${c.title}`,`${h('Earlier file','Archivo anterior')}: ${c.earlier_file.title}`,`${h('Later file','Archivo posterior')}: ${c.later_file.title}`,''];
  function appendGrouped(title,groups){
    lines.push(title+':');
    const entries=Object.values(groups);
    if(!entries.length)lines.push('• '+h('None recorded','Ninguno registrado'));
    for(const group of entries){
      lines.push(`  ${es?group.label_es:group.label_en}:`);
      lines.push(...group.items.map(x=>'  • '+x));
    }
    lines.push('');
  }
  appendGrouped(h('Added items','Elementos añadidos'),c.added_by_section);
  appendGrouped(h('Removed items','Elementos eliminados'),c.removed_by_section);
  lines.push(h('Changed fields','Campos cambiados')+':');
  lines.push(...(c.changed_fields.length?c.changed_fields.map(x=>`• ${es?x.label_es:x.label_en}: “${x.before||h('blank','vacío')}” → “${x.after||h('blank','vacío')}”`):['• '+h('None recorded','Ninguno registrado')]));
  lines.push('',h('Potentially resolved missing records','Registros faltantes posiblemente resueltos')+':');
  lines.push(...(c.resolved.missing_records_now_available.length?c.resolved.missing_records_now_available.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]));
  lines.push('',h('Conflicts no longer listed','Conflictos que ya no aparecen')+':');
  lines.push(...(c.resolved.conflicts_no_longer_listed.length?c.resolved.conflicts_no_longer_listed.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]));
  lines.push('',h('Still missing','Aún faltan')+':');
  lines.push(...(c.still_missing.length?c.still_missing.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]));
  lines.push('',h('Newly missing','Nuevos faltantes')+':');
  lines.push(...(c.newly_missing.length?c.newly_missing.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]));
  lines.push('',h('Ordered next steps','Próximos pasos ordenados')+':',...c.ordered_next_steps.map(x=>'• '+x),'',h('Limits','Límites')+':',...c.limitations.map(x=>'• '+x));
  return lines.join('\n');
}
function readJsonFile(file,maxBytes=MAX_BYTES){
  return new Promise((resolve,reject)=>{
    if(!file||file.size>maxBytes)return reject(new Error(`${file&&file.name?file.name:'File'} is too large.`));
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error(`Could not read ${file.name}.`));
    reader.onload=()=>{try{resolve(JSON.parse(String(reader.result||'')));}catch(e){reject(new Error(`${file.name} is not valid JSON.`));}};
    reader.readAsText(file);
  });
}
function mount(doc){
  const form=doc.getElementById('tax-action-file-form');
  if(!form)return;
  const status=doc.getElementById('tax-action-file-status');
  const output=doc.getElementById('tax-action-file-output');
  const actions=doc.getElementById('tax-action-file-actions');
  const files=doc.getElementById('tax-action-files');
  const sources=doc.getElementById('tax-action-sources');
  let imported=[],current=null,currentComparison=null;
  function showSources(){sources.innerHTML=imported.length?'<ul>'+imported.map(x=>`<li>${escapeHtml(x.label)}</li>`).join('')+'</ul>':'No packets added yet.';}
  function render(p){
    output.innerHTML=`<h3>${escapeHtml(p.title)}</h3><p><strong>Tax years:</strong> ${escapeHtml(p.tax_years.join(', ')||'Not identified')}</p><p><strong>Source packets:</strong> ${p.source_packets.length}</p><p><strong>Records available:</strong> ${p.available_records.length} · <strong>Missing:</strong> ${p.missing_records.length} · <strong>Timeline entries:</strong> ${p.timeline_entries.length} · <strong>Communications:</strong> ${p.communication_entries.length} · <strong>Decisions:</strong> ${p.decision_entries.length} · <strong>Evidence entries:</strong> ${p.evidence_entries.length} · <strong>Amount comparisons:</strong> ${p.reconciliation_entries.length} · <strong>Source-question links:</strong> ${p.cross_reference_entries.length} · <strong>Conflicts:</strong> ${p.conflicts.length}</p><h3>Ordered next steps</h3><ol>${p.ordered_next_steps.map(x=>`<li>${escapeHtml(x)}</li>`).join('')}</ol>`;
    actions.hidden=false;
    status.textContent='Combined file created. Review it before saving or sharing.';
  }
  files.addEventListener('change',async()=>{
    const chosen=[...files.files];
    if(chosen.length+imported.length>MAX_FILES){status.textContent=`Use no more than ${MAX_FILES} packets.`;files.value='';return;}
    for(const file of chosen){
      try{
        const value=await readJsonFile(file);
        const check=normalize(value,file.name);
        if(!check.ok)throw new Error(check.error);
        imported.push({label:file.name,value});
      }catch(e){status.textContent=e.message;files.value='';showSources();return;}
    }
    files.value='';showSources();status.textContent=`${imported.length} packet${imported.length===1?'':'s'} ready to combine.`;
  });
  doc.getElementById('tax-action-load-device').addEventListener('click',()=>{
    let added=0;
    for(const [label,key] of SOURCE_KEYS){
      try{
        const raw=localStorage.getItem(key);if(!raw)continue;
        const value=JSON.parse(raw),check=normalize(value,label);
        if(check.ok&&!imported.some(x=>x.label===label)){imported.push({label,value});added++;}
      }catch(e){}
    }
    showSources();
    status.textContent=added?`${added} saved packet${added===1?'':'s'} added from this device.`:'No recognized saved packets were found on this device.';
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    const result=combinePackets(imported,data);
    if(!result.ok){status.textContent=result.error;return;}
    current=result;render(current);
  });
  doc.getElementById('tax-action-save').addEventListener('click',()=>{if(!current)return;localStorage.setItem(STORAGE_KEY,JSON.stringify(current));status.textContent='Combined file saved on this device.';});
  doc.getElementById('tax-action-load-file').addEventListener('click',()=>{
    try{
      const raw=localStorage.getItem(STORAGE_KEY);
      if(!raw){status.textContent='No combined file is saved on this device.';return;}
      const checked=validateActionFile(JSON.parse(raw),'Saved combined file');
      if(!checked.ok){status.textContent=checked.error;return;}
      current=checked.file;render(current);
    }catch(e){status.textContent='The saved combined file could not be read.';}
  });
  doc.getElementById('tax-action-clear').addEventListener('click',()=>{
    imported=[];current=null;form.reset();output.innerHTML='';actions.hidden=true;localStorage.removeItem(STORAGE_KEY);showSources();status.textContent='This device copy and the current screen have been cleared.';
  });
  function download(name,body,type){
    const a=doc.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;doc.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},0);
  }
  doc.getElementById('tax-action-download-text').addEventListener('click',()=>current&&download('tax-action-file.txt',packetText(current),'text/plain'));
  doc.getElementById('tax-action-download-json').addEventListener('click',()=>current&&download('tax-action-file.json',JSON.stringify(current,null,2),'application/json'));
  doc.getElementById('tax-action-print').addEventListener('click',()=>current&&window.print());

  const compareForm=doc.getElementById('tax-action-compare-form');
  if(compareForm){
    const compareStatus=doc.getElementById('tax-action-compare-status');
    const compareOutput=doc.getElementById('tax-action-compare-output');
    const compareActions=doc.getElementById('tax-action-compare-actions');
    function renderComparison(c){
      const es=c.language==='es',h=(en,sp)=>es?sp:en;
      const resolved=c.resolved.missing_records_now_available.length+c.resolved.conflicts_no_longer_listed.length;
      compareOutput.innerHTML=`<h3>${escapeHtml(c.title)}</h3><p><strong>${h('Earlier','Anterior')}:</strong> ${escapeHtml(c.earlier_file.title)} · <strong>${h('Later','Posterior')}:</strong> ${escapeHtml(c.later_file.title)}</p><p><strong>${h('Added','Añadidos')}:</strong> ${c.summary.added_items} · <strong>${h('Removed','Eliminados')}:</strong> ${c.summary.removed_items} · <strong>${h('Changed fields','Campos cambiados')}:</strong> ${c.summary.changed_fields}</p><p><strong>${h('Potentially resolved','Posiblemente resueltos')}:</strong> ${resolved} · <strong>${h('Still missing','Aún faltan')}:</strong> ${c.summary.still_missing} · <strong>${h('Newly missing','Nuevos faltantes')}:</strong> ${c.summary.newly_missing}</p><h3>${h('Next steps','Próximos pasos')}</h3><ol>${c.ordered_next_steps.map(x=>`<li>${escapeHtml(x)}</li>`).join('')}</ol>`;
      compareActions.hidden=false;
      compareStatus.textContent=h('Comparison created. Verify every change against the original records.','Comparación creada. Verifique cada cambio con los registros originales.');
    }
    compareForm.addEventListener('submit',async e=>{
      e.preventDefault();currentComparison=null;compareActions.hidden=true;compareOutput.innerHTML='';
      const earlierInput=doc.getElementById('tax-action-compare-earlier'),laterInput=doc.getElementById('tax-action-compare-later');
      const earlier=earlierInput.files&&earlierInput.files[0],later=laterInput.files&&laterInput.files[0];
      if(!earlier||!later){compareStatus.textContent='Choose one earlier action file and one later action file.';return;}
      try{
        const [olderValue,newerValue]=await Promise.all([readJsonFile(earlier,MAX_COMPARE_BYTES),readJsonFile(later,MAX_COMPARE_BYTES)]);
        const data=Object.fromEntries(new FormData(compareForm));
        const result=compareActionFiles(olderValue,newerValue,data);
        if(!result.ok){compareStatus.textContent=result.error;return;}
        currentComparison=result;renderComparison(result);
      }catch(err){compareStatus.textContent=err.message;}
    });
    doc.getElementById('tax-action-compare-clear').addEventListener('click',()=>{compareForm.reset();currentComparison=null;compareOutput.innerHTML='';compareActions.hidden=true;compareStatus.textContent='Choose an earlier and a later action file to compare.';});
    doc.getElementById('tax-action-compare-download-text').addEventListener('click',()=>currentComparison&&download('tax-action-file-comparison.txt',comparisonText(currentComparison),'text/plain'));
    doc.getElementById('tax-action-compare-download-json').addEventListener('click',()=>currentComparison&&download('tax-action-file-comparison.json',JSON.stringify(currentComparison,null,2),'application/json'));
    doc.getElementById('tax-action-compare-print').addEventListener('click',()=>currentComparison&&window.print());
  }
  showSources();
}
return{
  STORAGE_KEY,SOURCE_KEYS,MAX_FILES,MAX_BYTES,MAX_COMPARE_BYTES,
  containsSensitive,identify,normalize,combinePackets,packetText,
  validateActionFile,compareActionFiles,comparisonText,mount
};
});
