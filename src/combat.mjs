import { add, dot } from './flight.mjs';
import { clamp } from './sim.mjs';
// Solve for the earliest positive time at which a constant-speed bolt
// can reach a moving target. Once fired the bolt never changes course.
export function shoot(g, target, damage, heavy = false, speed = 2050, source = null) {
  const f = g.flight;
  const pos = source || add(add(f.origin, f.right, g.barrel ? -3 : 3), f.up, -1);
  g.barrel = !g.barrel;
  let v = f.forward;
  if(!target && (g.retX||g.retY)){
    const ray=add(add(f.forward,f.right,g.retX),f.up,-g.retY)
    v=ray.map(x=>x/Math.hypot(...ray))
  }
  if (target) {
    const d = add(target.pos, pos, -1),
      u = target.v || [0, 0, 0];
    const a = speed * speed - dot(u, u),
      b = dot(d, u);
    const t = (b + Math.sqrt(b * b + a * dot(d, d))) / a;
    const aim = add(d, u, t);
    v = aim.map((x) => x / (Math.hypot(...aim) || 1));
  }
  g.bolts.push({ pos, v: v.map((x) => x * speed), damage, heavy, age: 0, side: g.barrel ? 1 : -1 });
}
export function impact(a, b, p, r) {
  const delta = add(b, a, -1),
    rel = add(p, a, -1);
  const t = clamp(dot(delta, rel) / Math.max(0.000001, dot(delta, delta)), 0, 1);
  const gap = add(rel, delta, -t);
  return dot(gap, gap) <= r * r;
}
export function stepShots(g, dt, onHit) {
  g.bolts = g.bolts.filter((s) => {
    const last = s.pos;
    s.age += dt;
    s.pos = add(last, s.v, dt);
    for (const e of g.foes) {
      if (e.hp > 0 && impact(last, s.pos, e.pos, e.boss ? 54 : 16)) {
        onHit(e, s.damage);
        return false;
      }
    }
    return s.age < 1.35;
  });
}
