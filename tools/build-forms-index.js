'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=['irs-individual-income-tax','irs-tax-debt-resolution'].flatMap((dir,i)=>{
 const {forms}=require('../assets/official-forms/'+dir+'/manifest.json');
 return forms.map(r=>({
  number:(r.formNumber||'').trim(),title:r.pdfTitle,description:r.filename.replace(/^[a-z0-9]+ /i,'').replace(/\.pdf$/i,''),
  kind:r.documentRole||r.documentType,lang:r.language,group:i?'balance':'income',
  edition:r.revisionOrTaxYearFromPdfMetadata||null
 }));
});
assert.equal(rows.length,65);
const data=JSON.stringify(rows,null,2)+'\n';
if(process.argv.includes('--check'))assert.equal(fs.readFileSync('public/forms-index.json','utf8'),data);
else fs.writeFileSync('public/forms-index.json',data);
