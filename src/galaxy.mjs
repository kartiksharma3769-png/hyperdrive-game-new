export const systems=[
  {name:'Solace',color:'#69eaff',ports:['Solace Yard','Nadir Spindle','Helix Reach'],cargo:'Trauma kits',line:'Mira · Our rescue crews are down to their last medical packs. Can you run the blockade?'},
  {name:'Iona',color:'#d69aff',ports:['Vesper Nine','Frostline','Blue Vault'],cargo:'Reactor cells',line:'Ishaan · The heaters are offline at the glacier colony. Get these cells there before the pipes freeze.'},
  {name:'Ember',color:'#ffb66a',ports:['Ashwatch','Cinder Pier','Pyre Relay'],cargo:'Signal cores',line:'Vale · Three pilots are still missing. With those cores we can restart the search array.'}
]
export const portName=n=>systems[Math.floor(n/3)].ports[n%3]
export function route(from,to,contract){
  if(![from,to].every(n=>Number.isInteger(n)&&n>=0&&n<9)||from===to)return null
  const sector=Math.floor(to/3),warp=Math.floor(from/3)!==sector
  return {from,to,sector,warp,contract,stage:0,left:warp?47:34,reward:warp?320:190,
    cargo:systems[sector].cargo,units:10,limit:warp?47:34}
}
function gate(g){
  const v=g.route,i=v.stage,last=i===(v.warp?3:2)
  const turn=(v.to%2?-1:1), bank=(v.to%3-1)*.09
  const pos=g.flight.point(turn*[.13,-.42,.39,-.19][i],[.04,.16,-.12,.06][i]+bank,[1150,1450,1550,1640][i])
  g.beacon={name:last?portName(v.to):v.warp&&!i?'Warp gate':'Relay '+(i+1),pos,route:true}
  if(last)g.hubs[v.to%3].pos=pos
  g.objective=last?'Dock at '+portName(v.to):'Fly through '+g.beacon.name
  g.view()
}
export function depart(g,v){
  g.route={...v}
  g.burst=0
  g.navigation=v.to%3
  g.hubs.forEach((h,i)=>{h.name=systems[v.sector].ports[i];h.pos=g.flight.point(1.6+i,.1*i,4800)})
  gate(g)
}
export function navigate(g,dt){
  const v=g.route
  if(v.contract){
    v.left=Math.max(0,v.left-dt)
    v.units=Math.min(v.units,Math.ceil(10*g.hp/g.max))
    if(!v.left){g.end='Delivery expired';return}
  }
  if(g.flight.project(g.beacon.pos).d>=74)return
  if(v.stage===(v.warp?3:2)){
    g.landing=2
    g.objective='Docking at '+portName(v.to)
    g.boost=false
    g.emit('wave','Docking clearance granted. Engines to idle.')
    return
  }
  if(!v.stage && v.warp){g.transit=2.6;g.emit('gate',1)}
  v.stage++
  gate(g)
}
export function dock(g,p){
  const v=g.route
  if(!v||g.paid||!g.end)return
  g.paid=true
  const landed=['Delivery complete','Docked'].includes(g.end)
  if(landed)p.port=v.to
  const credits=landed&&v.contract?Math.floor(v.reward*v.units/10):0
  const xp=credits?120:0
  p.credits+=credits
  p.xp+=xp
  return {landed,credits,xp}
}
