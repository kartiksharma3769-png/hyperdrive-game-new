// Metres, seconds, +Z forward. Rotate an orthonormal basis in local space so
// vertical loops never hit a pitch clamp or flip the controls at the poles.
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const d = Math.sqrt(dot(a, a)) || 1;
  return a.map((x) => x / d);
};
const limit = (v, n) => Math.min(n, Math.max(-n, v));
const lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const polar = (a, b) => [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
export class Flight {
  origin = [0, 0, 0];
  velocity = [0, 0, 86];
  forward = [0, 0, 1];
  right = [1, 0, 0];
  up = [0, 1, 0];
  yawRate = 0;
  pitchRate = 0;
  zoom = 1;
  point(a, b, d) {
    const [x, y, z] = polar(a, b);
    return add(add(add(this.origin, this.forward, d * z), this.right, d * x), this.up, d * y);
  }
  project(pos, sky = false) {
    const delta = sky ? pos : add(pos, this.origin, -1);
    const d = Math.max(0.001, Math.sqrt(dot(delta, delta)));
    const z = dot(delta, this.forward) / d,
      dx = dot(delta, this.right) / d,
      dy = dot(delta, this.up) / d;
    const x = (dx * 623.538 * this.zoom) / Math.max(0.04, z),
      y = 360 - (dy * 623.538 * this.zoom) / Math.max(0.04, z);
    return {
      x,
      y,
      d,
      dx,
      dy,
      z,
      angle: Math.acos(limit(z, 1)),
      a: Math.atan2(delta[0], delta[2]),
      b: Math.asin(limit(delta[1] / d, 1)),
      inView: z > 0.05 && Math.abs(x) < 700 && y > -60 && y < 780,
    };
  }
  steer(dt, x, y, rate, boost, guide, cruise, brake) {
    const assist = guide && guide.angle < 0.32 && !x && !y ? 3.35 : 0;
    const response = 1 - Math.exp(-dt * (boost ? 6 : 14));
    this.yawRate += (x * rate + assist * (guide?.dx || 0) - this.yawRate) * response;
    this.pitchRate += (-y * rate * 0.89 + assist * (guide?.dy || 0) - this.pitchRate) * response;
    const yaw = this.yawRate * dt,
      pitch = this.pitchRate * dt;
    const f = add(add([0, 0, 0], this.forward, Math.cos(yaw)), this.right, Math.sin(yaw));
    this.forward = unit(add(add([0, 0, 0], f, Math.cos(pitch)), this.up, Math.sin(pitch)));
    this.right = unit(cross(this.up, this.forward));
    this.up = unit(cross(this.forward, this.right));
    const desired = this.forward.map((a) => a * (brake ? 0 : cruise / 3.6));
    this.velocity = lerp(
      this.velocity,
      desired,
      1 - Math.exp(-dt * (brake ? 6 : boost ? 2.3 : 3.7)),
    );
    this.origin = add(this.origin, this.velocity, dt);
    this.zoom += ((boost ? 0.83 : 1) - this.zoom) * (1 - Math.exp(-dt * 4));
    return Math.sqrt(dot(this.velocity, this.velocity)) * 3.6;
  }
}
export function system(f, op) {
  const names = ['Solace Yard', 'Nadir Spindle', 'Helix Reach'];
  const hubs = [
    [0.19, 0.05, op === 3 ? 1100 : 620],
    [-1.16, 0.48, 1830],
    [2.22, -0.61, 2140],
  ];
  return hubs.map(([a, b, d], i) => ({
    pos: f.point(a, b, d),
    id: i,
    name: names[i],
    color: ['#56edff', '#ffc165', '#bf95ff'][i],
  }));
}
export function pilotAI(g, e, dt) {
  const f = g.flight;
  const relative = add(e.pos, f.origin, -1),
    distance = Math.sqrt(dot(relative, relative));
  const dir = unit(relative);
  let side = unit(cross([0, 1, 0], dir));
  if (dot(side, side) < 0.01) side = f.right;
  const hp = e.hp / e.max,
    marked = g.target === e;
  const dodge = marked && g.lock > 0.6 && Math.sin(e.age * 1.9 + e.seed) > 0.5;
  const flank = e.role === 'Raider' || e.role === 'Ace',
    gunner = e.seed % 3 === 1;
  const range =
    e.role === 'Node'
      ? 235
      : e.role === 'Ace'
        ? 160
        : e.boss
          ? 435
          : gunner
            ? 370
            : flank
              ? 195
              : 265;
  const panic = hp < 0.3 && e.age % 7 < 2;
  const ambush = g.escorting && flank && g.freighter?.pos;
  const phase = e.boss ? Math.min(2, Math.floor(3 * (1 - hp))) : 0;
  e.tactic = e.boss
    ? ['GUARD', 'LANCE', 'OVERDRIVE'][phase]
    : panic
      ? 'BREAK'
      : dodge
        ? 'EVADE'
        : ambush
          ? 'RAID'
          : flank
            ? 'FLANK'
            : gunner
              ? 'SNIPE'
              : 'PURSUE';
  const radial = limit((range - distance) * 0.9, 100) + (panic && !e.boss ? 65 : 0);
  const sweep =
    (e.seed % 2 ? -1 : 1) *
    (e.boss
      ? 26 + phase * 17
      : e.role === 'Ace'
        ? 125
        : dodge
          ? 123
          : gunner
            ? 24
            : flank
              ? 82
              : 46);
  let desired = add(add([0, 0, 0], dir, radial), side, sweep);
  desired[1] += Math.sin(e.age * 1.35 + e.seed) * (dodge ? 50 : 16);
  if (ambush && !marked && distance > 230)
    desired = add(desired, unit(add(g.freighter.pos, e.pos, -1)), 42);
  // Attackers lead a moving pilot, but high-speed passes can break pursuit.
  desired = add(desired, f.velocity, e.boss ? 0.9 : marked ? 0.86 : 0.67);
  e.v = lerp(e.v || desired, desired, 1 - Math.exp(-dt * (dodge ? 5 : 2.7)));
  e.pos = add(e.pos, e.v, dt);
  e.lean = limit(dot(e.v, f.right) / 135, 1);
}
export function debris(f) {
  const rocks = Array.from({ length: 116 }, (_, i) => ({
    pos: f.point(i * 2.39996, Math.sin(i * 31) * 1.25, 145 + ((i * 137) % 1790)),
    spin: i * 2.4,
    size: 3 + ((i * 71) % 13),
  }));
  // Broad gaps keep the relay course passable at full boost.
  const giants=[
    [-.74,.20,315,91],[.76,-.03,345,96],[-.42,-.41,365,69],
    [.41,.42,390,44],[-.33,.09,612,75],[.59,-.19,594,69],
    [-.11,.32,800,80],[.06,-.33,814,86],[.49,.19,937,94],
    [-.62,-.05,1150,141],[.29,-.11,1520,90],[-.17,-.28,1370,112],
    [.19,.31,1750,145],[.72,.25,1500,135],[-.43,.39,1770,88],
    [-.57,.18,1970,295],[.62,.25,2220,310],[-.5,-.26,2350,260],
    [.56,-.24,2650,375],[-.37,.17,2910,292],[.1,.46,3170,425],
    [-.42,.22,3570,328],[.42,-.31,3950,320],[-.68,-.13,4050,450]
  ]
  giants.forEach(([a,b,d,size],i)=>{rocks[i]={pos:f.point(a,b,d),size,spin:i*2.15}})
  return rocks
}
