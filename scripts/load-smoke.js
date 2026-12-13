'use strict';
// Lightweight HTTP smoke load; use Artillery for production-grade capacity tests.
const { spawn } = require('node:child_process');
const { once } = require('node:events');
(async()=>{
 const port=Number(process.env.PORT||3199),child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),AUTH_SECRET:'load-test-secret-'.padEnd(40,'x'),LOCAL_DATA_FILE:'/tmp/ky-load-records.json'},stdio:'ignore'});
 try{let ready=false;for(let i=0;i<50;i++){try{const r=await fetch(`http://127.0.0.1:${port}/health`);if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}if(!ready)throw new Error('server did not start');
 const started=Date.now(),results=await Promise.all(Array.from({length:100},()=>fetch(`http://127.0.0.1:${port}/health`).then(r=>r.json())));if(results.some(x=>!x.ok))throw new Error('health request failed');console.log(`100 concurrent health requests: ${Date.now()-started}ms`);
 }finally{child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,1000))]);}
})().catch(e=>{console.error(e);process.exitCode=1;});
