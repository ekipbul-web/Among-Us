'use strict';
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 20000, pingTimeout: 45000, maxHttpBufferSize: 1e5 });
const PORT = process.env.PORT || 3000;
app.use(express.static('public', { extensions: ['html'] }));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'kor-yorunge-backend', rooms: rooms.size }));

const COL = ['#ef476f','#118ab2','#06d6a0','#ffd166','#9b5de5','#f77f00','#4cc9f0','#ff99c8','#a7c957','#e9ecef'];
const ROOMS = [['Yemekhane',750,60,500,340],['Silah',1450,120,300,240],['Revir',350,120,280,240],['Motor',60,500,280,300],['Elektrik',450,900,320,280],['Depo',850,880,340,340],['Yönetim',1180,580,300,220],['Kalkan',1500,900,300,260],['Köprü',1700,500,260,300]];
const HALLS = [[620,195,140,90],[1240,195,220,90],[440,350,90,290],[330,550,200,90],[150,790,90,300],[150,990,310,90],[955,390,90,500],[1040,640,150,90],[1600,350,90,300],[1600,560,110,90],[1710,790,80,120],[1470,620,150,90],[760,1000,100,90],[1180,1020,330,90]];
const AREA = ROOMS.map(r => r.slice(1)).concat(HALLS);
const SPOTS = [[800,100,0],[1700,160,1],[390,160,2],[100,540,1],[100,760,4],[730,940,2],[890,1180,1],[1440,620,4],[1760,1120,2],[1920,760,1]];
const VENTS = [{x:400,y:320},{x:500,y:940},{x:1500,y:320},{x:1910,y:550},{x:1220,y:620}], LINK = [1,0,3,4,2];
const TABLE = {x:1000,y:230}, PANEL = {x:500,y:1140};
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const P = (x,y) => ({x,y});
const inA = (x,y) => AREA.some(r => x>=r[0]&&y>=r[1]&&x<=r[0]+r[2]&&y<=r[1]+r[3]);
const walk = (x,y) => [-11,11].every(a => [-11,11].every(b => inA(x+a,y+b)));
const walkPath = (a,b) => { const d=dist(a,b),steps=Math.max(1,Math.ceil(d/10)); for(let i=1;i<=steps;i++){const t=i/steps;if(!walk(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;} return true; };
const rooms = new Map();
const codeChars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makeCode = () => { let c; do { c = Array.from({length:6},()=>codeChars[crypto.randomInt(codeChars.length)]).join(''); } while(rooms.has(c)); return c; };
const now = () => Date.now();

function makeRoom(code) {
  const G = { code, phase:'lobby', players:{}, hostId:null, bodies:[], lights:false, votes:{}, chat:[], seq:0, end:0, createdAt:now(), lastEmpty:now(), sab:0, win:null };
  const room = { G, owners:new Map(), sockets:new Map(), timer:null };
  room.timer = setInterval(() => tick(room), 100);
  rooms.set(code, room);
  return room;
}
function spawn(p) { const a=Math.random()*Math.PI*2; p.x=1000+Math.cos(a)*90; p.y=230+Math.sin(a)*90; p.tp++; }
function addPlayer(room,id,name) {
  const G=room.G, used=Object.values(G.players).map(p=>p.c);
  room.lastEmpty=0;
  G.players[id]={name:String(name||'Oyuncu').trim().slice(0,12)||'Oyuncu',c:COL.findIndex((_,i)=>!used.includes(i)),role:'c',alive:true,shown:false,tp:0,tasks:[],done:[],b:0,at:now(),chat:0,last:0,em:1,cd:now()+15000};
  spawn(G.players[id]);
}
function sendEvent(room,id,k) { const s=room.sockets.get(id); if(s?.connected)s.emit('gameEvent',k); }
function resetLobby(room) {
  const G=room.G; G.phase='lobby'; G.votes={}; G.chat=[]; G.bodies=[]; G.lights=false; G.win=null; G.text=''; G.out=null;
  for(const p of Object.values(G.players)){p.role='c';p.alive=true;p.shown=false;p.done=[];p.tasks=[];p.em=1;spawn(p);}
}
function startGame(room,id) {
  const G=room.G;
  if(id!==G.hostId || G.phase!=='lobby') return;
  const ids=Object.keys(G.players); if(ids.length<3)return;
  const mix=[...ids].sort(()=>Math.random()-.5), impostors=mix.slice(0,ids.length>=7?2:1);
  for(const pid of ids){const p=G.players[pid];spawn(p);Object.assign(p,{role:impostors.includes(pid)?'i':'c',alive:true,shown:false,em:1,cd:now()+15000,done:[],tasks:SPOTS.map((_,i)=>i).sort(()=>Math.random()-.5).slice(0,4)});}
  Object.assign(G,{phase:'play',bodies:[],lights:false,sab:now()+20000,round:++G.seq,votes:{},chat:[],win:null});
}
function meeting(room,why) {
  const G=room.G; if(G.phase!=='play')return;
  Object.assign(G,{phase:'meet',votes:{},chat:[],end:now()+60000,text:why,lights:false});
  for(const p of Object.values(G.players))if(!p.alive)p.shown=true;
}
function act(room,id,m) {
  const G=room.G,p=G.players[id],t=now(); if(!p||!m||typeof m.t!=='string')return;
  const imp=p.role==='i';
  if(G.phase==='meet'){
    if(!p.alive)return;
    if(m.t==='vote'&&!Object.prototype.hasOwnProperty.call(G.votes,id)&&(m.v==='skip'||(G.players[m.v]&&G.players[m.v].alive)))G.votes[id]=m.v;
    if(m.t==='chat'&&t-p.chat>700&&typeof m.m==='string'){p.chat=t;G.chat.push({n:p.name,c:p.c,m:m.m.replace(/[\u0000-\u001f]/g,' ').slice(0,80)});G.chat=G.chat.slice(-20);}
    return;
  }
  if(G.phase!=='play')return;
  if(m.t==='pos'){
    p.b=Math.min(160,p.b+(t-p.at)*0.27);p.at=t;
    if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||m.tp!==p.tp)return;
    const d=dist(p,m); if(d<=p.b&&(!p.alive||walkPath(p,m))){p.b-=d;p.x=m.x;p.y=m.y;}
  }
  if(!p.alive)return;
  if(m.t==='task'){const s=SPOTS[m.i];if(Number.isInteger(m.i)&&s&&p.role==='c'&&p.tasks.includes(m.i)&&!p.done.includes(m.i)&&dist(p,P(s[0],s[1]))<90&&t-p.last>1500){p.done.push(m.i);p.last=t;}}
  if(m.t==='kill'&&imp&&t>=p.cd){
    const targetId=Object.keys(G.players).find(k=>{const q=G.players[k];return q.alive&&q.role!=='i'&&dist(p,q)<80&&walkPath(p,q);});
    if(targetId){const q=G.players[targetId];q.alive=false;G.bodies.push({x:q.x,y:q.y,c:q.c});p.cd=t+25000;sendEvent(room,targetId,'dead');sendEvent(room,id,'kill');}
  }
  if(m.t==='report'&&G.bodies.some(b=>dist(p,b)<100))meeting(room,p.name+' bir enkaz buldu!');
  if(m.t==='em'&&p.em&&!G.lights&&dist(p,TABLE)<100){p.em=0;meeting(room,p.name+' toplantı çağırdı!');}
  if(m.t==='vent'&&imp){const i=VENTS.findIndex(v=>dist(p,v)<60);if(i>=0){Object.assign(p,VENTS[LINK[i]]);p.tp++;p.b=0;sendEvent(room,id,'vent');}}
  if(m.t==='sab'&&imp&&!G.lights&&t>=G.sab){G.lights=true;for(const pid of Object.keys(G.players))sendEvent(room,pid,'dark');}
  if(m.t==='fix'&&G.lights&&dist(p,PANEL)<90){G.lights=false;G.sab=t+40000;}
}
function progress(G){let d=0,total=0;for(const p of Object.values(G.players))if(p.role==='c'&&p.tasks.length){d+=p.done.length;total+=p.tasks.length;}return total?d/total:0;}
function winner(G){const alive=Object.values(G.players).filter(p=>p.alive),imps=alive.filter(p=>p.role==='i').length;return !imps?'c':imps>=alive.length-imps?'i':progress(G)>=1?'c':null;}
function view(room,id){
  const G=room.G,me=G.players[id]; if(!me)return null;
  const all=G.phase!=='play'||!me.alive,players={};
  for(const k of Object.keys(G.players)){const q=G.players[k],see=k===id||all||(dist(me,q)<420&&q.alive);
    players[k]={name:q.name,c:q.c,alive:q.alive||!(q.shown||all||me.role==='i'),imp:(k===id||me.role==='i'||G.phase==='end')&&q.role==='i',x:see?q.x:null,y:see?q.y:null,voted:!!G.votes?.[k],host:k===G.hostId};
  }
  return {phase:G.phase,round:G.round,players,host:G.hostId===id,bodies:(G.bodies||[]).filter(b=>all||dist(me,b)<420),lights:G.lights,text:G.text,out:G.out,win:G.win,chat:G.chat,left:Math.max(0,Math.ceil((G.end-now())/1000)),prog:progress(G),me:{id,tp:me.tp,x:me.x,y:me.y,tasks:me.tasks,done:me.done||[],em:me.em,voted:!!G.votes?.[id],cd:Math.max(0,Math.ceil((me.cd-now())/1000)),sab:Math.max(0,Math.ceil((G.sab-now())/1000))}};
}
function dropPlayer(room,id) {
  const G=room.G; room.sockets.delete(id); const p=G.players[id]; if(!p)return;
  if(G.phase==='lobby'){delete G.players[id];}
  else if(G.phase==='play'||G.phase==='meet'){if(p.alive){p.alive=false;p.shown=true;if(G.phase==='play')G.bodies.push({x:p.x,y:p.y,c:p.c});}delete G.votes[id];}
  else {delete G.players[id];delete G.votes[id];}
  if(G.hostId===id){const next=Object.keys(G.players).find(pid=>room.sockets.get(pid)?.connected);G.hostId=next||null; if(next)room.sockets.get(next)?.emit('hostChanged');}
  if(!Object.keys(G.players).length)G.lastEmpty=now();
}
function tick(room){
  const G=room.G,t=now();
  if(G.phase==='meet'){
    const alive=Object.keys(G.players).filter(k=>G.players[k].alive);
    if(t>G.end||alive.every(k=>G.votes[k])){
      const counts={};alive.forEach(k=>{const v=G.votes[k];if(v)counts[v]=(counts[v]||0)+1;});
      const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]),out=sorted[0]&&(!sorted[1]||sorted[0][1]>sorted[1][1])?G.players[sorted[0][0]]:null;
      if(out){out.alive=false;out.shown=true;}
      Object.assign(G,{phase:'res',end:t+5000,out:out?out.c:null,text:out?out.name+(out.role==='i'?' sabotajcıydı!':' sabotajcı değildi.'):'Kimse atılmadı.',bodies:[]});
    }
  } else if(G.phase==='res'&&t>G.end){G.phase='play';for(const p of Object.values(G.players)){spawn(p);p.cd=t+15000;}}
  if(G.phase==='play'&&(G.win=winner(G))){G.phase='end';G.end=t+15000;}
  for(const [pid,s] of room.sockets){if(s.connected){const state=view(room,pid);if(state)s.emit('gameState',state);}}
}
io.on('connection',socket=>{
  socket.data.lastActions=[];
  socket.on('joinRoom',(data={})=>{
    try{
      const name=String(data.name||'').trim().slice(0,12),key=String(data.key||'').slice(0,80);
      if(!name||!key)return socket.emit('roomError','Ad ve cihaz anahtarı gerekli.');
      let room,code;
      if(data.room){code=String(data.room).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);room=rooms.get(code);if(!room)return socket.emit('roomError','Oda bulunamadı veya sunucu yeniden başladı.');}
      else {code=makeCode();room=makeRoom(code);}
      const G=room.G; let id=room.owners.get(key);
      if(!id){if(G.phase!=='lobby'||Object.keys(G.players).length>=10)return socket.emit('roomError','Oda dolu ya da oyun başladı.');id=G.hostId?`p${++G.seq}`:'h';room.owners.set(key,id);addPlayer(room,id,name);if(!G.hostId)G.hostId=id;}
      else if(!G.players[id]){if(G.phase!=='lobby'||Object.keys(G.players).length>=10)return socket.emit('roomError','Odaya tekrar katılamadın.');addPlayer(room,id,name);}
      const old=room.sockets.get(id);if(old&&old!==socket){old.emit('kicked');old.disconnect(true);}
      room.sockets.set(id,socket);socket.data.roomCode=code;socket.data.playerId=id;socket.join(code);
      if(!G.hostId)G.hostId=id;
      socket.emit('joined',{id,code,isHost:G.hostId===id});
      const state=view(room,id);if(state)socket.emit('gameState',state);
      broadcast(room);
    }catch(err){console.error('joinRoom:',err);socket.emit('roomError','Sunucuya katılırken hata oluştu.');}
  });
  socket.on('gameAction',m=>{
    const {roomCode,id}=socket.data;if(!roomCode||!id)return;
    const room=rooms.get(roomCode);if(!room||room.sockets.get(id)!==socket)return;
    const t=now(),recent=socket.data.lastActions.filter(x=>t-x<1000);if(recent.length>35)return;recent.push(t);socket.data.lastActions=recent;
    if(m&&typeof m==='object'&&JSON.stringify(m).length<1500)act(room,id,m);
  });
  socket.on('startGame',()=>{const room=rooms.get(socket.data.roomCode);if(room)startGame(room,socket.data.playerId);});
  socket.on('resetGame',()=>{const room=rooms.get(socket.data.roomCode);if(room&&room.G.hostId===socket.data.playerId&&room.G.phase==='end')resetLobby(room);});
  socket.on('disconnect',()=>{const room=rooms.get(socket.data.roomCode),id=socket.data.playerId;if(room&&id&&room.sockets.get(id)===socket)dropPlayer(room,id);});
});
function broadcast(room){for(const [id,s] of room.sockets){if(s.connected){const state=view(room,id);if(state)s.emit('gameState',state);}}}
setInterval(()=>{for(const [code,room] of rooms){if(!Object.keys(room.G.players).length&&room.lastEmpty&&now()-room.lastEmpty>30*60*1000){clearInterval(room.timer);rooms.delete(code);}}},60000).unref();
server.listen(PORT,'0.0.0.0',()=>console.log(`Kör Yörünge backend listening on ${PORT}`));
