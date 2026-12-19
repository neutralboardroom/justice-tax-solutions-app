(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.JTSTaxHelpToolFinder=api;})(typeof window!=='undefined'?window:null,function(){
'use strict';
const STORAGE_KEY='jts-tax-help-tool-finder-v1';
const TOOLS=[
 {id:'notice-next',cat:'notices',goals:['notice','not-sure'],en:'Tax notice next steps',es:'Próximos pasos para un aviso tributario',href:'/tax-notice-next-steps.html',descEn:'Understand what a notice is asking before you respond.',descEs:'Entienda lo que pide un aviso antes de responder.'},
 {id:'notice-organizer',cat:'notices',goals:['notice'],en:'IRS Notice Response Organizer',es:'Organizador de respuesta a avisos del IRS',href:'/irs-notice-response-organizer.html',descEn:'Organize the notice type, printed date, and records to gather without uploading it.',descEs:'Organice el tipo de aviso, la fecha impresa y los registros que debe reunir sin subirlo.'},
 {id:'notice-packet',cat:'notices',goals:['notice'],en:'Tax Notice Response Planner',es:'Planificador de respuesta a avisos',href:'/tax-notice-response-planner.html',descEn:'Build a preparation packet before a response or professional review.',descEs:'Prepare un paquete de trabajo antes de responder o pedir revisión profesional.'},
 {id:'debt',cat:'payments',goals:['owe','not-sure'],en:'Tax debt and payment-plan help',es:'Ayuda con deuda tributaria y planes de pago',href:'/tax-debt-payment-plan-help.html',descEn:'Start with the balance, agency, years, and collection posture.',descEs:'Comience con el saldo, la agencia, los años y la situación de cobro.'},
 {id:'federal-state-payment',cat:'payments',goals:['owe','estimated'],en:'Federal and state payment planning organizer',es:'Organizador de planificación de pagos federales y estatales',href:'/federal-state-payment-planning-organizer.html',descEn:'Separate federal, state, and local payment questions without making a payment.',descEs:'Separe preguntas de pagos federales, estatales y locales sin realizar un pago.'},
 {id:'estimated-review',cat:'payments',goals:['estimated'],en:'Estimated-tax payment review',es:'Revisión de pagos de impuestos estimados',href:'/estimated-tax-payment-review-organizer.html',descEn:'Organize periods, records, and questions before you calculate or pay.',descEs:'Organice períodos, registros y preguntas antes de calcular o pagar.'},
 {id:'withholding-estimated',cat:'payments',goals:['estimated'],en:'Withholding vs. estimated-payment comparison',es:'Comparación de retención y pagos estimados',href:'/withholding-estimated-payment-comparison-organizer.html',descEn:'Compare the questions to review before changing withholding or estimated payments.',descEs:'Compare las preguntas que debe revisar antes de cambiar retenciones o pagos estimados.'},
 {id:'back-returns',cat:'filing',goals:['unfiled','not-sure'],en:'Back taxes and unfiled returns',es:'Declaraciones atrasadas y no presentadas',href:'/back-taxes-unfiled-returns.html',descEn:'Organize missing years, income types, state history, and agency contact.',descEs:'Organice años faltantes, tipos de ingresos, historial estatal y contacto de agencias.'},
 {id:'amended',cat:'filing',goals:['amend'],en:'Amended-return help',es:'Ayuda con declaraciones enmendadas',href:'/amended-return-help.html',descEn:'Review what changed and whether federal or state returns may be affected.',descEs:'Revise qué cambió y si puede afectar declaraciones federales o estatales.'},
 {id:'filing-payment',cat:'filing',goals:['unfiled','amend','owe'],en:'Filing and payment coordination organizer',es:'Organizador de coordinación de presentación y pago',href:'/filing-extension-payment-coordination-organizer.html',descEn:'Keep extension, filing, and payment questions separate.',descEs:'Mantenga separadas las preguntas de prórroga, presentación y pago.'},
 {id:'records',cat:'records',goals:['records','not-sure'],en:'Tax records readiness planner',es:'Planificador de preparación de registros tributarios',href:'/tax-records-readiness-planner.html',descEn:'See what records you have, what may be missing, and what still needs verification.',descEs:'Vea qué registros tiene, cuáles pueden faltar y qué necesita verificación.'},
 {id:'evidence',cat:'records',goals:['records'],en:'Tax document evidence index',es:'Índice de documentos y evidencia tributaria',href:'/tax-document-evidence-index.html',descEn:'Track general record labels, source, date, status, and next action.',descEs:'Registre etiquetas generales, fuente, fecha, estado y próxima acción.'},
 {id:'timeline',cat:'records',goals:['records','notice'],en:'Tax date and follow-up timeline',es:'Cronología de fechas y seguimiento tributario',href:'/tax-date-follow-up-timeline-planner.html',descEn:'Put dates you can verify and your follow-ups into one local timeline.',descEs:'Reúna fechas verificables y seguimientos en una cronología local.'},
 {id:'action-file',cat:'records',goals:['records','professional','not-sure'],en:'Tax Action File Builder',es:'Constructor de Archivo de Acciones Tributarias',href:'/tax-action-file-builder.html',descEn:'Combine records, questions, dates, proof, and next actions into one local file.',descEs:'Combine registros, preguntas, fechas, comprobantes y próximas acciones en un archivo local.'},
 {id:'readiness',cat:'records',goals:['records','professional'],en:'Tax case preparation snapshot',es:'Resumen de preparación del caso tributario',href:'/tax-case-readiness-snapshot.html',descEn:'Create a private printable preparation view without a score or tax conclusion.',descEs:'Cree una vista privada e imprimible sin puntuación ni conclusión tributaria.'},
 {id:'refund',cat:'refunds',goals:['refund'],en:'Refund status and missing refund organizer',es:'Organizador de estado y reembolso faltante',href:'/refund-status-missing-refund-organizer.html',descEn:'Organize delayed, missing, reduced, or direct-deposit refund questions.',descEs:'Organice preguntas sobre reembolsos demorados, faltantes, reducidos o por depósito directo.'},
 {id:'identity',cat:'security',goals:['identity'],en:'Tax identity-protection organizer',es:'Organizador de protección de identidad tributaria',href:'/tax-identity-protection-organizer.html',descEn:'Plan account-security and identity-theft next steps without entering identifiers.',descEs:'Planifique seguridad de cuenta e identidad sin introducir identificadores.'},
 {id:'transcript',cat:'records',goals:['records','identity'],en:'IRS account and transcript organizer',es:'Organizador de cuenta y transcripciones del IRS',href:'/irs-account-transcript-organizer.html',descEn:'Plan which account records or transcripts to request using official routes.',descEs:'Planifique qué registros o transcripciones solicitar por canales oficiales.'},
 {id:'professional',cat:'professional',goals:['professional','notice','owe','unfiled','amend','identity'],en:'CPA, EA, or tax attorney review',es:'Revisión por CPA, EA o abogado tributario',href:'/cpa-ea-tax-attorney-review.html',descEn:'Understand which type of professional review may fit the issue.',descEs:'Entienda qué tipo de revisión profesional puede corresponder.'},
 {id:'handoff',cat:'professional',goals:['professional'],en:'Tax preparation handoff summary',es:'Resumen para revisión profesional',href:'/tax-preparation-handoff-summary.html',descEn:'Create a shorter local cover sheet from a Tax Action File for a review you choose.',descEs:'Cree una portada local más corta desde un Archivo de Acciones para una revisión que usted elija.'},
{"id": "prior", "cat": "filing", "goals": ["amend", "unfiled"], "href": "/review-past-returns.html", "en": "Review past returns", "es": "Revisar declaraciones anteriores", "descEn": "Explore what to check in an earlier return.", "descEs": "Vea qué revisar en una declaración anterior."},
{"id": "prior-check", "cat": "filing", "goals": ["amend"], "href": "/prior-return-review-organizer.html", "en": "Prior return checklist", "es": "Lista para declaraciones anteriores", "descEn": "Organize corrections by year.", "descEs": "Agrupe posibles correcciones por año."},
{"id": "proof", "cat": "payments", "goals": ["owe", "estimated", "unfiled"], "href": "/tax-filing-payment-proof-organizer.html", "en": "Filing and payment receipts", "es": "Comprobantes de presentación y pago", "descEn": "Track confirmations and missing receipts.", "descEs": "Identifique confirmaciones pendientes."},
{"id": "contacts", "cat": "notices", "goals": ["notice", "owe"], "href": "/tax-contact-communication-log.html", "en": "Contact log", "es": "Registro de contactos", "descEn": "Keep calls, letters and follow-ups in order.", "descEs": "Ordene llamadas y cartas."},
{"id": "decisions", "cat": "professional", "goals": ["professional"], "href": "/tax-question-decision-log.html", "en": "Questions and decisions", "es": "Preguntas y decisiones", "descEn": "Separate open questions from confirmed decisions.", "descEs": "Distinga las dudas de las decisiones."},
{"id": "amounts", "cat": "payments", "goals": ["owe", "estimated"], "href": "/tax-amount-reconciliation-worksheet.html", "en": "Compare amounts", "es": "Comparar importes", "descEn": "Flag differences between statements and records.", "descEs": "Detecte diferencias entre estados de cuenta y registros."},
{"id": "sources", "cat": "records", "goals": ["records", "professional"], "href": "/tax-source-question-cross-reference.html", "en": "Questions by source", "es": "Preguntas por fuente", "descEn": "Connect each question to a record.", "descEs": "Vincule cada pregunta con su comprobante."},
{"id": "events", "cat": "notices", "goals": ["notice"], "href": "/tax-issue-chronology-source-trail.html", "en": "Notice history", "es": "Historial de avisos", "descEn": "Put events in date order.", "descEs": "Ordene sucesos por fecha."},
{"id": "request", "cat": "records", "goals": ["records", "unfiled"], "href": "/tax-record-request-follow-up-planner.html", "en": "Request missing records", "es": "Solicitar documentos pendientes", "descEn": "Plan requests and reminders.", "descEs": "Prepare solicitudes y recordatorios."},
{"id": "receipt", "cat": "records", "goals": ["records"], "href": "/tax-record-receipt-review-log.html", "en": "Review incoming records", "es": "Revisar documentos recibidos", "descEn": "Check what arrived and what is missing.", "descEs": "Marque lo recibido y lo pendiente."},
{"id": "file-check", "cat": "records", "goals": ["records", "professional"], "href": "/tax-action-file-preparation-check.html", "en": "Check your action file", "es": "Revisar su archivo de acción", "descEn": "Find gaps before sharing a summary.", "descEs": "Detecte omisiones antes de compartir el resumen."},
{"id": "follow-up", "cat": "professional", "goals": ["professional"], "href": "/tax-professional-review-follow-up-log.html", "en": "After a consultation", "es": "Después de una consulta", "descEn": "Track unanswered questions and agreed next steps.", "descEs": "Anote dudas pendientes y próximos pasos."},
{"id": "authorization", "cat": "professional", "goals": ["professional", "identity"], "href": "/tax-representation-authorization-organizer.html", "en": "Representation and access", "es": "Representación y acceso", "descEn": "Compare representation and information access.", "descEs": "Compare representación y acceso a información."},
{"id": "retention", "cat": "records", "goals": ["records"], "href": "/tax-record-retention-review-organizer.html", "en": "Record retention review", "es": "Conservación de documentos", "descEn": "List records before deciding what to keep.", "descEs": "Enumere registros antes de decidir qué conservar."},
{"id": "consult", "cat": "professional", "goals": ["professional"], "href": "/tax-professional-consultation-organizer.html", "en": "Prepare for a consultation", "es": "Preparar una consulta", "descEn": "Choose questions for a tax professional.", "descEs": "Elija preguntas para un profesional tributario."}];
const CAT_LABELS={all:['All tools','Todas las herramientas'],notices:['Notices and agency letters','Avisos y cartas de agencias'],filing:['Filing and amendments','Presentación y enmiendas'],payments:['Payments and balances','Pagos y saldos'],records:['Records and preparation','Registros y preparación'],refunds:['Refunds','Reembolsos'],security:['Identity and account safety','Identidad y seguridad de cuenta'],professional:['Professional review','Revisión profesional']};
const GOAL_LABELS={all:['Show everything','Mostrar todo'],notice:['I received a tax notice','Recibí un aviso tributario'],owe:['I owe tax or cannot pay','Debo impuestos o no puedo pagar'],unfiled:['I have unfiled or back returns','Tengo declaraciones atrasadas'],amend:['I may need to amend a return','Quizá necesite enmendar una declaración'],estimated:['I need to review withholding or estimated payments','Necesito revisar retenciones o pagos estimados'],records:['I need to organize records','Necesito organizar registros'],refund:['I have a refund-status or missing-refund question','Tengo una pregunta sobre un reembolso'],identity:['I have an identity or account-security concern','Tengo una preocupación de identidad o seguridad'],professional:['I want a professional to review this','Quiero que un profesional revise esto'],['not-sure']:['I am not sure where to start','No sé por dónde empezar']};
function normalizeLanguage(v){return String(v||'en').toLowerCase().startsWith('es')?'es':'en'}
function listTools({language='en',category='all',goal='all',query=''}={}){const lang=normalizeLanguage(language),q=fold(query);return TOOLS.filter(t=>(category==='all'||t.cat===category)&&(goal==='all'||t.goals.includes(goal))&&(!q||q.split(/\s+/).every(w=>fold([t.en,t.es,t.descEn,t.descEs,...CAT_LABELS[t.cat]].join(' ')).includes(w)))).map(t=>({...t,href:route(t,lang),title:title(t,lang),description:lang==='es'?t.descEs:t.descEn,categoryLabel:CAT_LABELS[t.cat][lang==='es'?1:0]}));}
function recommended({language='en',goal='not-sure'}={}){const found=listTools({language,goal});return found.slice(0,5);}
function safePlan(ids,language='en'){const lang=normalizeLanguage(language),unique=[...new Set((ids||[]).map(String))].filter(id=>TOOLS.some(t=>t.id===id)).slice(0,12);return {schema:'jts-tax-tool-plan-v1',language:lang,createdAt:new Date().toISOString(),privacy:'Contains only selected tool links and labels. Do not add SSNs, account numbers, passwords, exact tax amounts, or document text.',tools:unique.map(id=>{const t=TOOLS.find(x=>x.id===id);return {id,title:title(t,lang),href:route(t,lang)};})};}
function planText(plan){const es=plan.language==='es';return [es?'Plan local de herramientas tributarias':'Local tax-tool plan',(es?'Creado el ':'Created on ')+plan.createdAt,'',...plan.tools.map((t,i)=>`${i+1}. ${t.title} — https://justicetaxsolutions.com${t.href}`),'',es?'Privacidad: este plan contiene solo nombres y enlaces de herramientas. No incluya identificadores, contraseñas, importes exactos ni texto de documentos.':'Privacy: this plan contains only tool names and links. Do not add identifiers, passwords, exact amounts, or document text.'].join('\n');}
function savePlan(plan){if(typeof localStorage!=='undefined')localStorage.setItem(STORAGE_KEY,JSON.stringify(plan));}
function loadPlan(){if(typeof localStorage==='undefined')return null;try{const p=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');return p&&Array.isArray(p.tools)&&p.schema==='jts-tax-tool-plan-v1'?p:null}catch{return null}}
function clearPlan(){if(typeof localStorage!=='undefined')localStorage.removeItem(STORAGE_KEY);}
function download(doc,name,text){const a=doc.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download=name;doc.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},0);}
const translated=new Set(["/ayuda-comunitaria.html", "/estimated-tax-payment-review-organizer.html", "/federal-state-payment-planning-organizer.html", "/filing-extension-payment-coordination-organizer.html", "/index.html", "/irs-account-transcript-organizer.html", "/irs-notice-response-organizer.html", "/professional-claim-readiness.html", "/refund-status-missing-refund-organizer.html", "/tax-action-file-builder.html", "/tax-action-file-preparation-check.html", "/tax-help-tool-finder.html", "/tax-identity-protection-organizer.html", "/tax-record-retention-review-organizer.html", "/tax-representation-authorization-organizer.html", "/v20-live-readiness.html", "/v22-activation-readiness.html", "/v22-control-plane.html", "/withholding-estimated-payment-comparison-organizer.html"]);
function fold(s){return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()}
function route(t,l){return l==='es'&&translated.has(t.href)?'/es'+t.href:t.href}
function title(t,l){return l==='es'?t.es+(translated.has(t.href)?'':' (en inglés)'):t.en}
const historyKey='jts-recent-tools-v1';
const kits=[
 ['Notice response','Responder a un aviso',['notice-next','notice-organizer','timeline','notice-packet']],
 ['Missing records','Documentos pendientes',['records','request','receipt','evidence']],
 ['Payment review','Revisar pagos',['debt','amounts','federal-state-payment','proof']],
 ['Professional meeting','Consulta profesional',['consult','decisions','handoff','follow-up']]
];
function recent(data,now=Date.now()){
 const seen=new Set();
 return (Array.isArray(data)?data:[]).filter(r=>{
  if(!r||!TOOLS.some(t=>t.id===r.id)||seen.has(r.id)||!Number.isSafeInteger(r.time)||r.time>now||now-r.time>=604800000)return false;
  seen.add(r.id);return true;
 }).slice(0,5).map(({id,time})=>({id,time}));
}
function mount(doc){
 const root=doc.querySelector('[data-tax-tool-finder]');if(!root)return;
 const lang=normalizeLanguage(root.dataset.language||doc.documentElement.lang),es=lang==='es',L=(a,b)=>es?b:a;
 const get=id=>doc.getElementById(id),el=id=>get('tax-tool-'+id);
 const goal=el('goal'),cat=el('category'),q=el('search'),out=el('results'),box=el('plan');
 const catalog=new Map(listTools({language:lang}).map(t=>[t.id,t]));
 const link=t=>'<a data-visit="'+t.id+'" href="'+t.href+'">'+t.title+'</a>';
 const btn=(attrs,text)=>'<button type="button" class="button secondary" '+attrs+'>'+text+'</button>';
 let ids=[],more=false;
 out.insertAdjacentHTML('beforebegin','<div class="planline"><span id="count" role="status"></span>'+btn('id="reset-tools"',L('Show all tools','Mostrar todo'))+'<a href="#starters">'+L('Starter plans','Planes iniciales')+'</a><a id="view-plan" href="#shortlist"></a></div><span id="warning" role="alert"></span>');
 out.insertAdjacentHTML('afterend',btn('id="more-tools"',L('Show more','Ver más')));
 out.closest('section').insertAdjacentHTML('afterend','<aside class="kit" id="starters"><h2>'+L('Start with a short plan','Comience con un plan breve')+'</h2><p>'+L('Add four tools for a task, then adjust the order. Existing selections stay in place.','Añada cuatro herramientas y ajuste el orden. Se conservará su selección.')+'</p><div class="actions">'+kits.map((k,i)=>btn('data-kit="'+i+'"',k[es?1:0])).join('')+'</div><p id="feedback" role="status"></p><a href="#shortlist">'+L('View my plan','Ver mi plan')+'</a></aside>');
 box.insertAdjacentHTML('afterend','<div class="actions">'+btn('id="print-plan"',L('Print list','Imprimir lista'))+'<a href="#finder">'+L('Back to filters','Volver a los filtros')+'</a></div>');
 get('shortlist').insertAdjacentHTML('afterend','<aside class="kit"><h2>'+L('Recent tools','Herramientas recientes')+'</h2><label><input type="checkbox" id="remember"> '+L('Remember tools I open here on this device','Recordar en este dispositivo las herramientas que abra aquí')+'</label><p>'+L('Optional. Save up to five tool IDs and opening times. Entries expire after seven days and are removed on your next visit. Turn off to erase history. Avoid shared devices.','Opcional. Guarde cinco códigos y horas de apertura. Caducan en siete días y se borran en su próxima visita. Desactive para borrar el historial. Evite dispositivos compartidos.')+'</p><ul id="recent-list"></ul><p role="status" id="history-status"></p></aside>');
 const blocked=L('Storage unavailable. Changes could not be saved or erased.','Almacenamiento no disponible. No se pudo guardar ni borrar.');
 function history(id){
  try{
   const raw=localStorage.getItem(historyKey),data=JSON.parse(raw||'null');
   get('remember').checked=Array.isArray(data);
   const rows=recent(data);
   if(Array.isArray(data)&&catalog.has(id))rows.unshift({id,time:Date.now()});
   const clean=recent(rows),next=JSON.stringify(clean);
   if(Array.isArray(data)&&next!==raw)localStorage.setItem(historyKey,next);
   get('recent-list').innerHTML=clean.map(r=>'<li>'+link(catalog.get(r.id))+'</li>').join('');
  }catch{get('history-status').textContent=blocked}
 }
 get('remember').onchange=e=>{
  try{
   if(e.target.checked)localStorage.setItem(historyKey,'[]');else localStorage.removeItem(historyKey);
   get('history-status').textContent=e.target.checked?L('History on.','Historial activado.'):L('History erased.','Historial borrado.');
   history();
  }catch{e.target.checked=!e.target.checked;get('history-status').textContent=blocked}
 };
 window.addEventListener('storage',e=>{if(!e.key||e.key===historyKey)history()});
 window.addEventListener('pageshow',()=>history());
 root.addEventListener('click',e=>{const a=e.target.closest('[data-visit]');if(a&&get('remember').checked)history(a.dataset.visit)});
 function render(){
  const rows=listTools({language:lang,goal:goal.value,category:cat.value,query:q.value});
  const shown=more?rows:rows.slice(0,6);
  get('count').textContent=shown.length+L(' of ',' de ')+rows.length+L(' matching tools',' herramientas');
  get('more-tools').hidden=more||rows.length<=6;
  out.innerHTML=shown.map(t=>'<article class="card"><p class="kicker">'+t.categoryLabel+'</p><h3>'+link(t)+'</h3><p>'+t.description+'</p><div class="actions">'+btn('data-add-tool="'+t.id+'" aria-pressed="'+ids.includes(t.id)+'" aria-label="'+L('In my plan','En mi plan')+' · '+t.title+'"',ids.includes(t.id)?L('✓ In plan · Remove','✓ En el plan · Quitar'):L('+ Add to plan','+ Añadir al plan'))+'</div></article>').join('')||'<p>'+L('No matches. Try another word or show all tools.','Sin resultados. Pruebe otra palabra o muestre todo.')+'</p>';
 }
 function refresh(){
  render();get('warning').textContent='';
  const total=ids.length+' / 12';
  get('view-plan').textContent=L('View my plan','Ver mi plan')+' · '+total;
  get('feedback').textContent=el('status').textContent=L('Tools selected · ','Selección · ')+total;
  box.innerHTML=ids.map((id,i)=>{
   const t=catalog.get(id);
   const op=(kind,word)=>btn('data-op="'+kind+'" data-id="'+id+'" aria-label="'+word+' · '+t.title+'"',word);
   return '<li>'+link(t)+'<div class="actions">'+(i?op('up',L('Move up','Subir')):'')+(i<ids.length-1?op('down',L('Move down','Bajar')):'')+op('remove',L('Remove','Quitar'))+'</div></li>';
  }).join('')||'<li>'+L('No tools selected yet.','Aún no ha elegido herramientas.')+'</li>';
 }
 function add(batch){
  const merged=[...new Set(ids.concat(batch))];
  if(merged.length>12){
   const warning=get(batch.length===1?'warning':'feedback');
   warning.textContent=L('Limit of 12. Remove a tool first. Nothing added.','Máximo de 12. Quite una herramienta primero. No se añadió nada.');
   warning.scrollIntoView({block:'center'});return;
  }
  ids=merged;refresh();
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const {kit,addTool,op,id}=b.dataset;
  if(kit!==undefined)add(kits[kit][2]);
  if(addTool){
   if(ids.includes(addTool)){ids=ids.filter(x=>x!==addTool);refresh()}else add([addTool]);
   out.querySelector('[data-add-tool="'+addTool+'"]')?.focus({preventScroll:true});
  }
  if(op){
   const i=ids.indexOf(id);if(i<0)return;
   ids.splice(i,1);if(op!=='remove')ids.splice(i+(op==='up'?-1:1),0,id);
   refresh();(box.querySelector('button[data-id="'+id+'"][data-op="'+op+'"]')||box.querySelectorAll('a')[Math.min(i,ids.length-1)]||get('shortlist')).focus();
  }
 });
 for(const input of [q,goal,cat])input.addEventListener(input===q?'input':'change',()=>{more=false;render()});
 get('reset-tools').onclick=()=>{q.value='';goal.value=cat.value='all';more=false;render();q.focus()};
 get('more-tools').onclick=()=>{more=true;render();out.querySelectorAll('a')[6]?.focus()};
 el('save').onclick=()=>{
  if(!ids.length){el('status').textContent=L('Choose tools first.','Elija herramientas primero.');return}
  try{savePlan({schema:'jts-tax-tool-plan-v1',tools:ids.map(id=>({id}))});el('status').textContent=L('Saved on this device.','Guardado en este dispositivo.')}catch{el('status').textContent=blocked}
 };
 el('load').onclick=()=>{
  const p=loadPlan(),valid=safePlan(p?p.tools.map(t=>t?.id):[],lang).tools;
  if(!valid.length){el('status').textContent=L('No usable saved plan found.','No se encontró un plan válido.');return}
  ids=valid.map(t=>t.id);refresh();
 };
 el('clear').textContent=L('Erase plan on this device','Borrar plan de este dispositivo');
 el('clear').onclick=()=>{
  if(!window.confirm(L('Erase your current and saved plan?','¿Borrar el plan actual y el guardado?')))return;
  ids=[];refresh();try{clearPlan()}catch{el('status').textContent=blocked}
 };
 for(const b of [el('download'),get('print-plan')])b.onclick=()=>{
  if(!ids.length){el('status').textContent=L('Choose tools first.','Elija herramientas primero.');return}
  if(b.id==='print-plan')return window.print();
  download(doc,es?'plan-tributario.txt':'tax-tool-plan.txt',planText(safePlan(ids,lang)));
 };
 history();refresh();
}
if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>mount(document));
return {TOOLS,CAT_LABELS,GOAL_LABELS,normalizeLanguage,listTools,recommended,safePlan,planText,mount,recent,kits};
});
