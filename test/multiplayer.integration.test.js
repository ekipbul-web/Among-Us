'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
let io;try{({io}=require('socket.io-client'));}catch(_){io=null;}
const port=Number(3400+Math.floor(Math.random()*500));
let child,base;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function connect(token){return new Promise((resolve,reject)=>{const s=io(base,{auth:token?{token}:{},transports:['websocket'],reconnection:false,timeout:4000});s.once('connect',()=>resolve(s));s.once('connect_error',reject);});}
function joined(s,data){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('join timeout')),4000);s.once('joined',v=>{clearTimeout(timer);resolve(v)});s.once('roomError',e=>{clearTimeout(timer);reject(new Error(e))});s.emit('joinRoom',data);});}
test('Socket.IO supports 4 and 10 real clients in separate rooms', {timeout:30000,skip:!io&&'socket.io-client is installed by npm install'}, async t=>{
 child=spawn(process.execPath,[path.join(__dirname,'..','server.js')],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),AUTH_SECRET:'integration-test-secret-'.padEnd(40,'x'),LOCAL_DATA_FILE:'/tmp/ky-integration.json'},stdio:'ignore'});base=`http://127.0.0.1:${port}`;
 let ready=false;for(let i=0;i<60;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{}await delay(100);}assert.ok(ready,'server starts');
 const sockets=[];t.after(()=>{for(const s of sockets)s.disconnect();if(child&&!child.killed)child.kill('SIGTERM');});
 const makeRoom=async count=>{const first=await connect();sockets.push(first);const a=await joined(first,{name:'Pilot0',key:`${count}-0`,roomOptions:{maxPlayers:10}});for(let i=1;i<count;i++){const s=await connect();sockets.push(s);await joined(s,{name:`Pilot${i}`,key:`${count}-${i}`,room:a.code});}return {first,code:a.code};};
 const four=await makeRoom(4);four.first.emit('startGame');await delay(500);let h=await (await fetch(base+'/health')).json();assert.ok(h.players>=4);
 const ten=await makeRoom(10);h=await (await fetch(base+'/health')).json();assert.ok(h.players>=14);assert.ok(ten.code!==four.code);
 // Account-backed friend request + one-use invite to a password-protected room.
 const request=async(path,method,token,body)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();assert.ok(r.ok,JSON.stringify(d));return d;};
 const alice=await request('/api/account/register','POST',null,{username:'alice_test',password:'long-test-password'});
 const bob=await request('/api/account/register','POST',null,{username:'bob_test',password:'long-test-password'});
 await request('/api/account/friends/requests','POST',alice.token,{username:'bob_test'});
 const pending=await request('/api/account/friends/requests','GET',bob.token);
 assert.equal(pending.requests[0].from,'alice_test');
 await request('/api/account/friends/requests/alice_test','POST',bob.token,{accept:true});
 const aliceSocket=await connect(alice.token);sockets.push(aliceSocket);
 const privateRoom=await joined(aliceSocket,{name:'Alice',key:'account-alice',roomOptions:{privacy:'private',maxPlayers:10,password:'secret-room'}});
 const bobSocket=await connect(bob.token);sockets.push(bobSocket);
 await request('/api/account/invites','POST',alice.token,{username:'bob_test',code:privateRoom.code});
 const inbox=await request('/api/account/invites','GET',bob.token);
 assert.equal(inbox.invites.length,1);
 const invite=await request('/api/account/invites/'+encodeURIComponent(inbox.invites[0].id)+'/accept','POST',bob.token,{});
 const bobJoin=await joined(bobSocket,{name:'Bob',key:'account-bob',room:privateRoom.code,inviteToken:invite.token});
 assert.equal(bobJoin.code,privateRoom.code);
});
