(function(root,factory){
  const api=factory(); if(typeof module==='object'&&module.exports) module.exports=api; root.PriorReturnReviewOrganizer=api;
  if(typeof document!=='undefined') document.addEventListener('DOMContentLoaded',()=>api.mount(document));
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict'; const STORAGE_KEY='justice-tax-solutions.prior-return-review.v1';
  const sensitive=[/\b\d{3}-\d{2}-\d{4}\b/,/\b\d{2}-\d{7}\b/,/\b(?:\d[ -]?){9,17}\b/i,/\b(?:ssn|social security|itin|ein|routing number|bank account|access code|pin)\b\s*[:#-]?\s*[a-z0-9-]{4,}/i];
  const clean=(v,max=1000)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,max);
  const split=(v)=>clean(v,1400).split(/[;\n]+/).map(x=>clean(x,180)).filter(Boolean).slice(0,16);
  function containsSensitive(input={}){return Object.values(input).some(v=>typeof v==='string'&&sensitive.some(r=>r.test(v)));}
  function parseYears(value){const years=(String(value||'').match(/\b(?:19|20)\d{2}\b/g)||[]).map(Number); return [...new Set(years)].filter(y=>y>=1990&&y<=new Date().getUTCFullYear()+1).sort();}
  function buildPacket(raw={}){
    const input={language:raw.language==='es'?'es':'en',return_type:clean(raw.return_type,100),tax_years:clean(raw.tax_years,80),goal:clean(raw.goal,140),possible_changes:clean(raw.possible_changes),original_items:clean(raw.original_items),available_records:clean(raw.available_records),missing_records:clean(raw.missing_records),notice_issue:clean(raw.notice_issue,600),state_local:clean(raw.state_local,100),questions:clean(raw.questions)};
    if(!input.return_type||!input.tax_years||!input.goal) return {ok:false,error:'Choose a return type, tax year, and review goal.'};
    if(containsSensitive(input)) return {ok:false,error:'Sensitive identifying or financial information may be present. Remove it before creating the packet.'};
    const years=parseYears(input.tax_years); if(!years.length) return {ok:false,error:'Enter at least one four-digit tax year.'};
    const changes=split(input.possible_changes), original=split(input.original_items), available=split(input.available_records), missing=split(input.missing_records), userQuestions=split(input.questions);
    const flags=[]; if(years.length>1) flags.push('Review each tax year separately because forms, rules, and amendment questions may differ.');
    if(/partnership|corporation|nonprofit|business/i.test(input.return_type)) flags.push('Entity, payroll, sales-tax, and owner returns may require separate review.');
    if(input.notice_issue) flags.push('Keep the notice-response question separate from the return-correction question and verify the notice date and instructions.');
    if(input.state_local) flags.push('A federal change may require a separate state or local review.');
    if(!changes.length) flags.push('No possible change was described; begin with source-document comparison rather than assuming an amendment is useful.');
    const checklist=['Obtain the complete filed return, all schedules, and any amendment already filed.','Gather W-2s, 1099s, K-1s, payment records, and other source records for each year.','Compare each source record with the matching line or schedule on the filed return.','Separate confirmed differences from questions, estimates, and missing records.','Check whether a federal change may affect a state, local, business, payroll, or information return.','Verify the current official instructions and any applicable time limits before filing anything.','Do not file an amendment solely because a possible difference was found; confirm the corrected facts and calculations first.'];
    const amendmentQuestions=[
      'What exact original amount or answer may be wrong or incomplete?', 'What source record supports the corrected amount or answer?',
      'Does the proposed change affect taxable income, a credit, withholding, payment, refund, balance, or explanation?',
      'Does the change affect another form, schedule, taxpayer, owner, state, or local return?', 'Is professional review appropriate because the issue involves judgment, an entity return, a notice, or multiple years?'
    ];
    const questions=userQuestions.length?userQuestions:amendmentQuestions;
    const readiness=missing.length?'Records still missing':(changes.length&&available.length?'Ready for structured comparison':'Starting review');
    return {ok:true,packet_schema:'jts.priorReturnReviewPacket.v1',generated_at:new Date().toISOString(),input,years,readiness,
      comparison:{original_return_items:original.length?original:['List the important items shown on the filed return.'],possible_changes:changes.length?changes:['No proposed change entered; compare source records first.'],supporting_records:available.length?available:['List the records available for comparison.'],missing_records:missing.length?missing:['No missing records identified yet.']},
      checklist,questions,professional_review_flags:flags.length?flags:['No automatic escalation flag was triggered, but uncertainty or complexity may still justify professional review.'],
      next_steps:['Confirm the original return values and source records.','Resolve missing or conflicting information.','Calculate any corrected figures using the correct tax-year rules.','Review federal, state, local, and entity effects separately.','Prepare a review summary before deciding whether to amend.'],
      limitations:['This organizer does not review an uploaded return or verify the facts entered.','It does not calculate a refund, balance, deadline, eligibility, or corrected tax.','It does not file, submit, contact an agency, create representation, or guarantee that an amendment will help.']};
  }
  function labels(lang){return lang==='es'?{title:'Paquete para revisar una declaración anterior',summary:'Resumen de revisión',comparison:'Comparación',checklist:'Lista de verificación',questions:'Preguntas para resolver',flags:'Señales para revisión profesional',next:'Próximos pasos',limits:'Límites importantes'}:{title:'Prior Return Review Packet',summary:'Review summary',comparison:'Comparison worksheet',checklist:'Review checklist',questions:'Questions to resolve',flags:'Professional-review flags',next:'Next steps',limits:'Important limits'};}
  function textPacket(p){const l=labels(p.input.language); const lines=[l.title,`Generated: ${p.generated_at}`,`${l.summary}: ${p.input.return_type}; years ${p.years.join(', ')}; goal: ${p.input.goal}; readiness: ${p.readiness}`]; for(const [k,v] of Object.entries(p.comparison)){lines.push(`${l.comparison} — ${k.replace(/_/g,' ')}:`); v.forEach(x=>lines.push(`- ${x}`));} for(const [h,items] of [[l.checklist,p.checklist],[l.questions,p.questions],[l.flags,p.professional_review_flags],[l.next,p.next_steps],[l.limits,p.limitations]]){lines.push(`${h}:`); items.forEach(x=>lines.push(`- ${x}`));} return lines.concat('').join('\n');}
  function el(doc,tag,text,cls){const n=doc.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n;}
  function render(doc,target,p){target.replaceChildren(); const l=labels(p.input.language); target.append(el(doc,'h3',l.title),el(doc,'p',`${p.input.return_type} · ${p.years.join(', ')} · ${p.readiness}`,'notice-text'));
    target.append(el(doc,'h3',l.comparison)); for(const [k,items] of Object.entries(p.comparison)){target.append(el(doc,'h4',k.replace(/_/g,' '))); const ul=el(doc,'ul',undefined,'list-clean'); items.forEach(x=>ul.append(el(doc,'li',x))); target.append(ul);} for(const [h,items] of [[l.checklist,p.checklist],[l.questions,p.questions],[l.flags,p.professional_review_flags],[l.next,p.next_steps],[l.limits,p.limitations]]){target.append(el(doc,'h3',h)); const ul=el(doc,'ul',undefined,'list-clean'); items.forEach(x=>ul.append(el(doc,'li',x))); target.append(ul);} }
  function download(doc,name,type,content){const a=doc.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; doc.body.append(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},0);}
  function mount(doc){const form=doc.querySelector('#prior-return-review-organizer-form'); if(!form)return; const status=doc.querySelector('#prior-return-review-status'),output=doc.querySelector('#prior-return-review-output'),actions=doc.querySelector('#prior-review-actions'); let current=null;
    const values=()=>Object.fromEntries(new FormData(form).entries()); const show=(message)=>{status.textContent=message; status.classList.add('show');};
    form.addEventListener('submit',e=>{e.preventDefault(); const p=buildPacket(values()); if(!p.ok){current=null; output.replaceChildren(); actions.hidden=true; show(p.error); return;} current=p; render(doc,output,p); actions.hidden=false; show('Review packet created. Check every item before relying on it.');});
    doc.querySelector('#prior-review-save').addEventListener('click',()=>{if(!current)return; localStorage.setItem(STORAGE_KEY,JSON.stringify({input:values(),packet:current})); show('Saved only in this browser on this device.');});
    doc.querySelector('#prior-review-load').addEventListener('click',()=>{try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null'); if(!saved||!saved.input){show('No saved draft was found on this device.');return;} Object.entries(saved.input).forEach(([k,v])=>{const field=form.elements.namedItem(k); if(field)field.value=v;}); current=buildPacket(saved.input); if(current.ok){render(doc,output,current);actions.hidden=false;show('Saved draft loaded from this device.');}}catch{show('The saved draft could not be read.');}});
    doc.querySelector('#prior-review-clear').addEventListener('click',()=>{form.reset(); output.replaceChildren(); actions.hidden=true; current=null; localStorage.removeItem(STORAGE_KEY); show('Form and device-only saved draft cleared.');});
    doc.querySelector('#prior-review-download-text').addEventListener('click',()=>current&&download(doc,'prior-return-review-packet.txt','text/plain',textPacket(current)));
    doc.querySelector('#prior-review-download-json').addEventListener('click',()=>current&&download(doc,'prior-return-review-packet.json','application/json',JSON.stringify(current,null,2)));
    doc.querySelector('#prior-review-print').addEventListener('click',()=>current&&window.print());
  }
  return {STORAGE_KEY,containsSensitive,parseYears,buildPacket,textPacket,mount};
});
