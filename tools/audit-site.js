const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const routes=require('../public/public-route-manifest.json').routes;
const broken=[],titles=new Map();
let checked=0;
for(const row of routes){
 const html=fs.readFileSync('public/'+row.file,'utf8');
 const h=html.match(/<title>([^<]*)/i)?.[1]||'';
 titles.set(h,(titles.get(h)||0)+1);
 for(const [,link] of html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)){
  if(/^(?:[a-z]+:|#|\/\/)/i.test(link))continue;
  const url=new URL(link,'https://justicetaxsolutions.com/'+row.file).pathname;
  if(url.startsWith('/api/')||url.includes('$'))continue;
  checked++;
  const file=path.join('public',decodeURIComponent(url));
  if(!fs.existsSync(file))broken.push({page:row.file,link});
 }
}
const protectedFiles=require('./protected-files-161.json');
for(const item of protectedFiles){
 if(crypto.createHash('sha256').update(fs.readFileSync(item.path)).digest('hex')!==item.sha256)throw Error(item.path);
}
console.log(JSON.stringify({release:require('../package.json').version,pages:routes.length,checked,missing:broken.length,examples:broken.slice(0,12),duplicateTitles:[...titles.values()].filter(n=>n>1).length,protectedFiles:protectedFiles.length},null,2));
