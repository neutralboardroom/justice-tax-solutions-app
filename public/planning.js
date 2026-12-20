(()=>{
'use strict';
const es=document.documentElement.lang==='es',l=(a,b)=>es?b:a;
const get=id=>document.getElementById(id);
const show=get('show-services'),choices=get('choices');
function expand(open){
 choices.hidden=!open;show.setAttribute('aria-expanded',String(open));
 show.textContent=open?l('Hide options','Ocultar opciones'):l('See options →','Ver opciones →');
}
show.onclick=()=>expand(choices.hidden);
function onHash(){
 if(location.hash==='#professional-help')expand(true);
 if(location.hash==='#start')get('chat-message')?.focus();
}
onHash();window.addEventListener('hashchange',onHash);
for(const a of document.querySelectorAll('a[href="#professional-help"]'))a.addEventListener('click',()=>expand(true));
let enabled=[];
function selection(){return [...choices.querySelectorAll('input:checked')]}
function configure(){
 const key=selection().map(r=>r.value).join('_'),book=get('book');
 book.hidden=!enabled.includes(key);
 if(book.hidden)book.removeAttribute('href');else book.href='/partner-booking/'+key;
 get('booking-note').textContent=book.hidden?l('Booking is not open for this option yet. Downloading your choices does not request an appointment.','Aún no hay reservas para esta opción. Descargar sus preferencias no solicita una cita.'):l('Check the firm’s calendar in a new tab. Wait for confirmation from the firm.','Abra el calendario de la firma. Espere su confirmación.');
}
configure();choices.onchange=configure;
fetch('/api/partner-booking/options',{credentials:'omit'}).then(r=>r.json()).then(d=>{if(Array.isArray(d.choices)){enabled=d.choices;configure()}}).catch(()=>{});
get('save-preferences').onclick=()=>{
 const terms=selection().map(r=>r.parentNode.querySelector('strong').textContent);
 const text=[l('Appointment preferences','Preferencias de cita'),...terms,l('No appointment requested or confirmed.','No se ha solicitado ni confirmado una cita.')].join('\n');
 const a=element('a','');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.download='meeting-preferences.txt';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
};
const tools=new Map(window.JTSPlannerCatalog.listTools({language:es?'es':'en'}).map(t=>[t.id,t]));
const tasks={
 notice:l('I received a notice','Recibí un aviso'),refund:l('I’m missing a refund','No llegó mi reembolso'),filing:l('I need to file','Necesito declarar'),
 payments:l('I owe money','Debo impuestos'),prior:l('I need to fix a return','Necesito corregir una declaración'),identity:l('I suspect identity theft','Sospecho robo de identidad'),
 records:l('I’m missing records','Me faltan documentos'),estimated:l('I made estimated payments','Realicé pagos estimados'),professional:l('I want a second opinion','Quiero otra opinión')
};
const routes={
 notice:['notice-organizer','timeline','evidence','notice-packet'],refund:['refund','proof','transcript','contacts'],
 filing:['records','request','filing-payment','proof'],payments:['debt','amounts','federal-state-payment','proof'],
 prior:['prior','prior-check','amended','consult'],identity:['identity','contacts','timeline','authorization'],
 records:['records','request','receipt','file-check'],estimated:['estimated-review','withholding-estimated','amounts','proof'],
 professional:['consult','decisions','handoff','follow-up']
};
let chosen='',done=new Set();
function element(type,text,cls=''){const e=document.createElement(type);e.textContent=text;e.className=cls;return e}
function button(text,fn,cls){const b=element('button',text,cls);b.onclick=fn;return b}
const plan=get('plan'),key='jts-planning-checklist-1';
function saved(){try{const data=JSON.parse(localStorage.getItem(key));if(data&&Object.hasOwn(routes,data.topic)&&Array.isArray(data.done))return data}catch{}return null}
function sync(){
 const state=saved();get('resume').hidden=!state;
 if(state)get('resume').textContent=l('Resume saved checklist','Continuar lista guardada');
}
function choose(topic,checked=[]){
 chosen=topic;const ids=routes[topic];done=new Set(checked.filter(i=>ids.includes(i)));
 for(const b of get('topics').children)b.setAttribute('aria-pressed',b.dataset.topic===topic);
 plan.replaceChildren();plan.hidden=false;
 const head=element('div','','planbar'),label=element('h2',tasks[topic]),count=element('strong','');
 count.setAttribute('role','status');head.append(label,count);
 const progress=element('progress','');progress.max=ids.length;progress.setAttribute('aria-label',l('Completed tasks','Tareas completadas'));
 const status=element('p','');status.id='status';status.setAttribute('role','status');
 function update(){progress.value=done.size;count.textContent=done.size+' / '+ids.length+l(' checked',' completadas');status.textContent=l('Changes stay in this tab until you save. A saved list replaces the previous one.','Los cambios quedan en esta pestaña hasta guardarlos. La lista guardada reemplaza la anterior.')}
 plan.append(head,progress);
 for(const i of ids){
  const t=tools.get(i),div=element('div','','task'),label=element('label',''),cb=element('input','');
  cb.type='checkbox';cb.checked=done.has(i);cb.onchange=()=>{if(cb.checked)done.add(i);else done.delete(i);update()};
  label.append(cb,element('span',t.description));const a=element('a',t.title+' ↗');a.href=t.href;a.target='_blank';a.rel='noopener';div.append(label,a);plan.append(div);
 }
 const actions=element('div','','actions');
 actions.append(button(l('Save on device','Guardar en dispositivo'),()=>{
  try{localStorage.setItem(key,JSON.stringify({topic,done:[...done]}));sync();status.textContent=l('Saved locally. Avoid shared devices.','Guardada aquí. Evite dispositivos compartidos.')}catch{status.textContent=l('Storage unavailable. Print instead.','No se pudo guardar. Puede imprimir.')}
 },'primary'),button(l('Print checklist','Imprimir lista'),()=>window.print()),button(l('Clear list and saved copy','Borrar lista y copia'),()=>{
  if(!confirm(l('Remove this checklist and any saved copy?','¿Borrar esta lista y la copia guardada?')))return;
  try{localStorage.removeItem(key);sync();choose(chosen)}catch{status.textContent=l('Unable to clear the saved copy.','No se pudo borrar la copia.')}
 }));
 plan.append(actions,status);update();plan.focus();
}
for(const [k,title] of Object.entries(tasks)){
 const b=button(title,()=>choose(k));b.dataset.topic=k;b.setAttribute('aria-pressed','false');b.append(element('small',tools.get(routes[k][0]).title));get('topics').append(b);
}
const priorReview=get('prior-review');
const prompts=[
 ['prior-notice',l('Read the notice first. Note the agency, response date and instructions before deciding how to respond.','Lea primero el aviso. Anote la agencia, la fecha de respuesta y las instrucciones antes de decidir cómo responder.')],
 ['prior-correction',l('Compare the original and corrected documents with the filed copy. Mark each difference.','Compare los documentos originales y corregidos con la copia presentada. Marque cada diferencia.')],
 ['prior-missing',l('Match each item to your records. List possible omissions and duplicates for review.','Compare cada partida con sus registros. Anote posibles omisiones y duplicados para revisarlos.')]
];
function reviewSteps(){
 const steps=prompts.filter(([id])=>get(id).checked).map(([,text])=>element('p',text));
 get('prior-next').replaceChildren(...steps);
}
for(const [id] of prompts)get(id).onchange=reviewSteps;
get('prior-clear').onclick=()=>{
 for(const [id] of prompts)get(id).checked=false;
 reviewSteps();
 get('prior-correction').focus();
};
get('prior-open').onclick=()=>{
 const state=saved();
 choose('prior',state?.topic==='prior'?state.done:[]);
};
get('prior-human').onclick=()=>{expand(true);get('show-services').focus()};
if(location.hash==='#prior-review')priorReview.open=true;
reviewSteps();
get('resume').onclick=()=>{const data=saved();if(data)choose(data.topic,data.done);else sync()};sync();
if(['/signin.html','/signup.html','/guided-tax-journey.html'].includes(location.pathname)){
 get('access').hidden=false;get('access').textContent=l('Accounts and online submissions are temporarily unavailable. You can still prepare a private checklist below.','Las cuentas y los envíos no están disponibles. Puede preparar su lista abajo.');
}
get('language').onclick=e=>{if((document.querySelector('#chat-thread .msg,#chat-files .filebar')||get('chat-message')?.value)&&!confirm(l('Changing languages clears this tab. Save your chat first if needed. Continue?','Cambiar de idioma borrará el chat. Guárdelo antes si lo necesita. ¿Continuar?')))e.preventDefault()};
fetch('/release.json',{credentials:'omit',cache:'no-store'}).then(r=>r.json()).then(data=>{
 if(!data.submissionsAvailable)return;
 const links=get('account-links');links.hidden=false;
 for(const [href,title] of [['/guided-tax-journey.html',l('Guided interview','Entrevista')],['/signin.html',l('Sign in','Iniciar sesión')],['/signup.html',l('Create account','Crear cuenta')]]){
  const a=element('a',title);a.href=href+(es?'?language=es':'');links.append(a)
 }
}).catch(()=>{});
let forms=[],limit=3;
const fold=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function render(){
 const words=fold(get('query').value.trim()).split(/\s+/);
 const docs=forms.filter(t=>(!get('kind').value||get('kind').value===t.kind)&&(!get('lang').value||get('lang').value===t.lang)&&words.every(w=>fold([t.title,t.number,t.description].join(' ')).includes(w)));
 get('count').textContent=docs.length+l(' matches',' resultados');
 get('documents').replaceChildren();
 for(const t of docs.slice(0,limit)){
  const el=element('article','');el.lang=t.lang;
  el.append(element('strong',t.title),element('span',t.description.replace(/#U([0-9A-Fa-f]{4})/g,(_,n)=>String.fromCharCode(parseInt(n,16)))+' · '+t.lang.toUpperCase()));get('documents').append(el);
 }
 if(!docs.length)get('documents').append(element('p',l('Try the form number or clear filters.','Busque el número o borre los filtros.')));
 get('more').hidden=limit>=docs.length;
}
for(const id of ['kind','lang','query'])get(id).oninput=()=>{limit=3;render()};
get('more').onclick=()=>{limit+=10;render()};
get('reset').onclick=()=>{for(const id of ['kind','lang','query'])get(id).value='';limit=3;render()};
fetch('/forms-index.json',{credentials:'omit'}).then(r=>r.json()).then(data=>{forms=data;render()}).catch(()=>{get('count').textContent=l('Use the IRS links below.','Use los enlaces del IRS.')});
})();
