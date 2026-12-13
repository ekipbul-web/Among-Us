'use strict';
const fs = require('fs');
const path = require('path');
const FILE = process.env.LOCAL_DATA_FILE || path.join(process.cwd(),'data','ky-records.json');
let local = null;
function load(){ if(local)return local; try{local=JSON.parse(fs.readFileSync(FILE,'utf8'));}catch(_){local={};} return local; }
function save(){fs.mkdirSync(path.dirname(FILE),{recursive:true});fs.writeFileSync(FILE+'.tmp',JSON.stringify(local));fs.renameSync(FILE+'.tmp',FILE);}
const supabaseKey=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'';
const remote=!!(process.env.SUPABASE_URL&&supabaseKey);
async function request(url,options={}){
 const r=await fetch(url,{...options,headers:{apikey:supabaseKey,Authorization:`Bearer ${supabaseKey}`,'Content-Type':'application/json',Prefer:'return=representation,resolution=merge-duplicates',...(options.headers||{})}});
 if(!r.ok) throw new Error(`Storage HTTP ${r.status}: ${(await r.text()).slice(0,180)}`);
 const t=await r.text();return t?JSON.parse(t):null;
}
async function get(id){if(!remote)return load()[id]||null;const rows=await request(`${process.env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/ky_records?id=eq.${encodeURIComponent(id)}&select=payload`);return rows?.[0]?.payload||null;}
async function put(id,payload){if(!remote){load()[id]=payload;save();return payload;}await request(`${process.env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/ky_records?on_conflict=id`,{method:'POST',body:JSON.stringify({id,payload})});return payload;}
async function create(id,payload){if(!remote){if(load()[id])return false;load()[id]=payload;save();return payload;}const rows=await request(`${process.env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/ky_records?on_conflict=id`,{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify({id,payload})});return rows?.length?payload:false;}
async function del(id){if(!remote){delete load()[id];save();return;}await request(`${process.env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/ky_records?id=eq.${encodeURIComponent(id)}`,{method:'DELETE'});}
async function list(prefix){if(!remote)return Object.entries(load()).filter(([k])=>k.startsWith(prefix)).map(([id,payload])=>({id,payload}));const escaped=String(prefix).replace(/[,*()]/g,'');const rows=await request(`${process.env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/ky_records?id=like.${encodeURIComponent(escaped)}%25&select=id,payload&limit=500`);return rows||[];}
module.exports={get,put,create,del,list,mode:remote?'supabase':'local-json',remote,provider:remote?'supabase':'local-json'};
