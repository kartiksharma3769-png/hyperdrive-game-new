import { Orbit, profile } from './orbit.mjs';
import { shoot, stepShots } from './combat.mjs';
import { clamp } from './sim.mjs';
export const duelLength = 360;
export class Duel {
  duel = true;
  wins = [0, 0];
  round = 1;
  resetAt = 0;
  roundStart = 2;
  result = '';
  flare = 14;
  time = 0;
  end = '';
  constructor(ship, bot = false, emit = () => {}) {
    this.bot = bot;
    this.emit = emit;
    this.ship = ship;
    this.launch();
  }
  launch() {
    const ship = this.ship;
    this.views = [0, 1].map((i) => {
      const g = new Orbit(ship, 3, profile());
      g.skip();
      g.duel = true;
      g.beacon = null;
      g.hp = g.max = 100;
      g.foes = [{ hp: 100, max: 100, k: i ? 5 : 1, seed: i }];
      g.flight.origin = [0, 0, i ? 360 : -360];
      if (i) {
        g.flight.forward = [0, 0, -1];
        g.flight.right = [-1, 0, 0];
        g.flight.velocity = [0, 0, -86];
      }
      g.hubs[0].pos = [220, 55, 0];
      return g;
    });
    this.sync();
  }
  sync() {
    this.views.forEach((g, i) => {
      const r = this.views[1 - i];
      Object.assign(g.foes[0], {
        pos: r.flight.origin,
        v: r.flight.velocity,
        hp: r.hp,
        lean: -r.bank,
        shield: r.shield,
      });
      g.incoming = r.bolts;
      g.view();
    });
  }
  tick(dt, input) {
    if (this.end) return;
    this.time += dt;
    if (this.time >= duelLength + 2) {
      const margin = this.wins[0] - this.wins[1] || this.views[0].hp - this.views[1].hp;
      this.end = !margin
        ? 'Draw'
        : margin > 0
          ? 'Pilot 1 wins'
          : this.bot
            ? 'Rival wins'
            : 'Pilot 2 wins';
      return;
    }
    if (this.resetAt && this.time >= this.resetAt) {
      this.round++;
      this.launch();
      this.flare = Math.max(8, 14 - this.round);
      this.roundStart = this.time + 1.4;
      this.resetAt = 0;
    }
    if (this.resetAt || this.time < this.roundStart) return;
    this.flare -= dt;
    const damage = [0, 0];
    this.views.forEach((g, i) => {
      let { x = 0, y = 0, shield = false } = input[i] || {};
      const a = g.aim;
      if (i && this.bot) {
        x = clamp(a.dx * 3 + (a.z < 0 && Math.abs(a.dx) < 0.04 ? 1 : 0), -1, 1);
        y = clamp(-a.dy * 3, -1, 1);
        shield =
          (g.incoming.length && this.time % 6 < 1.2) ||
          (this.flare < 0.64 && Math.floor(this.time / 14) % 2 === 0);
      }
      g.time = this.time;
      g.bank += (x * 0.78 - g.bank) * dt * 7;
      if (shield && !g.shield) g.raised = this.time;
      g.shield = !!shield && g.energy > 0 && !g.hot;
      g.energy = clamp(g.energy + dt * (g.shield ? -38 : 12), 0, 100);
      g.hot = g.energy <= 0 || (g.hot && g.energy < 32);
      g.thrust = g.energy;
      g.speed = g.flight.steer(dt, x, y, 1.94, false, a, g.shield ? 145 : 306, false);
      g.distTravel += (dt * g.speed) / 3.6;
      g.yaw = Math.atan2(g.flight.forward[0], g.flight.forward[2]);
      g.pitch = Math.asin(clamp(g.flight.forward[1], -1, 1));
      g.p.x = -g.bank * 55;
      g.p.y = 505 - g.flight.pitchRate * 18;
      g.flash = Math.max(0, g.flash - dt);
    });
    this.sync();
    this.views.forEach((g, i) => {
      g.gunCd = Math.max(0, g.gunCd - dt);
      g.lock = g.target ? Math.min(1, g.lock + dt * 2.8) : 0;
      if (g.lock === 1 && !g.shield && !g.gunCd && g.aim.d < 1100) {
        shoot(g, g.target, Math.min(4, 2 + Math.floor(this.round / 4)), false, 1050);
        g.gunCd = 0.245;
        this.emit('gun');
      }
      stepShots(g, dt, (_, d) => {
        if (!this.views[1 - i].shield) damage[1 - i] += d;
      });
    });
    if (this.flare <= 0) {
      this.flare += Math.max(8, 15 - this.round);
      this.views.forEach((g, i) => {
        if (!g.shield) damage[i] += 14;
        else if (this.time - g.raised < 0.48) {
          damage[1 - i] += 10;
          g.energy = 100;
        }
      });
      this.emit('wave');
    }
    this.views.forEach((g, i) => {
      if (damage[i]) {
        g.damage += damage[i];
        g.hp = Math.max(0, g.hp - damage[i]);
        g.flash = 0.21;
        this.emit('hit', g.p);
      }
    });
    const [a, b] = this.views;
    if (!a.hp || !b.hp || this.time - this.roundStart >= 60) {
      if (a.hp !== b.hp) this.wins[a.hp > b.hp ? 0 : 1]++;
      this.result =
        a.hp === b.hp
          ? 'ROUND DRAW'
          : a.hp > b.hp
            ? 'P1 TAKES ROUND'
            : this.bot
              ? 'RIVAL TAKES ROUND'
              : 'P2 TAKES ROUND';
      this.resetAt = this.time + 2;
    }
  }
}
