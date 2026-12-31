import { debris } from './flight.mjs'
export const lengths=[20,20,19]
const docks=[2,6,10,14,17]
export const rivals=['Vesper','Talon','Morrow']
export function storyScene(g){
  const name=rivals[g.op]
  const scenes=[
    ['The missing crew', 'Three lifeboats drifted clear of Meridian. Their oxygen lasts 28 seconds. Bring them back and I can send a wingmate. Or go after the raiders now.', 'Rescue crew', 'Take armour'],
    ['Silent running', (g.rescued?'Your wingmate found a gap in their patrol. ':'The patrol is closing in. ')+'Slip inside the listening post. Brake within 150 m and stay off the trigger for three seconds to steal their jammer keys.', 'Infiltrate', 'Take repairs'],
    ['The false signal', (g.keysStolen?'The keys worked. Their jammers are blind. ':'We still have to hunt their jammers. ')+name+' is tracing Meridian. Escort the freighter for three battles or draw fire with a decoy and face an extra ace.', 'Escort', 'Send decoy'],
    ['Burn corridor', (g.escorted?'Meridian is through. ':'The decoy bought us a window. ')+'The storm is about to hit. Time your shields against six shock fronts and I can charge your missiles faster.', 'Ride storm', 'Take cover'],
    ['Last transmission', name+' has stolen our flight codes. Kill the ace before the flagship arrives. '+(g.rescued?'The crew you saved are still on your wing.':'I can still patch your hull from here.'), 'Overcharge guns', 'Repair hull']
  ]
  return scenes[docks.indexOf(g.wave)]
}
export function docking(g){
  if(!g.story || !docks.includes(g.wave))return false
  g.choice='dock'
  g.flight.velocity=[0,0,0]
  g.energy=g.thrust=100
  g.shield=g.boost=false
  return true
}
function marker(g){
  const i=g.job.count
  g.beacon={name:g.job.kind==='pods'?'Lifeboat '+(i+1):'Listening post',special:true,
    pos:g.flight.point([.27,-.64,.83][i],[.12,-.21,.32][i],g.job.kind==='pods'?840:1300)}
  if(g.job.kind==="hack")g.hubs[1].pos=g.beacon.pos
  g.view()
}
export function leaveDock(g,first){
  if(g.choice!=='dock')return
  g.choice=null
  g.intro=1.6
  const i=docks.indexOf(g.wave)
  if(i===2){
    g.escorted=first
    g.decoy=!first
    g.hull=100
  }else if(!first){
    g.hp=Math.min(g.max,g.hp+50)
    if(i===0){g.hp+=25;g.max+=25}
  }else if(i===4)g.overcharge=true
  else{
    const kind=['pods','hack','','storm'][i]
    g.job={kind,left:[28,32,0,36][i],count:0,hold:0,impact:6}
    g.objective=['Recover three lifeboats','Brake near the listening post','','Survive six shock fronts'][i]
    if(i!==3)marker(g)
    return
  }
  g.spawn()
}
export function finishJob(g,success){
  const k=g.job.kind
  let outcome='Signal lost · Interceptors inbound'
  if(success){
    g.score+=1500
    g.contracts++
    if(k==='pods'){g.rescued=true;g.perks|=4;outcome='Crew saved · Wingmate online'}
    if(k==='hack'){g.keysStolen=true;outcome='Keys stolen · Jammers disabled'}
    if(k==='storm'){g.perks|=1;outcome='Storm cleared · Fast missiles'}
  }
  g.job=null
  g.beacon=null
  g.spawn()
  g.emit('wave',outcome)
}
export function tickJob(g,dt,u){
  const j=g.job
  j.left-=dt
  if(j.kind==='storm'){
    if(j.impact>1 && j.impact-dt<=1)g.emit("alert")
    j.impact-=dt
    if(j.impact<=0){
      if(!g.shield&&!g.safe&&!g.boost){
        g.hit(23)
        if(g.end)return
      }else g.emit('parry')
      j.impact=6
      if(++j.count===6)return finishJob(g,true)
    }
    return
  }
  if(j.left<=0)return finishJob(g,false)
  const d=g.flight.project(g.beacon.pos).d
  if(j.kind==='pods' && d<95){
    g.emit('gate',++j.count)
    if(j.count===3)return finishJob(g,true)
    marker(g)
  }else if(j.kind==='hack'){
    j.hold=d<150&&g.speed<45&&!u.fire&&!u.missile?j.hold+dt:0
    if(j.hold>=3)return finishJob(g,true)
  }
}
export function storyHint(g){
  const j=g.job
  if(!j)return ''
  if(j.kind==='storm')return 'SHIELD IN '+j.impact.toFixed(1)+'s  /  '+j.count+' OF 6'
  return (j.kind==='pods'?'SOS  '+j.count+' / 3   ·   BOOST':'BRAKE <150 M   ·   '+Math.floor(j.hold*100/3)+'%')+'   /   '+Math.ceil(j.left)+'s'
}
export function storyWave(g){
  if(!g.story)return
  if([4,8,12,15,18].includes(g.wave))g.belt=debris(g.flight)
  if(g.wave===18){
    const rival=g.foes[0]
    rival.role='Ace'
    rival.callsign=rivals[g.op]
    rival.hp=rival.max=1200+g.op*150
    g.objective='Hunt '+rival.callsign+' · Rogue ace'
  }
  if(g.wave>10&&g.wave<=13){
    if(g.decoy){g.fighter(6,485,'Ace');g.objective='Lead the aces away'}
    else g.objective='Defend Meridian · '+(g.wave-10)+' / 3'
  }
}
