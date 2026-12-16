'use strict';
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const Redis = require('ioredis');
const crypto = require('crypto');
const {getMap}=require('./map-layouts');
const {nextWaypoint}=require('./pathfinding');
const {attachV3}=require('./v3-systems');
const store = require('./storage');

const app = express();
const server = http.createServer(app);
const allowedOrigins=(process.env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
const io = new Server(server, { cors:{origin:allowedOrigins.length?allowedOrigins:false,credentials:true}, pingInterval: 25000, pingTimeout: 60000, connectTimeout: 45000, upgradeTimeout: 20000, maxHttpBufferSize: 1e5, perMessageDeflate: false });
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 30000;
const PORT = process.env.PORT || 3000;
const APP_VERSION='4.0.0';
let Sentry=null;
if(process.env.SENTRY_DSN){try{Sentry=require('@sentry/node');Sentry.init({dsn:process.env.SENTRY_DSN,environment:process.env.NODE_ENV||'production',tracesSampleRate:0.05});}catch(e){console.warn('Sentry başlatılamadı:',e.message);}}
app.disable('x-powered-by');app.set('trust proxy',process.env.TRUST_PROXY==='true'?1:false);app.use(express.json({limit:'64kb',strict:true}));
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(),microphone=(),geolocation=()');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:");if(process.env.NODE_ENV==='production'&&req.secure)res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');if(req.path.startsWith('/api/admin')||req.path==='/admin.html'||req.path==='/adminlgu'||req.path==='/adminlgu/')res.setHeader('Cache-Control','no-store');next();});
app.use(express.static('public', { extensions: ['html'], etag: true, maxAge: '1h', setHeaders:(res,p)=>{ if(p.endsWith('.html')||p.endsWith('.webmanifest')) res.setHeader('Cache-Control','no-cache'); } }));
app.get('/health', (_req, res) => {
  let players=0, activeRooms=0;
  for(const room of rooms.values()){const n=Object.keys(room.G.players).length;players+=n;if(n)activeRooms++;}
  res.json({ok:true,service:'kor-yorunge-backend',version:APP_VERSION,uptime:Math.floor(process.uptime()),rooms:activeRooms,players,memory:Math.round(process.memoryUsage().heapUsed/1048576),storage:store.mode,redis:redisReady()?'ready':(redis?'degraded':'not_configured')});
});

// ---- Kalıcı hesaplar, profil, kozmetik ve arkadaş sistemi ----
const AUTH_SECRET=process.env.AUTH_SECRET || (process.env.NODE_ENV==='production' ? '' : 'local-development-only-change-me');
if(!AUTH_SECRET || AUTH_SECRET.length<32) throw new Error('AUTH_SECRET zorunludur ve en az 32 karakter olmalıdır.');
const redis=process.env.REDIS_URL?new Redis(process.env.REDIS_URL,{lazyConnect:true,maxRetriesPerRequest:1,enableReadyCheck:true,retryStrategy:times=>times>10?null:Math.min(times*200,2000)}):null;
let redisRestoreReady=!redis;
const redisReady=()=>!!(redis&&redis.status==='ready');
const authLog=new Map();
const accountName=s=>String(s||'').trim().toLowerCase();
const validAccount=s=>/^[a-z0-9_]{3,18}$/.test(s);
function passHash(password,salt){return crypto.scryptSync(password,salt,64).toString('hex');}
function makeToken(username){const payload=Buffer.from(JSON.stringify({u:username,exp:Date.now()+30*86400000})).toString('base64url');const sig=crypto.createHmac('sha256',AUTH_SECRET).update(payload).digest('base64url');return payload+'.'+sig;}
function tokenUser(req){try{const t=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const [p,sig]=t.split('.');const expected=crypto.createHmac('sha256',AUTH_SECRET).update(p).digest();const actual=Buffer.from(sig,'base64url');if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return null;const d=JSON.parse(Buffer.from(p,'base64url'));return d.exp>Date.now()&&validAccount(d.u)?d.u:null;}catch(_){return null;}}
function authRequired(req,res,next){const u=tokenUser(req);if(!u)return res.status(401).json({ok:false,error:'Oturum geçersiz veya süresi dolmuş.'});req.account=u;next();}
function accountLimit(req,res){const ip=req.ip||'?',t=Date.now(),a=(authLog.get(ip)||[]).filter(x=>t-x<60000);if(a.length>=12){res.status(429).json({ok:false,error:'Çok fazla deneme. Bir dakika bekle.'});return true;}a.push(t);authLog.set(ip,a);return false;}
app.get('/api/rtc-config',(req,res)=>{const iceServers=[{urls:'stun:stun.l.google.com:19302'}];const urls=(process.env.TURN_URL||'').split(',').map(x=>x.trim()).filter(Boolean);if(urls.length&&process.env.TURN_SHARED_SECRET){const ttl=Math.max(300,Math.min(86400,Number(process.env.TURN_TTL)||3600));const username=String(Math.floor(Date.now()/1000)+ttl)+':'+(tokenUser(req)||'guest');const credential=crypto.createHmac('sha1',process.env.TURN_SHARED_SECRET).update(username).digest('base64');iceServers.push({urls,username,credential});}else if(urls.length&&process.env.TURN_USERNAME&&process.env.TURN_CREDENTIAL){iceServers.push({urls,username:process.env.TURN_USERNAME,credential:process.env.TURN_CREDENTIAL});}res.set('Cache-Control','no-store').json({iceServers,turnConfigured:iceServers.length>1,credentialMode:process.env.TURN_SHARED_SECRET?'time-limited':'static-or-stun'});});
app.get('/api/storage-status',(_req,res)=>res.json({ok:true,mode:store.mode,persistent:store.remote,notice:store.remote?'Supabase kalıcı depolama bağlı.':'Yerel JSON depolama aktif; Render ücretsiz instance yeniden oluşturulursa dosya kaybolabilir. Supabase bağlayın.'}));
app.post('/api/account/register',async(req,res)=>{try{if(accountLimit(req,res))return;const username=accountName(req.body?.username),password=String(req.body?.password||'');if(!validAccount(username))return res.status(400).json({ok:false,error:'Kullanıcı adı 3-18 karakter; harf, rakam ve _ kullan.'});if(password.length<8||password.length>128)return res.status(400).json({ok:false,error:'Şifre 8-128 karakter olmalı.'});if(await store.get('account:'+username))return res.status(409).json({ok:false,error:'Bu kullanıcı adı zaten kullanılıyor.'});const salt=crypto.randomBytes(16).toString('hex');const account={username,salt,passwordHash:passHash(password,salt),createdAt:Date.now(),profile:{displayName:username,look:{h:0,v:0,skin:0,accessory:0}},stats:{games:0,wins:0,kills:0,tasks:0,crew:0,impostor:0,xp:0,level:1},cosmetics:{owned:['skin-0','hat-0'],equipped:{skin:0,hat:0}},friends:[]};const created=await store.create('account:'+username,account);if(!created)return res.status(409).json({ok:false,error:'Bu kullanıcı adı zaten kullanılıyor.'});res.json({ok:true,token:makeToken(username),account:publicAccount(account)});}catch(e){console.error('register',e);res.status(503).json({ok:false,error:'Hesap depolama servisine ulaşılamadı.'});}});
app.post('/api/account/login',async(req,res)=>{try{if(accountLimit(req,res))return;const username=accountName(req.body?.username),password=String(req.body?.password||'');const a=validAccount(username)?await store.get('account:'+username):null;if(!a||!a.salt||!a.passwordHash||!safePasswordCheck(password,a))return res.status(401).json({ok:false,error:'Kullanıcı adı veya şifre hatalı.'});res.json({ok:true,token:makeToken(username),account:publicAccount(a)});}catch(e){console.error('login',e);res.status(503).json({ok:false,error:'Hesap servisi geçici olarak kullanılamıyor.'});}});
function safePasswordCheck(password,a){try{const x=Buffer.from(passHash(password,a.salt),'hex'),y=Buffer.from(a.passwordHash,'hex');return x.length===y.length&&crypto.timingSafeEqual(x,y);}catch(_){return false;}}
function publicAccount(a){return {username:a.username,profile:a.profile,stats:a.stats,cosmetics:a.cosmetics,friends:a.friends||[],adminRole:ADMIN_ROLES[a.adminRole]?a.adminRole:null};}
app.get('/api/account/me',authRequired,async(req,res)=>{const a=await store.get('account:'+req.account);if(!a)return res.status(404).json({ok:false});res.json({ok:true,account:publicAccount(a)});});
app.put('/api/account/profile',authRequired,async(req,res)=>{try{const a=await store.get('account:'+req.account);if(!a)return res.status(404).json({ok:false});const p=req.body?.profile||{},l=p.look&&typeof p.look==='object'?p.look:{};a.profile={...(a.profile||{}),displayName:String(p.displayName||a.username).replace(/[<>\x00-\x1f]/g,'').trim().slice(0,18)||a.username,look:{h:Number.isInteger(l.h)?Math.max(0,Math.min(5,l.h)):0,v:Number.isInteger(l.v)?Math.max(0,Math.min(4,l.v)):0,skin:Number.isInteger(l.skin)?Math.max(0,Math.min(14,l.skin)):0,accessory:Number.isInteger(l.accessory)?Math.max(0,Math.min(7,l.accessory)):0,trail:l.trail===true}};const owned=new Set(['skin-0','hat-0',...SHOP_ITEMS.map(x=>x.id)]),old=a.cosmetics&&typeof a.cosmetics==='object'?a.cosmetics:{owned:['skin-0','hat-0'],equipped:{}};a.cosmetics={owned:Array.isArray(old.owned)?[...new Set(old.owned.filter(x=>typeof x==='string'&&owned.has(x)))]:['skin-0','hat-0'],equipped:{}};const equipped=old.equipped&&typeof old.equipped==='object'?old.equipped:{};for(const type of ['skin','hat','trail']){const id=equipped[type];const item=SHOP_ITEMS.find(x=>x.id===id&&x.type===type);if(item&&a.cosmetics.owned.includes(id))a.cosmetics.equipped[type]=id;}await store.put('account:'+req.account,a);res.set('Cache-Control','no-store').json({ok:true,account:publicAccount(a)});}catch(e){res.status(503).json({ok:false,error:'Profil kaydedilemedi.'});}});
app.post('/api/account/stats',authRequired,(_req,res)=>res.status(410).json({ok:false,error:'İstemci kaynaklı istatistik güncellemesi devre dışı. Ödüller yalnızca doğrulanmış sunucu maç sonuçlarından verilir.'}));
const SHOP_ITEMS=[{id:'trail-aurora',name:'Aurora izi',price:250,type:'trail'},{id:'hat-orbit',name:'Yörünge tacı',price:400,type:'hat'},{id:'skin-nebula',name:'Bulutsu kıyafeti',price:600,type:'skin'}];
app.get('/api/account/leaderboard',async(req,res)=>{try{const rows=await store.list('account:');const board=rows.map(r=>r.payload).filter(a=>a&&a.username).map(a=>({username:a.username,xp:Number(a.stats?.xp)||0,wins:Number(a.stats?.wins)||0,games:Number(a.stats?.games)||0,level:Number(a.stats?.level)||1,ranked:{elo:Math.max(100,Math.min(4000,Number(a.ranked?.elo)||1000)),division:String(a.ranked?.division||'Bronz').slice(0,16),wins:Math.max(0,Number(a.ranked?.wins)||0),losses:Math.max(0,Number(a.ranked?.losses)||0)}})).sort((a,b)=>b.xp-a.xp||b.wins-a.wins).slice(0,50);res.json({ok:true,leaderboard:board});}catch(e){res.status(503).json({ok:false,error:'Liderlik tablosu alınamadı.'});}});
app.get('/api/account/matches',authRequired,async(req,res)=>{try{const rows=await store.list('match:');const matches=rows.map(r=>r.payload).filter(m=>m&&m.username===req.account).sort((a,b)=>(b.finishedAt||0)-(a.finishedAt||0)).slice(0,50);res.json({ok:true,matches});}catch(e){res.status(503).json({ok:false,error:'Maç geçmişi alınamadı.'});}});
app.get('/api/account/shop',authRequired,async(req,res)=>{const a=await store.get('account:'+req.account);res.json({ok:true,xp:a?.stats?.xp||0,items:SHOP_ITEMS,owned:a?.cosmetics?.owned||['skin-0','hat-0']});});

app.post('/api/account/shop/equip',authRequired,async(req,res)=>{try{const id=String(req.body?.id||''),a=await store.get('account:'+req.account);if(!a)return res.status(404).json({ok:false,error:'Hesap bulunamadı.'});const item=SHOP_ITEMS.find(x=>x.id===id);if(!item||(a.cosmetics?.owned||[]).indexOf(id)<0)return res.status(403).json({ok:false,error:'Bu kozmetik hesabında yok.'});a.cosmetics=a.cosmetics||{owned:[],equipped:{}};a.cosmetics.equipped=a.cosmetics.equipped||{};a.cosmetics.equipped[item.type]=id;a.profile=a.profile||{look:{}};a.profile.look=a.profile.look||{};if(item.type==='skin')a.profile.look.skin=13;if(item.type==='hat')a.profile.look.accessory=7;if(item.type==='trail')a.profile.look.trail=true;await store.put('account:'+req.account,a);res.json({ok:true,cosmetics:a.cosmetics});}catch(e){res.status(503).json({ok:false,error:'Ekipman değiştirilemedi.'});}});
app.get('/api/account/replays/:matchId',authRequired,async(req,res)=>{try{const id=String(req.params.matchId||'').slice(0,80),ledger=await store.get('match:'+id+':'+req.account);if(!ledger)return res.status(403).json({ok:false,error:'Bu maçın tekrarına erişim iznin yok.'});const replay=await store.get('replay:'+id);if(!replay)return res.status(404).json({ok:false,error:'Tekrar kaydı bulunamadı.'});res.set('Cache-Control','no-store').json({ok:true,replay});}catch(e){res.status(503).json({ok:false,error:'Tekrar yüklenemedi.'});}});
const adminToken=process.env.ADMIN_TOKEN||'';
if(process.env.NODE_ENV==='production'&&adminToken.length<32)throw new Error('Production ortamında ADMIN_TOKEN en az 32 karakter olmalıdır.');
const adminAttempts=new Map(),adminRequests=new Map();
function hitWindow(map,key,limit,windowMs){const t=Date.now(),a=(map.get(key)||[]).filter(x=>t-x<windowMs);if(a.length>=limit){map.set(key,a);return false;}a.push(t);map.set(key,a);return true;}
const ADMIN_ROLES={
 'project-management':{name:'Project Management',permissions:['*']},
 'curator':{name:'Curator of the Project',permissions:['*']},
 'deputy-curator':{name:'Deputy Curator of the Project',permissions:['view_dashboard','view_users','view_reports','view_audit','moderate_reports','sanction','lift_sanction','announce','manage_staff_below','kick','mute','warn']},
 'community-manager':{name:'Community Manager',permissions:['view_dashboard','view_users','view_reports','moderate_reports','mute','kick','warn','announce']},
 'chief-admin':{name:'Chief Administrator',permissions:['view_dashboard','view_users','view_reports','view_audit','moderate_reports','sanction','lift_sanction','kick','mute','warn','announce','manage_staff_below']},
 'deputy-chief-admin':{name:'Deputy Chief Administrator',permissions:['view_dashboard','view_users','view_reports','moderate_reports','sanction','lift_sanction','kick','mute','warn','announce']},
 'tester':{name:'Tester',permissions:['view_dashboard','view_users','view_reports','view_audit','test_tools']},
 'senior-admin':{name:'Senior Administrator',permissions:['view_dashboard','view_users','view_reports','moderate_reports','sanction','lift_sanction','kick','mute','warn']},
 'server-admin':{name:'Server Administrator',permissions:['view_dashboard','view_users','view_reports','moderate_reports','kick','mute','warn']},
 'junior-admin':{name:'Junior Administrator',permissions:['view_dashboard','view_reports','kick','mute','warn']},
 'admin-assistant':{name:'Admin Assistant',permissions:['view_dashboard','view_reports']}
};
const adminSessionToken=(username,role)=>{const p=Buffer.from(JSON.stringify({a:username,r:role,exp:Date.now()+8*60*60*1000})).toString('base64url');return p+'.'+crypto.createHmac('sha256',AUTH_SECRET).update(p).digest('base64url');};
async function resolveAdminToken(token){
 if(adminToken&&token){const a=Buffer.from(token),b=Buffer.from(adminToken);if(a.length===b.length&&crypto.timingSafeEqual(a,b))return {username:'root',role:'project-management',root:true};}
 try{const [p,sig]=String(token||'').split('.');if(!p||!sig)return null;const expected=crypto.createHmac('sha256',AUTH_SECRET).update(p).digest(),actual=Buffer.from(sig,'base64url');if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return null;const d=JSON.parse(Buffer.from(p,'base64url'));if(!d.a||d.exp<Date.now()||!ADMIN_ROLES[d.r])return null;if(d.a==='root'&&d.r==='project-management')return {username:'root',role:'project-management',root:true};const record=await store.get('admin-user:'+d.a);if(!record||record.disabled||record.role!==d.r)return null;return {username:d.a,role:d.r,root:false};}catch(_){return null;}
}
function adminHas(role,permission){const p=ADMIN_ROLES[role]?.permissions||[];return p.includes('*')||p.includes(permission);}
function adminPermissionFor(req){
 const p=req.path,m=req.method;
 if(p==='/api/admin/roles')return m==='GET'?'view_users':'manage_staff_below';
 if(p==='/api/admin/command')return 'view_dashboard';
 if(p==='/api/admin/sanctions')return m==='GET'?'view_dashboard':'sanction';
 if(p.startsWith('/api/admin/sanctions/'))return 'lift_sanction';
 if(p.startsWith('/api/admin/reports'))return m==='GET'?'view_reports':'moderate_reports';
 if(p.startsWith('/api/admin/appeals'))return m==='GET'?'view_reports':'moderate_reports';
 if(p.startsWith('/api/admin/audit'))return 'view_audit';
 if(p.startsWith('/api/admin/users'))return 'view_users';
 if(p.startsWith('/api/admin/v3/backup'))return 'manage_staff';
 if(p.startsWith('/api/admin/v3/security-events'))return 'view_audit';
 if(p.startsWith('/api/admin/v3'))return 'view_dashboard';
 return 'view_dashboard';
}
async function adminOnly(req,res,next){
 const ip=req.ip||req.socket.remoteAddress||'unknown';
 if(!hitWindow(adminRequests,ip,120,60000))return res.status(429).json({ok:false,error:'Yönetici API istek sınırı aşıldı.'});
 const failed=(adminAttempts.get(ip)||[]).filter(x=>Date.now()-x<60000);
 if(failed.length>=8)return res.status(429).json({ok:false,error:'Çok fazla hatalı yönetici girişi. Bir dakika bekleyin.'});
 let identity=await resolveAdminToken(req.headers['x-admin-token']);
 if(!identity){const accountUser=tokenUser(req);if(accountUser){const account=await store.get('account:'+accountUser),role=account?.adminRole;if(ADMIN_ROLES[role])identity={username:accountUser,role,root:role==='project-management'||role==='curator',account:true};}}
 if(!identity){hitWindow(adminAttempts,ip,8,60000);return res.status(401).json({ok:false,error:'Yönetici erişimi reddedildi.'});}
 if(!identity.root&&!adminHas(identity.role,adminPermissionFor(req)))return res.status(403).json({ok:false,error:'Bu komut için rütbenin yetkisi yok.'});
 req.adminUser=identity.username;req.adminRole=identity.role;req.adminRoot=identity.root;req.adminAccount=!!identity.account;
 if((req.method==='POST'||req.method==='PATCH'||req.method==='DELETE')&&req.get('origin')){try{if(new URL(req.get('origin')).host!==req.get('host'))return res.status(403).json({ok:false,error:'İstek kaynağı reddedildi.'});}catch(_){return res.status(403).json({ok:false,error:'İstek kaynağı geçersiz.'});}}
 next();
}
app.get(['/adminlgu','/adminlgu/'],(req,res)=>res.sendFile(require('path').join(__dirname,'public','admin.html')));
app.post('/api/admin/login',async(req,res)=>{
 try{
  if(accountLimit(req,res))return;
  const username=accountName(req.body?.username||'root'),password=String(req.body?.password||'');
  if(!password||password.length>256)return res.status(400).json({ok:false,error:'Kullanıcı adı ve şifre gerekli.'});
  if(username==='root'&&adminToken){const a=Buffer.from(password),b=Buffer.from(adminToken);if(a.length===b.length&&crypto.timingSafeEqual(a,b)){const token=adminSessionToken('root','project-management');return res.json({ok:true,token,username:'root',role:'project-management',roleName:ADMIN_ROLES['project-management'].name,permissions:['*']});}}
  const record=await store.get('admin-user:'+username);
  if(!record||record.disabled||!record.salt||!record.passwordHash||!safePasswordCheck(password,record))return res.status(401).json({ok:false,error:'Admin adı veya şifresi hatalı.'});
  const role=ADMIN_ROLES[record.role];if(!role)return res.status(403).json({ok:false,error:'Admin rütbesi geçersiz.'});
  const token=adminSessionToken(username,record.role);
  res.set('Cache-Control','no-store').json({ok:true,token,username,role:record.role,roleName:role.name,permissions:role.permissions});
 }catch(e){res.status(503).json({ok:false,error:'Admin giriş servisi kullanılamıyor.'});}
});
app.get('/api/admin/me',adminOnly,(req,res)=>res.set('Cache-Control','no-store').json({ok:true,username:req.adminUser,role:req.adminRole,roleName:ADMIN_ROLES[req.adminRole]?.name,permissions:ADMIN_ROLES[req.adminRole]?.permissions||[],accountBound:!!req.adminAccount}));
app.get('/api/admin/roles',adminOnly,async(req,res)=>{
 const accounts=await store.list('account:'),legacy=await store.list('admin-user:');
 const roles=accounts.map(x=>({username:x.payload?.username||x.id.slice('account:'.length),role:x.payload?.adminRole,roleName:ADMIN_ROLES[x.payload?.adminRole]?.name,disabled:false,accountBound:true})).filter(x=>ADMIN_ROLES[x.role]);
 for(const x of legacy){const username=x.payload?.username||x.id.slice('admin-user:'.length);if(!roles.some(r=>r.username===username)&&ADMIN_ROLES[x.payload?.role])roles.push({username,role:x.payload.role,roleName:ADMIN_ROLES[x.payload.role].name,disabled:!!x.payload.disabled,accountBound:false});}
 res.json({ok:true,roles,available:Object.entries(ADMIN_ROLES).map(([id,r])=>({id,name:r.name,permissions:r.permissions}))});
});
app.post('/api/admin/roles',adminOnly,async(req,res)=>{
 try{
  if(!req.adminRoot&&!adminHas(req.adminRole,'manage_staff_below'))return res.status(403).json({ok:false,error:'Rütbe atama yetkin yok.'});
  const username=accountName(req.body?.username),role=String(req.body?.role||'');
  if(!validAccount(username)||!ADMIN_ROLES[role])return res.status(400).json({ok:false,error:'Mevcut oyun hesabının kullanıcı adı ve geçerli rütbe gerekli.'});
  if(role==='project-management'&&!req.adminRoot)return res.status(403).json({ok:false,error:'Project Management rütbesini yalnızca kök yönetici atayabilir.'});
  if(!req.adminRoot&&['curator','deputy-curator','chief-admin'].includes(role))return res.status(403).json({ok:false,error:'Bu üst rütbeyi yalnızca kök yönetici atayabilir.'});
  const account=await store.get('account:'+username);if(!account)return res.status(404).json({ok:false,error:'Bu kullanıcı adına aid oyun hesabı tapılmadı.'});
  const previous=account.adminRole||null;account.adminRole=role;await store.put('account:'+username,account);
  const legacy=await store.get('admin-user:'+username);if(legacy)await store.del('admin-user:'+username);
  await adminAudit(req,'admin.role.assign',username,{role,previous,accountBound:true});
  res.status(201).json({ok:true,admin:{username,role,roleName:ADMIN_ROLES[role].name,accountBound:true}});
 }catch(e){res.status(503).json({ok:false,error:'Hesap rütbesi kaydedilemedi.'});}
});
app.delete('/api/admin/roles/:username',adminOnly,async(req,res)=>{
 const username=accountName(req.params.username);
 if(!req.adminRoot&&!adminHas(req.adminRole,'manage_staff_below'))return res.status(403).json({ok:false,error:'Rütbe kaldırma yetkin yok.'});
 const account=await store.get('account:'+username);
 if(account&&ADMIN_ROLES[account.adminRole]){if(['project-management','curator'].includes(account.adminRole))return res.status(403).json({ok:false,error:'Bu üst rütbe bu panelden kaldırılamaz.'});const role=account.adminRole;delete account.adminRole;await store.put('account:'+username,account);await adminAudit(req,'admin.role.remove',username,{role,accountBound:true});return res.json({ok:true});}
 const record=await store.get('admin-user:'+username);if(!record)return res.status(404).json({ok:false,error:'Admin bulunamadı.'});
 if(record.role==='project-management'||record.role==='curator')return res.status(403).json({ok:false,error:'Bu üst rütbe bu panelden kaldırılamaz.'});
 await store.del('admin-user:'+username);await adminAudit(req,'admin.role.remove',username,{role:record.role});res.json({ok:true});
});
app.post('/api/admin/command',adminOnly,async(req,res)=>{
 try{
  const raw=String(req.body?.command||'').trim().replace(/[\u0000-\u001f]/g,' ').slice(0,500);
  if(!raw.startsWith('/'))return res.status(400).json({ok:false,error:'Bütün admin komutları / ile başlamalıdır.'});
  const [cmd,...parts]=raw.split(/\s+/),name=cmd.toLowerCase(),username=accountName(parts[0]||''),minutes=Number(parts[1]),reason=parts.slice(2).join(' ').trim();
  const need={ '/help':'view_dashboard','/ban':'sanction','/mute':'mute','/kick':'kick','/warn':'warn','/unban':'lift_sanction','/unmute':'lift_sanction','/userinfo':'view_users','/warnings':'view_users','/online':'view_users','/roominfo':'view_dashboard','/role':'manage_staff_below','/announce':'announce' }[name];
  if(!need)return res.status(400).json({ok:false,error:'Bilinmeyen komut. /help yaz.'});
  if(!adminHas(req.adminRole,need))return res.status(403).json({ok:false,error:'Bu komut için rütbenin yetkisi yok.'});
  if(name==='/help')return res.json({ok:true,message:'/online · /roominfo [oda-kodu] · /userinfo oyuncu · /warnings oyuncu · /ban oyuncu dakika neden · /mute oyuncu dakika neden · /kick oyuncu neden · /warn oyuncu neden · /unban oyuncu · /unmute oyuncu · /role oyuncu rütbe şifre · /announce mesaj'});
  if(name==='/online'){const online=[];for(const [code,room] of rooms){for(const [id,p] of Object.entries(room.G.players||{})){const sock=room.sockets.get(id);if(sock?.connected&&!p.bot)online.push({name:p.name||'Oyuncu',room:code,phase:room.G.phase,account:p.account||null});}}const list=online.slice(0,40).map(p=>p.name+' · '+p.room+' · '+p.phase).join(' | ');return res.json({ok:true,message:'Çevrimiçi: '+online.length+(list?' — '+list:'')});}
  if(name==='/roominfo'){const code=String(parts[0]||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);if(code){const room=rooms.get(code);if(!room)return res.status(404).json({ok:false,error:'Oda bulunamadı.'});const players=Object.entries(room.G.players||{}).filter(([id,p])=>room.sockets.get(id)?.connected&&!p.bot).map(([,p])=>p.name||'Oyuncu');return res.json({ok:true,message:code+' · '+room.G.phase+' · '+players.length+'/'+(room.G.cfg.maxPlayers||10)+' oyuncu · '+(players.join(', ')||'Boş')});}const active=[...rooms.entries()].filter(([,room])=>Object.keys(room.G.players||{}).length).slice(0,20);return res.json({ok:true,message:'Aktif odalar: '+active.length+' — '+active.map(([c,r])=>c+' ('+Object.keys(r.G.players||{}).length+')').join(', ')});}
  if(name==='/warnings'){if(!validAccount(username))return res.status(400).json({ok:false,error:'Geçerli oyuncu kullanıcı adı gerekli.'});const rows=await store.list('warning:');const warnings=rows.map(x=>x.payload).filter(x=>x?.username===username).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,10);return res.json({ok:true,message:warnings.length?username+' · '+warnings.length+' uyarı: '+warnings.map(x=>new Date(x.createdAt).toLocaleDateString('tr-TR')+' '+x.reason).join(' | '):username+' için uyarı kaydı yok.'});}
  if(name==='/announce'){const message=parts.join(' ').slice(0,180);if(!message)return res.status(400).json({ok:false,error:'Duyuru metni gerekli.'});io.emit('adminNotice',{message,by:req.adminUser});await adminAudit(req,'admin.announce','all',{message});return res.json({ok:true,message:'Duyuru gönderildi.'});}
  if(!validAccount(username))return res.status(400).json({ok:false,error:'Geçerli oyuncu/admin kullanıcı adı gerekli.'});
  if(name==='/role'){
   if(!req.adminRoot&&!adminHas(req.adminRole,'manage_staff_below'))return res.status(403).json({ok:false,error:'Rütbe atama yetkin yok.'});
   const role=String(parts[1]||''),password=String(parts[2]||'');if(!ADMIN_ROLES[role]||password.length<10)return res.status(400).json({ok:false,error:'Kullanım: /role kullanıcı rütbe enAz10KarakterŞifre'});
   if(role==='project-management'&&!req.adminRoot)return res.status(403).json({ok:false,error:'Project Management rütbesini yalnızca kök yönetici atayabilir.'});
   if(!req.adminRoot&&['curator','deputy-curator','chief-admin'].includes(role))return res.status(403).json({ok:false,error:'Bu üst rütbeyi yalnızca kök yönetici atayabilir.'});
   const old=await store.get('admin-user:'+username);if(old)return res.status(409).json({ok:false,error:'Admin zaten kayıtlı.'});
   const salt=crypto.randomBytes(16).toString('hex');await store.create('admin-user:'+username,{username,role,salt,passwordHash:passHash(password,salt),createdAt:now(),createdBy:req.adminUser,disabled:false});await adminAudit(req,'admin.role.assign',username,{role});return res.json({ok:true,message:username+' → '+ADMIN_ROLES[role].name});
  }
  const account=await store.get('account:'+username);
  if(name==='/userinfo'){if(!account)return res.status(404).json({ok:false,error:'Oyuncu bulunamadı.'});return res.json({ok:true,message:username+' · Lv '+(account.stats?.level||1)+' · XP '+(account.stats?.xp||0)+' · Oyun '+(account.stats?.games||0)});}
  if(!account)return res.status(404).json({ok:false,error:'Oyuncu hesabı bulunamadı.'});
  if(['/ban','/mute'].includes(name)){
   if(!Number.isInteger(minutes)||minutes<0||minutes>43200||reason.length<3)return res.status(400).json({ok:false,error:'Kullanım: '+name+' kullanıcı dakika neden (0 = süresiz)'});
   const type=name==='/ban'?'ban':'mute',sanction={username,type,reason,createdAt:now(),expiresAt:minutes?now()+minutes*60000:0,moderator:req.adminUser,caseId:crypto.randomUUID()};
   await store.put('sanction:'+username,sanction);const sock=accountSockets.get(username);if(type==='mute'&&sock)sock.data.muted=true;if(type==='ban'&&sock){const room=rooms.get(sock.data.roomCode),pid=sock.data.playerId;if(room&&pid){dropPlayer(room,pid);broadcast(room);}sock.emit('removed');sock.disconnect(true);}
   await adminAudit(req,'command.'+type,username,{minutes,caseId:sanction.caseId});return res.json({ok:true,message:type+' uygulandı: '+username});
  }
  if(name==='/warn'){if(reason.length<3)return res.status(400).json({ok:false,error:'Kullanım: /warn kullanıcı neden'});const id='warning:'+Date.now()+':'+crypto.randomBytes(5).toString('hex');await store.create(id,{username,reason,moderator:req.adminUser,createdAt:now()});await adminAudit(req,'command.warn',username,{id});return res.json({ok:true,message:'Uyarı kaydedildi: '+username});}
  if(name==='/kick'){if(!adminHas(req.adminRole,'kick'))return res.status(403).json({ok:false,error:'Kick yetkin yok.'});const sock=accountSockets.get(username);if(!sock)return res.status(404).json({ok:false,error:'Oyuncu çevrimiçi değil veya hesabı bağlı değil.'});const room=rooms.get(sock.data.roomCode),pid=sock.data.playerId;if(room&&pid){dropPlayer(room,pid);broadcast(room);}sock.emit('removed');sock.disconnect(true);await adminAudit(req,'command.kick',username,{reason:reason.slice(0,160)});return res.json({ok:true,message:'Oyuncu atıldı: '+username});}
  if(name==='/unban'||name==='/unmute'){const current=await store.get('sanction:'+username),expected=name==='/unban'?'ban':'mute';if(current&&current.type!==expected)return res.status(409).json({ok:false,error:'Oyuncunun aktif cezası farklı türde.'});await store.del('sanction:'+username);const sock=accountSockets.get(username);if(name==='/unmute'&&sock)sock.data.muted=false;await adminAudit(req,'command.'+name.slice(1),username,{});return res.json({ok:true,message:'Ceza kaldırıldı: '+username});}
 }catch(e){res.status(503).json({ok:false,error:'Komut yürütülemedi.'});}
});


async function adminAudit(req,action,target,details={}){const id='admin-audit:'+Date.now()+':'+crypto.randomBytes(6).toString('hex');const entry={action:String(action).slice(0,60),target:String(target||'').slice(0,80),actor:String(req.adminUser||process.env.ADMIN_OPERATOR||'admin').slice(0,32),at:Date.now(),ipHash:crypto.createHash('sha256').update(String(req.ip||'')).digest('hex').slice(0,16),details};await store.create(id,entry);}
app.get('/api/admin/overview',adminOnly,async(_req,res)=>{try{const [reports,appeals,sanctions,accounts,audit]=await Promise.all([store.list('report:'),store.list('appeal:'),store.list('sanction:'),store.list('account:'),store.list('admin-audit:')]);const active=sanctions.filter(x=>x.payload&&(!x.payload.expiresAt||x.payload.expiresAt>Date.now()));res.json({ok:true,overview:{openReports:reports.filter(x=>x.payload?.status==='open').length,openAppeals:appeals.filter(x=>['open','reviewing'].includes(x.payload?.status)).length,activeSanctions:active.length,accounts:accounts.length,auditEvents:audit.length}});}catch(e){res.status(503).json({ok:false,error:'Özet alınamadı.'});}});
app.get('/api/admin/users',adminOnly,async(req,res)=>{try{const q=accountName(req.query.q||'');if(q.length<2)return res.status(400).json({ok:false,error:'En az 2 karakterlik arama gerekli.'});const rows=await store.list('account:');const users=rows.map(x=>x.payload).filter(a=>a?.username&&a.username.includes(q)).slice(0,30).map(a=>({username:a.username,createdAt:a.createdAt,stats:{games:Number(a.stats?.games)||0,wins:Number(a.stats?.wins)||0,xp:Number(a.stats?.xp)||0},sanction:null}));for(const u of users)u.sanction=await store.get('sanction:'+u.username);res.set('Cache-Control','no-store').json({ok:true,users});}catch(e){res.status(503).json({ok:false,error:'Oyuncular aranamadı.'});}});
app.get('/api/admin/audit',adminOnly,async(_req,res)=>{try{const rows=await store.list('admin-audit:');res.set('Cache-Control','no-store').json({ok:true,events:rows.map(x=>({id:x.id,...x.payload})).sort((a,b)=>b.at-a.at).slice(0,300)});}catch(e){res.status(503).json({ok:false,error:'Denetim kayıtları alınamadı.'});}});
app.get('/api/admin/reports',adminOnly,async(_req,res)=>{try{const rows=await store.list('report:');res.json({ok:true,reports:rows.map(r=>({id:r.id,...r.payload})).sort((a,b)=>b.createdAt-a.createdAt).slice(0,200)});}catch(e){res.status(503).json({ok:false,error:'Raporlar alınamadı.'});}});
app.patch('/api/admin/reports/:id',adminOnly,async(req,res)=>{try{const id=String(req.params.id||'');if(!id.startsWith('report:'))return res.status(400).json({ok:false,error:'Geçersiz rapor.'});const r=await store.get(id);if(!r)return res.status(404).json({ok:false,error:'Rapor bulunamadı.'});r.status=['open','reviewing','resolved','dismissed'].includes(req.body?.status)?req.body.status:'reviewing';r.moderatedAt=now();r.moderator=String(process.env.ADMIN_OPERATOR||'admin');r.moderatorNote=String(req.body?.note||'').replace(/[<>\x00-\x1f]/g,' ').slice(0,500);r.priority=['low','normal','high','urgent'].includes(req.body?.priority)?req.body.priority:(r.priority||'normal');await store.put(id,r);await adminAudit(req,'report.update',id,{status:r.status,priority:r.priority});res.json({ok:true,report:{id,...r}});}catch(e){res.status(503).json({ok:false,error:'Rapor güncellenemedi.'});}});
// Player appeals and auditable sanctions. Durations are capped at 30 days.
app.post('/api/account/appeals',authRequired,async(req,res)=>{try{if(apiLimited(req,3))return res.status(429).json({ok:false,error:'Çok fazla itiraz. Daha sonra tekrar dene.'});const detail=String(req.body?.detail||'').replace(/[<>\x00-\x1f]/g,' ').trim().slice(0,1000);if(detail.length<10)return res.status(400).json({ok:false,error:'İtiraz açıklaması en az 10 karakter olmalı.'});const sanction=await store.get('sanction:'+req.account);const id='appeal:'+Date.now()+':'+crypto.randomBytes(5).toString('hex');const appeal={username:req.account,detail,createdAt:now(),status:'open',sanction:sanction||null};await store.create(id,appeal);res.json({ok:true,id,appeal});}catch(e){res.status(503).json({ok:false,error:'İtiraz kaydedilemedi.'});}});
app.get('/api/account/appeals',authRequired,async(req,res)=>{try{const rows=await store.list('appeal:');res.json({ok:true,appeals:rows.filter(r=>r.payload?.username===req.account).map(r=>({id:r.id,...r.payload})).sort((a,b)=>b.createdAt-a.createdAt)});}catch(e){res.status(503).json({ok:false,error:'İtirazlar alınamadı.'});}});
app.get('/api/admin/appeals',adminOnly,async(_req,res)=>{try{const rows=await store.list('appeal:');res.json({ok:true,appeals:rows.map(r=>({id:r.id,...r.payload})).sort((a,b)=>b.createdAt-a.createdAt).slice(0,200)});}catch(e){res.status(503).json({ok:false,error:'İtirazlar alınamadı.'});}});
app.patch('/api/admin/appeals/:id',adminOnly,async(req,res)=>{try{const id=String(req.params.id||'');if(!id.startsWith('appeal:'))return res.status(400).json({ok:false,error:'Geçersiz itiraz.'});const a=await store.get(id);if(!a)return res.status(404).json({ok:false,error:'İtiraz bulunamadı.'});a.status=['reviewing','accepted','rejected'].includes(req.body?.status)?req.body.status:'reviewing';a.moderatorNote=String(req.body?.note||'').replace(/[<>\x00-\x1f]/g,' ').slice(0,500);a.reviewedAt=now();a.moderator=String(process.env.ADMIN_OPERATOR||'admin');if(a.status==='accepted'){await store.del('sanction:'+a.username);a.sanctionLifted=true;}await store.put(id,a);await adminAudit(req,'appeal.review',id,{status:a.status,username:a.username});res.json({ok:true,appeal:{id,...a}});}catch(e){res.status(503).json({ok:false,error:'İtiraz güncellenemedi.'});}});
app.post('/api/admin/sanctions',adminOnly,async(req,res)=>{try{const username=accountName(req.body?.username),type=String(req.body?.type||'');if(!validAccount(username)||!['warning','mute','ban'].includes(type))return res.status(400).json({ok:false,error:'Geçersiz kullanıcı veya ceza türü.'});const account=await store.get('account:'+username);if(!account)return res.status(404).json({ok:false,error:'Oyuncu hesabı bulunamadı.'});const rawMinutes=req.body?.minutes;if(rawMinutes===undefined||!Number.isInteger(Number(rawMinutes))||Number(rawMinutes)<0||Number(rawMinutes)>43200)return res.status(400).json({ok:false,error:'Ceza süresi 0-43200 dakika arasında tam sayı olmalı.'});const minutes=Number(rawMinutes),reason=String(req.body?.reason||'').replace(/[<>\x00-\x1f]/g,' ').trim().slice(0,500);if(reason.length<3)return res.status(400).json({ok:false,error:'Ceza nedeni en az 3 karakter olmalı.'});const sanction={username,type,reason,createdAt:now(),expiresAt:minutes?now()+minutes*60000:0,moderator:String(process.env.ADMIN_OPERATOR||'admin'),caseId:crypto.randomUUID()};await store.put('sanction:'+username,sanction);await adminAudit(req,'sanction.apply',username,{type,minutes,caseId:sanction.caseId});res.json({ok:true,sanction});}catch(e){res.status(503).json({ok:false,error:'Ceza uygulanamadı.'});}});
app.get('/api/admin/sanctions',adminOnly,async(_req,res)=>{try{const rows=await store.list('sanction:');res.json({ok:true,sanctions:rows.map(r=>r.payload).filter(Boolean)});}catch(e){res.status(503).json({ok:false,error:'Cezalar alınamadı.'});}});
app.delete('/api/admin/sanctions/:username',adminOnly,async(req,res)=>{try{const username=accountName(req.params.username);const existing=await store.get('sanction:'+username);await store.del('sanction:'+username);await adminAudit(req,'sanction.remove',username,{hadSanction:!!existing});res.json({ok:true});}catch(e){res.status(503).json({ok:false,error:'Ceza kaldırılamadı.'});}});
const v3=attachV3(app,{store,authRequired,adminOnly,adminAudit,apiLimited,getRooms:()=>rooms});

app.post('/api/account/shop/buy',authRequired,async(req,res)=>{try{const id=String(req.body?.id||''),item=SHOP_ITEMS.find(x=>x.id===id),a=await store.get('account:'+req.account);if(!item||!a)return res.status(400).json({ok:false,error:'Ürün bulunamadı.'});a.cosmetics=a.cosmetics||{owned:['skin-0','hat-0'],equipped:{}};a.cosmetics.owned=a.cosmetics.owned||[];if(a.cosmetics.owned.includes(id))return res.status(409).json({ok:false,error:'Bu ürün zaten sende.'});const xp=Number(a.stats?.xp)||0;if(xp<item.price)return res.status(400).json({ok:false,error:'Yeterli XP yok.'});a.stats.xp=xp-item.price; a.cosmetics.owned.push(id);await store.put('account:'+req.account,a);res.json({ok:true,xp:a.stats.xp,owned:a.cosmetics.owned});}catch(e){res.status(503).json({ok:false,error:'Satın alma tamamlanamadı.'});}});
app.post('/api/reports',async(req,res)=>{try{if(apiLimited(req,8))return res.status(429).json({ok:false,error:'Çok fazla rapor. Daha sonra dene.'});const category=['cheating','harassment','inappropriate','bug','other'].includes(req.body?.category)?req.body.category:'other';const target=String(req.body?.target||'').replace(/[<>\x00-\x1f]/g,'').slice(0,32);const detail=String(req.body?.detail||'').replace(/[<>\x00-\x1f]/g,'').slice(0,500);if(!detail)return res.status(400).json({ok:false,error:'Açıklama gerekli.'});const id='report:'+Date.now()+':'+crypto.randomBytes(5).toString('hex');await store.create(id,{category,target,detail,createdAt:Date.now(),status:'open',reporter:tokenUser(req)||'guest'});res.json({ok:true,id});}catch(e){res.status(503).json({ok:false,error:'Rapor kaydedilemedi.'});}});
app.get('/api/account/profile/:username',authRequired,async(req,res)=>{
 try{
  const username=accountName(req.params.username);
  if(!validAccount(username))return res.status(400).json({ok:false,error:'İstifadəçi adı yanlışdır.'});
  if(username!==req.account&&!await store.get('friend:'+req.account+':'+username))return res.status(403).json({ok:false,error:'Profilə baxmaq üçün əvvəlcə dost olmalısınız.'});
  const a=await store.get('account:'+username);
  if(!a)return res.status(404).json({ok:false,error:'Oyunçu tapılmadı.'});
  const p=a.profile||{},st=a.stats||{},sock=accountSockets.get(username);
  res.set('Cache-Control','no-store').json({ok:true,profile:{username,displayName:String(p.displayName||username).slice(0,18),look:{h:Number(p.look?.h)||0,v:Number(p.look?.v)||0,skin:Number(p.look?.skin)||0,accessory:Number(p.look?.accessory)||0},online:!!sock?.connected,stats:{level:Math.max(1,Number(st.level)||1),games:Math.max(0,Number(st.games)||0),wins:Math.max(0,Number(st.wins)||0),xp:Math.max(0,Number(st.xp)||0)}}});
 }catch(_){res.status(503).json({ok:false,error:'Profil yüklənə bilmədi.'});}
});
app.get('/api/account/friends',authRequired,async(req,res)=>{try{const rows=await store.list('friend:'+req.account+':');const friends=[];for(const r of rows){const u=r.payload?.username;if(u&&await store.get('account:'+u))friends.push({username:u,since:r.payload.since,online:!!accountSockets.get(u)?.connected});}res.json({ok:true,friends});}catch(e){res.status(503).json({ok:false,error:'Arkadaş listesi alınamadı.'});}});
app.post('/api/account/friends',authRequired,async(req,res)=>{if(apiLimited(req,20))return res.status(429).json({ok:false,error:'Çok fazla istek. Biraz bekle.'});try{const friend=accountName(req.body?.username);if(!validAccount(friend)||friend===req.account)return res.status(400).json({ok:false,error:'Geçerli bir farklı kullanıcı adı gir.'});const target=await store.get('account:'+friend);if(!target)return res.status(404).json({ok:false,error:'Bu hesap bulunamadı.'});if(await store.get('friend:'+req.account+':'+friend))return res.status(409).json({ok:false,error:'Zaten arkadaşsınız.'});const id='friend-request:to:'+friend+':'+req.account;if(await store.get(id))return res.status(409).json({ok:false,error:'İstek zaten gönderilmiş.'});await store.put(id,{from:req.account,to:friend,createdAt:Date.now()});res.json({ok:true,username:friend,requestSent:true});}catch(e){res.status(503).json({ok:false,error:'Arkadaş eklenemedi.'});}});
app.delete('/api/account/friends/:username',authRequired,async(req,res)=>{const friend=accountName(req.params.username);await store.del('friend:'+req.account+':'+friend);await store.del('friend:'+friend+':'+req.account);res.json({ok:true});});



// Account-to-socket binding. A socket can only represent the account whose
// signed bearer token was supplied in the Socket.IO handshake.
const accountSockets = new Map();
function socketTokenUser(token) {
  try {
    const [p, sig] = String(token || '').split('.');
    if (!p || !sig) return null;
    const expected = crypto.createHmac('sha256', AUTH_SECRET).update(p).digest();
    const actual = Buffer.from(sig, 'base64url');
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    const d = JSON.parse(Buffer.from(p, 'base64url'));
    return d.exp > Date.now() && validAccount(d.u) ? d.u : null;
  } catch (_) { return null; }
}
app.get('/api/account/friends/requests', authRequired, async (req,res) => {
  try {
    const rows = await store.list('friend-request:to:'+req.account+':');
    res.json({ok:true,requests:rows.map(r=>r.payload).filter(Boolean)});
  } catch (_) { res.status(503).json({ok:false,error:'Arkadaşlık istekleri alınamadı.'}); }
});
app.post('/api/account/friends/requests', authRequired, async (req,res) => {
  if(apiLimited(req,20))return res.status(429).json({ok:false,error:'Çok fazla istek. Biraz bekle.'});
  try {
    const to=accountName(req.body?.username);
    if(!validAccount(to)||to===req.account) return res.status(400).json({ok:false,error:'Geçerli bir kullanıcı adı gir.'});
    if(!await store.get('account:'+to)) return res.status(404).json({ok:false,error:'Bu hesap bulunamadı.'});
    if(await store.get('friend:'+req.account+':'+to)) return res.status(409).json({ok:false,error:'Zaten arkadaşsınız.'});
    const id='friend-request:to:'+to+':'+req.account;
    if(await store.get(id)) return res.status(409).json({ok:false,error:'İstek zaten gönderilmiş.'});
    await store.put(id,{from:req.account,to,createdAt:Date.now()});
    res.json({ok:true});
  } catch (_) { res.status(503).json({ok:false,error:'İstek gönderilemedi.'}); }
});
app.post('/api/account/friends/requests/:username', authRequired, async (req,res) => {
  if(apiLimited(req,30))return res.status(429).json({ok:false,error:'Çok fazla istek. Biraz bekle.'});
  try {
    const from=accountName(req.params.username), id='friend-request:to:'+req.account+':'+from;
    const request=await store.get(id);
    if(!request) return res.status(404).json({ok:false,error:'Bekleyen istek bulunamadı.'});
    const accept=req.body?.accept===true;
    await store.del(id);
    if(accept) {
      const since=Date.now();
      await store.put('friend:'+req.account+':'+from,{username:from,since});
      await store.put('friend:'+from+':'+req.account,{username:req.account,since});
    }
    res.json({ok:true,accepted:accept});
  } catch (_) { res.status(503).json({ok:false,error:'İstek işlenemedi.'}); }
});
// Private messages are available only between mutually accepted friends.
app.get('/api/account/messages/:username', authRequired, async (req,res) => {
  if(apiLimited(req,60)) return res.status(429).json({ok:false,error:'Mesajlar üçün sorğu limiti aşıldı.'});
  try {
    const peer=accountName(req.params.username);
    if(!validAccount(peer)||peer===req.account) return res.status(400).json({ok:false,error:'İstifadəçi adı yanlışdır.'});
    if(!await store.get('friend:'+req.account+':'+peer)) return res.status(403).json({ok:false,error:'Mesajlaşmaq üçün əvvəlcə dost olmalısınız.'});
    const key=[req.account,peer].sort().join(':');
    const rows=await store.list('dm:'+key+':');
    const messages=rows.map(r=>r.payload).filter(m=>m&&typeof m.text==='string').sort((a,b)=>a.createdAt-b.createdAt).slice(-100);
    res.set('Cache-Control','no-store').json({ok:true,peer,messages});
  } catch (_) { res.status(503).json({ok:false,error:'Mesajlar yüklənə bilmədi.'}); }
});
app.post('/api/account/messages/:username', authRequired, async (req,res) => {
  if(apiLimited(req,30)) return res.status(429).json({ok:false,error:'Çox sürətli mesaj göndərirsən. Bir az gözlə.'});
  try {
    const peer=accountName(req.params.username);
    const text=String(req.body?.text||'').replace(/[<>\x00-\x1f]/g,' ').trim().slice(0,500);
    if(!validAccount(peer)||peer===req.account) return res.status(400).json({ok:false,error:'İstifadəçi adı yanlışdır.'});
    if(!text) return res.status(400).json({ok:false,error:'Boş mesaj göndərmək olmaz.'});
    if(!await store.get('friend:'+req.account+':'+peer)) return res.status(403).json({ok:false,error:'Mesajlaşmaq üçün əvvəlcə dost olmalısınız.'});
    if(!await store.get('account:'+peer)) return res.status(404).json({ok:false,error:'Hesab tapılmadı.'});
    const key=[req.account,peer].sort().join(':');
    const message={id:crypto.randomUUID(),from:req.account,to:peer,text,createdAt:Date.now()};
    await store.create('dm:'+key+':'+String(message.createdAt).padStart(13,'0')+':'+message.id,message);
    res.set('Cache-Control','no-store').json({ok:true,message});
  } catch (_) { res.status(503).json({ok:false,error:'Mesaj göndərilə bilmədi.'}); }
});
app.get('/api/account/invites', authRequired, async (req,res) => {
  try { const rows=await store.list('invite:'+req.account+':');const invites=rows.filter(r=>r.payload?.expiresAt>Date.now()).map(r=>({id:r.id,...r.payload}));res.json({ok:true,invites}); }
  catch (_) { res.status(503).json({ok:false,error:'Davetler alınamadı.'}); }
});
app.post('/api/account/invites/:id/accept', authRequired, async (req,res) => {
  if(apiLimited(req,30))return res.status(429).json({ok:false,error:'Çok fazla istek. Biraz bekle.'});
  try { const id=String(req.params.id||'');if(!id.startsWith('invite:'+req.account+':'))return res.status(403).json({ok:false,error:'Davet sana ait değil.'});const invite=await store.get(id);if(!invite||invite.expiresAt<Date.now())return res.status(404).json({ok:false,error:'Davet bulunamadı veya süresi doldu.'});const room=rooms.get(invite.code);if(!room||room.G.phase!=='lobby')return res.status(409).json({ok:false,error:'Oda artık katılım kabul etmiyor.'});await store.del(id);res.json({ok:true,code:invite.code,token:invite.token}); }
  catch (_) { res.status(503).json({ok:false,error:'Davet işlenemedi.'}); }
});
app.post('/api/account/invites', authRequired, async (req,res) => {
  if(apiLimited(req,20))return res.status(429).json({ok:false,error:'Çok fazla davet. Biraz bekle.'});
  try {
    const to=accountName(req.body?.username), code=normCode(req.body?.code);
    if(!validAccount(to)||!code||code.length!==6) return res.status(400).json({ok:false,error:'Arkadaş ve geçerli oda kodu gerekli.'});
    if(!await store.get('friend:'+req.account+':'+to)) return res.status(403).json({ok:false,error:'Yalnızca arkadaşlarını davet edebilirsin.'});
    const room=rooms.get(code);
    if(!room||room.G.phase!=='lobby') return res.status(409).json({ok:false,error:'Oda artık davet kabul etmiyor.'});
    const token=crypto.randomBytes(24).toString('base64url'),id='invite:'+to+':'+crypto.randomUUID();
    const invite={from:req.account,code,token,createdAt:Date.now(),expiresAt:Date.now()+10*60*1000};
    room.inviteTokens.set(token,{username:to,expiresAt:invite.expiresAt});
    await store.put(id,invite);
    const target=accountSockets.get(to);
    if(target?.connected) target.emit('friend:invite',{...invite,id});
    res.json({ok:true,delivered:!!target?.connected});
  } catch (_) { res.status(503).json({ok:false,error:'Davet gönderilemedi.'}); }
});

// ---- Davet doğrulama ve açık oda listesi ----
const apiLog = new Map();
function apiLimited(req, limit=40){ const ip=req.ip||'?', t=Date.now(), l=(apiLog.get(ip)||[]).filter(x=>t-x<60000); if(l.length>=limit)return true; l.push(t); apiLog.set(ip,l); return false; }
const normCode = s => String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
app.post('/api/room-info', (req, res) => {
  res.set('Cache-Control','no-store');
  if(apiLimited(req)) return res.status(429).json({ok:false,reason:'rate'});
  const code=normCode(req.body&&req.body.code), key=String((req.body&&req.body.key)||'').slice(0,80);
  const room=code.length>=4?rooms.get(code):null;
  if(!room) return res.json({ok:false,reason:'not_found'});
  const G=room.G, count=Object.keys(G.players).length, max=G.cfg.maxPlayers||10;
  const id=key?room.owners.get(key):null, rejoin=!!(id&&G.players[id]), banned=!!(key&&room.banned.has(key));
  let reason=null;
  if(banned)reason='banned'; else if(!rejoin&&G.phase!=='lobby')reason='started'; else if(!rejoin&&count>=max)reason='full';
  res.json({ok:true,code,reason,joinable:!reason,rejoin,passwordRequired:!!room.passwordHash,phase:G.phase,players:count,max,hostName:(G.players[G.hostId]&&G.players[G.hostId].name)||null});
});
app.get('/api/rooms', (req, res) => {
  res.set('Cache-Control','no-store');
  if(apiLimited(req,30)) return res.status(429).json({rooms:[]});
  const out=[];
  for(const [code,room] of rooms){
    const G=room.G, n=Object.keys(G.players).length, max=G.cfg.maxPlayers||10;
    if(G.phase==='lobby'&&G.cfg.privacy==='public'&&n>0&&n<max) out.push({code,hostName:(G.players[G.hostId]&&G.players[G.hostId].name)||'—',players:n,max,locked:!!room.passwordHash});
  }
  out.sort((a,b)=>b.players-a.players);
  res.json({rooms:out.slice(0,20)});
});

const COL = ['#ef476f','#118ab2','#06d6a0','#ffd166','#9b5de5','#f77f00','#4cc9f0','#ff99c8','#a7c957','#e9ecef'];
const mapFor=id=>getMap(id);
const ROOMS=getMap('orbital').rooms, HALLS=getMap('orbital').halls;
const LINK=[1,0,3,4,2];
const panelFor=id=>{const p=mapFor(id).panel;return {x:p[0],y:p[1]};};
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const P = (x,y) => ({x,y});
const inA = (x,y,mapId='orbital') => {const m=mapFor(mapId);return m.rooms.some(r=>x>=r[1]&&y>=r[2]&&x<=r[1]+r[3]&&y<=r[2]+r[4])||m.halls.some(r=>x>=r[0]&&y>=r[1]&&x<=r[0]+r[2]&&y<=r[1]+r[3]);};
const walk = (x,y,mapId='orbital') => [-11,11].every(a=>[-11,11].every(b=>inA(x+a,y+b,mapId)));
const walkPath = (a,b,mapId='orbital') => {const d=dist(a,b),steps=Math.max(1,Math.ceil(d/10));for(let i=1;i<=steps;i++){const t=i/steps;if(!walk(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,mapId))return false;}return true;};
const DOOR_LINES=[{x:620,y1:195,y2:285},{x:1240,y1:195,y2:285},{x:1600,y1:350,y2:560},{x:440,y1:350,y2:640},{x:955,y1:390,y2:890}];
function doorBlocked(a,b){return DOOR_LINES.some(d=>((a.x<d.x&&b.x>=d.x)||(a.x>=d.x&&b.x<d.x))&&Math.max(Math.min(a.y,b.y),d.y1)<Math.min(Math.max(a.y,b.y),d.y2));}
const rooms = new Map();
const voiceDistance = 560;
// Cache pairwise acoustics once per room snapshot; the same pair is used in both directions.
function acousticGain(room, idA, a, idB, b) {
  const forward=idA<idB, first=forward?a:b, second=forward?b:a;
  const key = forward ? idA+'|'+idB : idB+'|'+idA;
  const cached = room.acousticCache?.get(key);
  if(cached && cached.ax===first.x && cached.ay===first.y && cached.bx===second.x && cached.by===second.y) return cached.gain;
  const d=dist(first,second); if(d>=voiceDistance)return 0;
  const distanceGain=Math.max(0,Math.min(1,(voiceDistance-d)/440));
  // Ray sample the walkable map union. Each contiguous non-walkable span is a wall crossing.
  const steps=Math.max(2,Math.ceil(d/22)); let blocked=false, wallCrossings=0, blockedRun=0, maxBlockedRun=0;
  for(let i=1;i<steps;i++){const t=i/steps,open=inA(first.x+(second.x-first.x)*t,first.y+(second.y-first.y)*t,room.G.cfg.mapId);
    if(!open){blockedRun++;maxBlockedRun=Math.max(maxBlockedRun,blockedRun);if(!blocked){wallCrossings++;blocked=true;}}
    else {blocked=false;blockedRun=0;}
  }
  let wallGain=1;
  if(wallCrossings===1)wallGain=maxBlockedRun>=3?0.34:0.58;
  else if(wallCrossings>=2)wallGain=0.16;
  if(maxBlockedRun>=Math.ceil(180/22))wallGain*=0.55;
  const gain=Math.round(distanceGain*distanceGain*wallGain*100)/100;
  if(!room.acousticCache)room.acousticCache=new Map();
  room.acousticCache.set(key,{ax:first.x,ay:first.y,bx:second.x,by:second.y,gain}); return gain;
}
const codeChars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makeCode = () => { let c; do { c = Array.from({length:6},()=>codeChars[crypto.randomInt(codeChars.length)]).join(''); } while(rooms.has(c)); return c; };
const now = () => Date.now();
const GRACE = 40000;
const shuffle = a => { a=[...a]; for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; };
function hashRoomPassword(password){const salt=crypto.randomBytes(16);const derived=crypto.scryptSync(String(password),salt,32);return salt.toString('hex')+':'+derived.toString('hex');}
function verifyRoomPassword(password,stored){try{const [saltHex,hashHex]=String(stored).split(':');const actual=crypto.scryptSync(String(password),Buffer.from(saltHex,'hex'),32);const expected=Buffer.from(hashHex,'hex');return expected.length===actual.length&&crypto.timingSafeEqual(actual,expected);}catch(_){return false;}}
const cleanName = s => String(s||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,12);
const createLog = new Map();
const setLook = (p,l) => { l=l&&typeof l==='object'?l:{}; p.h=Number.isInteger(l.h)&&l.h>=0&&l.h<6?l.h:0; p.v=Number.isInteger(l.v)&&l.v>=0&&l.v<5?l.v:0; p.skin=Number.isInteger(l.skin)&&l.skin>=0&&l.skin<15?l.skin:0; p.accessory=Number.isInteger(l.accessory)&&l.accessory>=0&&l.accessory<8?l.accessory:0;p.trail=l.trail===true; };

function makeRoom(code) {
  const G = { code, replay:[], mapId:'orbital', phase:'lobby', players:{}, hostId:null, bodies:[], lights:false, oxygenEnd:0, camerasUntil:0, votes:{}, chat:[], lobbyChat:[], seq:0, pid:0, cfg:{imp:0,cd:25,meet:60,spd:1,maxPlayers:10,taskCount:4,privacy:'public',mapId:'orbital',bots:0,mode:'classic',difficulty:'normal',ranked:false}, passwordHash:null, comms:false, doorsUntil:0, gravityUntil:0, hullEnd:0, tally:[], end:0, createdAt:now(), lastEmpty:now(), sab:0, win:null };
  const room = { G, owners:new Map(), sockets:new Map(), banned:new Set(), inviteTokens:new Map(), lastStateAt:0, lastPersistAt:0, acousticCache:new Map() };
  rooms.set(code, room);
  return room;
}
async function persistRoom(code,room) {
  if(!redisReady())return;
  const snapshot={G:room.G,owners:[...room.owners.entries()],banned:[...room.banned],inviteTokens:[...room.inviteTokens.entries()],savedAt:now()};
  await redis.set('ky:room:'+code,JSON.stringify(snapshot),'EX',24*60*60);
}
async function restoreRedisRooms() {
  if(!redisReady())return;
  let cursor='0';
  do {
    const result=await redis.scan(cursor,'MATCH','ky:room:*','COUNT',100);cursor=result[0];
    for(const key of result[1]) {
      try {
        const raw=await redis.get(key);if(!raw)continue;
        const snapshot=JSON.parse(raw),code=key.slice('ky:room:'.length);
        if(!snapshot.G||!snapshot.G.code||snapshot.G.code!==code)continue;
        const room={G:snapshot.G,owners:new Map(snapshot.owners||[]),sockets:new Map(),banned:new Set(snapshot.banned||[]),inviteTokens:new Map(snapshot.inviteTokens||[]),lastStateAt:0,lastPersistAt:now(),acousticCache:new Map()};
        for(const p of Object.values(room.G.players||{}))p.off=now();
        rooms.set(code,room);
      } catch(err) { console.error('Redis oda snapshot okunamadı:',key,err.message); }
    }
  } while(cursor!=='0');
}
if(redis)redis.connect().then(restoreRedisRooms).then(()=>{redisRestoreReady=true;console.log('Redis oda snapshotları hazır.');}).catch(e=>{redisRestoreReady=true;console.error('Redis oda servisi kullanılamıyor; geçici RAM modu:',e.message);});
function spawn(p, mapId='orbital') { const m=mapFor(mapId),a=Math.random()*Math.PI*2,c=m.table; p.x=c[0]+Math.cos(a)*55; p.y=c[1]+Math.sin(a)*55; p.tp++; }
function addPlayer(room,id,name,look) {
  const G=room.G, used=Object.values(G.players).map(p=>p.c);
  room.lastEmpty=0;
  G.players[id]={name:cleanName(name)||'Oyuncu',ready:false,off:0,h:0,v:0,eu:0,emo:-1,eat:0,st:{w:0,g:0,k:0,t:0},c:COL.findIndex((_,i)=>!used.includes(i)),role:'c',teamRole:'Crewmate',alive:true,shown:false,tp:0,tasks:[],done:[],b:0,at:now(),chat:0,last:0,em:1,cd:now()+15000};
  setLook(G.players[id],look);spawn(G.players[id],G.cfg.mapId);
}
function sendEvent(room,id,k) { const s=room.sockets.get(id); if(s?.connected)s.emit('gameEvent',k); }
function resetLobby(room) {
  const G=room.G;for(const [id,p] of Object.entries(G.players))if(p.bot)delete G.players[id];G.replay=[]; G.phase='lobby'; G.votes={}; G.chat=[]; G.bodies=[]; G.lights=false; G.react=null; G.comms=false; G.doorsUntil=0; G.gravityUntil=0; G.hullEnd=0; G.oxygenEnd=0; G.camerasUntil=0; G.win=null; G.text=''; G.out=null;
  for(const p of Object.values(G.players)){p.ready=false;p.role='c';p.alive=true;p.shown=false;p.done=[];p.tasks=[];p.em=1;spawn(p,G.cfg.mapId);}
}
function startGame(room,id) {
  const G=room.G;
  if(id!==G.hostId || G.phase!=='lobby') return;
  const humans=Object.values(G.players).filter(p=>!p.bot);
  const hostSocket=room.sockets.get(id);
  if(G.cfg.ranked&&(humans.length<4||humans.some(p=>!p.account)||G.cfg.bots>0)){if(hostSocket?.connected)hostSocket.emit('rankedStartBlocked');return;}
  if(!humans.length||humans.some(p=>!p.ready)){if(hostSocket?.connected)hostSocket.emit('lobbyStartBlocked');return;}
  const ids=Object.keys(G.players);
  const botCount=Math.min((G.cfg.bots>0?Math.max(G.cfg.bots,Math.max(0,4-ids.length)):0),Math.max(0,(G.cfg.maxPlayers||10)-ids.length));
  if(ids.length+botCount<4)return;
  for(let bi=0;bi<botCount;bi++){const bid='bot'+(++G.pid);addPlayer(room,bid,['Nova','Pulsar','Comet','Quasar'][bi]+' · Bot',{});G.players[bid].bot=true;ids.push(bid);}
  G.replay=[];
  const maxImp=Math.max(1,Math.floor((ids.length-1)/2)), nImp=G.cfg.imp?Math.min(G.cfg.imp,maxImp):(ids.length>=7?2:1), impostors=shuffle(ids).slice(0,nImp);
  const specialRoles=shuffle(['Doctor','Detective','Engineer','Security','Hacker','Guardian','Tracker']).slice(0,Math.min(4,Math.max(1,Math.floor((ids.length-1)/2))));let specialIndex=0;for(const pid of ids){const p=G.players[pid];spawn(p,G.cfg.mapId);const isImp=impostors.includes(pid);Object.assign(p,{role:isImp?'i':'c',teamRole:isImp?'Sabotajcı':(specialRoles[specialIndex++]||'Crewmate'),abilityUsed:false,alive:true,shown:false,cctvUntil:0,em:1,cd:now()+15000,done:[],tasks:shuffle(mapFor(G.cfg.mapId).spots.map((_,i)=>i)).slice(0,G.cfg.taskCount||4)});}
  Object.assign(G,{matchId:crypto.randomUUID(),dynamicEvent:null,nextDynamicEvent:now()+45000,matchStartedAt:now(),resultRecordedAt:null,resultAttemptAt:0,resultWritePending:false,phase:'play',comms:false,doorsUntil:0,oxygenEnd:0,camerasUntil:0,bodies:[],lights:false,sab:now()+20000,round:++G.seq,votes:{},chat:[],tally:[],react:null,win:null});
}
function meeting(room,why) {
  const G=room.G; if(G.phase!=='play')return;
  Object.assign(G,{phase:'meet',votes:{},chat:[],end:now()+G.cfg.meet*1000,tally:[],react:null,text:why,lights:false});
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
    p.b=Math.min(160,p.b+(t-p.at)*(G.gravityUntil>t?0.14:0.27)*G.cfg.spd);p.at=t;
    if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||m.tp!==p.tp)return;
    const d=dist(p,m); if(d<=p.b&&(!p.alive||walkPath(p,m,G.cfg.mapId))&&(!(G.doorsUntil>t)||!doorBlocked(p,m))){p.b-=d;p.x=m.x;p.y=m.y;p.moveStrikes=Math.max(0,(p.moveStrikes||0)-1);}else if(d>p.b+8||!walkPath(p,m,G.cfg.mapId)){p.moveStrikes=(p.moveStrikes||0)+1;G.securityEvents=G.securityEvents||[];if(p.moveStrikes>=8&&t-(p.lastSecurityNotice||0)>30000){G.securityEvents.push({at:t,player:p.name,type:'movement_validation'});G.securityEvents=G.securityEvents.slice(-100);p.lastSecurityNotice=t;}}
  }
  if(m.t==='emo'&&p.alive&&Number.isInteger(m.k)&&m.k>=0&&m.k<18&&t-p.eat>1500){p.emo=m.k;p.eu=t+3000;p.eat=t;}
  if(m.t==='task'){const s=mapFor(G.cfg.mapId).spots[m.i];if(Number.isInteger(m.i)&&s&&p.role==='c'&&p.tasks.includes(m.i)&&!p.done.includes(m.i)&&!G.comms&&dist(p,P(s[0],s[1]))<90&&t-p.last>1500){p.done.push(m.i);p.last=t;p.st.t++;}}
  if(!p.alive)return;
  if(m.t==='kill'&&imp&&t>=p.cd){
    const targetId=Object.keys(G.players).filter(k=>{const q=G.players[k];return q.alive&&q.role!=='i'&&dist(p,q)<80&&walkPath(p,q,G.cfg.mapId);}).sort((a,b)=>dist(p,G.players[a])-dist(p,G.players[b]))[0];
    if(targetId){const q=G.players[targetId];if((q.guardUntil||0)>t){p.cd=t+Math.max(8,G.cfg.cd-5)*1000;sendEvent(room,targetId,'guarded');sendEvent(room,id,'guard-blocked');return;}q.alive=false;G.bodies.push({x:q.x,y:q.y,c:q.c});p.cd=t+G.cfg.cd*1000;p.st.k++;sendEvent(room,targetId,'dead');sendEvent(room,id,'kill');}
  }
  if(m.t==='report'&&G.bodies.some(b=>dist(p,b)<100))meeting(room,p.name+' bir enkaz buldu!');
  if(m.t==='em'&&p.em&&!G.lights&&!G.react&&dist(p,{x:mapFor(G.cfg.mapId).table[0],y:mapFor(G.cfg.mapId).table[1]})<100){p.em=0;meeting(room,p.name+' toplantı çağırdı!');}
  if(m.t==='vent'&&(imp||p.teamRole==='Engineer')&&p.alive){const vents=mapFor(G.cfg.mapId).vents.map(([x,y])=>({x,y}));const i=vents.findIndex(v=>dist(p,v)<60);if(i>=0){Object.assign(p,vents[LINK[i]]);p.tp++;p.b=0;sendEvent(room,id,'vent');}}
  if(m.t==='doctorRevive'&&p.role==='c'&&p.teamRole==='Doctor'&&!p.abilityUsed){const body=G.bodies.findIndex(b=>dist(p,b)<95);if(body>=0){const b=G.bodies.splice(body,1)[0],target=Object.values(G.players).find(q=>!q.alive&&q.role==='c'&&Math.hypot(q.x-b.x,q.y-b.y)<35);if(target){target.alive=true;target.shown=false;target.x=b.x;target.y=b.y;p.abilityUsed=true;}}}
  if(m.t==='detectiveScan'&&p.role==='c'&&p.teamRole==='Detective'&&!p.abilityUsed){const target=G.players[m.id];if(target&&target!==p&&dist(p,target)<150){p.abilityUsed=true;sendEvent(room,id,target.role==='i'?'scan-suspect':'scan-clear');}}
  if(m.t==='hackerPulse'&&p.role==='c'&&p.teamRole==='Hacker'&&!p.abilityUsed&&dist(p,panelFor(G.cfg.mapId))<130){p.abilityUsed=true;G.comms=false;G.camerasUntil=0;G.doorsUntil=0;}
  if(m.t==='guardianGuard'&&p.role==='c'&&p.teamRole==='Guardian'&&!p.abilityUsed){const target=G.players[String(m.id||'')];if(target&&target!==p&&target.alive&&dist(p,target)<120){target.guardUntil=t+12000;p.abilityUsed=true;sendEvent(room,target.id||String(m.id),'guardian-protected');sendEvent(room,id,'guardian-used');}}
  if(m.t==='trackerScan'&&p.role==='c'&&p.teamRole==='Tracker'&&!p.abilityUsed){const target=G.players[String(m.id||'')];if(target&&target!==p&&target.alive&&dist(p,target)<180){p.abilityUsed=true;sendEvent(room,id,target.role==='i'?'tracker-suspect':'tracker-clear');}}
  if(m.t==='comms'&&imp&&!G.lights&&!G.react&&!G.comms&&!(G.doorsUntil>t)&&t>=G.sab){G.comms=true;G.sab=t+45000;for(const pid of Object.keys(G.players))sendEvent(room,pid,'comms');}
  if(m.t==='fixComms'&&G.comms&&dist(p,panelFor(G.cfg.mapId))<100){G.comms=false;G.sab=t+35000;}
  if(m.t==='doors'&&imp&&!G.lights&&!G.react&&!G.comms&&t>=G.sab){G.doorsUntil=t+18000;G.sab=t+45000;for(const pid of Object.keys(G.players))sendEvent(room,pid,'doors');}
  if(m.t==='gravity'&&imp&&!G.lights&&!G.react&&!G.comms&&t>=G.sab&&!G.gravityUntil){G.gravityUntil=t+20000;G.sab=t+45000;for(const pid of Object.keys(G.players))sendEvent(room,pid,'gravity');}
  if(m.t==='fixGravity'&&G.gravityUntil>t&&!imp&&dist(p,panelFor(G.cfg.mapId))<100)G.gravityUntil=0;
  if(m.t==='hullBreach'&&imp&&!G.lights&&!G.react&&!G.comms&&t>=G.sab&&!G.hullEnd){G.hullEnd=t+30000;G.sab=t+45000;for(const pid of Object.keys(G.players))sendEvent(room,pid,'hull');}
  if(m.t==='fixHull'&&G.hullEnd>t&&!imp&&dist(p,panelFor(G.cfg.mapId))<100)G.hullEnd=0;
  if(m.t==='fixDoors'&&G.doorsUntil>t&&dist(p,panelFor(G.cfg.mapId))<100)G.doorsUntil=0;
  if(m.t==='oxygen'&&imp&&!G.lights&&!G.react&&!G.comms&&t>=G.sab&&!G.oxygenEnd){G.oxygenEnd=t+30000;G.sab=t+45000;for(const pid of Object.keys(G.players))sendEvent(room,pid,'oxygen');}
  if(m.t==='fixOxygen'&&G.oxygenEnd>t&&dist(p,panelFor(G.cfg.mapId))<100)G.oxygenEnd=0;
  if(m.t==='cameras'&&imp&&!G.lights&&!G.react&&!G.comms&&t>=G.sab&&!G.camerasUntil){G.camerasUntil=t+40000;G.sab=t+45000;for(const pid of Object.keys(G.players))sendEvent(room,pid,'cameras');}
  if(m.t==='fixCameras'&&G.camerasUntil>t&&dist(p,P(1500,220))<110)G.camerasUntil=0;
  if(m.t==='cctv'&&p.role==='c'&&(p.teamRole==='Security'||p.teamRole==='Crewmate')&&dist(p,P(1500,220))<110&&!G.camerasUntil)p.cctvUntil=t+(p.teamRole==='Security'?45000:20000);
  if(m.t==='cctvOff')p.cctvUntil=0;
  if(m.t==='sab2'&&imp&&!G.lights&&!G.react&&t>=G.sab){G.react={end:t+30000,h:[0,0]};for(const pid of Object.keys(G.players))sendEvent(room,pid,'alarm');}
  if(m.t==='rfix'&&G.react&&(m.i===0||m.i===1)&&dist(p,RP[m.i])<90)G.react.h[m.i]=t;
  if(m.t==='sab'&&imp&&!G.lights&&!G.react&&t>=G.sab){G.lights=true;for(const pid of Object.keys(G.players))sendEvent(room,pid,'dark');}
  if(m.t==='fix'&&G.lights&&dist(p,panelFor(G.cfg.mapId))<90){G.lights=false;G.sab=t+40000;}
}
function progress(G){let d=0,total=0;for(const p of Object.values(G.players))if(p.role==='c'&&p.tasks.length&&!p.left){d+=p.done.length;total+=p.tasks.length;}return total?d/total:0;}
function winner(G){const alive=Object.values(G.players).filter(p=>p.alive),imps=alive.filter(p=>p.role==='i').length;return !imps?'c':imps>=alive.length-imps?'i':progress(G)>=1?'c':null;}
async function recordMatchResults(G) {
  if(!G.matchId||G.resultRecordedAt)return;
  const duration=Math.max(0,Math.floor(((G.matchFinishedAt||now())-(G.matchStartedAt||now()))/1000));
  for(const p of Object.values(G.players)) {
    if(!p.account)continue;
    const ledger='match:'+G.matchId+':'+p.account;
    if(await store.get(ledger))continue;
    const account=await store.get('account:'+p.account);
    if(!account)continue;
    const won=(G.win==='i')===(p.role==='i');
    const delta={games:1,wins:won?1:0,kills:p.st?.k||0,tasks:p.st?.t||0,crew:p.role==='c'?1:0,impostor:p.role==='i'?1:0,xp:(won?100:25)+(p.st?.t||0)*5+(p.st?.k||0)*10};
    account.stats=account.stats||{games:0,wins:0,kills:0,tasks:0,crew:0,impostor:0,xp:0,level:1};
    for(const [k,v] of Object.entries(delta))account.stats[k]=(Number(account.stats[k])||0)+v;
    account.stats.level=Math.max(1,Math.floor((account.stats.xp||0)/500)+1);
    if(G.cfg.ranked){account.ranked=account.ranked||{elo:1000,wins:0,losses:0};const change=won?20:-16;account.ranked.elo=Math.max(100,Math.min(4000,(Number(account.ranked.elo)||1000)+change));account.ranked[won?'wins':'losses']=(account.ranked[won?'wins':'losses']||0)+1;account.ranked.division=account.ranked.elo>=2400?'Usta':account.ranked.elo>=2000?'Elmas':account.ranked.elo>=1600?'Altın':account.ranked.elo>=1300?'Gümüş':'Bronz';}
    await store.put('account:'+p.account,account);
    try{await v3.updateProgress(p.account,{games:1,wins:won?1:0,tasks:p.st?.t||0,kills:p.st?.k||0,xp:delta.xp});}catch(e){console.warn('V3 progression update failed:',e.message);}
    await store.create(ledger,{matchId:G.matchId,username:p.account,won,role:p.role,teamRole:p.teamRole,duration,delta,finishedAt:G.matchFinishedAt||now()});
  }
  if(G.matchId&&G.replay?.length){try{await store.put('replay:'+G.matchId,{matchId:G.matchId,finishedAt:G.matchFinishedAt||now(),frames:G.replay.slice(-900),players:Object.values(G.players).map(p=>({name:p.name,role:p.role,teamRole:p.teamRole}))});}catch(e){console.warn('Replay kaydı yazılamadı:',e.message);}}
  G.resultRecordedAt=now();
}
function view(room,id){
  const G=room.G,me=G.players[id]; if(!me)return null;
  const all=G.phase!=='play'||!me.alive,players={};
  for(const k of Object.keys(G.players)){const q=G.players[k],see=k===id||all||(dist(me,q)<420&&q.alive);
    players[k]={name:q.name,c:q.c,ready:!!q.ready,alive:q.alive||!(q.shown||all||me.role==='i'),imp:(k===id||me.role==='i'||G.phase==='end')&&q.role==='i',teamRole:k===id?q.teamRole:(G.phase==='end'?q.teamRole:undefined),x:see?q.x:null,y:see?q.y:null,voted:!!G.votes?.[k],host:k===G.hostId,off:!!q.off,h:q.h,v:q.v,skin:q.skin||0,accessory:q.accessory||0,trail:!!q.trail,st:q.st,emo:see&&q.eu>now()?q.emo:-1};
  }
  // Send only an audio attenuation value, never hidden player coordinates.
  const voiceLevels = {};
  for (const [peerId, peer] of Object.entries(G.players)) {
    if (peerId === id) continue;
    const gain = G.phase === 'meet' ? 1 : G.phase === 'play' ? acousticGain(room,id,me,peerId,peer) : 0;
    voiceLevels[peerId] = gain;
  }
  const cameraFeed=G.phase==='play'&&me.alive&&me.role==='c'&&me.cctvUntil>now()&&!G.camerasUntil?[
    {name:'Güvenlik',x:1600,y:220},{name:'Medikal',x:490,y:240},
    {name:'Reaktör',x:1650,y:1030},{name:'Kargo',x:1900,y:1120}
  ].map((cam,index)=>({index,name:cam.name,players:Object.entries(G.players).filter(([pid,q])=>q.alive&&Math.hypot(q.x-cam.x,q.y-cam.y)<260).map(([pid,q])=>({name:q.name,x:Math.round((q.x-cam.x+260)/520*100),y:Math.round((q.y-cam.y+260)/520*100),color:q.c}))})):null;
  return {phase:G.phase,round:G.round,matchId:G.matchId||null,players,voiceLevels,cameraFeed,cctvRemaining:me.cctvUntil>now()?Math.ceil((me.cctvUntil-now())/1000):0,host:G.hostId===id,bodies:(G.bodies||[]).filter(b=>all||dist(me,b)<420),lights:G.lights,comms:!!G.comms,oxygen:Math.max(0,Math.ceil((G.oxygenEnd-now())/1000)),cameras:Math.max(0,Math.ceil((G.camerasUntil-now())/1000)),doors:Math.max(0,Math.ceil(((G.doorsUntil||0)-now())/1000)),gravity:Math.max(0,Math.ceil(((G.gravityUntil||0)-now())/1000)),hull:Math.max(0,Math.ceil(((G.hullEnd||0)-now())/1000)),mapId:G.cfg.mapId||'orbital',mapName:mapFor(G.cfg.mapId).name,mode:G.cfg.mode||'classic',dynamicEvent:G.dynamicEvent||null,spectator:!me.alive||G.phase==='end',roomOptions:{password:!!room.passwordHash,cfg:G.cfg},text:G.text,out:G.out,win:G.win,chat:G.chat,lobbyChat:G.phase==='lobby'?G.lobbyChat:undefined,cfg:G.cfg,tally:G.tally,rx:G.react?Math.max(0,Math.ceil((G.react.end-now())/1000)):0,rh:G.react?G.react.h.map(x=>now()-x<2500):[false,false],left:Math.max(0,Math.ceil((G.end-now())/1000)),prog:progress(G),me:{id,role:me.teamRole,abilityUsed:!!me.abilityUsed,tp:me.tp,x:me.x,y:me.y,tasks:me.tasks,done:me.done||[],em:me.em,voted:!!G.votes?.[id],cd:Math.max(0,Math.ceil((me.cd-now())/1000)),sab:Math.max(0,Math.ceil((G.sab-now())/1000))}};
}
function dropPlayer(room,id) {
  const G=room.G; room.sockets.delete(id); const p=G.players[id]; if(!p)return;
  if(G.phase==='lobby'){delete G.players[id];}
  else if(G.phase==='play'||G.phase==='meet'){p.left=true;if(p.alive){p.alive=false;p.shown=true;if(G.phase==='play')G.bodies.push({x:p.x,y:p.y,c:p.c});}delete G.votes[id];}
  else {delete G.players[id];delete G.votes[id];}
  if(G.hostId===id){const next=Object.keys(G.players).find(pid=>room.sockets.get(pid)?.connected);G.hostId=next||null; if(next)room.sockets.get(next)?.emit('hostChanged');}
  if(![...room.sockets.values()].some(s=>s.connected)){for(const pid of Object.keys(G.players))delete G.players[pid];G.hostId=null;room.lastEmpty=now();}
  if(!Object.keys(G.players).length)G.lastEmpty=now();
}
function botWaypoint(G,p,target,t){const old=p.botPathTarget;if(!p.botWaypoint||!old||Math.hypot(old.x-target.x,old.y-target.y)>90||t-(p.botPathAt||0)>900){p.botWaypoint=nextWaypoint(p,target,(x,y)=>walk(x,y,G.cfg.mapId))||target;p.botPathTarget={x:target.x,y:target.y};p.botPathAt=t;}return p.botWaypoint;}
function botThink(room,t){
  const G=room.G;if(G.phase==='lobby'||G.phase==='end')return;
  for(const [id,p] of Object.entries(G.players))if(p.bot){
    if(G.phase==='meet'){
      if(!p.alive)continue;
      if(!G.votes[id]){const suspects=Object.entries(G.players).filter(([k,q])=>k!==id&&q.alive&&q.role==='i');G.votes[id]=suspects.length&&Math.random()<.55?suspects[0][0]:'skip';}
      continue;
    }
    if(G.phase!=='play')continue;
    if(p.role==='i'){
      if(!p.alive)continue;
      const target=Object.entries(G.players).filter(([k,q])=>k!==id&&q.alive&&q.role!=='i'&&!q.bot).sort((a,b)=>dist(p,a[1])-dist(p,b[1]))[0];
      if(target){const q=target[1];const d=dist(p,q),botSpeed=({easy:8,normal:11,hard:13,expert:15})[G.cfg.difficulty]||11;if(d>45){const wp=botWaypoint(G,p,q,t);if(wp){const wd=dist(p,wp),step=Math.min(botSpeed,wd),nx=p.x+(wp.x-p.x)/Math.max(1,wd)*step,ny=p.y+(wp.y-p.y)/Math.max(1,wd)*step;if(walkPath(p,{x:nx,y:ny},G.cfg.mapId)){p.x=nx;p.y=ny;}}}else if(t>=p.cd){act(room,id,{t:'kill'});}}
    } else {
      const threat=Object.values(G.players).filter(q=>q.role==='i'&&q.alive).sort((a,b)=>dist(p,a)-dist(p,b))[0];
      if(threat&&dist(p,threat)<210){const dx=p.x-threat.x,dy=p.y-threat.y,d=Math.max(1,Math.hypot(dx,dy));const escape={x:Math.max(40,Math.min(2050,p.x+dx/d*220)),y:Math.max(40,Math.min(1250,p.y+dy/d*220))};if(walk(escape.x,escape.y,G.cfg.mapId)){const wp=botWaypoint(G,p,escape,t),wd=dist(p,wp),step=Math.min((({easy:8,normal:10,hard:12,expert:14})[G.cfg.difficulty]||10),wd),nx=p.x+(wp.x-p.x)/Math.max(1,wd)*step,ny=p.y+(wp.y-p.y)/Math.max(1,wd)*step;if(walkPath(p,{x:nx,y:ny},G.cfg.mapId)){p.x=nx;p.y=ny;}continue;}}
      const task=G.cfg.difficulty==='easy'?p.tasks.find(i=>!p.done.includes(i)):p.tasks.filter(i=>!p.done.includes(i)).sort((a,b)=>dist(p,{x:mapFor(G.cfg.mapId).spots[a][0],y:mapFor(G.cfg.mapId).spots[a][1]})-dist(p,{x:mapFor(G.cfg.mapId).spots[b][0],y:mapFor(G.cfg.mapId).spots[b][1]}))[0];if(task!==undefined){const spot=mapFor(G.cfg.mapId).spots[task],target={x:spot[0],y:spot[1]},d=dist(p,target);if(d>48){const wp=botWaypoint(G,p,target,t);if(wp){const wd=dist(p,wp),step=Math.min((({easy:8,normal:10,hard:12,expert:14})[G.cfg.difficulty]||10),wd),nx=p.x+(wp.x-p.x)/Math.max(1,wd)*step,ny=p.y+(wp.y-p.y)/Math.max(1,wd)*step;if(walkPath(p,{x:nx,y:ny},G.cfg.mapId)){p.x=nx;p.y=ny;}}}else if(t-(p.botTaskAt||0)>2200){p.done.push(task);p.st.t++;p.botTaskAt=t;}}
      if(Math.random()<.0008&&G.bodies.some(b=>dist(p,b)<85))meeting(room,p.name+' bir enkaz buldu!');
    }
  }
}
function tick(room){
  const G=room.G,t=now();
  if(G.phase==='play'||G.phase==='meet')botThink(room,t);
  if(G.phase==='play'&&G.nextDynamicEvent&&t>=G.nextDynamicEvent){const pool=G.cfg.mode==='horror'?['blackout','static','drift']:G.cfg.mode==='survival'?['oxygen_surge','power_surge','debris']:['power_surge','static','debris'];G.dynamicEvent={type:pool[crypto.randomInt(pool.length)],until:t+12000,startedAt:t};G.nextDynamicEvent=t+45000+crypto.randomInt(30000);for(const [pid] of Object.entries(G.players))sendEvent(room,pid,'event:'+G.dynamicEvent.type);}
  if(G.dynamicEvent&&G.dynamicEvent.until<t)G.dynamicEvent=null;
  if(G.phase==='play'&&G.matchStartedAt&&t-(G.lastReplayAt||0)>1000){G.lastReplayAt=t;G.replay=G.replay||[];G.replay.push({at:t-G.matchStartedAt,phase:G.phase,players:Object.entries(G.players).map(([id,p])=>({id,name:p.name,x:Math.round(p.x),y:Math.round(p.y),alive:p.alive,role:p.role,teamRole:p.teamRole,done:p.done.length}))});if(G.replay.length>900)G.replay.shift();}

  for(const [pid,p] of Object.entries(G.players))if(p.off&&t-p.off>GRACE)dropPlayer(room,pid);
  if(G.phase==='meet'){
    const alive=Object.keys(G.players).filter(k=>G.players[k].alive);
    if(t>G.end||alive.every(k=>G.votes[k]||G.players[k].off)){
      const counts={};alive.forEach(k=>{const v=G.votes[k];if(v)counts[v]=(counts[v]||0)+1;});
      const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]),out=sorted[0]&&(!sorted[1]||sorted[0][1]>sorted[1][1])?G.players[sorted[0][0]]:null;
      G.tally=Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[k==='skip'?'Pas geç':(G.players[k]?.name||'?'),n]);
      if(out){out.alive=false;out.shown=true;}
      Object.assign(G,{phase:'res',end:t+5000,out:out?out.c:null,text:out?out.name+(out.role==='i'?' sabotajcıydı!':' sabotajcı değildi.'):'Kimse atılmadı.',bodies:[]});
    }
  } else if(G.phase==='res'&&t>G.end){G.phase='play';for(const p of Object.values(G.players)){spawn(p,G.cfg.mapId);p.cd=t+15000;}}
  if(G.phase==='play'){
    if(G.react&&G.react.h.every(x=>t-x<2500)){G.react=null;G.sab=t+40000;}
    G.win=winner(G)||(G.react&&t>G.react.end?'i':null)||(G.oxygenEnd&&t>G.oxygenEnd?'i':null)||(G.hullEnd&&t>G.hullEnd?'i':null);
    if(G.win){
      G.phase='end';G.end=t+15000;G.react=null;G.matchFinishedAt=t;
      for(const q of Object.values(G.players)){q.st.g++;if((G.win==='i')===(q.role==='i'))q.st.w++;}
      G.resultAttemptAt=0;
    }
  }
  if(G.phase==='end'&&!G.resultRecordedAt&&!G.resultWritePending&&(!G.resultAttemptAt||t-G.resultAttemptAt>5000)){G.resultWritePending=true;G.resultAttemptAt=t;recordMatchResults(G).catch(e=>console.error('match result persist failed:',e.message)).finally(()=>{G.resultWritePending=false;});}
  // 6-7 state snapshots/sec are sufficient; rendering interpolates movement client-side.
  if(t-room.lastStateAt>=150){room.lastStateAt=t;room.acousticCache.clear();for(const [pid,s] of room.sockets){if(s.connected){const state=view(room,pid);if(state)s.emit('gameState',state);}}}
}
io.use(async (socket,next)=>{
  const token=socket.handshake.auth?.token;
  if(!token){socket.data.account=null;return next();}
  const username=socketTokenUser(token);
  if(!username)return next(new Error('account_auth_invalid'));
  try {
    const account=await store.get('account:'+username);
    if(!account)return next(new Error('account_not_found'));
    socket.data.account=username;
    socket.data.accountProfile=account.profile||{};
    next();
  } catch (_) { next(new Error('account_service_unavailable')); }
});
io.on('connection',socket=>{
  if(socket.data.account) {
    const previous=accountSockets.get(socket.data.account);
    if(previous&&previous!==socket){previous.emit('account:replaced');previous.disconnect(true);}
    accountSockets.set(socket.data.account,socket);
  }
  socket.data.lastActions=[];socket.data.packetTimes=[];
  socket.use((packet,next)=>{const t=now(),a=socket.data.packetTimes.filter(x=>t-x<1000);if(a.length>=90)return next(new Error('rate_limited'));a.push(t);socket.data.packetTimes=a;next();});
  socket.on('joinRoom',async(data={})=>{
    try{
      const tj=now();if(!redisRestoreReady)return socket.emit('roomError','Oda servisi hazırlanıyor, birkaç saniye sonra tekrar dene.');if(tj-(socket.data.lastJoin||0)<800)return;socket.data.lastJoin=tj;
      const name=cleanName(data.name),key=String(data.key||'').slice(0,80);if(socket.data.account){const sanction=await store.get('sanction:'+socket.data.account);if(sanction?.type==='ban'&&(!sanction.expiresAt||sanction.expiresAt>Date.now()))return socket.emit('roomError','Hesabın moderasyon kararıyla geçici olarak engellendi. İtiraz için hesabını kullan.');if(sanction?.type==='mute'&&(!sanction.expiresAt||sanction.expiresAt>Date.now()))socket.data.muted=true;if(sanction?.expiresAt&&sanction.expiresAt<=Date.now())await store.del('sanction:'+socket.data.account);}
      if(!name||!key)return socket.emit('roomError','Ad ve cihaz anahtarı gerekli.');
      let room,code;
      let validRoomInvite=false;
      if(data.room){code=String(data.room).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);room=rooms.get(code);if(!room)return socket.emit('roomError','Oda bulunamadı veya sunucu yeniden başladı.');const inviteToken=String(data.inviteToken||'');const invitedAccount=inviteToken?room.inviteTokens.get(inviteToken):null;validRoomInvite=!!(socket.data.account&&invitedAccount?.username===socket.data.account&&invitedAccount.expiresAt>Date.now());const validPassword=!!(room.passwordHash&&verifyRoomPassword(data.password||'',room.passwordHash));if(room.passwordHash&&!validPassword&&!validRoomInvite)return socket.emit('roomError','Oda şifresi hatalı veya davet bağlantısı geçersiz.');if(room.G.cfg.privacy==='private'&&!room.passwordHash&&!validRoomInvite&&!room.owners.has(key))return socket.emit('roomError','Bu gizli odaya yalnızca arkadaş davetiyle katılabilirsin.');if(validRoomInvite)room.inviteTokens.delete(inviteToken);}
      else {const ip=socket.handshake.address,l=(createLog.get(ip)||[]).filter(x=>tj-x<60000);if(l.length>=5)return socket.emit('roomError','Çok fazla oda kurdun, biraz bekle.');l.push(tj);createLog.set(ip,l);code=makeCode();room=makeRoom(code);const o=data.roomOptions||{};if(o.ranked===true&&!socket.data.account)return socket.emit('roomError','Dereceli oda kurmaq üçün hesabına giriş etməlisən.');room.G.cfg.maxPlayers=[4,6,8,10].includes(Number(o.maxPlayers))?Number(o.maxPlayers):10;room.G.cfg.privacy=o.privacy==='private'?'private':'public';room.G.cfg.mapId=['orbital','cryos','nebula','derelict'].includes(o.mapId)?o.mapId:'orbital';room.G.cfg.mode=['classic','horror','survival','team'].includes(o.mode)?o.mode:'classic';room.G.cfg.difficulty=['easy','normal','hard','expert'].includes(o.difficulty)?o.difficulty:'normal';room.G.cfg.ranked=o.ranked===true;room.G.cfg.bots=Math.max(0,Math.min(4,Number(o.bots)||0));if(o.password)room.passwordHash=hashRoomPassword(String(o.password).slice(0,32));}
      const G=room.G; if(room.banned.has(key))return socket.emit('roomError','Bu odadan çıkarıldın.');
      let id=room.owners.get(key);
      if(!id){if(G.phase!=='lobby'||Object.keys(G.players).length>=(G.cfg.maxPlayers||10))return socket.emit('roomError','Oda dolu ya da oyun başladı.');id=G.hostId?`p${++G.pid}`:'h';room.owners.set(key,id);addPlayer(room,id,name,data.look);if(socket.data.account){G.players[id].account=socket.data.account;G.players[id].name=cleanName(socket.data.accountProfile?.displayName)||name;}if(!G.hostId)G.hostId=id;}
      else if(!G.players[id]){if(G.phase!=='lobby'||Object.keys(G.players).length>=(G.cfg.maxPlayers||10))return socket.emit('roomError','Odaya tekrar katılamadın.');addPlayer(room,id,name,data.look);}
      if(socket.data.account){const player=G.players[id];if(player.account&&player.account!==socket.data.account)return socket.emit('roomError','Bu oyuncu oturumu başka bir hesaba bağlı.');player.account=socket.data.account;player.name=cleanName(socket.data.accountProfile?.displayName)||player.name;}
      const old=room.sockets.get(id);if(old&&old!==socket){old.emit('kicked');old.disconnect(true);}
      if(G.players[id]){G.players[id].off=0;G.players[id].left=false;}room.sockets.set(id,socket);socket.data.roomCode=code;socket.data.playerId=id;socket.join(code);if(redisReady())redis.set(`ky:presence:${code}:${id}`,JSON.stringify({room:code,at:now()}),'EX',45).catch(()=>{});
      if(!G.hostId)G.hostId=id;
      socket.emit('joined',{id,code,isHost:G.hostId===id});
      const state=view(room,id);if(state)socket.emit('gameState',state);
      broadcast(room);
    }catch(err){console.error('joinRoom:',err);socket.emit('roomError','Sunucuya katılırken hata oluştu.');}
  });
  // WebRTC voice signaling is relayed only between authenticated players in the same room.
  socket.on('voice:join',()=>{
    const roomCode=socket.data.roomCode,id=socket.data.playerId;
    const room=rooms.get(roomCode);
    if(!room||!id||room.sockets.get(id)!==socket)return;
    socket.data.voiceJoined=true;
    const peers=[];
    for(const [peerId,peerSocket] of room.sockets){
      if(peerId!==id&&peerSocket.connected&&peerSocket.data.voiceJoined)peers.push(peerId);
    }
    socket.emit('voice:peers',peers);
    for(const [peerId,peerSocket] of room.sockets){
      if(peerId!==id&&peerSocket.connected&&peerSocket.data.voiceJoined)peerSocket.emit('voice:peer-joined',id);
    }
  });
  socket.on('voice:signal',packet=>{
    const room=rooms.get(socket.data.roomCode),from=socket.data.playerId;
    if(!room||!from||room.sockets.get(from)!==socket||!socket.data.voiceJoined||!packet||typeof packet!=='object')return;
    const to=String(packet.to||'').slice(0,32),target=room.sockets.get(to),data=packet.data;
    if(!target||!target.connected||!target.data.voiceJoined||to===from||!data||typeof data!=='object')return;
    const kind=data.type;
    if(!['offer','answer','ice'].includes(kind)||JSON.stringify(data).length>20000)return;
    target.emit('voice:signal',{from,data});
  });
  socket.on('voice:leave',()=>{
    const room=rooms.get(socket.data.roomCode),id=socket.data.playerId;
    if(!room||!id||!socket.data.voiceJoined)return;
    socket.data.voiceJoined=false;
    for(const [peerId,peerSocket] of room.sockets){
      if(peerId!==id&&peerSocket.connected&&peerSocket.data.voiceJoined)peerSocket.emit('voice:peer-left',id);
    }
  });
  socket.on('gameAction',m=>{
    // joinRoom stores the authenticated player identifier as `playerId`.
    // Reading `id` here silently discarded every movement and gameplay action.
    const roomCode=socket.data.roomCode,id=socket.data.playerId;
    if(!roomCode||!id)return;
    const room=rooms.get(roomCode);if(!room||room.sockets.get(id)!==socket)return;
    const t=now(),recent=socket.data.lastActions.filter(x=>t-x<1000);if(recent.length>35)return;recent.push(t);socket.data.lastActions=recent;
    if(m&&typeof m==='object'&&JSON.stringify(m).length<1500){if(socket.data.muted&&m.t==='chat')return;act(room,id,m);}
  });
  socket.on('startGame',()=>{const room=rooms.get(socket.data.roomCode);if(room)startGame(room,socket.data.playerId);});
  socket.on('settings',s=>{const room=rooms.get(socket.data.roomCode);if(!room||room.G.hostId!==socket.data.playerId||room.G.phase!=='lobby'||!s||typeof s!=='object')return;const c=room.G.cfg,pick=(v,ok,d)=>ok.includes(v)?v:d;c.imp=pick(s.imp,[0,1,2],c.imp);c.cd=pick(s.cd,[15,25,40],c.cd);c.meet=pick(s.meet,[30,60,90],c.meet);c.spd=pick(s.spd,[0.8,1,1.25],c.spd);c.maxPlayers=pick(s.maxPlayers,[4,6,8,10],c.maxPlayers||10);c.taskCount=pick(s.taskCount,[4,5,6],c.taskCount||4);c.privacy=pick(s.privacy,['public','private'],c.privacy||'public');c.mapId=pick(s.mapId,['orbital','cryos','nebula','derelict'],c.mapId||'orbital');c.mode=pick(s.mode,['classic','horror','survival','team'],c.mode||'classic');c.difficulty=pick(s.difficulty,['easy','normal','hard','expert'],c.difficulty||'normal');c.ranked=s.ranked===true;c.bots=pick(Number(s.bots),[0,1,2,3,4],c.bots||0);if(typeof s.password==='string'){const pw=s.password.slice(0,32);room.passwordHash=pw?hashRoomPassword(pw):null;}broadcast(room);});
  socket.on('kick',id=>{const room=rooms.get(socket.data.roomCode);if(!room||room.G.hostId!==socket.data.playerId||room.G.phase!=='lobby'||id===room.G.hostId||!room.G.players[id])return;for(const [k,v] of room.owners)if(v===id){room.banned.add(k);}const s=room.sockets.get(id);dropPlayer(room,id);if(s){s.emit('removed');s.disconnect(true);}broadcast(room);});
  socket.on('lobbyReady',value=>{
    const room=rooms.get(socket.data.roomCode),id=socket.data.playerId;if(!room||!id||room.sockets.get(id)!==socket||room.G.phase!=='lobby')return;
    const p=room.G.players[id],t=now();if(!p||t-(p.readyAt||0)<250)return;
    p.ready=value===true;p.readyAt=t;broadcast(room);
  });
  socket.on('lobbyChat',m=>{
    const room=rooms.get(socket.data.roomCode),id=socket.data.playerId; if(!room||!id||room.sockets.get(id)!==socket)return;
    const G=room.G,p=G.players[id],t=now(); if(!p||socket.data.muted||G.phase!=='lobby'||typeof m!=='string'||t-(p.lobbyAt||0)<700)return;
    let text=m.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,120),kind='say';if(/^\/me\s+/i.test(text)){kind='me';text=text.replace(/^\/me\s+/i,'').trim();}else if(/^\/do\s+/i.test(text)){kind='do';text=text.replace(/^\/do\s+/i,'').trim();}if(!text)return;
    p.lobbyAt=t; G.lobbyChat.push({n:p.name,c:p.c,m:text,kind}); G.lobbyChat=G.lobbyChat.slice(-30); broadcast(room);
  });
  socket.on('transferHost',id=>{
    const room=rooms.get(socket.data.roomCode); if(!room||room.G.hostId!==socket.data.playerId||room.G.phase!=='lobby')return;
    id=String(id||''); const s=room.sockets.get(id); if(!room.G.players[id]||id===room.G.hostId||!s||!s.connected)return;
    room.G.hostId=id; s.emit('hostChanged'); broadcast(room);
  });
  socket.on('leaveRoom',()=>{
    const code=socket.data.roomCode,id=socket.data.playerId,room=rooms.get(code); if(!room||!id||room.sockets.get(id)!==socket)return;
    if(socket.data.voiceJoined){for(const [peerId,peerSocket] of room.sockets){if(peerId!==id&&peerSocket.connected&&peerSocket.data.voiceJoined)peerSocket.emit('voice:peer-left',id);}socket.data.voiceJoined=false;}
    dropPlayer(room,id); socket.leave(code); socket.data.roomCode=null; socket.data.playerId=null; broadcast(room);
  });
  socket.on('resetGame',()=>{const room=rooms.get(socket.data.roomCode);if(room&&room.G.hostId===socket.data.playerId&&room.G.phase==='end')resetLobby(room);});
  socket.on('disconnect',()=>{
    if(redisReady()&&socket.data.playerId)redis.del(`ky:presence:${socket.data.roomCode}:${socket.data.playerId}`).catch(()=>{});
    const room=rooms.get(socket.data.roomCode),id=socket.data.playerId;
    if(room&&id&&socket.data.voiceJoined){
      for(const [peerId,peerSocket] of room.sockets){
        if(peerId!==id&&peerSocket.connected&&peerSocket.data.voiceJoined)peerSocket.emit('voice:peer-left',id);
      }
      socket.data.voiceJoined=false;
    }
    if(room&&id&&room.sockets.get(id)===socket){if(room.G.phase==='lobby')dropPlayer(room,id);else if(room.G.players[id])room.G.players[id].off=now();}
  });
});
function broadcast(room){for(const [id,s] of room.sockets){if(s.connected){const state=view(room,id);if(state)s.emit('gameState',state);}}}
// One shared scheduler avoids creating a separate 10 Hz timer for every room.
setInterval(()=>{
  for(const [code,room] of rooms){
    try{tick(room);for(const [token,invite] of room.inviteTokens)if(invite.expiresAt<Date.now())room.inviteTokens.delete(token);if(redisReady()){for(const [pid,ps] of room.sockets)if(ps.connected)redis.set(`ky:presence:${code}:${pid}`,JSON.stringify({room:code,at:now()}),'EX',45).catch(()=>{});if(now()-room.lastPersistAt>=1000&&!room.persisting){room.lastPersistAt=now();room.persisting=true;persistRoom(code,room).catch(e=>console.error('Room snapshot yazılamadı:',code,e.message)).finally(()=>{room.persisting=false;});}}}catch(err){console.error('Room tick failed:',code,err);}
    if(!Object.keys(room.G.players).length&&room.lastEmpty&&now()-room.lastEmpty>30*60*1000){rooms.delete(code);if(redisReady())redis.del('ky:room:'+code).catch(()=>{});}
  }
  for(const [ip,l] of createLog)if(!l.some(x=>now()-x<60000))createLog.delete(ip);
  for(const [ip,l] of apiLog)if(!l.some(x=>now()-x<60000))apiLog.delete(ip);
  for(const [ip,l] of authLog)if(!l.some(x=>now()-x<60000))authLog.delete(ip);for(const map of [adminAttempts,adminRequests])for(const [ip,l] of map)if(!l.some(x=>now()-x<60000))map.delete(ip);
},100).unref();
setInterval(()=>{for(const room of rooms.values())if(room.acousticCache.size>256)room.acousticCache.clear();},30000).unref();
for(const sig of ['SIGTERM','SIGINT'])process.on(sig,()=>{if(redis)redis.quit().catch(()=>{});io.close(()=>process.exit(0));setTimeout(()=>process.exit(0),3000).unref();});
server.listen(PORT,'0.0.0.0',()=>console.log(`Kör Yörünge backend listening on ${PORT}`));
