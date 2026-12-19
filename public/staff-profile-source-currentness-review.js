(() => {
  "use strict";
  const state={entries:[],findings:[]};
  const $=id=>document.getElementById(id);
  function ageDays(date){const t=Date.parse(date);return Number.isFinite(t)?Math.floor((Date.now()-t)/86400000):null;}
  function classify(e){
    if(e.automatic_publication!==false) return {status:"BLOCK",reason:"Automatic publication must remain false."};
    if(!/^https:\/\//i.test(String(e.source_url||""))) return {status:"BLOCK",reason:"A secure first-party source URL is required."};
    if(e.duplicate_match||e.recommended_action==="REJECT_DUPLICATE") return {status:"REJECT",reason:`Duplicate match: ${e.duplicate_match||"recorded candidate"}.`};
    const days=ageDays(e.source_review_date); if(days===null) return {status:"BLOCK",reason:"Review date is invalid."};
    if(days>180) return {status:"REVIEW_DUE",reason:`Source review is ${days} days old.`};
    if(e.suppression_check!=="NO_MATCH") return {status:"BLOCK",reason:"Suppression review requires human resolution."};
    return {status:"CURRENT",reason:"Source date and safety fields are ready for human review."};
  }
  function evaluate(entries){return entries.map(e=>({...e,...classify(e)}));}
  function render(){const filter=$("statusFilter").value; const rows=state.findings.filter(x=>filter==="ALL"||x.status===filter); $("summary").textContent=`${state.findings.length} records loaded · ${rows.length} shown · no record can publish from this page.`; $("results").innerHTML=rows.map(x=>`<tr><td>${escapeHtml(x.profile_name)}</td><td>${escapeHtml(x.profile_type)}</td><td><span class="status ${x.status.toLowerCase()}">${escapeHtml(x.status)}</span></td><td>${escapeHtml(x.source_review_date||"")}</td><td>${escapeHtml(x.reason)}</td><td><a href="${escapeAttr(x.source_url)}" rel="noopener noreferrer">Source</a></td></tr>`).join("")||'<tr><td colspan="6">No matching records.</td></tr>';}
  function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));}
  function escapeAttr(v){return escapeHtml(v).replace(/`/g,"&#96;");}
  function download(name,text,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();URL.revokeObjectURL(a.href);a.remove();}
  function loadObject(o){if(!o||!Array.isArray(o.entries)||o.automaticPublication!==false||o.humanReviewRequired!==true) throw new Error("Expected a human-review queue with automaticPublication=false.");state.entries=o.entries;state.findings=evaluate(o.entries);render();}
  $("queueFile").addEventListener("change",async e=>{try{const f=e.target.files[0];if(!f)return;loadObject(JSON.parse(await f.text()));$("message").textContent="Queue loaded locally. Nothing was uploaded.";}catch(err){$("message").textContent=`Could not load queue: ${err.message}`;}});
  $("statusFilter").addEventListener("change",render);
  $("exportJson").addEventListener("click",()=>download("profile-source-currentness-findings.json",JSON.stringify({generatedAt:new Date().toISOString(),automaticPublication:false,findings:state.findings},null,2),"application/json"));
  $("exportCsv").addEventListener("click",()=>{const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;const lines=[["profile_name","profile_type","status","source_review_date","reason","source_url"],...state.findings.map(x=>[x.profile_name,x.profile_type,x.status,x.source_review_date,x.reason,x.source_url])].map(r=>r.map(q).join(","));download("profile-source-currentness-findings.csv",lines.join("\n"),"text/csv");});
  $("clearQueue").addEventListener("click",()=>{state.entries=[];state.findings=[];$("queueFile").value="";$("message").textContent="Local queue cleared.";render();});
  render();
})();
