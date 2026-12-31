import assert from 'node:assert/strict';
import { Orbit, profile, purchase, settle } from './src/orbit.mjs';
const p = profile({ credits: -8, mods: [8, -4, null] });
assert.deepEqual(p.mods, [4, 0, 0]);
assert.equal(purchase(p, 1), false);
const times = [];
for (let id = 0; id < 1; id++)
  for (let gun = 0; gun < 2; gun++) {
    const save = profile({ gun, auto: id % 2 === 0 });
    for (let op = 0; op < 3; op++) {
      const g = new Orbit(id, op, {...save,story:true});
      for (let j = 0; j < 60 * 2400 && !g.end; j++) {
        if(g.choice)g.choose(g.choice==='dock'?gun:1);
        if(g.job?.kind==='storm'){g.tick(1/60,{shield:g.job.impact<.4});continue}
        const e = g.beacon || g.aim;
        g.tick(1 / 60, {
          brake:g.job?.kind==='hack'&&e.d<122,
          x: e ? (Math.abs(e.dx) > 0.08 ? Math.sign(e.dx) : e.z < 0 ? 1 : 0) : 0,
          y: e && Math.abs(e.dy) > 0.08 ? -Math.sign(e.dy) : 0,
          boost: (g.job?.kind==="pods" && e.angle<.2) || g.pulse > 0 && g.pulse < 0.44,
          shield:
            !(g.pulse > 0 && g.pulse < 0.44) &&
            ((g.danger > 0 && g.danger < 0.42) || g.volley?.left < 0.39),
          fire: !!g.target,
          missile: g.lock === 1,
        });
        assert(Number.isFinite(g.hp + g.energy + g.weapon + g.thrust + g.pitch + g.yaw));
      }
      assert.equal(
        g.end,
        'Sector secure',
        JSON.stringify([id, gun, op, g.end, g.hp, g.hull, g.kills]),
      );
      assert.equal(g.contracts,gun?0:3);
      times.push(Math.round(g.elapsed));
      console.log(id, gun, op, Math.round(g.elapsed), g.kills, g.hull);
      assert.ok(settle(g, save).credits > 0);
      assert.equal(settle(g, save), undefined);
      assert.equal(save.cleared, op + 1);
    }
}
// Right stick aims off-axis without turning the ship.
const aim=new Orbit(0,0,{auto:false})
aim.skip()
aim.beacon=null
aim.fighter(0,120,'Striker')
aim.foes[0].pos=aim.flight.point(Math.atan(.48),0,380)
aim.tick(1/120,{aimX:1,fire:true})
assert.equal(aim.foes[0],aim.target)
assert(aim.bolts[0].v[0]>500)
assert.deepEqual(aim.flight.forward,[0,0,1])
aim.tick(1/120,{})
assert.equal(aim.target,null)
for(const wave of [2,6]){
  const g=new Orbit(1,0,{story:true})
  g.wave=wave
  g.choice='dock'
  g.choose(0)
  g.skip()
  g.job.left=.004
  g.tick(1/120,{})
  assert(!g.job && g.foes.length>0 && !g.contracts)
}
console.log('Aim and contract timeout recovery passed')
