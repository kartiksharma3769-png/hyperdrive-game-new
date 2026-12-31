import assert from 'node:assert/strict'
import {Orbit,profile} from './src/orbit.mjs'
import {route,depart,dock} from './src/galaxy.mjs'
assert.equal(route(0,0,true),null)
for(let ship=0;ship<7;ship++)for(const to of [1,3,8]){
 const p=profile(),g=new Orbit(ship,3,p)
 depart(g,route(0,to,true))
 g.skip()
 let warp=false
 for(let i=0;i<60*60&&!g.end;i++){
   const prev=g.route.left, transit=g.transit
   const w=g.waypoint
   g.tick(1/60,{boost:true,x:w.angle>.29?w.dx:0,y:w.angle>.29?-w.dy:0})
   if(transit){warp=true;assert.equal(prev,g.route.left)}
 }
 console.log(ship,to,g.end,g.elapsed.toFixed(1),g.route.stage)
 assert.equal(g.end,'Delivery complete')
 assert.equal(warp,to>=3)
 assert.ok(dock(g,p).credits>0)
 assert.equal(p.port,to)
 assert.equal(dock(g,p),undefined)
}
const p=profile(),g=new Orbit(0,3,p)
depart(g,route(0,1,true));g.skip();g.route.left=.01;g.tick(.02,{})
assert.equal(g.end,'Delivery expired')
assert.equal(dock(g,p).credits,0)
assert.equal(p.port,0)
