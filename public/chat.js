(()=>{
'use strict';
const root=document.getElementById('tax-chat');if(!root)return;
const es=document.documentElement.lang==='es',l=(a,b)=>es?b:a;
const id=s=>root.querySelector('#chat-'+s);
const heading=root.querySelector('h1');
const paper='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12 12 21C4 28-3 17 4 11L13 2C19-3 25 5 19 10L10 19C7 22 4 18 7 15L16 6"/></svg>';
const txt=l('Be as brief or as detailed as you like.','Puede escribir tan poco o tanto como desee.');
root.innerHTML=(heading?heading.outerHTML:'<h2 class="chat-heading">'+l('How can we help with your taxes?','¿Cómo podemos ayudarle con sus impuestos?')+'</h2>')+`
<p class="intro">${txt} ${l('Start with what happened and what you want to resolve.','Cuéntenos qué ocurrió y qué quiere resolver.')}</p>
<div class="window">
 <div class="chatbar"><strong id="chat-mode">${l('Private workspace','Espacio privado')}</strong>
 <div><button id="chat-latest">${l('Latest ↓','Último ↓')}</button><button id="chat-history">${l('Save or reopen','Guardar o abrir')}</button><button id="chat-clear">${l('New chat','Nuevo chat')}</button></div></div>
 <div class="thread" id="chat-thread" role="log" tabindex="0" aria-live="polite" aria-label="${l('Conversation','Conversación')}"></div>
 <button id="chat-jump" class="jump" hidden>${l('New reply ↓','Respuesta nueva ↓')}</button>
 <div class="entry" id="chat-entry">
 <textarea id="chat-message" autocomplete="off" spellcheck="false" maxlength="3500" aria-label="${l('Describe your tax question','Escriba su pregunta')}" aria-describedby="chat-count chat-help" placeholder="${l('For example, I received an IRS notice about last year’s return. What should I check first?','Por ejemplo, recibí un aviso del IRS sobre mi declaración del año pasado. ¿Qué debo revisar primero?')}"></textarea>
 <div id="chat-files" class="files"></div>
 <div class="composebar">
 <input id="chat-pick" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple hidden>
 <button id="chat-add">${paper}${l('Add documents or photos','Añadir archivos o fotos')}</button>
 <span class="counter" id="chat-count"></span>
 <button id="chat-send" class="send"></button><button id="chat-stop" hidden>${l('Stop','Detener')}</button>
 </div>
 <div id="chat-info" class="hint" hidden></div>
 <button id="chat-inventory" hidden>${l('Download file inventory','Descargar inventario')}</button>
 <div id="chat-consents"  hidden>
  <label class="consent"><input type="checkbox" id="chat-consent">${l('I agree to send this question and up to three recent AI exchanges to OpenAI for educational assistance. AI can make mistakes.','Acepto enviar esta pregunta y hasta tres intercambios recientes a OpenAI con fines educativos. La IA puede equivocarse.')}</label>
  <label class="consent" id="chat-attachment-label" hidden><input type="checkbox" id="chat-fileconsent">${l('I have removed sensitive details and authorize sending all selected files to OpenAI for review. This does not save evidence to a case.','He eliminado datos sensibles y autorizo enviar los archivos seleccionados a OpenAI. No se guardan como pruebas en un expediente.')}</label>
 </div>
 <div id="chat-status" class="status" role="status"></div>
 </div>
</div>
<div class="foot"><span id="chat-help"></span><a href="/privacy.html#planning-chat">${l('Privacy & files','Privacidad y archivos')}</a></div>
<div class="hrow" id="chat-prompts"></div>
<dialog id="chat-dialog"><h2>${l('Conversation history','Historial')}</h2><p>${l('Save a password-protected copy on your device. It contains messages only. Keep the password safe. We cannot recover it.','Guarde una copia con contraseña en su dispositivo. Solo incluye mensajes. No podemos recuperar la contraseña.')}</p>
<label>${l('Password · 12 or more characters','Contraseña · mínimo 12 caracteres')}<input id="chat-pass" type="password" autocomplete="new-password" minlength="12"></label>
<div class="hrow"><button id="chat-export">${l('Save encrypted chat','Guardar chat cifrado')}</button><button id="chat-open">${l('Open saved chat','Abrir chat')}</button><button id="chat-close">${l('Close','Cerrar')}</button></div>
<input id="chat-import" type="file" accept=".jts" hidden><p role="status" id="chat-history-result"></p></dialog>`;
const field=id('message'),thread=id('thread'),queue=[],rows=[],MiB=1048576;
let ai=false,allowFiles=false,busy=false,controller=null,pdfLoader=null,context=[];
const status=(msg,error=false)=>{id('status').textContent=msg;id('status').classList.toggle('problem',error)};
const button=(name,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;return b};
function counter(){
 const n=3500-field.value.length;
 id('count').textContent=n.toLocaleString(es?'es-MX':'en-US')+l(' characters left',' caracteres disponibles');
 id('count').classList.toggle('low',n<151);
}
field.oninput=counter;counter();
function end(){thread.scrollTop=thread.scrollHeight;id('jump').hidden=true}
id('latest').onclick=id('jump').onclick=end;
thread.onscroll=()=>{if(thread.scrollHeight-thread.scrollTop-thread.clientHeight<40)id('jump').hidden=true};
const labels={user:l('You','Usted'),assistant:l('AI assistant','Asistente de IA'),local:l('Local guide','Guía local'),system:l('Service update','Estado')};
function add(role,text,extra={}){
 const wasAtEnd=thread.scrollHeight-thread.scrollTop-thread.clientHeight<65;
 const row={role,text,time:Date.now(),...extra};
 rows.push(row);root.classList.add('has-messages');
 const card=document.createElement('article');card.className='msg '+role;
 const author=document.createElement('b'),stamp=document.createElement('time'),body=document.createElement('p');
 author.textContent=labels[role]+(row.restored?l(' · saved',' · guardado'):'');
 stamp.textContent=new Date(row.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
 body.textContent=text;
 card.append(author,stamp,body);thread.append(card);
 if(role==='user')card.append(button(l('Use again','Usar de nuevo'),()=>{if(!busy){field.value=text.slice(0,3500);counter();field.focus()}}));
 if(wasAtEnd||role==='user')end();else id('jump').hidden=false;
 return card;
}
const topics=[
 [/(notice|letter|aviso|carta|cp\d+)/,'notice','irs-notice-response-organizer',l('Start with the notice organizer. Do you have the agency name and the date printed on the letter?','Empiece con el organizador de avisos. ¿Tiene el nombre de la agencia y la fecha de la carta?')],
 [/(refund|reembolso|devolucion)/,'refund','refund-status-missing-refund-organizer',l('The refund organizer can help you record what happened. Was it delayed, reduced, or missing?','¿Se retrasó, se redujo o no llegó su reembolso? Puede organizar los datos aquí.')],
 [/(owe|debt|payment|pago|deuda|installment)/,'payments','federal-state-payment-planning-organizer',l('Separate federal and state records. Which agency is named on the balance statement?','Separe los registros federales y estatales. ¿Qué agencia figura en el estado de cuenta?')],
 [/(identity|theft|fraud|identidad|robo)/,'identity','tax-identity-protection-organizer',l('Use the identity checklist without sharing account details. Do you have an official letter?','Use la guía sin compartir datos de cuenta. ¿Recibió una carta oficial?')],
 [/(transcript|records|documents|expediente|registro|documentos)/,'records','irs-account-transcript-organizer',l('The records organizer can help identify gaps. Which tax years are involved?','El organizador ayuda a identificar documentos faltantes. ¿De qué años se trata?')],
 [/(file|return|1040|declaracion|presentar)/,'filing','filing-extension-payment-coordination-organizer',l('Use the filing checklist to sort your records. Is this an original return or a correction?','Use la lista para ordenar documentos. ¿Es una declaración original o una corrección?')]
];
function local(message){
 const topic=topics.find(t=>t[0].test(message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()));
 const card=add('local',(topic?topic[3]:l('Which best describes your question — a notice, a refund, a payment or preparing a return?','¿Su pregunta es sobre un aviso, un reembolso, un pago o una declaración?'))+' '+l('I matched keywords on this device. No AI or document review took place.','Se buscaron palabras en este dispositivo. No hubo revisión por IA ni de archivos.'));
 const link=document.createElement('a');link.target='_blank';link.rel='noopener';link.href=(es?'/es/':'/')+(topic?topic[2]:'tax-help-tool-finder')+'.html';
 link.textContent=l('Open a related tool ↗','Abrir una herramienta ↗');card.append(link);end();
}
for(const text of [l('I received a notice','Recibí un aviso'),l('I owe taxes','Debo impuestos'),l('Where is my refund?','¿Dónde está mi reembolso?'),l('I need help filing a return','Necesito presentar una declaración')]){
 id('prompts').append(button(text,()=>{if(!busy){field.value=(field.value+' '+text).trim().slice(0,3500);counter();field.focus()}}));
}
function update(){
 id('mode').textContent=ai?l('AI tax assistant','Asistente de IA'):l('Local guide · AI offline','Guía local · IA sin conexión');
 id('mode').parentElement.classList.toggle('online',ai);
 id('send').textContent=ai?l('Send ↑','Enviar ↑'):l('Find tools →','Buscar guías →');
 id('help').textContent=l('Leave out tax IDs, bank details and passwords. ','Omita identificadores, datos bancarios y contraseñas. ')+(ai?l('Only send redacted copies. OpenAI may retain data for safety.','Envíe solo copias censuradas. OpenAI puede retener datos por seguridad.'):l('Keyword matching only. No AI review or account storage. Files stay on this device.','Solo búsqueda por palabras. El texto y los archivos permanecen en este dispositivo.'));
 id('consents').hidden=!ai;
 id('attachment-label').hidden=!allowFiles||!queue.length;
 id('add').textContent=(queue.length?l('Add more','Añadir más'):l('Add documents or photos','Añadir archivos o fotos'));
 id('add').insertAdjacentHTML('afterbegin',paper);
 id('add').disabled=busy;id('clear').disabled=busy;id('history').disabled=busy;
 id('send').disabled=busy;field.disabled=busy;id('stop').hidden=!busy;
 id('consent').disabled=busy;id('fileconsent').disabled=busy;
 id('inventory').hidden=id('info').hidden=!queue.length;
 id('inventory').disabled=busy;
 id('info').textContent=queue.length+' / 50 · '+(queue.reduce((a,r)=>a+r.file.size,0)/MiB).toFixed(1)+' / 500 MB · '+(allowFiles?l('Review in batches of up to 8 pages. Originals are not filed.','Revisión en bloques de hasta 8 páginas. No se presentan originales.'):l('Local selection only. AI file review and case storage are off.','Selección local. Revisión por IA y almacenamiento desactivados.'));
}
update();
fetch('/api/planning-chat/status',{credentials:'omit',cache:'no-store'}).then(r=>r.json()).then(r=>{ai=r.enabled===true;allowFiles=ai&&r.attachments===true;update()}).catch(()=>{});
function draw(){
 id('files').replaceChildren();
 for(const row of queue){
  const div=document.createElement('div'),name=document.createElement('span');div.className='filebar';
  name.textContent=row.file.name+' · '+(row.file.size/MiB).toFixed(1)+' MB · '+row.status;
  if(row.file.type.startsWith('image/')){const img=document.createElement('img');img.src=row.url;img.alt='';img.loading='lazy';div.append(img)}
  const view=document.createElement('a');view.href=row.url;view.target='_blank';view.rel='noopener noreferrer';view.textContent=l('Preview','Vista previa');
  div.append(name,view);
  if(!busy)div.append(button(l('Remove','Quitar'),()=>{queue.splice(queue.indexOf(row),1);URL.revokeObjectURL(row.url);id('fileconsent').checked=false;draw()}));
  id('files').append(div);
 }
 update();
}
id('inventory').onclick=async()=>{
 if(busy||!queue.length)return;
 if(!window.crypto?.subtle){status(l('Secure browser required.','Se requiere un navegador seguro.'),true);return}
 const files=queue.map(r=>r.file),items=[];
 id('inventory').disabled=true;
 try{
  for(const file of files){
   status(l('Checking file ','Verificando archivo ')+(items.length+1)+' / '+files.length);
   const data=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
   items.push({name:file.name,bytes:file.size,type:file.type,sha256:Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('')});
  }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({created:new Date().toISOString(),scope:'Local inventory only. No filing, custody or upload receipt.',items},null,2)],{type:'application/json'}));
  a.download='document-inventory.json';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
  status(l('Inventory includes filenames and checksums only. Keep it private.','El inventario incluye nombres y huellas digitales. Guárdelo en privado.'));
 }catch{status(l('Inventory unavailable.','Inventario no disponible.'),true)}
 finally{id('inventory').disabled=busy}
};
async function select(files){
 if(busy)return;
 let rejected=0;
 for(const file of files){
  if(!['application/pdf','image/png','image/jpeg'].includes(file.type)||!file.size||file.size>100*MiB||queue.length>=50||queue.reduce((a,r)=>a+r.file.size,0)+file.size>500*MiB||queue.some(r=>r.file.name===file.name&&r.file.size===file.size&&r.file.lastModified===file.lastModified)){rejected++;continue}
  const signature=Array.from(new Uint8Array(await file.slice(0,8).arrayBuffer())).map(x=>x.toString(16).padStart(2,'0')).join('');
  if(queue.length>=50||queue.reduce((a,r)=>a+r.file.size,0)+file.size>500*MiB||!signature.startsWith({'application/pdf':'255044462d','image/jpeg':'ffd8ff','image/png':'89504e470d0a1a0a'}[file.type])||busy){rejected++;continue}
  queue.push({file,url:URL.createObjectURL(file),cursor:0,status:l('On device','En dispositivo')});
 }
 id('fileconsent').checked=false;draw();
 status((rejected?rejected+l(' skipped. Check duplicates, format or size. ',' omitidos. Verifique duplicados, formato o tamaño. '):'')+l('PDF, JPG or PNG · 100 MB each · 50 files · 500 MB total.','PDF, JPG o PNG · 100 MB cada uno · 50 archivos · 500 MB en total.'),!!rejected);
}
id('add').onclick=()=>id('pick').click();
id('pick').onchange=e=>{select([...e.target.files]);e.target.value=''};
const entry=id('entry');
entry.ondragover=e=>{e.preventDefault();entry.classList.add('drag')};
entry.ondragleave=()=>entry.classList.remove('drag');
entry.ondrop=e=>{e.preventDefault();entry.classList.remove('drag');select([...e.dataTransfer.files])};
function loadPDF(){
 return pdfLoader||=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/vendor/pdf-lib.min.js';
  script.onload=()=>resolve(window.PDFLib);script.onerror=reject;document.head.append(script);
 });
}
async function* parts(row){
 const file=row.file;
 if(file.type!=='application/pdf'){
  const img=await createImageBitmap(file);
  try{
   const scale=Math.min(1,2800/Math.max(img.width,img.height));
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
   if(!blob||blob.size>12*MiB)throw Error('file');
   yield {blob,next:1,label:l('Photo','Foto')};
  }finally{img.close()}
  return;
 }
 const {PDFDocument}=await loadPDF(),doc=await PDFDocument.load(await file.arrayBuffer());
 const total=doc.getPageCount();if(!total)throw Error('file');
 for(let i=row.cursor;i<total;){
  let n=Math.min(8,total-i),bytes;
  while(n){
   const batch=await PDFDocument.create();
   const pages=await batch.copyPages(doc,Array.from({length:n},(_,j)=>i+j));pages.forEach(page=>batch.addPage(page));
   bytes=await batch.save();
   if(bytes.length<=12*MiB)break;
   n=Math.floor(n/2);
  }
  if(!n)throw Error('file');
  yield {blob:new Blob([bytes],{type:'application/pdf'}),next:i+n,label:l('Pages ','Páginas ')+(i+1)+'–'+(i+n)+' / '+total};
  i+=n;
 }
}
async function ask(message,part,tag){
 const form=new FormData();
 form.append('consent','yes');form.append('lang',es?'es':'en');form.append('message',message);
 form.append('history',JSON.stringify(context.slice(-6)));
 if(part){form.append('fileConsent','yes');form.append('attachment',part.blob,part.blob.type==='application/pdf'?'document.pdf':'photo.jpg')}
 const response=await fetch('/api/planning-chat',{method:'POST',credentials:'omit',headers:{'X-JTS-Chat':'1'},body:form,signal:controller.signal});
 const data=await response.json();
 if(!response.ok||!data.reply)throw Error(data.code||'provider');
 context.push({role:'user',text:message},{role:'assistant',text:data.reply.slice(0,3500)});
 add('assistant',(tag?tag+'\n':'')+data.reply);
}
async function submit(){
 if(busy)return;
 const message=field.value.trim();
 if(!message||message.length>3500){status(l('Write a question first.','Escriba una pregunta primero.'),true);field.focus();return}
 if(ai&&!id('consent').checked){status(l('Review and accept the AI notice first.','Revise y acepte el aviso de IA.'),true);return}
 const pending=queue.filter(r=>!r.done);
 if(ai&&pending.length&&(!allowFiles||!id('fileconsent').checked)){status(l('Remove the files or authorize file review if available.','Quite los archivos o autorice la revisión si está disponible.'),true);return}
 status('');add('user',message);field.value='';counter();
 if(!ai){local(message);field.focus({preventScroll:true});return}
 busy=true;controller=new AbortController();draw();
 try{
  status(l('Waiting for a reply…','Esperando respuesta…'));
  if(!pending.length)await ask(message);
  for(const row of pending){
   const num=queue.indexOf(row)+1;
   for await(const part of parts(row)){
    if(controller.signal.aborted)throw Error('stop');
    const tag=l('File ','Archivo ')+num+' · '+part.label;
    row.status=part.label;draw();status(tag);
    await ask(message,part,tag);row.cursor=part.next;
   }
   row.done=true;row.status=l('Reviewed by AI','Revisado por IA');
  }
  status('');
 }catch(e){
  const stop=controller.signal.aborted;
  const warning=stop?l('Stopped. Earlier parts may already have been sent.','Detenido. Es posible que ya se hayan enviado partes.'):e.message==='redact'?l('Remove personal identifiers and try again.','Elimine identificadores e inténtelo de nuevo.'):['slow_down','daily_limit'].includes(e.message)?l('Review limit reached. Try later.','Se alcanzó el límite. Inténtelo más tarde.'):l('Review incomplete. Check for locked or oversized pages, or try later.','Revisión incompleta. Verifique el tamaño o bloqueo del archivo o inténtelo después.');
  add('system',warning);field.value=message;counter();
  for(const r of pending)if(!r.done)r.status=l('Pending','Pendiente');
 }finally{busy=false;id('fileconsent').checked=false;draw();field.focus({preventScroll:true})}
}
id('send').onclick=submit;id('stop').onclick=()=>controller?.abort();
field.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();submit()}};
function clear(){
 for(const row of queue)URL.revokeObjectURL(row.url);
 queue.length=rows.length=context.length=0;field.value='';thread.replaceChildren();root.classList.remove('has-messages');
 id('jump').hidden=true;id('consent').checked=id('fileconsent').checked=false;counter();draw();status('');
}
function confirmClear(){return !(rows.length||queue.length||field.value)||confirm(l('Clear this conversation, draft and files from this tab?','¿Borrar la conversación, el borrador y los archivos de esta pestaña?'))}
id('clear').onclick=()=>{if(confirmClear()){clear();field.focus()}};
const dialog=id('dialog'),result=id('history-result'),pass=id('pass');
id('history').onclick=()=>{result.textContent='';dialog.showModal()};
id('close').onclick=()=>dialog.close();
dialog.onclose=()=>{pass.value='';id('import').value=''};
function passwordOK(){
 if(!window.crypto?.subtle||!window.JTSHistory){result.textContent=l('Secure browser required.','Se requiere un navegador seguro.');return false}
 if(pass.value.length<12){result.textContent=l('Use at least 12 characters.','Use 12 caracteres como mínimo.');pass.focus();return false}
 return true;
}
id('export').onclick=async()=>{
 if(!passwordOK())return;
 if(!rows.length){result.textContent=l('No messages yet.','Aún no hay mensajes.');return}
 try{
  const encrypted=await window.JTSHistory.save(pass.value,rows);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([encrypted],{type:'application/octet-stream'}));
  a.download='justice-chat-'+Date.now()+'.jts';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);dialog.close();
 }catch{result.textContent=l('Could not save this conversation.','No se pudo guardar la conversación.')}
};
id('open').onclick=()=>{if(passwordOK())id('import').click()};
id('import').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  if(file.size>10*MiB)throw Error('size');
  const data=await window.JTSHistory.load(pass.value,await file.text());
  if(!confirmClear())return;
  clear();for(const row of data)add(row.role,row.text,row);
  dialog.close();end();status(l('Saved messages restored for reading. They are not automatically sent to AI.','Mensajes restaurados para lectura. No se envían automáticamente a la IA.'));
 }catch{result.textContent=l('Check the password and file. The current chat is unchanged.','Verifique la contraseña y el archivo. El chat actual no cambió.')}
};
})();
