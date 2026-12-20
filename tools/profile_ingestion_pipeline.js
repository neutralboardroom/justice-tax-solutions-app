'use strict';
const fs = require('fs');
const path = require('path');

const ACCEPTABLE_ATTORNEY_STATUSES = new Set(['currently registered','registered','active']);
const BLOCKED_STATUS_TERMS = /suspend|disbar|resign|deceas|incapacit|delinquen|retir|inactive|revok|terminated/i;
const TAX_TERMS = /\btax\b|taxation|irs|revenue service|state and local tax|salt|estate and gift|tax controversy|tax planning|tax compliance|tax audit/i;

function normalize(value='') { return String(value ?? '').replace(/\s+/g,' ').trim(); }
function slugify(value='') { return normalize(value).toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }
function parseCsv(text='') {
  const rows=[]; let row=[], field='', quoted=false;
  for (let i=0;i<text.length;i++) {
    const ch=text[i], next=text[i+1];
    if (quoted) { if (ch==='"' && next==='"') { field+='"'; i++; } else if (ch==='"') quoted=false; else field+=ch; }
    else if (ch==='"') quoted=true;
    else if (ch===',') { row.push(field); field=''; }
    else if (ch==='\n') { row.push(field.replace(/\r$/,'')); rows.push(row); row=[]; field=''; }
    else field+=ch;
  }
  if (field || row.length) { row.push(field.replace(/\r$/,'')); rows.push(row); }
  const headers=(rows.shift()||[]).map(normalize);
  return rows.filter(r=>r.some(v=>normalize(v))).map(r=>Object.fromEntries(headers.map((h,i)=>[h,normalize(r[i]||'')])));
}
function readInput(filename) {
  const raw=fs.readFileSync(filename,'utf8');
  if (/\.csv$/i.test(filename)) return parseCsv(raw);
  const parsed=JSON.parse(raw); return Array.isArray(parsed) ? parsed : (parsed.rows || parsed.data || parsed.results || parsed.candidates || []);
}
function fullName(row={}) { return normalize([row.first_name,row.middle_name,row.last_name,row.suffix].filter(Boolean).join(' ')); }
function stableKey(row={}) { const reg=normalize(row.registration_number || row.registrationNumber); return reg ? `NY:${reg}` : `NAME:${slugify(fullName(row) || row.name)}:${normalize(row.zip)}`; }
function normalizeAttorney(row={}) {
  const status=normalize(row.registration_status || row.status);
  return {
    candidate_id: stableKey(row),
    registration_number: normalize(row.registration_number),
    jurisdiction: 'NY', name: fullName(row) || normalize(row.name),
    professional_type: 'tax-attorney', registration_status: status,
    firm_or_company: normalize(row.company_name),
    business_address: normalize([row.street_1,row.street_2,row.city,row.state,row.zip].filter(Boolean).join(', ')),
    city: normalize(row.city), state: normalize(row.state).toUpperCase(), zip: normalize(row.zip), county: normalize(row.county),
    public_business_phone: normalize(row.phone_number), law_school: normalize(row.law_school), year_admitted: normalize(row.year_admitted), judicial_department: normalize(row.judicial_department),
    source_dataset_id: 'eqw2-r5nb', source_tier: 'tier-1-official', official_source_status: status,
    practice_evidence_url: normalize(row.practice_evidence_url), practice_evidence_text: normalize(row.practice_evidence_text),
    practice_evidence_status: normalize(row.practice_evidence_status), source_checked_at: normalize(row.source_checked_at),
    confidence_level: 'review', publication_status: 'review'
  };
}
function classify(candidate, existingKeys, suppressions) {
  const reasons=[]; const status=(candidate.registration_status||'').toLowerCase();
  if (!candidate.registration_number) reasons.push('missing official registration number');
  if (!status || BLOCKED_STATUS_TERMS.test(status) || !ACCEPTABLE_ATTORNEY_STATUSES.has(status)) reasons.push('registration status is not an accepted current status');
  if (!candidate.name || !candidate.city || !candidate.state) reasons.push('missing core identity or business-location fields');
  if (!candidate.practice_evidence_url || !TAX_TERMS.test(candidate.practice_evidence_text || '')) reasons.push('missing individual-specific tax practice evidence');
  if (existingKeys.has(candidate.candidate_id)) reasons.push('duplicate stable official identifier');
  if (suppressions.has(candidate.candidate_id)) reasons.push('suppressed by correction, removal, opt-out, or safety record');
  if (reasons.length) return { ...candidate, publication_status:'rejected_or_review', confidence_level:'insufficient', reasons };
  return { ...candidate, publication_status:'verified_candidate', confidence_level:'high', reasons:[], evidence:{official_registration:true, individual_tax_practice:true} };
}
function args(argv) { const out={}; for(let i=2;i<argv.length;i++){ const key=argv[i]; if(key.startsWith('--')) out[key.slice(2)]=argv[i+1]&&!argv[i+1].startsWith('--')?argv[++i]:true; } return out; }
function run(options={}) {
  if(!options.input) throw new Error('--input is required');
  const source=readInput(options.input);
  const existingKeys=new Set();
  if(options.existing && fs.existsSync(options.existing)) {
    const d=JSON.parse(fs.readFileSync(options.existing,'utf8'));
    for(const p of d.profiles || []) if(p.official_registration && p.official_registration.registration_number) existingKeys.add(`NY:${p.official_registration.registration_number}`);
  }
  const suppressions=new Set();
  if(options.suppressions && fs.existsSync(options.suppressions)) {
    const d=JSON.parse(fs.readFileSync(options.suppressions,'utf8')); for(const x of d.entries || []) suppressions.add(x.stable_id || x.candidate_id);
  }
  const seen=new Set(), output=[];
  for(const row of source) {
    const candidate=normalizeAttorney(row); if(seen.has(candidate.candidate_id)) { output.push({...candidate,publication_status:'rejected_or_review',confidence_level:'insufficient',reasons:['duplicate inside import batch']}); continue; }
    seen.add(candidate.candidate_id);
    if(options.county && candidate.county.toLowerCase()!==String(options.county).toLowerCase()) continue;
    if(options.city && candidate.city.toLowerCase()!==String(options.city).toLowerCase()) continue;
    if(options.zip && candidate.zip!==String(options.zip)) continue;
    output.push(classify(candidate,existingKeys,suppressions));
  }
  const result={schema:'jts.professionalProfileIngestionResult.v1',generated_at:new Date().toISOString(),source_dataset_id:'eqw2-r5nb',input_rows:source.length,output_rows:output.length,verified_candidates:output.filter(x=>x.publication_status==='verified_candidate').length,review_or_rejected:output.filter(x=>x.publication_status!=='verified_candidate').length,candidates:output};
  if(options.output) fs.writeFileSync(options.output,JSON.stringify(result,null,2)+'\n');
  if(options.checkpoint) fs.writeFileSync(options.checkpoint,JSON.stringify({schema:'jts.profileIngestionCheckpoint.v1',source_dataset_id:'eqw2-r5nb',processed_rows:source.length,last_completed_offset:source.length,resume_safe:true,updated_at:new Date().toISOString()},null,2)+'\n');
  return result;
}
if(require.main===module){ try{const result=run(args(process.argv)); console.log(JSON.stringify({input_rows:result.input_rows,verified_candidates:result.verified_candidates,review_or_rejected:result.review_or_rejected}));}catch(error){console.error(error.message);process.exit(1);} }
module.exports={parseCsv,normalizeAttorney,classify,run,stableKey,slugify,ACCEPTABLE_ATTORNEY_STATUSES};
