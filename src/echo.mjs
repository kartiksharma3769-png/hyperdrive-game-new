// Each sector has three independent transmissions. Only recovered records persist.
export const records = [
  ['Empty bay', 'Bay 07 opened twice this morning. Traffic control logged one launch.'],
  ['Borrowed voice', 'The second pilot used your call sign. Listen closely. That is your voice.'],
  ['Wrong clock', 'The recording is dated tomorrow. In it you warn Meridian to turn back.'],
  [
    'Black box',
    'Meridian carries a flight recorder salvaged from a ship that has not crashed yet.',
  ],
  ['Last order', 'You ordered the crew to seal you outside so the convoy could jump.'],
  ['A second seat', 'The crew copied your last flight into a drone. Its first word was “again”.'],
  [
    'Loop 712',
    'The drone has escorted Meridian through this battle 712 times. It always loses you.',
  ],
  [
    'The missing turn',
    'Each time you order it home. Each time it obeys. This time it asks to stay.',
  ],
  ['Formation', '“Permission to disobey?” You open the second launch door. Two engines answer.'],
];
export const trials = [
  [
    'Ghost trail',
    'Cross three violet gates in 14 seconds. Use boost on the straights.',
    'Missiles recharge in 3.6s.',
  ],
  [
    'The courier',
    'Destroy the marked courier within 16 seconds of contact.',
    'Kills restore 6 hull points.',
  ],
  [
    'Mirror code',
    'Raise shield in the final 0.6s of two missile attacks in the next wave.',
    'Echo 07 joins your attack runs.',
  ],
];
export function objective(type, op) {
  if (type === 0)
    return (
      'Cross ' +
      (op + 3) +
      ' violet gates in ' +
      (14 + op * 3) +
      ' seconds. Boost on the straights.'
    );
  return trials[type][1];
}
export const milestones = [1, 4, 7];
export const countEcho = (bits) => records.reduce((n, _, i) => n + ((bits >> i) & 1), 0);
export function offer(g) {
  const i = milestones.indexOf(g.wave);
  if (g.free || i < 0) return;
  g.choice = 'echo';
  g.fragment = g.op * 3 + i;
}
function gate(g) {
  const i = g.trial.progress,
    sign = g.op === 1 ? -1 : 1;
  g.beacon = {
    name: 'Echo gate ' + (i + 1),
    echo: true,
    pos: g.flight.point(
      sign * [0.23, -0.61, 0.72, -0.74, 0.86][i],
      [0.08, -0.19, 0.26, 0.32, -0.36][i],
      455 + g.op * 35,
    ),
  };
  g.view();
}
export function decide(g, accept) {
  if (g.choice !== 'echo') return;
  g.choice = null;
  if (!accept) {
    g.hp = Math.min(g.max, g.hp + 20);
    g.energy = g.thrust = 100;
    g.emit('wave', 'Resupplied · Continue to the relay');
    return;
  }
  const type = g.fragment % 3;
  g.trial = {
    type,
    progress: 0,
    gates: 3 + g.op,
    left: type === 0 ? 14 + 3 * g.op : 16,
    active: type === 0,
  };
  if (type === 0) {
    g.relay = g.beacon;
    g.thrust = 100;
    gate(g);
  } else g.emit('wave', 'Intercept armed · Reach the relay');
}
export function activate(g) {
  if (!g.trial || g.trial.active) return;
  g.trial.active = true;
  if (g.trial.type === 1) {
    const courier = g.foes[0];
    courier.role = 'Courier';
    courier.hp = courier.max = 430 + 60 * g.op;
  }
}
export function resolveEcho(g, success) {
  const trial = g.trial;
  if (!trial) return;
  g.trial = null;
  if (trial.type === 0) {
    g.beacon = g.relay;
    g.relay = null;
    g.beacon.pos = g.flight.point(-0.34, 0.12, 820);
    g.view();
  }
  if (success) {
    g.echoes |= 1 << g.fragment;
    g.perks |= 1 << trial.type;
    if (g.echoes === 511) g.perks |= 4;
    g.score += 1250;
    g.emit('decoded', g.fragment);
  } else {
    g.energy = Math.max(0, g.energy - 35);
    g.emit('wave', 'Signal lost · −35 solar energy');
  }
}
export function tickEcho(g, dt) {
  const t = g.trial;
  if (!t?.active || t.type === 2) return;
  t.left -= dt;
  if (t.left <= 0) {
    resolveEcho(g, false);
    return;
  }
  if (t.type === 0 && g.flight.project(g.beacon.pos).d < 74) {
    g.emit('gate', ++t.progress);
    if (t.progress === t.gates) resolveEcho(g, true);
    else gate(g);
  }
}
export function hintEcho(g) {
  const t = g.trial;
  if (!t) return '';
  if (!t.active) return 'REACH RELAY  /  ' + trials[t.type][0].toUpperCase();
  if (t.type === 2) return 'LATE SHIELDS  ' + t.progress + ' / 2';
  return (
    (t.type === 0 ? 'GATE  ' + (t.progress + 1) + ' / ' + t.gates : 'HUNT COURIER') +
    '   ·   ' +
    t.left.toFixed(1) +
    's'
  );
}
