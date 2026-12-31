export const siegeStart = 328,
  rescueLimit = 445;
export const fleet = [
  [
    'Valkyrie',
    'Interceptor',
    'Perfect counter',
    'Wider timing window. Reflected shots hit harder.',
    '#60edff',
    1,
    1,
  ],
  [
    'Phantom',
    'Stealth fighter',
    'Phase shift',
    'Rolling cloaks you from enemy targeting for 2 seconds.',
    '#ff7756',
    1.2,
    0.92,
  ],
  [
    'Titan',
    'Heavy cruiser',
    'Bulwark',
    'A wider shadow covers nearby transports. Reinforced hull.',
    '#ffbd42',
    0.84,
    1.18,
  ],
  [
    'Seraphim',
    'Rescue frigate',
    'Field medic',
    'Perfect rescues restore 20 hull.',
    '#67ffc9',
    0.96,
    0.96,
  ],
  [
    'Omega',
    'Gravity fighter',
    'Singularity',
    'Rolling collapses nearby enemy fire into energy.',
    '#b68aff',
    1.04,
    1.03,
  ],
  [
    'Crimson Core',
    'Living reactor',
    'Feedback',
    'Direct hits recharge energy and damage nearby enemies.',
    '#ff4764',
    0.94,
    1.1,
  ],
  [
    'Prism Phoenix',
    'Solar glider',
    'Rebirth',
    'Revives once per sortie with half hull and full energy.',
    '#ff87ef',
    1.1,
    0.93,
  ],
];
export const sectors = [
  'Neon Earth',
  'Thunder Realm',
  'Frozen Orbit',
  'Burning Sky',
  'The Dying Sun',
];
export const names = [
  'Hunter',
  'Swarm',
  'Sniper',
  'Ram',
  'Leech',
  'Carrier',
  'Mimic',
  'EMP',
  'Shade',
];
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const elapsed = (t) =>
  Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export class Run {
  constructor(ship = 0, seed = 1, event = () => {}) {
    this.ship = ship;
    this.seed = seed;
    this.rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    this.event = event;
    this.p = { x: 0, y: 414 };
    this.time = 0;
    this.hp = this.max = ship === 2 ? 135 : 100;
    this.energy = 100;
    this.allies = Array.from({ length: 5 }, (_, i) => ({
      x: (i - 2) * 175,
      y: 560,
      id: 'ABCDE'[i],
      alive: true,
      lives: [124, 95, 146, 87, 112][i],
    }));
    this.enemies = [];
    this.bullets = [];
    this.shots = [];
    this.rocks = [];
    this.tris = [];
    this.pickupAt = 2;
    this.collected = 0;
    this.evac = 0;
    this.score = this.kills = this.perfect = this.grazes = this.damage = this.rescues = 0;
    this.inv =
      this.roll =
      this.cool =
      this.fire =
      this.emp =
      this.cloak =
      this.slow =
      this.attack =
      this.bank =
      this.distance =
        0;
    this.sector = 0;
    this.next = 11;
    this.wave = 5;
    this.rockAt = 27;
    this.warn = null;
    this.boost = false;
    this.shield = false;
    this.downAt = -10;
    this.radius = ship === 2 ? 187 : 108;
    this.route = '';
    this.mod = '';
    this.wings = 0;
    this.boss = null;
    this.end = '';
    this.escape = false;
    this.dir = 1;
    this.vx = this.vy = 0;
    this.lastTarget = -1;
  }
  get alive() {
    return this.allies.filter((a) => a.alive);
  }
  get covered() {
    return this.shield && !!this.warn && Math.abs(this.warn.target.x - this.p.x) <= this.radius;
  }
  get speed() {
    return Math.round((232 + this.sector * 12) * (this.boost ? 1.58 : 1));
  }
  cue(id, data) {
    this.event(id, data);
  }
  rollNow(dir) {
    if (this.cool > 0 || this.end || this.choice) return;
    this.roll = 0.52;
    this.cool = 1.85;
    this.dir = dir;
    this.cue('roll');
    if (this.ship === 1) this.cloak = 2;
    if (this.ship === 4) {
      this.bullets = this.bullets.filter((b) => {
        if (dist(b, this.p) > 210) return true;
        this.energy = Math.min(100, this.energy + 6);
        this.cue('spark', b);
        return false;
      });
    }
  }
  hit(n) {
    if (this.roll > 0 || this.inv > 0 || this.cloak > 0) return;
    if (this.shield) {
      this.energy = Math.max(0, this.energy - n * 0.7);
      return;
    }
    this.inv = 1;
    this.damage += n;
    this.hp -= n;
    this.cue('hit', this.p);
    if (this.ship === 5) {
      this.energy = Math.min(100, this.energy + n * 2);
      for (const e of this.enemies) this.hurt(e, 16);
    }
    if (this.hp <= 0) {
      if (this.ship === 6 && !this.reborn) {
        this.hp = 50;
        this.energy = 100;
        this.reborn = true;
        this.inv = 3;
        this.cue('radio', 'Phoenix online. One more chance.');
      } else {
        this.hp = 0;
        this.finish('Guardian down');
      }
    }
  }
  finish(title) {
    if (this.end) return;
    this.end = title;
    this.cue('end', title);
  }
  choose(n) {
    if (!this.choice) return;
    if (this.choice === 'route') {
      this.route = n ? 'Debris field' : 'Rescue wing';
      if (n) this.energy = 100;
      else this.score += 1000;
    } else this.mod = n ? 'Twin fire' : 'Solar cell';
    this.choice = null;
    this.cue('choice');
  }
  flare() {
    const a = this.alive.filter((o) => o.id !== this.lastTarget);
    const target =
      this.time < 12 ? this.allies[2] : a[Math.floor(this.rand() * a.length)] || this.alive[0];
    if (!target) return;
    this.warn = { target };
    this.lastTarget = target.id;
    this.cue('warning', target);
  }
  resolve() {
    const a = this.warn.target;
    if (this.escape) this.next = Infinity;
    if (this.covered) {
      const perfect = this.time - this.downAt < (this.ship === 0 ? 0.95 : 0.52);
      this.score += 5000;
      this.rescues++;
      this.hp = Math.min(this.max, this.hp + (this.ship === 3 && perfect ? 20 : perfect ? 9 : 5));
      this.energy = Math.min(100, this.energy + 24);
      this.inv = 1.3;
      if (perfect) {
        this.score += 1000;
        this.perfect++;
        this.slow = 0.6;
        this.energy = 100;
      }
      this.cue(perfect ? 'counter' : 'save', a);
      for (const e of this.enemies) this.hurt(e, perfect ? 100 : 14);
      if (this.boss && !this.escape) this.bossHit(perfect ? (this.ship === 0 ? 108 : 80) : 40);
    } else {
      a.alive = false;
      this.cue('lost', a);
      if (!this.alive.length) this.finish('Extinction');
    }
    this.warn = null;
    if (!this.escape) this.next += this.time < 65 ? 15 : this.time < 110 ? 13 : 11;
  }
  hurt(e, n) {
    if (e.hp <= 0) return;
    e.hp -= n;
    if (e.hp <= 0) {
      this.score += 100;
      this.kills++;
      this.cue('burst', e);
    }
  }
  spawn(k, x) {
    const h = [24, 10, 28, 14, 26, 52, 30, 32, 27][k];
    this.enemies.push({
      k,
      x,
      y: 100,
      ox: x,
      hp: h,
      max: h,
      age: 0,
      fire: 1.7 + this.rand(),
      phase: this.rand() * 6,
      aim: null,
    });
  }
  bossHit(n) {
    let b = this.boss;
    if (!b || this.escape || this.end) return;
    b.hp = Math.max(0, b.hp - n);
    if (!b.hp) {
      this.cue('burst', b);
      if (++b.phase > 2) {
        this.escape = true;
        this.deadline = this.time + 18;
        this.next = this.time + 10;
        this.warn = null;
        this.gate = this.rand() < 0.5 ? -145 : 145;
        this.enemies = [];
        this.score += 10000;
        this.bullets = [];
        this.cue('radio', 'Core destroyed. Reach the gate!');
      } else {
        b.hp = b.max = [365, 485, 615][b.phase];
        b.beam = null;
        b.laser = 4;
        this.cue('phase', b.phase);
      }
    }
  }
  shoot(from, to, velocity, k, offset = 0) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x) + offset;
    this.bullets.push({
      x: from.x,
      y: from.y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      k,
      age: 0,
    });
  }
  tick(dt, u) {
    if (this.end || this.choice) return;
    this.slow = Math.max(0, this.slow - dt);
    if (this.slow) dt *= 0.35;
    const prev = this.time;
    this.time += dt;
    const t = this.time,
      p = this.p;
    for (const key of ['inv', 'roll', 'cool', 'fire', 'emp', 'cloak'])
      this[key] = Math.max(0, this[key] - dt);
    if (prev < 49 && t >= 49) {
      this.choice = 'route';
      return;
    }
    if (prev < 86 && t >= 86) {
      this.choice = 'weapon';
      return;
    }
    const sector = +(t >= 62) + (t >= 140) + (t >= 232) + (t >= siegeStart - 1);
    if (this.sector !== sector) {
      this.sector = sector;
      this.cue('sector', sector);
    }
    if (t >= siegeStart && !this.boss) {
      this.boss = { x: 0, y: 150, hp: 365, max: 365, phase: 0, laser: 5, salvo: 2, beam: null };
      this.cue('phase', 0);
    }
    if (t >= rescueLimit && !this.escape) {
      this.finish('The sun went dark');
      return;
    }
    if (this.escape && t >= this.deadline) {
      if (Math.abs(p.x - this.gate) > 135) {
        this.finish('Missed the gate');
        return;
      }
      const count = this.alive.length;
      if (count === 5 && !this.damage && this.perfect >= 3) this.score += 15000;
      this.finish(
        count < 3
          ? 'Pyrrhic victory'
          : count < 5
            ? 'Last hope'
            : !this.damage && this.perfect >= 3
              ? 'Ultimate Guardian'
              : 'Humanity restored',
      );
      return;
    }
    const stats = fleet[this.ship];
    const want = u.shield && this.energy > 0 && !this.emp && !this.lock;
    if (want && !this.shield) {
      this.downAt = t;
      this.cue('open');
    }
    this.shield = !!want;
    this.boost = !!(u.boost && !this.shield && !this.lock && this.energy > 0);
    this.energy = clamp(
      this.energy +
        dt * (this.shield ? -13 : this.boost ? -18 : this.mod === 'Solar cell' ? 26 : 17),
      0,
      100,
    );
    if (this.energy === 0) this.lock = true;
    if (this.energy >= 24) this.lock = false;
    this.distance += (dt * this.speed) / 3.6;
    const rate = stats[5] * (this.boost ? 1.55 : 1);
    this.vx += ((this.roll ? this.dir * 420 : u.x * 405 * rate) - this.vx) * Math.min(1, dt * 15);
    this.vy += (u.y * 300 * rate - this.vy) * Math.min(1, dt * 15);
    p.x = clamp(p.x + dt * this.vx, -454, 454);
    p.y = clamp(p.y + dt * this.vy, 268, 493);
    this.bank = this.vx / 850;
    if (!this.warn && this.next - t <= 5 && (!this.escape || this.next < this.deadline))
      this.flare();
    if (this.warn && t >= this.next) this.resolve();
    if (this.end) return;
    const b = this.boss;
    if (b && !this.escape) {
      b.x = 175 * Math.sin((t - siegeStart) * 0.64);
      b.y = 154 + 18 * Math.sin(t);
      b.salvo -= dt;
      b.laser -= dt;
      if (b.salvo <= 0) {
        for (let j = -2; j <= 2; j++) this.shoot(b, p, 150 + b.phase * 25, 0, j * 0.34);
        b.salvo = 2.9 - b.phase * 0.34;
      }
      if (b.phase && b.laser <= 1.55 && b.beam === null) {
        b.beam = p.x;
        this.cue('aim');
      }
      if (b.phase && b.laser <= 0) {
        if (Math.abs(p.x - b.beam) < 58) {
          if (this.shield && t - this.downAt < 0.75) {
            this.score += 1000;
            this.perfect++;
            this.slow = 0.6;
            this.bossHit(70);
            this.cue('counter', p);
          } else if (this.roll) {
            this.score += 500;
            this.cue('dodge');
          } else this.hit(24);
        }
        this.cue('beam', b.beam ?? p.x);
        b.laser = 5 + this.rand() * 2;
        b.beam = null;
      }
    }
    for (const [i, mark] of [112, 184, 261, 309].entries()) {
      if (prev < mark && t >= mark) {
        this.cue(
          'radio',
          [
            'Pincer attack. Watch both flanks.',
            'Sniper wing. Roll when the sights close.',
            'Energy leeches. Keep moving.',
            'Last blockade. Break the shield carrier.',
          ][i],
        );
        for (const side of [-1, 1]) this.spawn([3, 2, 4, 8][i], side * 255);
        if (i === 3) this.spawn(5, 0);
      }
    }
    if (!this.escape && t >= this.wave && this.enemies.length < 6) {
      let k = t < 15 ? 0 : Math.floor(this.rand() * Math.min(9, 2 + Math.floor(t / 11)));
      if (t > 20 && t < 95 && this.rand() < 0.24) k = 1;
      const x = this.rand() * 660 - 330;
      for (let i = 0; i < (k === 1 ? 3 : 1); i++) this.spawn(k, x + i * 56 - 48);
      this.wave = t + (b ? 5 : 2.7) + this.rand() * (this.route === 'Rescue wing' ? 1 : 2);
    }
    if (t >= this.pickupAt && !this.escape) {
      const rescue = this.route === 'Rescue wing' && t > 49 && t < 86;
      this.tris.push({ x: Math.sin(this.pickupAt * 3.3 + this.ship) * 305, y: 80, rescue });
      this.pickupAt = t + (rescue ? 6 : 8);
    }
    this.tris = this.tris.filter((a) => {
      a.y += dt * (this.boost ? 218 : 145);
      if (dist(p, a) < 54) {
        this.energy = Math.min(100, this.energy + 25);
        this.score += a.rescue ? 1500 : 300;
        if (a.rescue) this.evac += 12;
        this.collected++;
        this.cue('pickup', a);
        return false;
      }
      return a.y < 700;
    });
    if (t >= this.rockAt) {
      this.rockAt = t + (this.escape ? 1.18 : this.route === 'Debris field' ? 1.7 : 3.3);
      this.rocks.push({
        x: this.rand() * 880 - 440,
        y: 65,
        v: 165 + 30 * this.sector,
        spin: this.rand() * 6,
      });
    }
    this.rocks = this.rocks.filter((a) => {
      a.y += a.v * dt * (this.boost ? 1.2 : 1);
      a.spin += dt;
      if (dist(p, a) < 48) {
        if (this.roll) this.score += 500;
        else this.hit(14);
        this.cue('spark', a);
        return false;
      }
      return a.y < 715;
    });
    for (const e of this.enemies) {
      e.age += dt;
      e.fire -= dt;
      if (e.k === 3 && e.age > 1.1) {
        e.y += 225 * dt;
        e.x += clamp(p.x - e.x, -100, 100) * dt;
      } else {
        e.y = 100 + Math.min(1, e.age * 0.7) * (85 + Math.sin(e.age * 2 + e.phase) * 43);
        e.x = e.k === 6 ? p.x * 0.82 : clamp(e.ox + Math.sin(e.age + e.phase) * 106, -458, 458);
      }
      if (e.k === 2 && e.fire < 0.95 && !e.aim) e.aim = { ...p };
      if (e.fire <= 0 && !this.cloak && e.k !== 3) {
        this.shoot(
          e,
          e.aim || p,
          e.k === 2 ? 460 : e.k === 8 && this.shield ? 360 : 195 + sector * 14,
          e.k,
        );
        e.fire = 2.6 + this.rand() * 1.4;
        e.aim = null;
      }
      if (dist(p, e) < 36) {
        this.hit(12);
        this.hurt(e, 100);
      }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0 && e.y < 645 && e.age < 12);
    this.bullets = this.bullets.filter((a) => {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.age += dt;
      const d = dist(p, a);
      if (d < 23) {
        if (this.roll || this.cloak) {
          this.score += 500;
          this.cue('dodge');
        } else {
          if (!this.shield && this.inv <= 0) {
            if (a.k === 4) this.energy = Math.max(0, this.energy - 28);
            if (a.k === 7) this.emp = 0.9;
          }
          this.hit(a.k === 2 ? 20 : 10);
        }
        return false;
      }
      if (d < 51 && !a.near) {
        a.near = true;
        this.score += 250;
        this.grazes++;
        this.energy = Math.min(100, this.energy + 6);
        this.cue('graze', a);
      }
      return a.age < 6 && Math.abs(a.x) < 670 && a.y < 710 && a.y > 0;
    });
    let target = null,
      best = Infinity;
    for (const e of this.enemies) {
      let diff = Math.abs(e.x - p.x);
      if (e.y < p.y && diff < best && diff < 260) {
        best = diff;
        target = e;
      }
    }
    if (!target && b && !this.escape && Math.abs(p.x - b.x) < (b.phase === 2 ? 100 : 155))
      target = b;
    this.target = target;
    if (target && !this.fire) {
      this.shots.push({
        x: p.x,
        y: p.y - 18,
        to: target,
        damage: stats[6] * (this.shield ? 1.4 : this.mod === 'Twin fire' ? 7 : 5),
      });
      this.fire = 0.155;
      this.cue('gun');
    }
    this.shots = this.shots.filter((a) => {
      const e = a.to;
      if (e.hp <= 0 || (e === b && this.escape)) return false;
      const d = dist(a, e);
      if (d < dt * 1150 + 12) {
        if (e === b) this.bossHit(a.damage);
        else
          this.hurt(
            e,
            a.damage *
              (e.k !== 5 && this.enemies.some((o) => o.k === 5 && dist(e, o) < 150) ? 0.45 : 1),
          );
        this.cue('spark', e);
        return false;
      }
      a.x += ((e.x - a.x) * dt * 1150) / d;
      a.y += ((e.y - a.y) * dt * 1150) / d;
      return true;
    });
  }
}
