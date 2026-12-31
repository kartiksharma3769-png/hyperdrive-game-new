import assert from 'node:assert/strict';
import { Orbit, profile, purchase, settle } from './src/orbit.mjs';
const p = profile({ credits: -8, mods: [8, -4, null] });
assert.deepEqual(p.mods, [4, 0, 0]);
assert.equal(purchase(p, 1), false);
const times = [];
for (let id = 0; id < 7; id++)
  for (let gun = 0; gun < 3; gun++) {
    const save = profile({ gun, auto: id % 2 === 0 });
    for (let op = 0; op < 3; op++) {
      const g = new Orbit(id, op, save);
      for (let j = 0; j < 60 * 1200 && !g.end; j++) {
        if (g.choice) g.choose(1);
        const e = g.beacon || g.aim;
        g.tick(1 / 60, {
          x: e ? (Math.abs(e.dx) > 0.08 ? Math.sign(e.dx) : e.z < 0 ? 1 : 0) : 0,
          y: e && Math.abs(e.dy) > 0.08 ? -Math.sign(e.dy) : 0,
          boost: g.pulse > 0 && g.pulse < 0.44,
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
      times.push(Math.round(g.elapsed));
      console.log(id, gun, op, Math.round(g.elapsed), g.kills, g.hull);
      assert.ok(settle(g, save).credits > 0);
      assert.equal(settle(g, save), undefined);
      assert.equal(save.cleared, op + 1);
    }
    assert.ok(purchase(save, 0));
    assert.equal(profile(save).mods[0], 1);
  }
const idle = new Orbit(0, 0, profile({ auto: false }));
for (let n = 0; n < 6000; n++) idle.tick(1 / 60, {});
assert.equal(idle.end, 'Guardian down');
console.log('Campaign wins', times.length, 'seconds', Math.min(...times), Math.max(...times));
import { Flight, dot } from './src/flight.mjs';
const f = new Flight();
let inverted = false;
for (let i = 0; i < 800; i++) {
  f.steer(1 / 60, 0, -1, 1, false, null, 348, true);
  inverted ||= f.forward[2] < -0.99;
  assert(Math.abs(dot(f.up, f.forward)) < 1e-8);
}
assert(inverted && Math.hypot(...f.velocity) < 0.01);
const save = profile(),
  patrol = new Orbit(0, 3, save);
patrol.skip();
patrol.extract();
assert(!patrol.end);
patrol.cycle();
assert.equal(patrol.navigation, 1);
patrol.cycle();
patrol.cycle();
for (let j = 0; j < 60 * 1400 && !patrol.end && patrol.visits < 3; j++) {
  const v = patrol.aim || patrol.waypoint;
  patrol.tick(1 / 60, {
    x: v ? (Math.abs(v.dx) > 0.08 ? Math.sign(v.dx) : v.z < 0 ? 1 : 0) : 0,
    y: v && Math.abs(v.dy) > 0.08 ? -Math.sign(v.dy) : 0,
    boost: patrol.pulse > 0 && patrol.pulse < 0.44,
    shield:
      !(patrol.pulse > 0 && patrol.pulse < 0.44) &&
      ((patrol.danger > 0 && patrol.danger < 0.42) || patrol.volley?.left < 0.39),
    fire: !!patrol.target,
    missile: true,
  });
}
assert.equal(
  patrol.visits,
  3,
  JSON.stringify([
    patrol.end,
    patrol.visits,
    patrol.wave,
    patrol.kills,
    patrol.hp,
    patrol.waypoint?.d,
  ]),
);
patrol.extract();
assert(settle(patrol, save).win);
assert.equal(save.cleared, 0);
console.log('Free flight passed', patrol.kills);
import { Duel } from './src/duel.mjs';
import { impact } from './src/combat.mjs';
assert(impact([0, 0, 0], [0, 0, 50], [0, 0, 24], 1));
assert(!impact([0, 0, 0], [0, 0, 50], [5, 0, 24], 1));
for (const sign of [-1, 1]) {
  const roll = new Orbit(0, 0, profile());
  roll.skip();
  roll.rollNow(sign);
  for (let n = 0; n < 65; n++) roll.tick(1 / 120, {});
  assert(roll.flight.origin[0] * sign > 30);
}
for (const shield of [true, false]) {
  const hit = new Orbit(0, 0, profile());
  hit.skip();
  hit.belt = [{ pos: hit.flight.point(0, 0, 6), spin: 1, size: 8 }];
  hit.tick(1 / 120, { shield });
  assert.equal(hit.hp, shield ? 100 : 94);
  assert.equal(hit.belt.length, 0);
}
const duel = new Duel(0);
duel.time = 3;
duel.flare = 0.05;
for (let i = 0; i < 8; i++) duel.tick(1 / 120, [{ shield: true }, {}]);
assert.deepEqual(
  duel.views.map((g) => g.hp),
  [100, 76],
);
for (const bot of [true, false]) {
  const game = new Duel(1, bot);
  for (let i = 0; i < 44000 && !game.end; i++) game.tick(1 / 120, [{}, {}]);
  assert(game.end);
  assert(game.time >= 362 && game.time < 362.02);
  assert(game.round >= 5);
  if (!bot) assert.equal(game.end, 'Draw');
  const t = game.time;
  game.tick(0.1, [{}, {}]);
  assert.equal(t, game.time);
  console.log(bot ? 'AI' : 'Local', game.end, Math.round(t));
}
for (let op = 0; op < 3; op++) {
  const g = new Orbit(0, op, profile());
  g.skip();
  g.wave = g.total - 1;
  g.beacon = null;
  g.spawn();
  const boss = g.foes[0];
  assert(boss.boss);
  for (let phase = 1; phase <= 2; phase++) {
    g.blast(boss, 1e5);
    assert.equal(boss.stage, phase);
    const hp = boss.hp;
    g.blast(boss, 1e5);
    assert.equal(boss.hp, hp);
    for (const e of [...g.foes]) if (!e.boss) g.blast(e, 1e5);
  }
  g.blast(boss, 1e5);
  assert.equal(g.foes.length, 0);
  g.tick(1 / 60, {});
  assert(!g.end);
}
assert(Math.min(...times) > 300);
console.log('Boss damage gates and campaign duration passed');
