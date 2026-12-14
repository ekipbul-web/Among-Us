const test=require('node:test');
const assert=require('node:assert/strict');
const {MAPS,getMap}=require('../map-layouts');
const {nextWaypoint}=require('../pathfinding');
const fs=require('node:fs');
const server=fs.readFileSync(require.resolve('../server'),'utf8');
const client=fs.readFileSync(require.resolve('../public/index.html'),'utf8');

test('four map layouts have unique geometry and all task locations are walkable',()=>{
 const ids=Object.keys(MAPS);assert.deepEqual(ids.sort(),['cryos','derelict','nebula','orbital']);
 const signatures=new Set(ids.map(id=>JSON.stringify(getMap(id).rooms)));assert.equal(signatures.size,4);
 for(const id of ids){const m=getMap(id),areas=[...m.rooms.map(r=>r.slice(1)),...m.halls];const inside=(x,y)=>areas.some(r=>x>=r[0]&&y>=r[1]&&x<=r[0]+r[2]&&y<=r[1]+r[3]);const walk=(x,y)=>[-11,11].every(a=>[-11,11].every(b=>inside(x+a,y+b)));assert.equal(m.spots.length,20);for(const [x,y] of m.spots){assert.ok(inside(x,y),`${id} task point ${x},${y}`);assert.ok(nextWaypoint({x:m.table[0],y:m.table[1]},{x,y},walk,50),`${id} task unreachable ${x},${y}`)}assert.ok(inside(...m.table));}
});

test('A* finds a route around a blocked cell',()=>{
 const wall=(x,y)=>!(x===2&&y<4&&y>0);const wp=nextWaypoint({x:0,y:0},{x:200,y:0},wall,50);assert.ok(wp);assert.notDeepEqual(wp,{x:50,y:0});
});

test('server uses map-aware collision, A* bot routes, appeals and sanctions',()=>{
 assert.match(server,/nextWaypoint\(p,/);assert.match(server,/walk\(x,y,G\.cfg\.mapId\)/);assert.match(server,/\/api\/account\/appeals/);assert.match(server,/\/api\/admin\/appeals/);assert.match(server,/\/api\/admin\/sanctions/);assert.match(server,/sanction:'\+socket\.data\.account/);
});

test('client loads distinct map layouts and includes EN task translations',()=>{
 assert.match(client,/const MAP_LAYOUTS=/);assert.match(client,/applyMapLayout\(s\.mapId/);assert.match(client,/Main Control: Calibrate sensor/);assert.match(client,/Kriyo Üssü/);assert.match(client,/data-appeal-submit/);assert.match(client,/id=\"accAppeals\"/);
});
