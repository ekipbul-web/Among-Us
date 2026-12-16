const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const adminHtml = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('release metadata is v4.0.0 modern hybrid release', () => {
  assert.equal(pkg.version, '4.0.0');
  assert.match(server, /const APP_VERSION='4\.0\.0';/);
  assert.match(client, /<title>Kör Yörünge V4\.0\.0<\/title>/);
  const manifest = fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
  assert.match(manifest, /V4\.0\.0/);
  assert.match(worker, /kor-yorunge-shell-v400/);
});

test('server enforces four players before starting', () => {
  assert.match(server, /if\s*\(ids\.length\+botCount\s*<\s*4\)\s*return/);
});

test('reactor sabotage is thirty seconds on the server', () => {
  assert.match(server, /G\.react\s*=\s*\{\s*end\s*:\s*t\s*\+\s*30000/);
});

test('client loops the reactor alarm and stops it when resolved', () => {
  assert.match(client, /if\(name==='sabotage'\)a\.loop=true/);
  assert.match(client, /stopSound\('sabotage'\);reactorBeepAt=0/);
});

test('client lobby requires four players', () => {
  assert.match(client, /En az 4 oyuncu gerek/);
});

test('station includes laboratory and living quarters', () => {
  assert.match(fs.readFileSync(path.join(root, 'map-layouts.js'), 'utf8'), /'Laboratuvar'/);
  assert.match(fs.readFileSync(path.join(root, 'map-layouts.js'), 'utf8'), /'Yaşam Alanları'/);
  assert.match(client, /'Laboratuvar'/);
  assert.match(client, /'Yaşam Alanları'/);
});

test('old six-hat and five-visor profile schema remains supported', () => {
  assert.match(server, /l\.h<6/);
  assert.match(server, /l\.v<5/);
  assert.match(client, /Math\.max\(0,Math\.min\(5,l\.h\)\)/);assert.match(client, /Math\.max\(0,Math\.min\(4,l\.v\)\)/);
});

test('account system uses hashed passwords and no email verification', () => {
  assert.match(server, /crypto\.scryptSync/);
  assert.match(server, /api\/account\/register/);
  assert.doesNotMatch(server, /emailVerification|verifyEmail|sendVerification/);
});
test('Supabase persistent storage adapter and schema exist', () => {
  const storage = fs.readFileSync(path.join(root, 'storage.js'), 'utf8');
  assert.match(storage, /SUPABASE_URL/);
  assert.match(storage, /ky_records/);
  assert.ok(fs.existsSync(path.join(root, 'supabase-schema.sql')));
});
test('15 astronaut suit variants and wardrobe exist', () => {
  assert.match(client, /const SKINS=\[/);
  assert.match(client, /Karakter dolabı/);
  assert.match(client, /skin\|\|0/);
});
test('new sabotage and mission minigames are present', () => {
  assert.match(server, /m\.t==='oxygen'/);
  assert.match(server, /m\.t==='cameras'/);
  assert.match(client, /if\(type===9\)/);
  assert.match(client, /if\(type===8\)/);
});

test('expanded station has four additional named rooms', () => {
  for (const name of ['Hava Kilidi','Gözlem Güvertesi','Biyoloji Serası','Kargo Ek Deposu']) { assert.match(fs.readFileSync(path.join(root, 'map-layouts.js'), 'utf8'), new RegExp(name)); assert.match(client, new RegExp(name)); }
});

test('production requires a stable AUTH_SECRET and TURN config is environment driven', () => {
  assert.match(server, /AUTH_SECRET.*NODE_ENV==='production'/);
  assert.match(server, /api\/rtc-config/);
  assert.match(server, /TURN_URL/);
});

test('client cannot submit authoritative XP or career stats', () => {
  assert.match(server, /İstemci kaynaklı istatistik güncellemesi devre dışı/);
  assert.doesNotMatch(client, /api\('\/api\/account\/stats'/);
});

test('Redis optional presence leases and modern Supabase secret key are supported', () => {
  const storage = fs.readFileSync(path.join(root, 'storage.js'), 'utf8');
  assert.match(server, /ky:presence:/);
  assert.match(storage, /SUPABASE_SECRET_KEY/);
  assert.match(storage, /SUPABASE_SERVICE_ROLE_KEY/);
});

test('account bearer token is bound to Socket.IO sessions', () => {
  assert.match(server, /io\.use\(async \(socket,next\)/);
  assert.match(server, /socketTokenUser/);
  assert.match(server, /G\.players\[id\]\.account=socket\.data\.account/);
});

test('server persists authoritative match results with an idempotency ledger', () => {
  assert.match(server, /matchId:crypto\.randomUUID\(\)/);
  assert.match(server, /async function recordMatchResults/);
  assert.match(server, /match:'?\+G\.matchId/);
  assert.match(server, /resultRecordedAt/);
});

test('friend requests and persistent room invitations are implemented', () => {
  assert.match(server, /api\/account\/friends\/requests/);
  assert.match(server, /api\/account\/invites/);
  assert.match(client, /data-room-invite/);
});

test('Redis room snapshots restore room state after process restart', () => {
  assert.match(server, /async function persistRoom/);
  assert.match(server, /async function restoreRedisRooms/);
  assert.match(server, /ky:room:/);
});

test('CCTV feed is server-authorized and shown in the client HUD', () => {
  assert.match(server, /m\.t==='cctv'/);
  assert.match(server, /cameraFeed/);
  assert.match(client, /cctvPanel/);
});


test('v2.6 account systems and reporting endpoints exist', () => {
  assert.match(server, /api\/account\/leaderboard/);
  assert.match(server, /api\/account\/matches/);
  assert.match(server, /api\/account\/shop\/buy/);
  assert.match(server, /api\/reports/);
});

test('special crew roles and ghost task support exist', () => {
  for (const role of ['Doctor','Detective','Engineer','Security','Hacker']) assert.ok(server.includes(role));
  assert.match(server, /if\(m\.t==='task'\)/);
});

test('dynamic TURN shared-secret and Sentry hooks are configurable', () => {
  assert.match(server, /TURN_SHARED_SECRET/);
  assert.match(server, /SENTRY_DSN/);
});


test('V2.7 map presets and bot configuration are validated server-side', () => {
  assert.match(server, /\['orbital','cryos','nebula','derelict'\]/);
  assert.match(server, /botCount=Math\.min/);
  assert.match(server, /function botThink/);
  assert.match(client, /createMap/);
  assert.match(client, /createBots/);
});

test('match replays are stored and access is restricted to match participants', () => {
  assert.match(server, /replay:'\+G\.matchId/);
  assert.match(server, /api\/account\/replays\/:matchId/);
  assert.match(server, /Bu maçın tekrarına erişim iznin yok/);
  assert.match(client, /data-replay/);
});

test('moderation API requires ADMIN_TOKEN and provides report status workflow', () => {
  assert.match(server, /const adminToken=process\.env\.ADMIN_TOKEN/);
  assert.match(server, /app\.get\('\/api\/admin\/reports'/);
  assert.match(server, /app\.patch\('\/api\/admin\/reports\/:id'/);
  assert.ok(fs.existsSync(path.join(root,'public','admin.html')));
});

test('color accessibility, language selector and cosmetic equip endpoint exist', () => {
  assert.match(client, /sColorblind/);
  assert.match(client, /id="language"/);
  assert.match(server, /api\/account\/shop\/equip/);
  assert.match(server, /trail:q\.trail|trail:!!q\.trail/);
});


test('admin hardening includes lockout, request limits, origin checks and audit logging',()=>{
 assert.match(server,/adminAttempts/);assert.match(server,/adminRequests/);assert.match(server,/timingSafeEqual/);assert.match(server,/new URL\(req.get\('origin'\)\)/);assert.match(server,/async function adminAudit/);assert.match(server,/\/api\/admin\/audit/);assert.match(server,/\/api\/admin\/overview/);assert.match(server,/\/api\/admin\/users/);
});
test('sanctions validate existing account, duration, type and reason',()=>{
 assert.match(server,/Oyuncu hesabı bulunamadı/);assert.match(server,/Ceza süresi 0-43200 dakika/);assert.match(server,/Ceza nedeni en az 3 karakter/);assert.match(server,/caseId:crypto\.randomUUID\(\)/);
});


test('V3.1 admin login, eleven staff ranks and slash commands are server-authoritative',()=>{
  for(const role of ['project-management','curator','deputy-curator','community-manager','chief-admin','deputy-chief-admin','tester','senior-admin','server-admin','junior-admin','admin-assistant']) assert.ok(server.includes("'"+role+"'"),role);
  for(const route of ["/api/admin/login","/api/admin/me","/api/admin/roles","/api/admin/command","/adminlgu"]) assert.ok(server.includes(route),route);
  for(const command of ['/ban','/mute','/kick','/warn','/unban','/unmute','/userinfo','/role','/announce','/help']) assert.ok(server.includes("'"+command+"'"),command);
  assert.match(server,/Bütün admin komutları \/ ile başlamalıdır/);
  assert.match(client,/openAdminFromChat/);
  const panel=fs.readFileSync(path.join(root,'public','admin.html'),'utf8');
  assert.match(panel,/roleCreate/);assert.match(panel,/runCommand/);assert.match(panel,/api\/admin\/login/);
});


test('premium branding and admin shortcut are present and cache version is refreshed',()=>{
  assert.match(client,/entry-banner/);
  assert.match(client,/adminShortcut/);
  assert.match(client,/stopImmediatePropagation/);
  assert.match(fs.readFileSync(path.join(root,'public/icon.svg'),'utf8'),/Kör Yörünge/);
  assert.match(fs.readFileSync(path.join(root,'server.js'),'utf8'),/\['\/adminlgu','\/adminlgu\/'\]/);
});
test('V3.2 wardrobe persists locally and sanitizes account cosmetics on server',()=>{
  assert.match(client,/wardrobeAccessories/);assert.match(client,/Görünüm bu cihazda kaydedildi/);assert.match(server,/old\.owned\.filter/);assert.doesNotMatch(server,/if\(p\.cosmetics&&typeof p\.cosmetics==='object'\)a\.cosmetics=p\.cosmetics/);
});
test('admin command set includes online, room inspection and warning history',()=>{
  for(const command of ['/online','/roominfo','/warnings'])assert.ok(server.includes("'"+command+"'"),command);
  assert.match(server,/Çevrimiçi:/);assert.match(server,/Aktif odalar:/);
});
test('RP lobby chat supports /me and /do with distinct rendering',()=>{
  assert.match(server,/kind='me'/);assert.match(server,/kind='do'/);assert.match(client,/rp-action/);assert.match(client,/rp-do/);
});
test('server and admin inline JavaScript parse without syntax errors',()=>{
  assert.doesNotThrow(()=>new vm.Script(server));
  const panel=fs.readFileSync(path.join(root,'public','admin.html'),'utf8');
  const scripts=[...panel.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length>0,'admin panel inline script exists');
  for(const item of scripts)assert.doesNotThrow(()=>new vm.Script(item[1]));
});

test('V4.0 modern hybrid foundation applies responsive premium UI and refreshes app shell',()=>{
 assert.match(client,/<body class="v4-modern">/);
 assert.match(client,/V4\.0\.0/);
 assert.match(client,/prefers-reduced-motion:reduce/);
 assert.match(client,/focus-visible/);
 assert.match(server,/const APP_VERSION='4\.0\.0';/);
 assert.match(fs.readFileSync(path.join(root,'public/sw.js'),'utf8'),/kor-yorunge-shell-v400/);
});


test('V4 lobby readiness is server-authoritative and visible to all room members',()=>{
 assert.match(server,/socket\.on\('lobbyReady',value=>/);
 assert.match(server,/p\.ready=value===true/);
 assert.match(server,/ready:!!q\.ready/);
 assert.match(server,/p\.ready=false/);
 assert.match(client,/id="readyToggle"/);
 assert.match(client,/Hazır: /);
 assert.match(client,/readyPct/);
 assert.match(client,/socket\?\.emit\('lobbyReady',!V\.players/);
 assert.match(client,/tag ready/);
});


test('V4 host cannot start until every connected human player is ready',()=>{
 assert.match(server,/humans\.some\(p=>!p\.ready\)/);
 assert.match(server,/emit\('lobbyStartBlocked'\)/);
 assert.match(client,/allReady=humans\.length>0&&ready===humans\.length/);
 assert.match(client,/projected<4\|\|!allReady/);
 assert.match(client,/lobbyStartBlocked/);
});

 
test('V4 expands emote wheel to 18 server-validated reactions with canvas feedback',()=>{
 assert.match(server,/m\.k<18/);
 assert.match(client,/const EMO=\[[^\]]*'🎵'\]/);
 assert.match(client,/emoteColors=\[/);
 assert.match(client,/old\.players\[pid\]\?\.emo!==p\.emo/);
 assert.match(client,/burst\(p\.x,p\.y-34/);
 assert.match(client,/#emo\{display:grid;grid-template-columns:repeat\(6/);
});

 
test('V4 friend requests and incoming room invites have working delegated click handlers',()=>{
 assert.match(client,/\$\('friendsList'\)\.onclick=\$\('friendRequests'\)\.onclick=async e=>/);
 assert.match(client,/data-accept=/);
 assert.match(client,/data-reject=/);
 assert.match(client,/data-room-invite=/);
 assert.match(client,/api\/account\/friends\/requests\//);
 assert.match(client,/api\/account\/invites\//);
});

 
test('V4 private messages require friendship, validate text and persist per conversation',()=>{
 assert.ok(server.includes("app.get('/api/account/messages/:username'"));
 assert.ok(server.includes("app.post('/api/account/messages/:username'"));
 assert.ok(server.includes('Mesajlaşmaq üçün əvvəlcə dost olmalısınız'));
 assert.ok(server.includes('.slice(0,500)'));
 assert.ok(server.includes("'dm:'+key+':'"));
 assert.ok(client.includes('data-message='));
 assert.ok(client.includes('openDirectMessages'));
 assert.ok(client.includes('sendDirectMessage'));
 assert.ok(client.includes('esc(m.text)'));
});

test('V4 friend list shows server-derived online presence',()=>{
 assert.match(server,/online:!!accountSockets\.get\(u\)\?\.connected/);
 assert.match(client,/friend-presence \$\{f\.online\?'online':'offline'\}/);
 assert.match(client,/f\.online\?'Çevrimiçi':'Çevrimdışı'/);
});

test('V4 private chats refresh automatically without overlapping requests',()=>{
 assert.match(client,/let dmRefreshBusy=false/);
 assert.match(client,/setInterval\(\(\)=>\{/);
 assert.match(client,/if\(activeDmPeer&&!\$\('dmPanel'\)\.hidden\)\{refreshDirectMessages\(\)/);
 assert.match(client,/friendsRefreshBusy=false/);
 assert.match(client,/document\.hidden/);
});

test('V4 friend profile endpoint is friend-gated and returns limited public fields',()=>{
 assert.match(server,/app\.get\('\/api\/account\/profile\/:username',authRequired/);
 assert.match(server,/Profilə baxmaq üçün əvvəlcə dost olmalısınız/);
 assert.match(server,/online:!!sock\?\.connected/);
 assert.match(server,/stats:\{level:/);
 assert.match(client,/id="m-player-profile"/);
 assert.match(client,/data-profile=/);
 assert.match(client,/openFriendProfile/);
});

test('V4 friend profiles render a safe astronaut preview and progression summary',()=>{
 assert.match(client,/profile-astronaut/);
 assert.match(client,/profile-hero/);
 assert.match(client,/profile-level/);
 assert.match(client,/Qələbə faizi/);
 assert.match(client,/Math\.max\(0,Math\.min\(14,Number\(look\.skin\)/);
 assert.match(client,/esc\(p\.displayName\)/);
 assert.match(client,/esc\(p\.username\)/);
});

test('V4 social emotes animate astronaut arm gestures in the world renderer',()=>{
 assert.match(client,/function bot\([^)]*emo=-1,time=0\)/);
 assert.match(client,/const gesture=emo===0/);
 assert.match(client,/const gestureWave=gesture\?Math\.sin\(time\/125\)/);
 assert.match(client,/p\.accessory\|\|0,p\.emo,t\)/);
});

test('leaderboard exposes bounded ranked data and safely renders rank and division',()=>{
 assert.match(server,/ranked:\{elo:Math\.max\(100,Math\.min\(4000/);
 assert.match(server,/division:String\(a\.ranked\?\.division\|\|'Bronz'\)\.slice\(0,16\)/);
 assert.match(client,/Mövsüm liderlik cədvəli/);
 assert.match(client,/esc\(x\.ranked\.division\)/);
 assert.match(client,/leaderboard-row/);
});

test('ranked matches require authenticated humans and reject bot-filled lobbies',()=>{
 assert.match(server,/o\.ranked===true&&!socket\.data\.account/);
 assert.match(server,/G\.cfg\.ranked&&\(humans\.length<4\|\|humans\.some\(p=>!p\.account\)\|\|G\.cfg\.bots>0\)/);
 assert.match(server,/rankedStartBlocked/);
 assert.match(client,/rankedStartBlocked/);
});


test('admin access is bound to player accounts and uses the logged-in account token',()=>{assert.match(server,/adminRole:ADMIN_ROLES\[a\.adminRole\]\?a\.adminRole:null/);assert.match(server,/const accountUser=tokenUser\(req\)/);assert.match(server,/account:true/);assert.match(server,/account\.adminRole=role/);assert.match(client,/id="adminShortcut" hidden/);assert.match(client,/const role=accountData\?\.adminRole/);assert.match(adminHtml,/localStorage\.getItem\('ky_account_token'\)/);assert.match(adminHtml,/Authorization:'Bearer '\+accountToken/);assert.match(adminHtml,/Ayrıca admin şifrəsi verilmir/);});
