'use strict';
// Bounded A* on a 50-unit navigation grid; returns the next waypoint.
function nextWaypoint(start,goal,isWalkable,cell=50,maxNodes=1800){
 const key=(x,y)=>`${x},${y}`, snap=p=>({x:Math.round(p.x/cell),y:Math.round(p.y/cell)});
 const s=snap(start),g=snap(goal),open=[{...s,g:0,f:Math.abs(s.x-g.x)+Math.abs(s.y-g.y)}],came=new Map(),cost=new Map([[key(s.x,s.y),0]]),closed=new Set();
 const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];let found=null,n=0;
 while(open.length&&n++<maxNodes){open.sort((a,b)=>a.f-b.f);const cur=open.shift(),ck=key(cur.x,cur.y);if(closed.has(ck))continue;closed.add(ck);if(Math.hypot(cur.x-g.x,cur.y-g.y)<=1){found=cur;break;}
  for(const [dx,dy] of dirs){const x=cur.x+dx,y=cur.y+dy,k=key(x,y),step=dx&&dy?1.414:1,ng=cur.g+step;if(closed.has(k)||!isWalkable(x*cell,y*cell))continue;if(ng>=(cost.get(k)??Infinity))continue;cost.set(k,ng);came.set(k,ck);open.push({x,y,g:ng,f:ng+Math.hypot(x-g.x,y-g.y)});}
 }
 if(!found)return null;let k=key(found.x,found.y),prev=k;while(came.has(k)&&came.get(k)!==key(s.x,s.y)){prev=k;k=came.get(k);}const [x,y]=prev.split(',').map(Number);return {x:x*cell,y:y*cell};
}
module.exports={nextWaypoint};
