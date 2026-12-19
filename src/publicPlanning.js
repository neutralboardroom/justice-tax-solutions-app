'use strict';
const path=require('node:path');
const express=require('express');
const root=path.resolve(__dirname,'../public');
const version=require('../package.json').version;
const homePages=['','es'].map(dir=>require('node:fs').readFileSync(path.join(root,dir,'plan.html'),'utf8'));
const pages=new Map([['/','en'],['/index.html','en'],['/es/','es'],['/es/index.html','es'],['/guided-tax-journey.html','en'],['/signin.html','en'],['/signup.html','en']]);
const resources=new Set(['/chat.js','/chat.css','/planning.js','/planning.css','/tool-catalog.js','/brand-mark.svg','/favicon.svg','/favicon-32.png','/forms-index.json','/plans.css','/tax-help-tool-finder.js','/app.js','/styles.css']);
function install(app,{hosted,keyReady,store}){
 const available=()=>!hosted||Boolean(keyReady&&store.status().operational_postgres);
 app.get('/release.json',(req,res)=>res.set('Cache-Control','no-store').json({
  product:'justice-tax-solutions',version,commit:process.env.RENDER_GIT_COMMIT||null,
  submissionsAvailable:available(),mode:available()?'standard':'planning'
 }));
 app.get('/health/live',(req,res)=>res.set('Cache-Control','no-store').json({ok:true,version}));
 // Only exact, public, non-personalized files may bypass the application and database.
 app.get('/vendor/pdf-lib.min.js',(req,res)=>res.sendFile(require.resolve('pdf-lib/dist/pdf-lib.min.js')));
 const serve=express.static(root,{index:false,redirect:false,maxAge:0,etag:true});
 app.use((req,res,next)=>{
  if(!['GET','HEAD'].includes(req.method))return next();
  if(resources.has(req.path))return serve(req,res,next);
  const homepage=['/','/index.html','/es/','/es/index.html'].includes(req.path);
  if(pages.has(req.path)&&(homepage||!available())){
   const es=pages.get(req.path)==='es'||req.query.language==='es';
   const account=['/signin.html','/signup.html'].includes(req.path);
   res.set('Cache-Control','no-store');
   if(account||req.path==='/guided-tax-journey.html')res.set('X-Robots-Tag','noindex, follow');
   const page=path.join(root,es?'es':'','plan.html');
   if(homepage){
    const url='https://justicetaxsolutions.com'+(es?'/es/':'/');
    return res.type('html').send(homePages[es?1:0].replace(/<link rel="canonical"[^>]+>/,'<link rel="canonical" href="'+url+'">').replaceAll('/plan.html"','/"'));
   }
   return res.sendFile(page);
  }
  next();
 });
 if(hosted)app.use((req,res,next)=>{
  if(['GET','HEAD','OPTIONS'].includes(req.method)||available())return next();
  res.status(503).set('Cache-Control','no-store').json({ok:false,code:'PLANNING_ONLY',planningUrl:'/plan.html',error:'Account changes and submissions are temporarily unavailable. Please use the public planning tools.'});
 });
}
module.exports={install};
