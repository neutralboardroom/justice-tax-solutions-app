'use strict';
// Encrypted, user-initiated transcript export only. No keys in browser storage.
window.JTSHistory=(()=>{
 const encoder=new TextEncoder();
 const b64=bytes=>{
  let value='';
  for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(value);
 };
 const bytes=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
 async function key(pass,salt){
  const source=await crypto.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},source,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 async function save(pass,rows){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const payload=encoder.encode(JSON.stringify(rows));
  if(payload.length>7*1024*1024)throw Error('Size');
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(pass,salt),payload);
  return JSON.stringify({format:'jts-history-1',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(data))});
 }
 async function load(pass,text){
  const file=JSON.parse(text);
  if(file.format!=='jts-history-1')throw Error('Invalid format');
  const iv=bytes(file.iv),salt=bytes(file.salt);
  if(iv.length!==12||salt.length!==16)throw Error('Invalid header');
  const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(pass,salt),bytes(file.data));
  const rows=JSON.parse(new TextDecoder().decode(payload));
  if(!Array.isArray(rows)||rows.some(r=>!r||!['assistant','user','local','system'].includes(r.role)||typeof r.text!=='string'||r.text.length>30000||!Number.isFinite(r.time)))throw Error('Invalid conversation');
  return rows.map(({role,text,time})=>({role,text,time,restored:true}));
 }
 return {save,load};
})();
