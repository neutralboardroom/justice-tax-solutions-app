(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.JTSTaxHelpToolFinder=api;})(typeof window!=='undefined'?window:null,function(){
'use strict';
const STORAGE_KEY='jts-tax-help-tool-finder-v1';
const {TOOLS,CAT_LABELS,GOAL_LABELS,normalizeLanguage,listTools,recommended,safePlan,planText,recent,kits}=typeof module==='object'&&module.exports?require('./tool-catalog.js'):window.JTSPlannerCatalog;
const historyKey='jts-recent-tools-v1';
function cleanPlan(plan){
 if(!plan||plan.schema!=='jts-tax-tool-plan-v1'||!Array.isArray(plan.tools))return null;
 const ids=safePlan(plan.tools.map(t=>typeof t?.id==='string'?t.id:'' )).tools.map(t=>({id:t.id}));
 return {schema:'jts-tax-tool-plan-v1',tools:ids};
}
function savePlan(plan){const clean=cleanPlan(plan);if(!clean)throw new Error('Invalid plan');localStorage.setItem(STORAGE_KEY,JSON.stringify(clean));}
function loadPlan(){if(typeof localStorage==='undefined')return null;try{return cleanPlan(JSON.parse(localStorage.getItem(STORAGE_KEY)||'null'))}catch{return null}}
function clearPlan(){localStorage.removeItem(STORAGE_KEY);}
function download(doc,name,text){const a=doc.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download=name;doc.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},0);}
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
   const raw=localStorage.getItem(historyKey);let data;
   try{data=JSON.parse(raw||'null')}catch{localStorage.removeItem(historyKey);data=null}
   if(raw!==null&&!Array.isArray(data))localStorage.removeItem(historyKey);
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
 doc.addEventListener('click',e=>{const a=e.target.closest('[data-visit]');if(a&&get('remember').checked)history(a.dataset.visit)});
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
  let p;try{p=loadPlan()}catch{el('status').textContent=blocked;return}
  const valid=safePlan(p?p.tools.map(t=>t?.id):[],lang).tools;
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
return {TOOLS,CAT_LABELS,GOAL_LABELS,normalizeLanguage,listTools,recommended,safePlan,planText,mount,recent,kits,savePlan,loadPlan,clearPlan,cleanPlan};
});
