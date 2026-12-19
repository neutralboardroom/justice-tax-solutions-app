(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document)root.addEventListener('DOMContentLoaded',()=>api.mount(root.document));
})(typeof window!=='undefined'?window:null,function(){
'use strict';

const STORAGE_KEY='jts.taxDateFollowUpTimeline.v1';
const MAX_ENTRIES=8;
const sensitive=[
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b\d{2}-\d{7}\b/,
  /\b(?:\d[ -]*?){9,18}\b/,
  /\b(?:ssn|itin|ein|account|routing|password|pin|access code|notice number|confirmation number|reference number)\s*[:#-]?\s*[a-z0-9-]{4,}/i
];
function text(v){return String(v==null?'':v).trim();}
function lines(v){return text(v).split(/[\n;]+/).map(x=>x.trim()).filter(Boolean);}
function years(v){return [...new Set((text(v).match(/\b(?:19|20)\d{2}\b/g)||[]).map(Number))].sort();}
function containsSensitive(v){let body='';try{body=JSON.stringify(v);}catch(e){body=text(v);}return sensitive.some(r=>r.test(body));}
function label(value,language){
  const es=language==='es';
  const labels={
    notice:{en:'Notice or letter',es:'Aviso o carta'},return:{en:'Return or form',es:'Declaración o formulario'},payment:{en:'Payment or receipt',es:'Pago o recibo'},agency:{en:'Agency communication',es:'Comunicación de la agencia'},professional:{en:'Professional communication',es:'Comunicación profesional'},other:{en:'Other record',es:'Otro registro'},
    planned:{en:'Planned',es:'Planificado'},completed:{en:'Completed',es:'Completado'},waiting:{en:'Waiting for response',es:'Esperando respuesta'},needs_review:{en:'Needs review',es:'Necesita revisión'},
    stated:{en:'Copied from a source',es:'Copiada de una fuente'},user_planned:{en:'User-planned date',es:'Fecha planificada por el usuario'},uncertain:{en:'Uncertain',es:'Incierta'}
  };
  const item=labels[value];return item?(es?item.es:item.en):text(value);
}
function entryFrom(data,i,language){
  const date=text(data[`entry_date_${i}`]);
  const event=text(data[`entry_event_${i}`]);
  const follow=text(data[`entry_follow_up_${i}`]);
  const source=text(data[`entry_source_${i}`]);
  const status=text(data[`entry_status_${i}`])||'planned';
  const certainty=text(data[`entry_certainty_${i}`])||'stated';
  const note=text(data[`entry_note_${i}`]);
  if(!date&&!event&&!follow&&!note)return null;
  if(!date||!event)return{error:language==='es'?`La entrada ${i} necesita una fecha y un evento.`:`Entry ${i} needs both a date and an event.`};
  return{date,event,source_type:source||'other',source_label:label(source||'other',language),status,status_label:label(status,language),certainty,certainty_label:label(certainty,language),follow_up:follow,note};
}
function buildPacket(data={}){
  const language=data.language==='es'?'es':'en';
  if(containsSensitive(data))return{ok:false,error:language==='es'?'Elimine identificadores sensibles antes de crear la cronología.':'Remove sensitive identifiers before creating the timeline.'};
  const entries=[];
  for(let i=1;i<=MAX_ENTRIES;i++){
    const item=entryFrom(data,i,language);
    if(item&&item.error)return{ok:false,error:item.error};
    if(item)entries.push(item);
  }
  if(!entries.length)return{ok:false,error:language==='es'?'Añada al menos una fecha y un evento verificables.':'Add at least one verifiable date and event.'};
  entries.sort((a,b)=>a.date.localeCompare(b.date)||a.event.localeCompare(b.event));
  const stated_dates=entries.map(x=>`${x.date} — ${x.event}`);
  const timeline_entries=entries.map(x=>[x.date,x.status_label,x.event,x.follow_up?`${language==='es'?'Seguimiento':'Follow-up'}: ${x.follow_up}`:'',x.certainty_label].filter(Boolean).join(' | '));
  const follow_up_actions=entries.map(x=>x.follow_up).filter(Boolean);
  const questions_to_verify=[];
  const professional_review_flags=[];
  for(const x of entries){
    if(x.certainty==='uncertain')questions_to_verify.push(language==='es'?`Confirme la fecha y la fuente de: ${x.event}`:`Confirm the date and source for: ${x.event}`);
    if(x.status==='needs_review')professional_review_flags.push(language==='es'?`Revisar: ${x.event}`:`Review: ${x.event}`);
  }
  return{
    ok:true,
    packet_schema:'jts.taxDateFollowUpTimeline.v1',
    language,
    topic:text(data.topic)|| (language==='es'?'Cronología tributaria y seguimiento':'Tax dates and follow-up timeline'),
    tax_years:years(data.tax_years),
    agency:text(data.agency),
    timeline_entries,
    timeline_entry_details:entries,
    stated_dates,
    follow_up_actions,
    questions_to_verify,
    professional_review_flags,
    general_note:text(data.general_note),
    created_at:new Date().toISOString(),
    limitations:[
      language==='es'?'Las fechas son ingresadas por el usuario; la herramienta no calcula ni confirma plazos.':'Dates are user-entered; the tool does not calculate or confirm deadlines.',
      language==='es'?'No se cargan ni transmiten documentos o datos.':'No documents or data are uploaded or transmitted.',
      language==='es'?'No presenta, envía, paga ni contacta a una agencia o profesional.':'It does not file, submit, pay, or contact an agency or professional.'
    ]
  };
}
function packetText(p){
  const es=p.language==='es',h=(en,sp)=>es?sp:en;
  const out=[h('Tax Date & Follow-Up Timeline','Cronología de fechas y seguimiento tributario'),'',`${h('Topic','Tema')}: ${p.topic}`,`${h('Tax years','Años fiscales')}: ${p.tax_years.join(', ')||h('Not identified','No identificados')}`,`${h('Agency','Agencia')}: ${p.agency||h('Not identified','No identificada')}`,''];
  if(p.general_note)out.push(h('General note','Nota general')+':',p.general_note,'');
  out.push(h('Timeline','Cronología')+':');
  for(const x of p.timeline_entry_details){
    out.push(`• ${x.date} — ${x.event}`);
    out.push(`  ${h('Source','Fuente')}: ${x.source_label} · ${h('Status','Estado')}: ${x.status_label} · ${h('Certainty','Certeza')}: ${x.certainty_label}`);
    if(x.follow_up)out.push(`  ${h('Follow-up','Seguimiento')}: ${x.follow_up}`);
    if(x.note)out.push(`  ${h('Note','Nota')}: ${x.note}`);
  }
  const groups=[[h('Questions to verify','Preguntas por verificar'),p.questions_to_verify],[h('Professional-review flags','Indicadores para revisión profesional'),p.professional_review_flags]];
  for(const [title,items] of groups){out.push('',title+':',...(items.length?items.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]))}
  out.push('',h('Limits','Límites')+':',...p.limitations.map(x=>'• '+x));
  return out.join('\n');
}
function download(doc,name,type,body){const a=doc.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),500);}
function mount(doc){
  const form=doc.getElementById('tax-date-timeline-form');if(!form)return;
  const status=doc.getElementById('tax-date-timeline-status'),output=doc.getElementById('tax-date-timeline-output'),actions=doc.getElementById('tax-date-timeline-actions');let current=null;
  const values=()=>Object.fromEntries(new FormData(form).entries());
  const show=m=>{status.textContent=m;status.classList.add('show');};
  const render=p=>{output.replaceChildren();const pre=doc.createElement('pre');pre.className='packet-preview';pre.textContent=packetText(p);output.appendChild(pre);actions.hidden=false;};
  form.addEventListener('submit',e=>{e.preventDefault();const p=buildPacket(values());if(!p.ok){current=null;output.replaceChildren();actions.hidden=true;show(p.error);return;}current=p;render(p);show(p.language==='es'?'Cronología creada. Verifique cada fecha con la fuente original.':'Timeline created. Verify every date against the original source.');});
  doc.getElementById('tax-date-timeline-save').addEventListener('click',()=>{if(!current)return;localStorage.setItem(STORAGE_KEY,JSON.stringify({input:values(),packet:current}));show(current.language==='es'?'Guardada solo en este navegador y dispositivo.':'Saved only in this browser on this device.');});
  doc.getElementById('tax-date-timeline-load').addEventListener('click',()=>{try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(!saved||!saved.input){show('No saved draft was found on this device.');return;}for(const [k,v] of Object.entries(saved.input)){const f=form.elements.namedItem(k);if(f)f.value=v;}current=buildPacket(saved.input);if(current.ok){render(current);show('Saved draft loaded from this device.');}}catch(e){show('The saved draft could not be read.');}});
  doc.getElementById('tax-date-timeline-clear').addEventListener('click',()=>{form.reset();output.replaceChildren();actions.hidden=true;current=null;localStorage.removeItem(STORAGE_KEY);show('Form and device-only saved draft cleared.');});
  doc.getElementById('tax-date-timeline-download-text').addEventListener('click',()=>current&&download(doc,'tax-date-follow-up-timeline.txt','text/plain',packetText(current)));
  doc.getElementById('tax-date-timeline-download-json').addEventListener('click',()=>current&&download(doc,'tax-date-follow-up-timeline.json','application/json',JSON.stringify(current,null,2)));
  doc.getElementById('tax-date-timeline-print').addEventListener('click',()=>current&&window.print());
}
return{STORAGE_KEY,MAX_ENTRIES,containsSensitive,years,buildPacket,packetText,mount};
});
