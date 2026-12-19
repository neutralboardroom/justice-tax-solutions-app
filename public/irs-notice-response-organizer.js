(() => {
  const form = document.getElementById('irs-notice-response-form');
  if (!form) return;
  const lang = document.documentElement.lang === 'es' ? 'es' : 'en';
  const key = `jts.irsNoticeResponse.${lang}.v1`;
  const status = document.getElementById('irs-notice-status');
  const output = document.getElementById('irs-notice-output');
  const text = {
    en: { saved:'Saved only in this browser.', cleared:'Local organizer cleared.', ready:'Organizer updated. Review the actual notice and official source before acting.', none:'No plan has been created yet.' },
    es: { saved:'Guardado solo en este navegador.', cleared:'Se borró el organizador local.', ready:'Organizador actualizado. Revise el aviso real y la fuente oficial antes de actuar.', none:'Todavía no se ha creado un plan.' }
  }[lang];
  const clean = (value, max=500) => String(value || '').replace(/[<>]/g, '').trim().slice(0,max);
  function data(){
    const fd = new FormData(form);
    return {
      schema_version:1, language:lang, notice_type:clean(fd.get('notice_type'),80), tax_years:clean(fd.get('tax_years'),80),
      response_date:clean(fd.get('response_date'),20), position:clean(fd.get('position'),40), requested_action:clean(fd.get('requested_action'),160),
      records:Array.from(fd.getAll('records')).map(v=>clean(v,80)), notes:clean(fd.get('notes'),800),
      safety_notice: lang==='es' ? 'No contiene identificadores, credenciales, números de cuenta ni contenido del aviso.' : 'Contains no identifiers, credentials, account numbers, or notice contents.'
    };
  }
  function render(d){
    const rows=[
      [lang==='es'?'Tipo general':'General type',d.notice_type||'—'],[lang==='es'?'Año(s) tributario(s)':'Tax year(s)',d.tax_years||'—'],
      [lang==='es'?'Fecha impresa para responder':'Printed response date',d.response_date||'—'],[lang==='es'?'Posición actual':'Current position',d.position||'—'],
      [lang==='es'?'Acción solicitada':'Requested action',d.requested_action||'—'],[lang==='es'?'Registros para reunir':'Records to gather',(d.records||[]).join(', ')||'—'],
      [lang==='es'?'Notas sin datos sensibles':'Non-sensitive notes',d.notes||'—']
    ];
    output.innerHTML=`<h2>${lang==='es'?'Plan local':'Local plan'}</h2><dl>${rows.map(([a,b])=>`<dt>${a}</dt><dd>${b.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</dd>`).join('')}</dl>`;
    status.textContent=text.ready;
  }
  form.addEventListener('submit',e=>{e.preventDefault(); const d=data(); render(d);});
  document.getElementById('irs-notice-save').addEventListener('click',()=>{const d=data(); localStorage.setItem(key,JSON.stringify(d)); render(d); status.textContent=text.saved;});
  document.getElementById('irs-notice-load').addEventListener('click',()=>{const raw=localStorage.getItem(key); if(!raw){status.textContent=text.none;return;} const d=JSON.parse(raw); for(const [k,v] of Object.entries(d)){ if(Array.isArray(v)){form.querySelectorAll(`[name="${k}"]`).forEach(x=>x.checked=v.includes(x.value));} else {const el=form.elements.namedItem(k); if(el) el.value=v||'';} } render(d);});
  document.getElementById('irs-notice-download').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(data(),null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`irs-notice-organizer-${lang}.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),0);});
  document.getElementById('irs-notice-print').addEventListener('click',()=>{render(data()); window.print();});
  document.getElementById('irs-notice-clear').addEventListener('click',()=>{localStorage.removeItem(key); form.reset(); output.innerHTML=''; status.textContent=text.cleared;});
})();
