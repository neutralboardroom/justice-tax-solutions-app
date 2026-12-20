const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const f=require('../public/tax-help-tool-finder');
const files=require('../tools/protected-files-161.json');
assert.equal(files.length,224);
for(const row of files)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(row.path)).digest('hex'),row.sha256,row.path);
const roles={form:0,instructions:0};
for(const dir of ['irs-individual-income-tax','irs-tax-debt-resolution']){
 for(const row of require('../assets/official-forms/'+dir+'/manifest.json').forms){
  assert.equal(files.find(t=>t.path===row.relativePath).sha256,row.sha256);roles[row.documentRole||row.documentType]++;
 }
}
assert.deepEqual(roles,{form:46,instructions:19});
assert.equal(files.filter(t=>t.path.includes('/generated-samples/')&&t.path.endsWith('.pdf')).length,50);
const urls=new Set();
assert.equal(new Set(f.TOOLS.map(t=>t.id)).size,35);
for(const language of ['en','es']){
 for(const t of f.listTools({language})){
  const href=f.TOOLS.find(r=>r.id===t.id).href;
  assert.equal(t.href,language==='es'&&fs.existsSync('public/es'+href)?'/es'+href:href);
  assert.match(fs.readFileSync('public'+t.href,'utf8'),/<h1\b/i);
  assert.equal(f.safePlan([t.id],language).tools[0].href,t.href);urls.add(t.href);
 }
}
assert.equal(urls.size,47);
for(const k of f.kits)assert.equal(f.safePlan(k[2]).tools.length,4);
assert.equal(f.safePlan(f.TOOLS.map(t=>t.id)).tools.length,12);
assert.ok(f.listTools({query:'representacion acceso'}).some(t=>t.id==='authorization'));
const time=Date.now();
assert.deepEqual(f.recent([{id:'refund',time,secret:1},{id:'refund',time},{id:'unknown',time},{id:'proof',time:time-604800000}],time),[{id:'refund',time}]);
console.log('PASS 224 protected files, 65 IRS originals, 50 samples, 35 tools and 47 routes');
