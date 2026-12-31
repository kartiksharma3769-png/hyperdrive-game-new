import assert from 'node:assert/strict'
import {Orbit,profile} from './src/orbit.mjs'
import {backdropRocks} from './src/belt.mjs'
for(const story of [true,false]){
  for(let ship=0;ship<7;ship++){
    const g=new Orbit(ship,0,{...profile({}),story})
    const seen=new Set()
    for(let frame=0;frame<60*90 && !g.wave;frame++){
      seen.add(g.checkpoint)
      g.tick(1/60,{boost:true})
      if(frame===60){
        const near=g.rocks.length
        backdropRocks(g,false)
        const total=g.rocks.length
        assert.ok(total>near)
        backdropRocks(g,false)
        assert.equal(g.rocks.length,total)
        backdropRocks(g,true)
        assert.ok(g.rocks.length<total && g.rocks.length>near)
      }
    }
    assert.deepEqual([...seen],[1,2,3])
    assert.ok(g.freighter && g.wave===1 && g.hp>0)
    assert.match(g.objective,/Save Meridian/)
  }
}
console.log('All seven ships passed both belt routes, debris budgets and rescue handoff')
for(const auto of [true,false]){
  const g=new Orbit(0,0,{...profile({auto}),story:true,guided:true})
  g.skip()
  g.burst=1.2
  g.tick(1/120,{})
  assert.ok(g.boost)
  for(let n=0;n<120*80&&!g.arrival;n++)g.tick(1/120,{})
  assert.equal(g.arrival,4)
  assert.equal(g.foes.length,0)
  if(auto)g.skip()
  for(let n=0;n<500&&!g.briefing;n++)g.tick(1/120,{})
  assert.ok(g.briefing && g.foes.length && g.allies.length)
  const t=g.time
  g.tick(1/60,{fire:true})
  assert.equal(g.time,t)
  g.briefing=false
  g.tick(1/60,{fire:true})
  assert.ok(g.time>t && g.gunCd>0 && g.wave===1)
}
console.log('Boost tap, arrival, skip, briefing freeze and combat resume passed')
