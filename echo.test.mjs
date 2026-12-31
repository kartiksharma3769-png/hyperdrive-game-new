import assert from 'node:assert/strict';
import { Orbit, profile, settle } from './src/orbit.mjs';
import { countEcho } from './src/echo.mjs';
const save = profile();
for (let op = 0; op < 3; op++) {
  const signals = [];
  const game = new Orbit(0, op, save, (k, a) => {
    if (k === 'decoded') signals.push(a);
  });
  for (let i = 0; i < 72000 && !game.end; i++) {
    if (game.choice) {
      const frozen = game.time;
      game.tick(1 / 60, {});
      assert.equal(frozen, game.time);
      game.choose(0);
      game.choose(1);
    }
    const e = game.beacon || game.foes.find((e) => e.role === 'Courier') || game.aim;
    const evade = game.pulse > 0 && game.pulse < 0.4;
    game.tick(1 / 60, {
      x: e ? (Math.abs(e.dx) > 0.08 ? Math.sign(e.dx) : e.z < 0 ? 1 : 0) : 0,
      y: e && Math.abs(e.dy) > 0.08 ? -Math.sign(e.dy) : 0,
      boost: evade || (!!game.beacon?.echo && e.z > 0.95),
      shield: !evade && ((game.danger > 0 && game.danger < 0.32) || game.volley?.left < 0.27),
      missile: true,
      fire: !!game.target,
    });
  }
  console.log(op, signals, game.end, game.elapsed, game.perks);
  assert.equal(game.end, 'Sector secure');
  assert.equal(game.perks, 7);
  assert.equal(signals.length, 3);
  settle(game, save);
  assert.equal(countEcho(save.echoes), (op + 1) * 3);
}
assert.equal(profile(JSON.parse(JSON.stringify(save))).echoes, 511);
assert.equal(new Orbit(2, 0, save).perks, 4);
assert.equal(new Orbit(1, 0, profile({ echoes: -1 })).perks, 0);
const failure = new Orbit(0, 0, profile());
failure.skip();
failure.wave = 1;
failure.next = 0.01;
failure.beacon = null;
failure.tick(0.02, {});
failure.choose(0);
for (let i = 0; i < 860; i++) failure.tick(1 / 60, { brake: true });
assert.equal(failure.trial, null);
assert(!failure.beacon.echo);
assert.equal(failure.echoes, 0);
console.log('Echo archive and failed intercept recovery passed');
