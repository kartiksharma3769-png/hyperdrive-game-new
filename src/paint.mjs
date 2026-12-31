import { dot } from './flight.mjs';
import { fleet, clamp, sectors } from './sim.mjs';
const PI = Math.PI,
  tau = 2 * PI;
let c,
  three = false;
function path(a, fill, stroke, w = 1) {
  c.beginPath();
  c.moveTo(a[0], a[1]);
  for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke();
  }
}
function arc(x, y, r, col, w = 1, start = 0, len = tau) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.arc(x, y, r, start, start + len);
  c.stroke();
}
function disk(x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function text(x, y, s, size = 16, col = 'white', face = 'Bar') {
  c.font = size + 'px ' + face + ', sans-serif';
  c.fillStyle = col;
  c.textAlign = 'center';
  c.fillText(s, x, y);
}
function glow(x, y, r, col) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function rect(x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
const light = '#73faff',
  gold = '#ffc361',
  red = '#ff5258',
  violet = '#ba88ff';
const hulls = [
  [
    [0, -48],
    [13, -4],
    [69, 34],
    [45, 33],
    [26, 24],
    [15, 32],
    [0, 24],
  ],
  [
    [0, -45],
    [15, -18],
    [28, -3],
    [58, -34],
    [49, 21],
    [23, 30],
    [0, 20],
  ],
  [
    [0, -44],
    [17, -13],
    [44, -26],
    [59, 0],
    [63, 32],
    [26, 32],
    [0, 26],
  ],
  [
    [0, -42],
    [14, -10],
    [67, -33],
    [44, -1],
    [77, 1],
    [45, 18],
    [66, 36],
    [20, 23],
    [0, 27],
  ],
  [
    [0, -53],
    [12, -17],
    [58, -4],
    [70, 23],
    [45, 12],
    [32, 38],
    [0, 23],
  ],
  [
    [0, -30],
    [17, -17],
    [57, -28],
    [40, 7],
    [58, 28],
    [20, 14],
    [0, 28],
  ],
  [
    [0, -46],
    [12, -22],
    [77, -8],
    [53, 2],
    [72, 12],
    [49, 16],
    [59, 35],
    [27, 26],
    [23, 45],
    [0, 27],
  ],
];
// Mesh with faceted wing plates, raised cockpit and articulated wing roots.
// Roll about the fuselage axis before applying the chase-view projection.
export function craft(ctx, id, x, y, size, t, bank = 0, open = 0, boost = false, roll = 0) {
  c = ctx;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.rotate(bank * 0.42);
  let col = open > 0.45 ? violet : fleet[id][4],
    ang = bank * 0.8 + roll;
  let shell = open > 0.45 ? '#443675' : '#c6d7e6';
  const point = (a, b, h = 0) => [
    a * Math.cos(ang) + h * Math.sin(ang),
    b * 0.83 + (a * Math.sin(ang) - h * Math.cos(ang)) * 0.55,
  ];
  const poly = (p, f, s, w) =>
    path(
      p.flatMap((v) => point(...v)),
      f,
      s,
      w,
    );
  const thrust = (a, b) => {
    const [u, v] = point(a, b);
    const l = (boost ? 85 : 40) * (1 + 0.14 * Math.sin(t * 45 + a));
    glow(u, v + 5, 22, col + 'ac');
    path([u - 5, v, u, v + l, u + 5, v], col + 'ab');
    path([u - 3, v, u, v + l * 0.61, u + 3, v], '#faffff');
    disk(u, v, 4, 'white');
  };
  if (id === 4 || id === 5 || id === 3) {
    const r = id === 5 ? 34 : 47;
    for (let j = 0; j < 5; j++) {
      arc(0, 0, r, '#192e4a', 6, t + (j * tau) / 5, 1);
      arc(0, 0, r, col, 2, t + (j * tau) / 5, 1);
    }
  }
  for (const side of [-1, 1]) {
    const model = hulls[id].map(([a, b]) => [
      side * a * (1 + open * 0.48),
      b - open * a * 0.34,
      Math.abs(a) * 0.03,
    ]);
    poly(model, '#091325', '#84a3bb', 1.8);
    poly(
      model.map(([a, b, h]) => [a * 0.93, b * 0.87, h + 4]),
      shell,
    );
    const tip = model.reduce((a, b) => (Math.abs(a[0]) > Math.abs(b[0]) ? a : b));
    poly([[side * 9, -9, 7], tip, [side * 22, 21, 6]], side === 1 ? '#4f687f' : '#71859c');
    poly([[side * 11, 0, 8], tip, [side * 21, 11, 8]], '#10203b');
    poly([[side * 18, 5, 9], tip, [side * 26, 11, 8]], col);
    poly(
      [
        [side * 14, -16, 3],
        [side * 25, 8, 9],
        [side * 23, 27, 9],
        [side * 11, 25, 4],
      ],
      '#263952',
      '#a4bcd0',
    );
    poly(
      [
        [side * 17, -10, 10],
        [side * 25, 19, 10],
        [side * 21, 15, 10],
      ],
      '#f7ffff',
    );
    for (let i = 0; i < 3; i++)
      poly(
        [
          [side * 15, 10 + i * 4, 10],
          [side * 20, 12 + i * 4, 10],
        ],
        null,
        col,
        1.4,
      );
    poly(
      [
        [side * 10, 19, 8],
        [side * 28, 28, 28],
        [side * 19, 7, 6],
      ],
      '#192a3f',
      col,
      1,
    );
    if (id === 2 || id === 6) thrust(side * 41, 26);
    thrust(side * 17, 27);
    const [u, v] = point(...tip);
    glow(u, v, 9, col);
    disk(u, v, 1.8, 'white');
  }
  if (id === 5) {
    const g = c.createRadialGradient(-9, -10, 1, 0, 0, 26);
    g.addColorStop(0, '#fff4a0');
    g.addColorStop(0.27, '#ff462e');
    g.addColorStop(1, '#4d0615');
    disk(0, 0, 24, g);
    arc(0, 0, 19, '#ffd468', 2, t * 4, PI);
  } else {
    poly(
      [
        [0, -58, 2],
        [-12, 12, 8],
        [-7, 28, 8],
        [7, 28, 8],
        [12, 12, 8],
      ],
      shell,
      '#0f2340',
      1.4,
    );
    poly(
      [
        [0, -58, 2],
        [0, 25, 14],
        [10, 14, 8],
      ],
      '#66829e',
    );
    poly(
      [
        [0, -32, 10],
        [-7, -5, 16],
        [0, 9, 15],
        [7, -5, 16],
      ],
      '#0b213a',
      col,
      1.5,
    );
    poly(
      [
        [0, -28, 10],
        [-4, -3, 16],
        [0, -9, 16],
      ],
      '#8eeafa',
    );
    poly(
      [
        [-5, 11, 14],
        [0, 25, 14],
        [5, 11, 14],
      ],
      '#17233e',
    );
    thrust(0, 26);
  }
  c.restore();
}
function friendly(a, active, safe, t) {
  const { x, y, id } = a;
  if (!a.alive) return;
  c.save();
  c.translate(x, y);
  const color = safe ? light : active ? gold : '#bad8eb';
  if (active) {
    glow(0, 0, 86, color + '77');
    for (let j = 0; j < 4; j++)
      arc(0, 0, 49 + Math.sin(t * 7) * 3, color, 4, (j * PI) / 2 + t, 0.95);
  }
  for (const d of [-1, 1]) {
    if (three) continue;
    path(
      [0, -23, d * 9, -8, d * 45, 7, d * 46, 15, d * 10, 9, d * 7, 18, 0, 17],
      '#5b758c',
      color,
      1.2,
    );
    rect(15 * d - 4, -3, 8, 18, '#a9bdcc');
    glow(15 * d, 16, 8, light);
    rect(15 * d - 3, 14, 6, 3, 'white');
  }
  if (!three) {
    path([0, -27, -7, -12, -6, 17, 6, 17, 7, -12], '#e8f2fa');
    rect(-4, -12, 8, 6, '#254268');
  }
  text(0, 39, id, 15, color, 'Orbit');
  c.restore();
}
function enemy(e, t) {
  const k = e.k,
    col = [
      red,
      '#ff9937',
      '#ff3684',
      '#fc6934',
      '#b878ff',
      '#82ffff',
      '#ffae32',
      '#bca0ff',
      '#ff39e4',
    ][k];
  if (e.aim) {
    c.setLineDash([8, 6]);
    path([e.x, e.y, e.aim.x, e.aim.y], null, red, 2);
    c.setLineDash([]);
    arc(e.aim.x, e.aim.y, 23, red, 2);
  }
  c.save();
  c.translate(e.x, e.y);
  c.scale(k === 1 ? 0.64 : k === 5 ? 1.38 : 1, k === 1 ? 0.64 : k === 5 ? 1.38 : 1);
  if (k === 5) {
    disk(0, 0, 60, '#39e7ff19');
    arc(0, 0, 60, '#8effff77', 2);
  }
  if (k === 7 || k === 4) {
    for (let i = 0; i < 3; i++) arc(0, 0, 26, col, 2, t * 4 + (i * tau) / 3, 1.42);
  }
  const w = [35, 27, 54, 19, 24, 40, 49, 24, 39][k],
    h = [14, 20, 4, 31, 24, 9, -12, 14, 29][k];
  for (const d of [-1, 1]) {
    if (three) continue;
    path(
      [0, 18, d * 9, 9, d * w, h, d * (w - 10), -10, d * 11, -5, d * 10, -16, 0, -11],
      '#1b1527',
      col,
      1.6,
    );
    path([d * 5, 5, d * (w - 5), h - 4, d * 14, -5], '#823852');
    path([d * 8, 4, d * w, h], null, col, 2);
  }
  glow(0, 5, 16, col);
  disk(0, 5, 4, '#fff');
  rect(-15, -23, 30, 2, '#2c1920');
  rect(-15, -23, (30 * e.hp) / e.max, 2, col);
  c.restore();
}
function boss(b, t) {
  const { x, y, phase: k } = b;
  if (b.beam !== null) {
    rect(b.beam - 58, 190, 116, 350, '#ff23532f');
    path([x, y, b.beam, 265, b.beam, 538], null, red, 3);
    text(b.beam, 249, 'BEAM', 17, gold, 'Orbit');
  }
  c.save();
  c.translate(x, y);
  if (!three && b.kind !== undefined) {
    c.rotate(
      b.kind === 0
        ? t * 0.54
        : b.kind === 1
          ? Math.PI / 2 + 0.21 * Math.sin(t)
          : b.kind === 3
            ? -t * 0.54
            : 0,
    );
    c.scale(b.kind === 1 ? 0.74 : 0.84, 1);
  }
  glow(0, 0, 200, '#f5721555');
  if (!three)
    for (let d of [-1, 1])
      for (let j = 0; j < 4; j++) {
        let r = 320 - j * 55;
        let h = 24 * Math.sin(t * 2 + j) + j * 19 - 34;
        path(
          [0, -43, d * (r - 60), h - 22, d * r, h + 30, d * (r - 88), h, d * 90, 43, 0, 45],
          '#130e24',
          ['#78c8ff', '#55ecb8', '#ff7254', '#df8cff'][b.kind] || '#ad654b',
          1.5,
        );
        path([d * 54, 9, d * (r - 45), h - 9, d * r, h + 30], null, k === 2 ? red : '#ff9f40', 3);
      }
  if (!three) disk(0, 0, 74, '#0b0a17');
  for (let j = 0; j < 9; j++) {
    let a = (j * tau) / 9 + t * 0.55;
    arc(0, 0, 64, '#98414b', 13, a, 0.54);
    arc(0, 0, 67, gold, 3, a, 0.54);
  }
  if (!k)
    for (let j = 0; j < 3; j++) {
      let a = t * 1.2 + (j * tau) / 3;
      glow(Math.cos(a) * 64, Math.sin(a) * 64, 23, light);
      disk(Math.cos(a) * 64, Math.sin(a) * 64, 7, '#f8ffff');
    }
  glow(0, 0, 56, k === 2 ? red : gold);
  disk(0, 0, 21 + Math.sin(t * 5) * 3, '#fff6ca');
  c.restore();
}
const hues = ['#1aa4ff', '#b384ff', '#76edff', '#ff573a', '#ff9a2d'];
const basalt=new Image();
basalt.src='basalt.webp';
const sky = new Image();
sky.src = 'orbit.webp';
const debris = Array.from({ length: 160 }, (_, i) => [
  Math.sin(i * 773) * 1.45,
  (i * 0.618) % 1,
  Math.cos(i * 670) * 0.5 + 0.5,
]);
function scene(g, t, quality) {
  const s = g.sector,
    tint = hues[s];
  rect(-640, 0, 1280, 720, '#030b1d');
  if (sky.naturalWidth) c.drawImage(sky, -720, 0, 1440, 720);
  rect(-640, 0, 1280, 720, tint + (s === 1 ? '36' : s === 3 ? '40' : '17'));
  const horizon = 300,
    dist = g.distance;
  if (s === 1 && Math.sin(t * 3) > 0.94) {
    const x = Math.sin(Math.floor(t) * 175) * 550;
    path([x, 0, x - 49, 134, x, 126, x - 58, 301], null, '#ebddff', 3);
    glow(x, 135, 260, '#c3afff55');
  }
  if (s === 2)
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      for (let x = -640; x <= 640; x += 16)
        c.lineTo(x, 130 + j * 21 + 55 * Math.sin(x * 0.008 + t + j * 0.2));
      c.strokeStyle = j === 1 ? '#47ebce26' : '#adafff26';
      c.lineWidth = 30;
      c.stroke();
    }
  if (s === 4) {
    glow(0, 161, 333, '#ff772966');
    for (let j = 0; j < 7; j++) arc(0, 161, 111 + j * 6, '#ff9b4155', 2, t * 0.51 + j, 0.64);
  }
  for (let i = 0; i < (quality ? 160 : 82); i++) {
    const [a, f, d] = debris[i],
      z = (f + dist * 0.0009) % 1,
      k = z * z * z;
    let x = a * (64 + k * 965) - g.p.x * k * 0.55,
      y = horizon + k * (440 + 170 * d);
    if (i < (quality ? 74 : 35) && s !== 4) {
      const w = 3 + 65 * k * (0.4 + d),
        h = k * (130 + d * 246);
      if (s === 0) {
        const base = 720 - y + h;
        if (base <= 0) continue;
        c.save();
        c.globalAlpha = Math.min(1, k * 9);
        rect(x, y - h, w, base, '#0b162b');
        rect(x + w * 0.75, y - h, w * 0.25, base, '#13334d');
        rect(x, y - h, w, 1.8, light);
        for (let j = 1; j <= (quality ? 14 : 7); j++)
          rect(
            x + 2,
            y - h + j * h * 0.11,
            w * 0.64,
            Math.max(1, 3 * k),
            j % 3 ? '#4599bb95' : '#fcd479aa',
          );
        c.restore();
      } else if (s === 2) {
        path([x, y, x + w * 0.2, y - h, x + w, y], '#30628b', '#80d9fa');
        path([x, y, x + w * 0.2, y - h, x + w * 0.36, y], '#9bdbf9');
      } else if (s === 3) {
        path([x - w, y, x, y - h * 0.8, x + w * 1.5, y], '#30162b');
        path([x, y - h * 0.8, x + w * 0.33, y - h * 0.4, x + w * 0.1, y], null, '#ff7b25', 2);
      }
    }
    let dx = a * (60 + k * 870),
      dy = (d - 0.44) * (70 + k * 1000);
    const len = (g.boost ? 0.24 : 0.066) * z;
    path(
      [dx, dy + horizon, dx * (1 + len), dy * (1 + len) + horizon],
      null,
      s === 3 ? '#ffaa6eb9' : '#c8eaff82',
      z * 2,
    );
  }
  const grad = c.createLinearGradient(0, 280, 0, 720);
  grad.addColorStop(0, '#03071612');
  grad.addColorStop(1, '#010616ee');
  c.fillStyle = grad;
  c.fillRect(-640, 280, 1280, 440);
}
export function draw(ctx, g, fx, quality, shake, spatial = false) {
  three = spatial;
  c = ctx;
  let t = g.time,
    p = g.p;
  c.save();
  c.translate(640, 0);
  if (shake > 0) c.translate(Math.sin(t * 230) * shake, Math.cos(t * 213) * shake);
  if (three) c.clearRect(-640, 0, 1280, 720);
  else scene(g, t, quality);
  for (const a of g.tris) {
    const col = a.rescue ? gold : light;
    glow(a.x, a.y, 28, col + '58');
    if (!three || a.rescue)
      path(
        [a.x, a.y - 15, a.x + 15, a.y + 12, a.x - 15, a.y + 12, a.x, a.y - 15],
        '#081e39',
        col,
        3,
      );
    if (a.rescue) text(a.x, a.y - 22, 'SOS', 16, gold, 'Orbit');
  }
  if (g.escape) {
    let r = 70 + Math.max(0, 13 - (g.deadline - t)) * 9;
    glow(g.gate, 349, r * 1.4, '#4acaffae');
    for (let j = 0; j < 6; j++)
      arc(g.gate, 349, r + j * 4, j % 2 ? light : '#fff', 2, t * 2 + j, 1.4);
    rect(g.gate - 135, 250, 270, 276, '#47ffe529');
    text(g.gate, 230, 'EXIT', 19, light, 'Orbit');
  }
  if (g.boss && !g.escape) boss(g.boss, t);
  if (g.warn) {
    const a = g.warn.target;
    let d = g.next - t;
    path([0, 150, a.x - 54, 560, a.x + 54, 560], g.covered ? '#4fffff2a' : '#ffaa302e');
    path([0, 150, a.x, 560], null, g.covered ? light : gold, 2);
    if (!g.covered) {
      path([p.x, p.y + 22, a.x, 526], null, '#ffcf6599', 2);
    }
    arc(a.x, 560, 56, g.covered ? light : gold, 5, -PI / 2, (tau * d) / 5);
  }
  if (g.shield) {
    c.beginPath();
    c.ellipse(p.x, 560, g.radius, 54, 0, 0, tau);
    c.fillStyle = '#201449df';
    c.fill();
    c.strokeStyle = light;
    c.lineWidth = 2.5;
    c.stroke();
    path(
      [p.x - 66, p.y, p.x + 66, p.y, p.x + g.radius, 560, p.x - g.radius, 560],
      '#7c65fa5e',
      '#82ddff98',
      2,
    );
  }
  g.allies.forEach((a) => friendly(a, g.warn?.target === a, g.covered && g.warn?.target === a, t));
  g.enemies.forEach((e) => {
    if (e.hp > 0) enemy(e, t);
  });
  if (g.target && g.target.hp > 0)
    for (let i = 0; i < 4; i++) arc(g.target.x, g.target.y, 32, light, 1.7, (i * PI) / 2 + t, 0.53);
  if (!three)
    for (const a of g.rocks) {
      c.save();
      c.translate(a.x, a.y);
      c.rotate(a.spin);
      const rock = [-19, -29, 13, -25, 32, -3, 14, 24, -10, 29, -31, 3];
      path(rock, g.sector === 2 ? '#387499' : '#42313c', g.sector === 2 ? light : gold, 2);
      path([-19, -29, 13, -25, 7, 1, -31, 3], g.sector === 2 ? '#7bcfff' : '#a46547');
      path([-31, 3, 7, 1, 14, 24, -10, 29], '#1b2132');
      c.restore();
    }
  for (const a of g.bullets) {
    const color = a.k === 7 ? violet : a.k === 4 ? '#fa81ed' : red;
    path([a.x - a.vx * 0.076, a.y - a.vy * 0.076, a.x, a.y], null, color, 4);
    glow(a.x, a.y, 16, color);
    disk(a.x, a.y, 4, 'white');
  }
  for (const a of g.shots) {
    const b = a.to,
      d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    for (const dx of g.mod === 'Twin fire' ? [-6, 6] : [0]) {
      const ray = [a.x + dx, a.y, a.x + dx + ((b.x - a.x) * 27) / d, a.y + ((b.y - a.y) * 27) / d];
      path(ray, null, light, 5);
      path(ray, null, '#fff', 2);
    }
  }
  c.globalAlpha = g.cloak ? 0.45 : g.inv && Math.sin(t * 25) > 0 ? 0.63 : 1;
  if (!three)
    craft(
      c,
      g.ship,
      p.x,
      p.y,
      0.91,
      t,
      g.bank,
      g.wings,
      g.boost,
      g.roll ? g.dir * tau * (1 - g.roll / 0.52) : 0,
    );
  c.globalAlpha = 1;
  if (g.shield) {
    glow(p.x, p.y, 112, '#9164ff42');
    arc(p.x, p.y, 89, '#91acff', 2);
  }
  for (const a of fx) {
    const l = a.age / a.life;
    c.globalAlpha = 1 - l;
    if (a.type === 'beam') rect(a.x - 58, 0, 116, 670, '#ff516b');
    else if (a.type === 'flare') {
      rect(-640, 0, 1280, 720, a.color + '60');
      arc(0, 150, l * 940, a.color, 22);
    } else if (a.type === 'ring') arc(a.x, a.y, 12 + l * 132, a.color, 5 * (1 - l));
    else if (a.type === 'counter') {
      path([a.x, a.y, a.to, 142], null, '#89daff', 30 * (1 - l));
      path([a.x, a.y, a.to, 142], null, 'white', 8);
    } else if (a.type === 'pop') text(a.x, a.y - l * 50, a.label, 18, a.color, 'Orbit');
    else {
      const x = a.x + a.vx * l,
        y = a.y + a.vy * l + 60 * l * l;
      path([x, y, x + a.vx * 0.1, y + a.vy * 0.1], null, a.color, 3);
    }
  }
  c.globalAlpha = 1;
  c.restore();
}

const deepSpace = new Image();
deepSpace.src = '/veil.webp';
export function orbitFrame(ctx, g, fx, spatial, background = null) {
  c = ctx;
  three = spatial;
  const t = g.time,
    p = g.p,
    launch = g.intro / 4.2;
  c.save();
  c.translate(640, 0);
  c.clearRect(-640, 0, 1280, 720);
  if (background) c.drawImage(background, -640, 0, 1280, 720);
  if (!three) {
    rect(-640, 0, 1280, 720, '#030614');
    const f = g.flight,
      v = f.project([0, 0, 1], true);
    glow(160, 280, 840, '#23487599');
    if (deepSpace.naturalWidth && v.z > 0) {
      c.save();
      c.globalAlpha = clamp(v.z * 1.8, 0, 1);
      c.translate(0, 360);
      c.rotate(Math.atan2(f.right[1], f.up[1]));
      const w = 2112 * f.zoom,
        h = (w * 9) / 16;
      c.drawImage(deepSpace, -w / 2 - g.yaw * 344, g.pitch * 344 - h / 2, w, h);
      c.restore();
    }
    if(!g.duel){
      const dust=c.createLinearGradient(0,0,113,720)
      dust.addColorStop(0,'#101f40e6');dust.addColorStop(.46,'#355e99b5');dust.addColorStop(1,'#193158ae')
      rect(-640,0,1280,720,dust)
      glow(-170-180*f.forward[0],356+220*f.forward[1],690,'#8fbaff75')
      glow(380,455,600,'#cfb38550')
    }
    const moon = f.project([0.54, -0.23, -1], true);
    if (moon.z > 0.46) {
      c.save();
      c.translate(moon.x, moon.y);
      c.rotate(Math.atan2(f.right[1], f.up[1]) - 0.26);
      const r = (259 * f.zoom) / moon.z;
      glow(0, 0, r * 1.22, '#64aaffad');
      const bands = c.createLinearGradient(0, -r, 0, r);
      for (let i = 0; i <= 36; i++)
        bands.addColorStop(i / 36, ['#95d7ef', '#88a5d2', '#aabfe1', '#8098b0', '#456482'][i % 5]);
      disk(0, 0, r, bands);
      const shade = c.createRadialGradient(-r * 0.62, -r * 0.64, 0, 0, 0, r * 1.15);
      shade.addColorStop(0, '#c3fdff44');
      shade.addColorStop(0.86, '#060720ee');
      shade.addColorStop(1, '#1e294baa');
      disk(0, 0, r, shade);
      for (let i = 0; i < 18; i++) {
        c.beginPath();
        c.ellipse(0, 0, r * (1.25 + i * 0.04), r * (0.16 + i * 0.006), 0, 0, PI);
        c.strokeStyle = i % 3 ? '#f1cfaa82' : '#996d64aa';
        c.lineWidth = r * 0.013;
        c.stroke();
      }
      c.restore();
    }
    for (const star of g.stars) {
      const q = f.project(star, true);
      if (q.inView) disk(q.x, q.y, 0.6 + Math.abs(star[0]), '#c5ecffc9');
    }
    function rock(r) {
      const k=r.variant||0, size=r.r*1.26
      c.save()
      c.translate(r.x,r.y)
      c.rotate(.37*Math.sin(r.spin)+.12*(k-3))
      if(r.far)c.globalAlpha=clamp(.92-r.d*.000017,.52,.84)
      if(basalt.naturalWidth && size>2.7)
        c.drawImage(basalt,256*(k%4),256*(k>>2),256,256,-size,-size,2*size,2*size)
      else disk(0,0,size*.72,'#10203c')
      c.restore()
    }
    for(const r of g.rocks)if(r.far)rock(r)
    for (const h of g.stations) {
      if (h.d < 46) continue;
      const r = clamp((624 * 92 * f.zoom) / (h.z * h.d), 4, 930),
        n = [4, 6, 3][h.id];
      c.save();
      c.translate(h.x, h.y);
      c.scale(r / 100, (r / 100) * 0.77);
      c.rotate(0.13 * t + h.id);
      arc(0, 0, 92, '#060e1e', 18);
      arc(0, 0, 101, '#aac8dd', 2);
      for (let k = 0; k < n; k++) {
        c.rotate(tau / n);
        rect(-7, 19, 14, 99, '#121e2f');
        rect(-5, 22, 3, 93, '#92afc8');
        rect(-23, 107, 46, 15, '#163e65');
        for (let j = -23; j < 23; j += 6) rect(j, 107, 0.8, 15, '#89ace3');
        rect(-23, 107, 46, 1, h.color);
      }
      for (let k = 0; k < 48; k++) {
        c.rotate(tau / 48);
        arc(0, 0, 93, k % 3 ? '#64788e' : '#b8ccde', 10, 0, 0.107);
        arc(0, 0, 86, h.color, 2, 0, 0.085);
      }
      disk(0, 0, 23, '#071229');
      arc(0, 0, 20, '#afc8d1', 5);
      glow(0, 0, 36, h.color);
      disk(0, 0, 6, '#ffffff');
      c.restore();
    }
    for(const r of g.rocks.filter(r=>!r.far).sort((a,b)=>b.d-a.d))rock(r)
  }
  const tint = ['#13366318', '#0ad0e926', '#fe3c142a', '#49238412'][g.op];
  rect(-640, 0, 1280, 720, tint);
  for (let i = 0; i < 100; i++) {
    const z = ((i * 0.619 + g.distTravel * 0.0008 + t * 0.048) % 1) ** 2;
    const a = i * 13.12 - g.yaw * 0.25;
    const x = Math.sin(a) * z * 780,
      y = Math.cos(a) * z * 480;
    path(
      [x, 360 + y, x * (1 + (g.boost ? 0.19 : 0.019)), 360 + y * (1 + (g.boost ? 0.19 : 0.019))],
      null,
      '#bcecff98',
      z * 1.8,
    );
  }
  if(g.job?.kind==='storm'){
    const phase=g.job.impact/6
    for(let i=0;i<4;i++){
      const r=65+phase*420+i*16
      arc(p.x,p.y,r,phase<.2?'#ff986baf':'#94ccff73',3,t*.4+i,4.8)
    }
  }
  if(g.arrival){
    const a=g.allies.find(a=>!a.echo)
    if(a){
      const phase=1-g.arrival/4
      const pulse=Math.sin(PI*phase)
      glow(a.x,a.y,60+155*pulse,'#5bdfff66')
      for(let j=0;j<4;j++){
        const u=(phase*2+j*.25)%1
        arc(a.x,a.y,54+130*u,'rgba(158,241,255,'+(.7*(1-u)*pulse)+')',3,t+j,4.7)
      }
    }
  }
  for (const a of g.allies) friendly({ ...a, id: a.echo ? 'ECHO 07' : 'MERIDIAN' }, false, true, t);
  if (g.boss) {
    const b = g.boss;
    boss({ ...b, kind: g.op, beam: null }, t);
    if (g.guardCount) {
      glow(b.x, b.y, 146, '#9840ff77');
      for (let j = 0; j < 6; j++) arc(b.x, b.y, 111, '#d09cff', 4, t + (j * tau) / 6, 0.93);
      for (const e of g.enemies)
        if (e.role === 'Node') path([b.x, b.y, e.x, e.y], null, '#c383ffbb', 3);
    }
  }
  if (g.pulse) {
    const r = 110 + g.pulse * 188;
    for (let i = 0; i < 16; i++) arc(p.x, p.y, r, '#db8affbb', 4, t * 0.5 + (i * tau) / 16, 0.324);
  }

  for (const e of g.enemies) {
    if (!three) {
      c.save();
      c.translate(e.x, e.y);
      const k = clamp(340 / e.d, 0.65, 1.6);
      c.scale(k, k);
      enemy({ ...e, x: 0, y: 0 }, t);
      c.restore();
    }
    if (e.shield) arc(e.x, e.y, 50, light, 4);
    if (['Node', 'Jammer', 'Ace', 'Courier'].includes(e.role) || e.tactic === 'RAID') {
      const hue =
        e.role === 'Courier'
          ? '#e295ff'
          : e.role === 'Node'
            ? '#d9abff'
            : e.role === 'Jammer'
              ? gold
              : '#ff856d';
      text(e.x, e.y - 63, (e.callsign||e.role).toUpperCase(), 17, hue, 'Orbit');
      for (let j = 0; j < 4; j++) arc(e.x, e.y, 46, hue, 2, -t + (j * PI) / 2, 0.51);
    }
    const col = g.target === e ? gold : '#ff715d';
    path([e.x - 10, e.y - 45, e.x, e.y - 38, e.x + 10, e.y - 45], null, col, 3);
    rect(e.x - 20, e.y - 54, 40, 4, '#17091c');
    rect(e.x - 20, e.y - 54, (40 * e.hp) / e.max, 4, col);
  }
  const a =
    (g.trial?.type === 1 && g.foes.find((e) => e.role === 'Courier')) || g.aim || g.waypoint;
  if (a && (!a.inView || Math.abs(a.x) > (g.duel ? 245 : 516) || a.y < 112 || a.y > 548)) {
    const angle = Math.atan2(-a.dy, a.dx);
    c.save();
    c.translate((g.duel ? 237 : 370) * Math.cos(angle), 350 + 178 * Math.sin(angle));
    c.rotate(angle);
    path([16, 0, -7, -10, -3, 0, -7, 10], g.aim ? '#ff7d50' : g.waypoint?.route ? gold : light, '#0d233f', 2);
    c.restore();
  }
  if(!launch && g.waypoint?.inView && g.waypoint.route){
    const {x,y,d,name}=g.waypoint
    const radius=clamp(28000/d,27,88)
    c.save()
    c.translate(x,y)
    glow(0,0,radius*1.4,'#ffc04a65')
    for(let i=0;i<4;i++){
      arc(0,0,radius,'#142337',6,i*PI/2+.22,1.13)
      arc(0,0,radius,gold,3,i*PI/2+.22,1.13)
    }
    path([0,-16,10,-3,0,16,-10,-3,0,-16],'#142135','#ffdf77',3)
    disk(0,-2,3,'white')
    const ty=y<230?radius+27:-radius-16
    rect(-114,ty-21,228,30,'#071628dd')
    text(0,ty,name.toUpperCase()+'   ·   '+Math.ceil(d)+' M',18,'#ffdd8a')
    c.restore()
  }else if (!launch && g.waypoint?.inView) {
    const light = g.waypoint.echo ? '#dd9eff' : '#73faff';
    const { x, y, d } = g.waypoint,
      r = Math.min(265, 30000 / d);
    if(g.job?.kind==='pods'){
      glow(x,y,Math.min(126,r),'#ffb12f66')
      if(!three){disk(x,y,16,gold);disk(x,y,10,'#302739')}
    }
    if(g.job?.kind==='hack')arc(x,y,r*.75,'#71ffb2',8,-PI/2,tau*g.job.hold/3)
    if (g.waypoint.echo) {
      glow(x, y, r * 1.35, '#a643ff55');
      for (let i = 0; i < 6; i++) arc(x, y, r + 19, '#df85ff', 6, (i * PI) / 3 - t, 0.82);
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12 + t * 0.13;
      arc(x, y, r + 9, '#142539', 10, a, 0.48);
      arc(x, y, r + 9, light, 2, a, 0.33);
      arc(x, y, r, '#84fcff99', 3, a, 0.44);
    }
    text(
      x,
      y - r - 22,
      g.waypoint.name.toUpperCase() + '    ' + Math.ceil(d) + ' M',
      16,
      light,
      'Orbit',
    );
  }
  for (const shots of three ? [] : [g.bolts, g.incoming || []]) {
    for (const shot of shots) {
      const v = g.flight.project(shot.pos);
      if (!v.inView) continue;
      const own = shots === g.bolts,
        col = own ? (shot.heavy ? '#f86dff' : light) : '#ff4d19';
      const tail = g.flight.project(
        shot.pos.map((n, i) => n - shot.v[i] * Math.min(shot.age, 0.038)),
      );
      const x = own && shot.age < 0.05 ? p.x + shot.side * 79 : tail.x,
        y = own && shot.age < 0.05 ? p.y : tail.y;
      path([x, y, v.x, v.y], null, col, 5);
      path([x, y, v.x, v.y], null, '#fff', 1.4);
      glow(v.x, v.y, 22, col);
    }
  }
  for (const m of g.ordnance) {
    const q = g.flight.project(m.pos);
    if (!q.inView) continue;
    const u =
      (1350 * m.age) / (1350 * m.age + Math.hypot(...m.pos.map((v, i) => v - m.target.pos[i])));
    const at = (k) => [
      p.x + (q.x - p.x) * k + 95 * Math.sin(k * PI),
      p.y + (q.y - p.y) * k - 72 * Math.sin(k * PI),
    ];
    const [x, y] = at(u);
    path([...at(Math.max(0, u - 0.19)), x, y], null, '#ff9d4c', 4);
    glow(x, y, 29, '#ff922e');
    disk(x, y, 4, '#ffffff');
  }
  for (const e of g.explosions) {
    const q = g.flight.project(e.pos);
    if (!q.inView) continue;
    const u = e.age / 1.65,
      r = e.size * clamp(33000 / q.d, 36, 155);
    c.save();
    c.translate(q.x, q.y);
    c.globalAlpha = (1 - u) ** 2;
    arc(0, 0, r * Math.sqrt(u) * 2, '#ffddb7', 2);
    for (let j = 0; j < 23; j++) {
      const a = j * 2.4 + e.seed,
        k = r * (0.08 + Math.sqrt(u) * (0.35 + (j % 5) * 0.27)),
        x = Math.sin(a) * k,
        y = Math.cos(a) * k;
      if (j % 3 === 0) glow(x * 0.62, y * 0.62, r * (0.29 + u), '#423847de');
      path([x, y, x * 1.17, y * 1.17], null, j % 2 ? '#ffd19b' : '#ff6321', 2);
    }
    c.globalCompositeOperation = 'lighter';
    glow(0, 0, r * 1.3, '#ff521b');
    glow(0, 0, r * 0.56, '#fff7c8');
    c.scale(2.8, 0.09);
    glow(0, 0, r, '#ffcb86');
    c.restore();
  }
  if (!launch) {
    c.save();
    c.translate(g.duel ? -242 : -389, g.duel ? 169 : 528);
    disk(0, 0, 59, '#04152bc9');
    arc(0, 0, 59, '#74ccdb9a', 1);
    arc(0, 0, 31, '#74ccdb55');
    path([-38, -44, 0, 0, 38, -44], null, '#98dbe177');
    path([0, -7, -4, 5, 4, 5], light);
    for (const e of [
      ...(g.free ? g.hubs : g.stations.filter((h) => h !== g.waypoint)),
      ...g.foes,
      ...(!g.free && g.waypoint ? [g.waypoint] : []),
    ]) {
      const a = Math.atan2(e.dx, e.z),
        r = clamp(e.d * 0.068, 12, 53),
        x = r * Math.sin(a),
        y = -r * Math.cos(a),
        color =
          e.role === 'Node'
            ? '#d9abff'
            : e.role === 'Courier' || e.echo
              ? '#de91ff'
              : e.role === 'Jammer' || e === g.waypoint
                ? gold
                : e.hp
                  ? '#ff6d56'
                  : light;
      disk(x, y, 3.4, color);
      path([x, y, x, y - e.dy * 12], null, color, 2);
    }
    c.restore();
  }
  if (g.volley) {
    const shot = g.volley,
      f = 1 - shot.left / 1.1;
    const offset = shot.impact.map(
      (v, i) => v - g.flight.origin[i] - g.flight.velocity[i] * shot.left,
    );
    const vX = p.x + clamp(3 * dot(offset, g.flight.right), -280, 280),
      vY = p.y - clamp(3 * dot(offset, g.flight.up), -180, 180);
    if (shot.source.inView) {
      shot.x = shot.source.x;
      shot.y = shot.source.y;
    }
    arc(vX, vY, 78 - f * 58, red, 3);
    path([shot.x, shot.y, vX, vY], null, '#ff473d55', 1);
    const x = shot.x + (vX - shot.x) * f * f,
      y = shot.y + (vY - shot.y) * f * f;
    glow(x, y, 42, red);
    disk(x, y, 5, 'white');
  }
  if(g.escorting && g.foes.length){
    rect(-598,218,204,37,'#06152edc')
    text(-496,237,'MERIDIAN   '+Math.ceil(g.hull)+'%',17,'#b5eaff')
    rect(-587,244,182,5,'#43576f')
    rect(-587,244,1.82*g.hull,5,g.hull<35?red:light)
  }
  if (g.danger) {
    const f = 1 - g.danger / 1.85;
    const x = (g.aim?.inView ? g.aim.x : -480) * (1 - f) + p.x * f,
      y = (g.aim?.inView ? g.aim.y : 180) * (1 - f) + p.y * f;
    glow(x, y, 31, '#ff3926');
    disk(x, y, 4, '#fff');
    arc(x, y, 12, red, 2);
  }
  if (!three)
    craft(
      c,
      g.ship,
      p.x,
      p.y,
      1.72 + launch * 0.18,
      t,
      g.bank,
      g.shield ? 0.85 : 0,
      g.boost,
      g.roll ? g.dir * tau * (1 - g.roll / 0.55) : 0,
    );
  if (g.shield || g.cloak) {
    arc(p.x, p.y, 134, '#73faff', 2);
    glow(p.x, p.y, 145, '#65eaff33');
  }
  for (const e of fx) {
    const f = e.age / e.life;
    c.globalAlpha = 1 - f;
    if (e.type === 'ring') {
      arc(e.x, e.y, 12 + f * 124, e.color, 4);
      glow(e.x, e.y, 96, e.color + 'af');
    }
    if (e.type === 'particle')
      path(
        [e.x + e.vx * f, e.y + e.vy * f, e.x + e.vx * (f + 0.1), e.y + e.vy * (f + 0.1)],
        null,
        e.color,
        4,
      );
  }
  c.globalAlpha = 1;
  if(g.transit){
    const phase=1-g.transit/2.6
    rect(-640,0,1280,720,'#020c24c9')
    glow(0,360,620,'#068fffcc')
    for(let i=0;i<110;i++){
      const a=i*2.39996, r=46+700*((i*.137+phase*2.5)%1)**3
      const x=r*Math.cos(a),y=r*Math.sin(a)
      path([x,y+360,x*1.8,y*1.8+360],null,i%3?'#76eaff9c':'#d3d9ff',1+i%3)
    }
    for(let i=0;i<7;i++)arc(0,360,80+525*((phase*2+i/7)%1)**3,'#76ecff77',4)
    glow(0,360,80+phase**9*720,'#faffff')
  }else if(g.arrival){
    rect(-640,0,1280,50,'#020510')
    rect(-640,670,1280,50,'#020510')
  }else if (launch) {
    const pad = launch * 64;
    rect(-640, 0, 1280, pad, '#020510');
    rect(-640, 720 - pad, 1280, pad, '#020510');
    const r = 160 + (1 - launch) ** 3 * 1360;
    for (let j = 0; j < 16; j++) {
      arc(0, 360, r, '#122337', 34, (j * PI) / 8, 0.38);
      arc(0, 360, r - 13, j % 2 ? gold : light, 4, (j * PI) / 8, 0.34);
    }
  } else {
    const col = g.flash ? '#fff' : g.lock >= 1 ? gold : light;
    c.save()
    c.translate((g.retX||0)*623.538*g.flight.zoom,(g.retY||0)*623.538*g.flight.zoom)
    for (let i = 0; i < 4; i++) arc(0, 360, 24, col, 2, (i * PI) / 2 + 0.34, 0.86);
    disk(0, 360, 2.2, col);c.restore();
    if (g.target) {
      const e = g.target,
        r = e.boss ? 89 : 57;
      arc(e.x, e.y, r, '#ffffff50', 1);
      arc(e.x, e.y, r, col, 3, -PI / 2, g.lock * tau);
      text(
        e.x,
        e.y + r + 21,
        (g.lock >= 1 ? 'LOCK  ' : '') + Math.ceil(e.d) + ' M',
        14,
        col,
        'Orbit',
      );
    }
    for (let j = 0; j < 2; j++) {
      if(!g.duel){
        const level=Math.floor(j?g.weapon:g.thrust), x=j?195:-195
        rect(x-54,484,108,27,'#021326dc')
        text(x,504,(j?'GUN ':'BOOST ')+level+'%',17,level<20?red:light)
        for(let k=0;k<32;k++){
          const a=(j?-.58:PI-.58)+k*1.16/32
          arc(0,360,222,k*100/32<level?'#93f5ff':'#ff505e',5,a,.021)
        }
      }
      let ang = j ? -0.58 : PI - 0.58;
      if(!g.duel){
        arc(0,360,206,'#55caff1d',24,ang,1.16)
        for(let i=0;i<=24;i++){
          const a=ang+1.16*i/24
          arc(0,360,i%6?201:205,'#aceaffb0',i%6?4:11,a,.006)
        }
        arc(0,360,218,'#aceaff68',1,ang,1.16)
      }
      arc(0, 360, 195, '#e2faff44', 4, ang, 1.16);
      arc(0, 360, 195, j ? gold : light, 4, ang, (1.16 * (j ? g.weapon : g.thrust)) / 100);
    }
  }
  if(g.landing){
    const aperture=360*(g.landing/2)**2
    for(const dir of [-1,1]){
      const edge=360+dir*aperture
      rect(-640,dir>0?edge:0,1280,360-aperture,'#050e22')
      rect(-640,edge,1280,4,light)
      for(let j=-8;j<=8;j++)rect(j*72,edge+dir*12,46,5,gold)
    }
    text(0,365,'DOCKING   /   '+g.beacon.name.toUpperCase(),22,light,'Orbit')
  }
  if(!g.duel&&!launch&&!g.arrival&&!g.transit&&!g.landing){
    if(g.route && (!g.route.warp||g.route.stage>0)){
      glow(430,250,500,['#48bcff36','#af6aff54','#ff832c66'][g.route.sector])
    }
    const alert=g.danger||g.pulse||g.volley?.left
    const timer=g.route?.contract?g.route.left:g.job?.left>0?g.job.left:g.cool
    rect(-194,161,388,47,'#031428c9')
    disk(0,184,31,'#051429')
    arc(0,184,30,'#79dcff80',2)
    arc(0,184,30,light,3,-PI/2,tau*clamp(g.speed/820,0,1))
    text(0,185,g.speed,19,'white','Orbit')
    text(0,201,'KM/H',12,light)
    text(-113,182,'LOCK  '+Math.floor(100*g.lock)+'%',17,g.lock>=1?gold:light)
    rect(-177,191,128,5,'#405570')
    rect(-177,191,128*g.lock,5,g.lock===1?gold:red)
    const label=alert?'IMPACT':g.route?.contract?'DELIVERY':g.job?.left>0?'MISSION':'MISSILE'
    text(113,182,label,15,alert?red:light)
    text(113,201,alert?alert.toFixed(1)+'s':timer>0?timer.toFixed(1)+'s':'READY',17,alert||timer>0&&timer<5?gold:'white')
    if(g.guided && g.checkpoint===2 && !g.wave){
      arc(0,360,230,gold,3,PI-.58,1.16)
      text(-202,537,'BOOST RESERVE',16,gold)
    }
  }
  c.restore();
}
