'use strict';
// A calendar handoff never carries chat text, case IDs, tax documents or client data.
const choices=['full_online','full_office','review_online','review_office'];
function options(env){
 const result={};
 if(env.JTS_BOOKING_ENABLED!=='true')return result;
 for(const choice of choices){
  try{
   const url=new URL(env['JTS_BOOKING_'+choice.toUpperCase()]);
   if(url.protocol==='https:'&&url.hostname===env.JTS_BOOKING_HOST&&!url.port&&!url.username&&!url.password&&!url.hash)
    result[choice]=url.href;
  }catch{}
 }
 return result;
}
function install(app){
 app.get('/api/partner-booking/options',(req,res)=>res.set('Cache-Control','no-store').json({choices:Object.keys(options(process.env))}));
 app.get('/partner-booking/:choice',(req,res)=>{
  const links=options(process.env);
  res.set({'Referrer-Policy':'no-referrer','Cache-Control':'no-store','X-Robots-Tag':'noindex'});
  if(!Object.hasOwn(links,req.params.choice))return res.redirect(303,'/plan.html#professional-help');
  return res.redirect(303,links[req.params.choice]);
 });
}
module.exports={install,options};
