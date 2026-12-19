(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document)root.addEventListener('DOMContentLoaded',()=>api.mount(root.document));
})(typeof window!=='undefined'?window:null,function(){
'use strict';

const STORAGE_KEY='jts.taxContactCommunicationLog.v1';
const MAX_ENTRIES=8;
const sensitive=[
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b\d{2}-\d{7}\b/,
  /\b(?:\d[ -]*?){9,18}\b/,
  /\b(?:ssn|itin|ein|account number|routing number|password|pin|access code|notice number|confirmation number|reference number|case number)\s*[:#-]?\s*[a-z0-9-]{4,}/i
];
function text(v){return String(v==null?'':v).trim();}
function years(v){return [...new Set((text(v).match(/\b(?:19|20)\d{2}\b/g)||[]).map(Number))].sort();}
function containsSensitive(v){let body='';try{body=JSON.stringify(v);}catch(e){body=text(v);}return sensitive.some(r=>r.test(body));}
function label(value,language){
  const es=language==='es';
  const labels={
    phone:{en:'Phone call',es:'Llamada telefónica'},portal:{en:'Online account or portal message',es:'Cuenta en línea o mensaje del portal'},mail:{en:'Mail or delivery',es:'Correo o entrega'},email:{en:'Email',es:'Correo electrónico'},in_person:{en:'In person',es:'En persona'},professional:{en:'Professional communication',es:'Comunicación profesional'},other:{en:'Other',es:'Otro'},
    outgoing:{en:'Sent or initiated',es:'Enviada o iniciada'},incoming:{en:'Received',es:'Recibida'},two_way:{en:'Two-way conversation',es:'Conversación de dos vías'},
    completed:{en:'Completed',es:'Completada'},waiting:{en:'Waiting for response',es:'Esperando respuesta'},follow_up:{en:'Follow-up needed',es:'Se necesita seguimiento'},needs_review:{en:'Needs review',es:'Necesita revisión'}
  };
  const item=labels[value];return item?(es?item.es:item.en):text(value);
}
function entryFrom(data,i,language){
  const date=text(data[`entry_date_${i}`]);
  const method=text(data[`entry_method_${i}`])||'phone';
  const direction=text(data[`entry_direction_${i}`])||'two_way';
  const office=text(data[`entry_office_${i}`]);
  const summary=text(data[`entry_summary_${i}`]);
  const outcome=text(data[`entry_outcome_${i}`]);
  const next=text(data[`entry_next_${i}`]);
  const followDate=text(data[`entry_follow_date_${i}`]);
  const status=text(data[`entry_status_${i}`])||'completed';
  const note=text(data[`entry_note_${i}`]);
  if(!date&&!office&&!summary&&!outcome&&!next&&!followDate&&!note)return null;
  if(!date||!summary)return{error:language==='es'?`La entrada ${i} necesita una fecha y un resumen.`:`Entry ${i} needs both a date and a summary.`};
  return{date,method,method_label:label(method,language),direction,direction_label:label(direction,language),office,summary,outcome,next_action:next,follow_up_date:followDate,status,status_label:label(status,language),note};
}
function buildPacket(data={}){
  const language=data.language==='es'?'es':'en';
  if(containsSensitive(data))return{ok:false,error:language==='es'?'Elimine identificadores sensibles antes de crear el registro.':'Remove sensitive identifiers before creating the log.'};
  const entries=[];
  for(let i=1;i<=MAX_ENTRIES;i++){
    const item=entryFrom(data,i,language);
    if(item&&item.error)return{ok:false,error:item.error};
    if(item)entries.push(item);
  }
  if(!entries.length)return{ok:false,error:language==='es'?'Añada al menos una comunicación con fecha y resumen.':'Add at least one dated communication with a summary.'};
  entries.sort((a,b)=>a.date.localeCompare(b.date)||a.summary.localeCompare(b.summary));
  const communications=entries.map(x=>[x.date,x.method_label,x.direction_label,x.office,x.summary,x.outcome?`${language==='es'?'Resultado':'Outcome'}: ${x.outcome}`:'',x.next_action?`${language==='es'?'Próximo paso':'Next step'}: ${x.next_action}`:'',x.follow_up_date?`${language==='es'?'Seguimiento':'Follow-up'}: ${x.follow_up_date}`:'',x.status_label].filter(Boolean).join(' | '));
  const actions_taken=entries.filter(x=>x.status==='completed').map(x=>x.summary);
  const follow_up_actions=entries.map(x=>x.next_action).filter(Boolean);
  const stated_dates=entries.map(x=>`${x.date} — ${x.summary}`);
  const timeline_entries=entries.map(x=>[x.date,x.status_label,x.summary,x.follow_up_date?`${language==='es'?'Seguimiento':'Follow-up'}: ${x.follow_up_date}`:''].filter(Boolean).join(' | '));
  const questions_to_verify=[];
  const professional_review_flags=[];
  for(const x of entries){
    if(x.status==='waiting'&&!x.next_action)questions_to_verify.push(language==='es'?`Defina el próximo seguimiento para: ${x.summary}`:`Set the next follow-up for: ${x.summary}`);
    if(x.status==='needs_review')professional_review_flags.push(language==='es'?`Revisar la comunicación: ${x.summary}`:`Review communication: ${x.summary}`);
  }
  return{
    ok:true,
    packet_schema:'jts.taxContactCommunicationLog.v1',
    language,
    topic:text(data.topic)||(language==='es'?'Registro de comunicaciones tributarias':'Tax contact and communication log'),
    tax_years:years(data.tax_years),
    agency:text(data.agency),
    communication_entries:communications,
    communication_entry_details:entries,
    actions_taken,
    follow_up_actions,
    stated_dates,
    timeline_entries,
    questions_to_verify,
    professional_review_flags,
    general_note:text(data.general_note),
    created_at:new Date().toISOString(),
    limitations:[
      language==='es'?'Registra solamente la información general que ingresa el usuario.':'Records only general information entered by the user.',
      language==='es'?'No carga, transmite ni conserva automáticamente datos o documentos.':'Does not upload, transmit, or automatically retain data or documents.',
      language==='es'?'No contacta a una agencia o profesional, no calcula plazos y no presenta ni envía nada.':'Does not contact an agency or professional, calculate deadlines, file, or submit anything.'
    ]
  };
}
function packetText(p){
  const es=p.language==='es',h=(en,sp)=>es?sp:en;
  const out=[h('Tax Contact & Communication Log','Registro de contactos y comunicaciones tributarias'),'',`${h('Topic','Tema')}: ${p.topic}`,`${h('Tax years','Años fiscales')}: ${p.tax_years.join(', ')||h('Not identified','No identificados')}`,`${h('Agency','Agencia')}: ${p.agency||h('Not identified','No identificada')}`,''];
  if(p.general_note)out.push(h('General note','Nota general')+':',p.general_note,'');
  out.push(h('Communication history','Historial de comunicaciones')+':');
  for(const x of p.communication_entry_details){
    out.push(`• ${x.date} — ${x.summary}`);
    out.push(`  ${h('Method','Método')}: ${x.method_label} · ${h('Direction','Dirección')}: ${x.direction_label} · ${h('Status','Estado')}: ${x.status_label}`);
    if(x.office)out.push(`  ${h('Office or department','Oficina o departamento')}: ${x.office}`);
    if(x.outcome)out.push(`  ${h('Outcome','Resultado')}: ${x.outcome}`);
    if(x.next_action)out.push(`  ${h('Next action','Próxima acción')}: ${x.next_action}`);
    if(x.follow_up_date)out.push(`  ${h('Follow-up date','Fecha de seguimiento')}: ${x.follow_up_date}`);
    if(x.note)out.push(`  ${h('Note','Nota')}: ${x.note}`);
  }
  const groups=[[h('Questions to verify','Preguntas por verificar'),p.questions_to_verify],[h('Professional-review flags','Indicadores para revisión profesional'),p.professional_review_flags]];
  for(const [title,items] of groups){out.push('',title+':',...(items.length?items.map(x=>'• '+x):['• '+h('None recorded','Ninguno registrado')]))}
  out.push('',h('Limits','Límites')+':',...p.limitations.map(x=>'• '+x));
  return out.join('\n');
}
function download(doc,name,type,body){const a=doc.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),500);}
function mount(doc){
  const form=doc.getElementById('tax-contact-log-form');if(!form)return;
  const status=doc.getElementById('tax-contact-log-status'),output=doc.getElementById('tax-contact-log-output'),actions=doc.getElementById('tax-contact-log-actions');let current=null;
  const values=()=>Object.fromEntries(new FormData(form).entries());
  const show=m=>{status.textContent=m;status.classList.add('show');};
  const render=p=>{output.replaceChildren();const pre=doc.createElement('pre');pre.className='packet-preview';pre.textContent=packetText(p);output.appendChild(pre);actions.hidden=false;};
  form.addEventListener('submit',e=>{e.preventDefault();const p=buildPacket(values());if(!p.ok){current=null;output.replaceChildren();actions.hidden=true;show(p.error);return;}current=p;render(p);show(p.language==='es'?'Registro creado. Verifique cada entrada con sus registros originales.':'Log created. Verify every entry against your original records.');});
  doc.getElementById('tax-contact-log-save').addEventListener('click',()=>{if(!current)return;localStorage.setItem(STORAGE_KEY,JSON.stringify({input:values(),packet:current}));show(current.language==='es'?'Guardado solo en este navegador y dispositivo.':'Saved only in this browser on this device.');});
  doc.getElementById('tax-contact-log-load').addEventListener('click',()=>{try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(!saved||!saved.input){show('No saved draft was found on this device.');return;}for(const [k,v] of Object.entries(saved.input)){const f=form.elements.namedItem(k);if(f)f.value=v;}current=buildPacket(saved.input);if(current.ok){render(current);show('Saved draft loaded from this device.');}}catch(e){show('The saved draft could not be read.');}});
  doc.getElementById('tax-contact-log-clear').addEventListener('click',()=>{form.reset();output.replaceChildren();actions.hidden=true;current=null;localStorage.removeItem(STORAGE_KEY);show('Form and device-only saved draft cleared.');});
  doc.getElementById('tax-contact-log-download-text').addEventListener('click',()=>current&&download(doc,'tax-contact-communication-log.txt','text/plain',packetText(current)));
  doc.getElementById('tax-contact-log-download-json').addEventListener('click',()=>current&&download(doc,'tax-contact-communication-log.json','application/json',JSON.stringify(current,null,2)));
  doc.getElementById('tax-contact-log-print').addEventListener('click',()=>current&&window.print());
}
return{STORAGE_KEY,MAX_ENTRIES,containsSensitive,years,buildPacket,packetText,mount};
});
