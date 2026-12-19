(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  root.TaxNoticeResponsePlanner=api;
  if(typeof document!=='undefined') document.addEventListener('DOMContentLoaded',()=>api.mount(document));
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const STORAGE_KEY='justice-tax-solutions.notice-response-planner.v1';
  const sensitivePatterns=[/\b\d{3}-\d{2}-\d{4}\b/,/\b\d{2}-\d{7}\b/,/\b(?:\d[ -]?){9,17}\b/i,/\b(?:ssn|social security|itin|ein|routing number|bank account|access code|pin)\b\s*[:#-]?\s*[a-z0-9-]{4,}/i];
  const clean=(v,max=800)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,max);
  function containsSensitive(input={}){return Object.values(input).some(v=>typeof v==='string'&&sensitivePatterns.some(r=>r.test(v)));}
  function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))) return null; const d=new Date(`${value}T12:00:00Z`); return Number.isFinite(d.getTime())?d:null;}
  function dateAssessment(responseDate,now=new Date()){
    const d=validDate(responseDate); if(!d) return {key:'unknown',days:null,label:'Date needs verification',detail:'No valid response date was entered. Check the original notice.'};
    const today=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),12)); const days=Math.ceil((d-today)/86400000);
    if(days<0) return {key:'past',days,label:'Date entered has passed',detail:'Contact the agency or an appropriate professional promptly and verify available options. Do not assume the matter is closed.'};
    if(days<=7) return {key:'immediate',days,label:'Immediate attention',detail:'The entered date is within 7 days. Verify the notice and response method now.'};
    if(days<=14) return {key:'soon',days,label:'Act soon',detail:'The entered date is within 14 days. Gather records and verify the response path.'};
    if(days<=30) return {key:'plan',days,label:'Plan now',detail:'The entered date is within 30 days. Begin gathering and reviewing records.'};
    return {key:'routine',days,label:'Prepare and verify',detail:'The entered date is more than 30 days away. Do not delay verifying the notice instructions.'};
  }
  function splitItems(value){return clean(value,1200).split(/[;\n,]+/).map(x=>clean(x,140)).filter(Boolean).slice(0,12);}
  function buildPlan(raw={},now=new Date()){
    const input={language:raw.language==='es'?'es':'en',agency:clean(raw.agency,80),notice_number:clean(raw.notice_number,80),tax_period:clean(raw.tax_period,80),notice_date:clean(raw.notice_date,20),response_date:clean(raw.response_date,20),issue:clean(raw.issue,120),amount:clean(raw.amount,40),requested_action:clean(raw.requested_action,600),response_method:clean(raw.response_method,100),documents:clean(raw.documents,800),actions_taken:clean(raw.actions_taken,600),questions:clean(raw.questions,800)};
    if(!input.agency||!input.issue) return {ok:false,error:'Choose an agency and general issue.'};
    if(containsSensitive(input)) return {ok:false,error:'Sensitive identifying or financial information may be present. Remove it before creating the packet.'};
    const date=dateAssessment(input.response_date,now);
    const docs=splitItems(input.documents);
    const questions=splitItems(input.questions);
    const checklist=[
      'Read every page and keep the envelope or delivery record.',
      'Confirm the notice or letter number, tax period, amount, and response date directly from the original.',
      'Compare the notice with the return, payment record, or other source documents involved.',
      'Use only the response method stated on the notice or verified on the agency’s official website.',
      'Keep copies of anything sent and record the date, method, and confirmation number.',
      'Do not send original records unless the agency specifically requires them.'
    ];
    if(!input.response_date) checklist.unshift('Find and verify the exact response date printed on the notice.');
    if(input.issue.includes('Identity')) checklist.push('Use only official agency identity-verification instructions; watch for impersonation scams.');
    if(input.issue.includes('Business')||input.issue.includes('payroll')) checklist.push('Separate business, payroll, sales-tax, and personal records before responding.');
    if(input.issue.includes('Balance')||input.issue.includes('Penalty')) checklist.push('Separate agreement or disagreement with the amount from any payment-option question.');
    const packet={
      ok:true,packet_schema:'jts.taxNoticeResponsePlanner.v1',generated_at:new Date().toISOString(),input,date_assessment:date,
      summary:{agency:input.agency,notice_number:input.notice_number||'Not entered',tax_period:input.tax_period||'Not entered',issue:input.issue,amount:input.amount||'Not entered',requested_action:input.requested_action||'Needs review',response_method:input.response_method||'Needs verification'},
      checklist,documents:docs.length?docs:['List the records referenced by the notice and the records supporting your position.'],
      questions:questions.length?questions:['What exact change, payment, record, or verification does the agency request?','Which facts or amounts do I agree or disagree with?','What response method and proof of delivery should I use?'],
      response_outline:[
        `Agency and notice: ${input.agency}${input.notice_number?` — ${input.notice_number}`:''}.`,
        `Tax period: ${input.tax_period||'[confirm period]'}.`,
        `Purpose of response: ${input.requested_action||'[state what the notice requests and what you are providing]'}.`,
        'Facts I can confirm: [add only accurate, supported facts].',
        'Items I disagree with or need explained: [list each item separately].',
        'Records enclosed or uploaded: [list copies, not originals, unless required].',
        'Requested next step: [state the action or explanation requested without demanding a guaranteed result].'
      ],
      limitations:['The response date assessment uses only the date entered by the user.','The planner does not verify the notice, calculate legal deadlines, send a response, file a return, or create representation.','The original notice and current official agency instructions control.']
    };
    return packet;
  }
  function labels(lang){return lang==='es'?{title:'Paquete de preparación para aviso fiscal',summary:'Resumen',date:'Revisión de fecha',checklist:'Lista de pasos',documents:'Documentos para reunir',questions:'Preguntas para resolver',outline:'Esquema factual de respuesta',limits:'Límites importantes'}:{title:'Tax Notice Response Preparation Packet',summary:'Summary',date:'Date review',checklist:'Action checklist',documents:'Records to gather',questions:'Questions to resolve',outline:'Factual response outline',limits:'Important limits'};}
  function textPacket(plan){const l=labels(plan.input.language); const s=plan.summary; return [l.title,`Generated: ${plan.generated_at}`,`${l.summary}:`,...Object.entries(s).map(([k,v])=>`- ${k.replace(/_/g,' ')}: ${v}`),`${l.date}: ${plan.date_assessment.label}. ${plan.date_assessment.detail}`,`${l.checklist}:`,...plan.checklist.map(x=>`- ${x}`),`${l.documents}:`,...plan.documents.map(x=>`- ${x}`),`${l.questions}:`,...plan.questions.map(x=>`- ${x}`),`${l.outline}:`,...plan.response_outline.map(x=>`- ${x}`),`${l.limits}:`,...plan.limitations.map(x=>`- ${x}`),''].join('\n');}
  function el(doc,tag,text,cls){const n=doc.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n;}
  function render(doc,target,plan){target.replaceChildren(); const l=labels(plan.input.language); const h=el(doc,'h3',l.title); target.append(h); const s=el(doc,'dl'); for(const [k,v] of Object.entries(plan.summary)){const dt=el(doc,'dt',k.replace(/_/g,' ')); const dd=el(doc,'dd',v); s.append(dt,dd);} target.append(s); const date=el(doc,'div',`${plan.date_assessment.label}: ${plan.date_assessment.detail}`,'notice-text'); target.append(date); for(const [heading,items] of [[l.checklist,plan.checklist],[l.documents,plan.documents],[l.questions,plan.questions],[l.outline,plan.response_outline],[l.limits,plan.limitations]]){target.append(el(doc,'h3',heading)); const ul=el(doc,'ul',undefined,'list-clean'); items.forEach(x=>ul.append(el(doc,'li',x))); target.append(ul);} }
  function download(doc,name,type,content){const a=doc.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; doc.body.append(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},0);}
  function formData(form){return Object.fromEntries(new FormData(form).entries());}
  function fill(form,data){for(const [k,v] of Object.entries(data||{})){const field=form.elements.namedItem(k); if(field&&typeof v==='string') field.value=v;}}
  function mount(doc){const form=doc.getElementById('tax-notice-response-planner-form'); if(!form)return; const status=doc.getElementById('tax-notice-response-planner-status'); const output=doc.getElementById('tax-notice-response-planner-output'); const actions=doc.getElementById('notice-planner-actions'); let current=null;
    form.addEventListener('submit',e=>{e.preventDefault(); const plan=buildPlan(formData(form)); if(!plan.ok){current=null; output.replaceChildren(); actions.hidden=true; status.textContent=plan.error; return;} current=plan; render(doc,output,plan); actions.hidden=false; status.textContent='Packet created. Review every item against the original notice.';});
    doc.getElementById('notice-planner-save').addEventListener('click',()=>{if(!current)return; localStorage.setItem(STORAGE_KEY,JSON.stringify(current.input)); status.textContent='Draft saved on this device.';});
    doc.getElementById('notice-planner-load').addEventListener('click',()=>{try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null'); if(!saved){status.textContent='No saved draft was found on this device.';return;} fill(form,saved); status.textContent='Saved draft loaded. Create the packet again to review it.';}catch{status.textContent='The saved draft could not be read.';}});
    doc.getElementById('notice-planner-clear').addEventListener('click',()=>{form.reset(); current=null; output.replaceChildren(); actions.hidden=true; localStorage.removeItem(STORAGE_KEY); status.textContent='Form and saved draft cleared.';});
    doc.getElementById('notice-planner-download-text').addEventListener('click',()=>current&&download(doc,'tax-notice-response-packet.txt','text/plain;charset=utf-8',textPacket(current)));
    doc.getElementById('notice-planner-download-json').addEventListener('click',()=>current&&download(doc,'tax-notice-response-packet.json','application/json;charset=utf-8',JSON.stringify(current,null,2)));
    doc.getElementById('notice-planner-print').addEventListener('click',()=>window.print());
  }
  return {STORAGE_KEY,containsSensitive,dateAssessment,buildPlan,textPacket,mount};
});

