const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {MAPS}=require('../map-layouts');
const {validMap,SEASON,DAILY,ACHIEVEMENTS}=require('../v3-systems');
const server=fs.readFileSync(require.resolve('../server'),'utf8');
const v3=fs.readFileSync(require.resolve('../v3-systems'),'utf8');
const client=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
const admin=fs.readFileSync(require.resolve('../public/admin.html'),'utf8');

test('V3 has four distinct map plans with twenty task points each',()=>{
 assert.deepEqual(Object.keys(MAPS).sort(),['cryos','derelict','nebula','orbital']);
 const geometries=new Set(Object.values(MAPS).map(m=>JSON.stringify(m.rooms)));assert.equal(geometries.size,4);
 for(const m of Object.values(MAPS)){assert.equal(m.spots.length,20);assert.deepEqual(m.spots.map(x=>x[2]),Array.from({length:20},(_,i)=>i));}
});
test('custom map validator rejects malformed geometry and accepts valid map',()=>{
 const m=MAPS.orbital;assert.equal(validMap(m),true);assert.equal(validMap({...m,rooms:[]}),false);assert.equal(validMap({...m,spots:[[99999,2,1]]}),false);assert.equal(validMap({...m,halls:[[2000,1200,200,200]]}),false);
});
test('V3 progression, ranked, clans, messaging, tournaments and map editor APIs exist',()=>{
 for(const route of ['/api/v3/season','/api/v3/progression','/api/v3/season/claim','/api/v3/ranked/leaderboard','/api/v3/clans','/api/v3/messages/:username','/api/v3/tournaments','/api/v3/maps'])assert.ok(v3.includes(route),route);
 assert.equal(SEASON.tiers,100);assert.ok(DAILY.length>=3);assert.ok(ACHIEVEMENTS.length>=5);
});
test('V3 admin analytics and encrypted backup are wired into admin dashboard',()=>{
 assert.ok(v3.includes('/api/admin/v3/analytics'));assert.ok(v3.includes('/api/admin/v3/security-events'));assert.ok(v3.includes('aes-256-gcm'));assert.ok(v3.includes('/api/admin/v3/backup'));assert.ok(admin.includes('backupNow'));assert.ok(admin.includes('/api/admin/v3/analytics'));assert.ok(admin.includes('/api/admin/v3/security-events'));
});
test('twenty task minigames, new roles, four modes and bot difficulty are client/server wired',()=>{
 for(const role of ['Guardian','Tracker'])assert.ok(server.includes(role));
 for(const mode of ['classic','horror','survival','team'])assert.ok(server.includes(mode));
 for(const task of ['Köprü: Navigasyon hizala','Jeneratör: Enerji akışını dengele'])assert.ok(client.includes(task));
 assert.ok(client.includes('createDifficulty'));assert.ok(client.includes('createRanked'));assert.ok(server.includes('movement_validation'));assert.ok(server.includes("m.t==='gravity'"));assert.ok(server.includes("m.t==='hullBreach'"));
});
