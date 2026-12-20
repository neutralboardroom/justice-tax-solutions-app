'use strict';
const assert=require('node:assert/strict'),express=require('express'),{PDFDocument}=require('pdf-lib');
const {install,capabilities}=require('../src/planningChat');
const {execFileSync}=require('node:child_process');
for(const t of ['build-planning-pages','build-forms-index'])execFileSync(process.execPath,['tools/'+t+'.js','--check']);
const env={NODE_ENV:'test',OPENAI_API_KEY:'dummy',JTS_CHAT_MODEL:'gpt-test',JTS_CHAT_ENABLED:'true',JTS_CHAT_DAILY_LIMIT:'4',JTS_CHAT_FILES_ENABLED:'true'};
assert.equal(capabilities({...env,OPENAI_API_KEY:''}).enabled,false);
assert.equal(capabilities({...env,JTS_CHAT_DAILY_LIMIT:0}).enabled,false);
assert.equal(capabilities({...env,JTS_CHAT_FILES_ENABLED:''}).attachments,false);
const app=express(),calls=[];
install(app,{env,send:async(url,opts)=>{
 assert.equal(url,'https://api.openai.com/v1/responses');const d=JSON.parse(opts.body);calls.push(d);assert.equal(d.store,false);
 if(calls.length===4)return new Response('private error',{status:400});
 return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Which year?'}]}]});
}});
const server=app.listen(0,'127.0.0.1',async()=>{
 try{
 const base='http://127.0.0.1:'+server.address().port;
 const ask=async(message,file,consent='yes',history=[])=>{
  let form=new FormData();
  for(const [k,v] of Object.entries({message,lang:'en',consent,history:JSON.stringify(history),fileConsent:'yes'}))form.append(k,v);
  if(file)form.append('attachment',file,'private-name');
  const r=await fetch(base+'/api/planning-chat',{method:'POST',headers:{Origin:'http://localhost:3000','X-JTS-Chat':'1'},body:form});
  const result=await r.json();assert.ok(!JSON.stringify(result).includes('private error'));return [r.status,result];
 };
 assert.equal((await ask('one',null,'no'))[0],400);
 assert.equal((await ask('x'.repeat(3501)))[0],400);
 assert.equal((await ask('123-45-6789'))[0],400);
 assert.equal((await ask('bad',new Blob(['bad'],{type:'application/pdf'})))[0],400);
 const pdf=await PDFDocument.create();pdf.addPage();
 const sample=new Blob([await pdf.save()],{type:'application/pdf'});
 assert.equal((await ask('x'.repeat(3500)))[1].reply,'Which year?');
 assert.equal((await ask('review',sample,'yes',[{role:'user',text:'Hello'},{role:'assistant',text:'Which year?'}]))[0],200);
 assert.equal(calls[1].input.length,3);assert.equal(calls[1].input[2].content[1].filename,'document.pdf');
 assert.ok(!JSON.stringify(calls).includes('private-name'));
 const png=new Blob([require('fs').readFileSync('public/favicon-32.png')],{type:'image/png'});
 assert.equal((await ask('photo',png))[0],200);assert.equal(calls[2].input[0].content[1].type,'input_image');
 assert.equal((await ask('provider failure'))[0],502);assert.equal((await ask('limit'))[0],429);
 console.log('PASS simulated OpenAI consent, message bounds, PDF, image, follow-up, failure handling, budget cap');
 }catch(e){console.error(e);process.exitCode=1}finally{server.close()}
});
const {options}=require('../src/partnerBooking');
const settings={JTS_BOOKING_ENABLED:'true',JTS_BOOKING_HOST:'calendar.example.com',JTS_BOOKING_FULL_ONLINE:'https://calendar.example.com/online',JTS_BOOKING_REVIEW_OFFICE:'https://unapproved.example.com/office'};
assert.deepEqual(options(settings),{full_online:settings.JTS_BOOKING_FULL_ONLINE});
assert.deepEqual(options({...settings,JTS_BOOKING_ENABLED:'false'}),{});
