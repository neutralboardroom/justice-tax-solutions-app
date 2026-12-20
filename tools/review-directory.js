'use strict';
const {profiles}=require('../assets/professional-directory.json');
const individuals=profiles.filter(p=>p.profile_type==='individual');
const fields=['source_url','business_address_source_url','practice_evidence_url','public_contact_method'];
function web(value){try{return new URL(value).protocol==='https:'}catch{return false}}
const items=individuals.map(p=>({slug:p.slug,source:web(p.source_url)?p.source_url:null,
 lastRecordedReview:p.source_review_date||null,
 reviewFields:fields.filter(k=>!web(p[k]))})).sort((a,b)=>b.reviewFields.length-a.reviewFields.length||
 String(a.lastRecordedReview||'').localeCompare(String(b.lastRecordedReview||''))||a.slug.localeCompare(b.slug));
const counts=Object.fromEntries(fields.map(k=>[k,items.filter(i=>i.reviewFields.includes(k)).length]));
console.log(JSON.stringify({version:require('../package.json').version,individuals:individuals.length,
 note:'Missing or non-HTTPS field only. Check original sources before making any public change. No credentials verified.',counts,items},null,2));
