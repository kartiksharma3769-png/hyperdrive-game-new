import { Run, fleet } from './src/sim.mjs';
import assert from 'node:assert/strict';
export function pilot(id, seed, policy = 'expert', dt = 1 / 120) {
  let events = {},
    g = new Run(id, seed, (k) => {
      events[k] = (events[k] || 0) + 1;
    });
  for (let i = 0; i < 510 / dt && !g.end; i++) {
    if (g.choice) g.choose(seed % 2);
    let x = g.escape ? g.gate : g.boss?.x || Math.sin(g.time * 1.6) * 210;
    if (g.warn) x = g.warn.target.x;
    let shield = !!g.warn && g.next - g.time < (policy === 'expert' ? 0.29 : 2.5);
    if (g.boss?.beam != null && g.boss.laser < 0.4 && policy === 'expert') shield = true;
    if (policy === 'idle') {
      x = 0;
      shield = false;
    }
    if (
      policy === 'expert' &&
      (!g.warn || g.next - g.time > 1) &&
      g.bullets.some((b) => Math.hypot(b.x - g.p.x, b.y - g.p.y) < 49)
    )
      g.rollNow(g.p.x > x ? -1 : 1);
    g.tick(dt, { x: Math.min(1, Math.max(-1, (x - g.p.x) / 65)), y: 0, shield, boost: false });
    assert.ok(
      Number.isFinite(g.hp + g.p.x + g.score + g.energy + g.p.y) &&
        g.energy >= 0 &&
        g.energy <= 100,
    );
  }
  assert.ok(g.end);
  return [g.end, Math.floor(g.time), g.alive.length, g.hp, g.score, events];
}
for (let p of ['normal', 'expert', 'idle']) {
  let freq = {};
  for (let j = 0; j < 7; j++)
    for (let i = 1; i <= 5; i++) {
      let r = pilot(j, i, p);
      freq[r[0]] = (freq[r[0]] || 0) + 1;
      if (!j && i === 1) console.log(p, r);
    }
  console.log(p, freq);
}
const final = new Run(0, 23, () => {});
final.time = 165;
final.downAt = 164.9;
final.shield = true;
final.boss = { phase: 2, hp: 5 };
final.warn = { target: final.allies[2] };
final.resolve();
assert.equal(final.next, 175);
assert.equal(final.deadline, 183);
assert.equal(Math.abs(final.gate), 145);
final.time = 175;
final.flare();
final.resolve();
assert.equal(final.next, Infinity);
console.log('Final rescue timing OK');
const neutral = { shield: false, boost: false, x: 0, y: 0 };
for (const route of [0, 1]) {
  const g = new Run();
  assert.equal(g.boost, false);
  g.time = 48.999;
  g.tick(1 / 120, neutral);
  assert.equal(g.choice, 'route');
  const frozen = g.time;
  g.tick(1 / 120, neutral);
  assert.equal(g.time, frozen);
  g.choose(route);
  g.tick(1 / 120, neutral);
  const a = g.tris[0];
  assert.equal(a.rescue, route === 0);
  a.x = g.p.x;
  a.y = g.p.y;
  g.energy = 8;
  g.tick(1 / 120, neutral);
  assert.equal(g.evac, route ? 0 : 12);
  assert.equal(g.collected, 1);
  assert.ok(g.energy >= 33);
  assert.equal(g.tris.length, 0);
  g.time = 85.999;
  g.tick(1 / 120, neutral);
  assert.equal(g.choice, 'weapon');
  g.choose(route);
  assert.equal(g.mod, route ? 'Twin fire' : 'Solar cell');
}
for (const [alive, x, perfect, expected] of [
  [5, 0, 3, 'Ultimate Guardian'],
  [5, 0, 1, 'Humanity restored'],
  [4, 0, 1, 'Last hope'],
  [2, 0, 0, 'Pyrrhic victory'],
  [5, 140, 0, 'Missed the gate'],
]) {
  const g = new Run();
  g.escape = true;
  g.deadline = 0.001;
  g.gate = 0;
  g.p.x = x;
  g.perfect = perfect;
  g.allies.forEach((a, i) => (a.alive = i < alive));
  g.tick(1 / 120, neutral);
  assert.equal(g.end, expected);
}
console.log('Route, pickup, pause, module and extraction checks passed');
