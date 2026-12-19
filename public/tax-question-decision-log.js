(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document)root.addEventListener('DOMContentLoaded',()=>api.mount(root.document));
})(typeof window!=='undefined'?window:null,function(){
'use strict';

const STORAGE_KEY='jts.taxQuestionDecisionLog.v1';
const MAX_ENTRIES=6;
const sensitive=[
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b\d{2}-\d{7}\b/,
  /\b(?:\d[ -]*?){9,18}\b/,
  /\b(?:ssn|itin|ein|account number|routing number|password|pin|access code|notice number|confirmation number|reference number|case number)\s*[:#-]?\s*[a-z0-9-]{4,}/i
];
function text(v){return String(v==null?'':v).trim();}
function list(v){return text(v).split(/[\n;]+/).map(x=>x.trim()).filter(Boolean);}
function unique(items){const seen=new Set();return items.filter(x=>{const k=text(x).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(!k||seen.has(k))return false;seen.add(k);return true;});}
function years(v){return [...new Set((text(v).match(/\b(?:19|20)\d{2}\b/g)||[]).map(Number))].sort();}
function containsSensitive(v){let body='';try{body=JSON.stringify(v);}catch{body=text(v);}return sensitive.some(r=>r.test(body));}
function statusLabel(v,lang){const en={open:'Open question',waiting:'Waiting for information',review:'Needs professional review',resolved:'Resolved by the user'};const es={open:'Pregunta abierta',waiting:'En espera de información',review:'Necesita revisión profesional',resolved:'Resuelta por el usuario'};return (lang==='es'?es:en)[v]||(lang==='es'?'Pregunta abierta':'Open question');}
function basisLabel(v,lang){const en={official_source:'Official source or document',user_assumption:'User assumption or memory',agency_statement:'Agency statement',professional_input:'Professional input',unknown:'Unknown or not yet verified'};const es={official_source:'Fuente o documento oficial',user_assumption:'Suposición o memoria del usuario',agency_statement:'Declaración de una agencia',professional_input:'Aporte profesional',unknown:'Desconocido o aún no verificado'};return (lang==='es'?es:en)[v]||(lang==='es'?'Desconocido o aún no verificado':'Unknown or not yet verified');}
function reviewerLabel(v,lang){const en={self:'User can verify',agency:'Agency or official source',preparer:'Tax preparer',ea:'Enrolled agent',cpa:'CPA or accountant',attorney:'Tax attorney',other:'Other reviewer'};const es={self:'El usuario puede verificar',agency:'Agencia o fuente oficial',preparer:'Preparador de impuestos',ea:'Agente registrado',cpa:'CPA o contador',attorney:'Abogado tributario',other:'Otro revisor'};return (lang==='es'?es:en)[v]||(lang==='es'?'El usuario puede verificar':'User can verify');}
function entryFrom(input,i,lang){const question=text(input[`entry_question_${i}`]);if(!question)return null;const status=text(input[`entry_status_${i}`])||'open';const basis=text(input[`entry_basis_${i}`])||'unknown';const reviewer=text(input[`entry_reviewer_${i}`])||'self';return{
  number:i,
  question,
  status,
  status_label:statusLabel(status,lang),
  basis,
  basis_label:basisLabel(basis,lang),
  source_label:text(input[`entry_source_${i}`]),
  options:list(input[`entry_options_${i}`]),
  reviewer,
  reviewer_label:reviewerLabel(reviewer,lang),
  decision:text(input[`entry_decision_${i}`]),
  next_action:text(input[`entry_next_${i}`]),
  note:text(input[`entry_note_${i}`])
};}
function formatEntry(e){return [e.status_label,e.question,`Basis: ${e.basis_label}`,e.source_label?`Source: ${e.source_label}`:'',e.options.length?`Options: ${e.options.join(' / ')}`:'',`Reviewer: ${e.reviewer_label}`,e.decision?`Decision: ${e.decision}`:'',e.next_action?`Next step: ${e.next_action}`:''].filter(Boolean).join(' | ');}
function buildPacket(input){input={...input};if(containsSensitive(input))return{ok:false,error:'Remove sensitive identifiers, account numbers, access codes, or document text before creating a log.'};const lang=input.language==='es'?'es':'en';const entries=[];for(let i=1;i<=MAX_ENTRIES;i++){const e=entryFrom(input,i,lang);if(e)entries.push(e);}if(!entries.length)return{ok:false,error:'Enter at least one general tax question.'};
  const unresolved=entries.filter(e=>e.status!=='resolved').map(e=>e.question);
  const decisions=entries.filter(e=>e.decision).map(e=>`${e.question} — ${e.decision}`);
  const next=entries.filter(e=>e.next_action).map(e=>e.next_action);
  const flags=entries.filter(e=>e.status==='review'||['ea','cpa','attorney'].includes(e.reviewer)).map(e=>`${e.question} — ${e.reviewer_label}`);
  return{
    ok:true,
    packet_schema:'jts.taxQuestionDecisionLog.v1',
    language:lang,
    topic:text(input.topic)||'Tax question and decision log',
    tax_years:years(input.tax_years),
    agency:text(input.agency),
    general_note:text(input.general_note),
    question_entry_details:entries,
    question_entries:entries.map(formatEntry),
    questions_to_resolve:unique(unresolved),
    decisions_recorded:unique(decisions),
    follow_up_actions:unique(next),
    professional_review_flags:unique(flags),
    created_at:new Date().toISOString(),
    limitations:[
      lang==='es'?'Este registro organiza preguntas y decisiones ingresadas por el usuario; no responde las preguntas.':'This log organizes user-entered questions and decisions; it does not answer the questions.',
      lang==='es'?'No verifica una fuente, credencial, fecha, cálculo, opción ni resultado.':'It does not verify a source, credential, date, calculation, option, or result.',
      lang==='es'?'No carga, transmite, presenta, envía, paga ni crea representación.':'It does not upload, transmit, file, submit, pay, or create representation.'
    ]
  };}
function labels(lang){return lang==='es'?{title:'Registro de preguntas y decisiones tributarias',years:'Años fiscales',questions:'Preguntas abiertas',decisions:'Decisiones registradas',actions:'Próximas acciones',flags:'Revisión profesional',limits:'Límites importantes'}:{title:'Tax Question & Decision Log',years:'Tax years',questions:'Open questions',decisions:'Decisions recorded',actions:'Next actions',flags:'Professional-review flags',limits:'Important limits'};}
function packetText(p){const l=labels(p.language),lines=[l.title,`Generated: ${p.created_at}`,`${l.years}: ${p.tax_years.join(', ')||'Not identified'}`,`Topic: ${p.topic}`];for(const e of p.question_entry_details){lines.push('',`${e.number}. ${e.question}`,`Status: ${e.status_label}`,`Basis: ${e.basis_label}`,`Reviewer: ${e.reviewer_label}`);if(e.source_label)lines.push(`Source label: ${e.source_label}`);if(e.options.length)lines.push(`Options: ${e.options.join(' | ')}`);if(e.decision)lines.push(`Decision: ${e.decision}`);if(e.next_action)lines.push(`Next action: ${e.next_action}`);if(e.note)lines.push(`Note: ${e.note}`);}for(const [head,items] of [[l.questions,p.questions_to_resolve],[l.decisions,p.decisions_recorded],[l.actions,p.follow_up_actions],[l.flags,p.professional_review_flags],[l.limits,p.limitations]]){lines.push('',`${head}:`);(items.length?items:['None recorded.']).forEach(x=>lines.push(`- ${x}`));}return lines.join('\n');}
function el(doc,tag,textValue,cls){const n=doc.createElement(tag);if(cls)n.className=cls;if(textValue!==undefined)n.textContent=textValue;return n;}
function render(doc,target,p){target.replaceChildren();const l=labels(p.language);target.append(el(doc,'h3',l.title),el(doc,'p',`${p.topic} · ${p.tax_years.join(', ')||'No tax year identified'}`,'notice-text'));for(const e of p.question_entry_details){const box=el(doc,'div',undefined,'card');box.append(el(doc,'h3',`${e.number}. ${e.question}`),el(doc,'p',`${e.status_label} · ${e.basis_label} · ${e.reviewer_label}`,'notice-text'));if(e.source_label)box.append(el(doc,'p',`Source label: ${e.source_label}`));if(e.options.length){box.append(el(doc,'h4','Options recorded'));const ul=el(doc,'ul',undefined,'list-clean');e.options.forEach(x=>ul.append(el(doc,'li',x)));box.append(ul);}if(e.decision)box.append(el(doc,'p',`Decision: ${e.decision}`));if(e.next_action)box.append(el(doc,'p',`Next action: ${e.next_action}`));target.append(box);}for(const [head,items] of [[l.questions,p.questions_to_resolve],[l.decisions,p.decisions_recorded],[l.actions,p.follow_up_actions],[l.flags,p.professional_review_flags],[l.limits,p.limitations]]){target.append(el(doc,'h3',head));const ul=el(doc,'ul',undefined,'list-clean');(items.length?items:['None recorded.']).forEach(x=>ul.append(el(doc,'li',x)));target.append(ul);}}
function download(doc,name,type,content){const a=doc.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;doc.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},0);}
function mount(doc){const form=doc.querySelector('#tax-question-decision-form');if(!form)return;const status=doc.querySelector('#tax-question-decision-status'),output=doc.querySelector('#tax-question-decision-output'),actions=doc.querySelector('#tax-question-decision-actions');let current=null;const values=()=>Object.fromEntries(new FormData(form).entries());const show=m=>{status.textContent=m;status.classList.add('show');};form.addEventListener('submit',e=>{e.preventDefault();const p=buildPacket(values());if(!p.ok){current=null;output.replaceChildren();actions.hidden=true;show(p.error);return;}current=p;render(doc,output,p);actions.hidden=false;show('Question and decision log created. Verify every source, answer, and decision before acting.');});doc.querySelector('#tax-question-decision-save').addEventListener('click',()=>{if(!current)return;localStorage.setItem(STORAGE_KEY,JSON.stringify({input:values(),packet:current}));show('Saved only in this browser on this device.');});doc.querySelector('#tax-question-decision-load').addEventListener('click',()=>{try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(!saved||!saved.input){show('No saved draft was found on this device.');return;}Object.entries(saved.input).forEach(([k,v])=>{const f=form.elements.namedItem(k);if(f)f.value=v;});current=buildPacket(saved.input);if(current.ok){render(doc,output,current);actions.hidden=false;show('Saved draft loaded from this device.');}}catch{show('The saved draft could not be read.');}});doc.querySelector('#tax-question-decision-clear').addEventListener('click',()=>{form.reset();output.replaceChildren();actions.hidden=true;current=null;localStorage.removeItem(STORAGE_KEY);show('Form and device-only saved draft cleared.');});doc.querySelector('#tax-question-decision-download-text').addEventListener('click',()=>current&&download(doc,'tax-question-decision-log.txt','text/plain',packetText(current)));doc.querySelector('#tax-question-decision-download-json').addEventListener('click',()=>current&&download(doc,'tax-question-decision-log.json','application/json',JSON.stringify(current,null,2)));doc.querySelector('#tax-question-decision-print').addEventListener('click',()=>current&&window.print());}
return{STORAGE_KEY,MAX_ENTRIES,containsSensitive,years,buildPacket,packetText,mount};
});
