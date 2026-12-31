import {navigate} from './galaxy.mjs'
import { lengths, docking, leaveDock, tickJob, storyWave } from './story.mjs';
import { offer, activate, resolveEcho, tickEcho, decide } from './echo.mjs';
import { shoot, stepShots } from './combat.mjs';
import { Flight, add, dot, pilotAI, system, debris } from './flight.mjs';
import { fleet, clamp } from './sim.mjs';
export const ops = [
  [
    'First light',
    '9 waves · Break the Warden’s siege. Hunt gold jammers first to restore missile lock.',
    450,
  ],
  [
    'Quiet convoy',
    '10 waves · Protect Meridian from raiders. Clear each wave fast to repair its hull. Defeat the Harvester.',
    700,
  ],
  [
    'Crown of ash',
    '11 waves · Destroy the Dreadnought. Break its shield nodes and boost through ion pulses.',
    1100,
  ],
];
export const guns = [
  ['Pulse pair', 'Balanced twin cannons', 0.148, 8, 6],
  ['Flux lance', 'Precise heavy fire', 0.41, 24, 16],
  ['Scatter', 'Rapid close-range bursts', 0.084, 5, 4],
];
export const modules = ['Weapon output', 'Hull plating', 'Boost recovery'];
export const price = (n) => 200 + 150 * n;
const natural = (n, max) => (Number.isSafeInteger(n) && n >= 0 ? Math.min(n, max) : 0);
export function profile(a = {}) {
  return {
    port: natural(a?.port,8),
    launcher: a?.launcher===true,
    equipped: a?.launcher===true && a?.equipped===true,
    echoes: natural(a?.echoes, 511),
    credits: natural(a?.credits, 1e9),
    xp: natural(a?.xp, 1e9),
    cleared: natural(a?.cleared, 3),
    gun: natural(a?.gun, 2),
    auto: a?.auto !== false,
    mods: modules.map((_, i) => natural(a?.mods?.[i], 4)),
  };
}
export function purchase(p, i) {
  const cost = price(p.mods[i]);
  if (!Number.isFinite(cost) || p.credits < cost || p.mods[i] >= 4) return false;
  p.credits -= cost;
  p.mods[i]++;
  return true;
}
export function settle(g, p) {
  if (!g.end || g.paid) return;
  g.paid = true;
  const win = g.end === 'Sector secure' || g.end === 'Patrol complete',
    credits = g.kills * 32 + (g.contracts || 0)*100 + (win ? (g.free ? g.visits * 180 : ops[g.op][2]) : 0),
    xp = g.kills * 40 + (win ? 300 : 0);
  if (win && !g.free) p.cleared = Math.max(p.cleared, g.op + 1);
  p.echoes |= g.echoes;
  p.credits += credits;
  p.xp += xp;
  return { win, credits, xp };
}
export class Orbit {
  orbital = true;
  time = 0;
  intro = 4.2;
  elapsed = 0;
  distTravel = 0;
  speed = 315;
  bank = 0;
  yaw = 0;
  pitch = 0;
  roll = 0;
  dir = 1;
  rollCd = 0;
  impactCd = 0;
  shield = false;
  boost = false;
  emp = 0;
  cloak = 0;
  damage = 0;
  escape = false;
  energy = 100;
  weapon = 100;
  thrust = 100;
  allies = [];
  rocks = [];
  tris = [];
  enemies = [];
  foes = [];
  boss = null;
  traces = [];
  bolts = [];
  p = { x: 0, y: 508 };
  wings = 0;
  score = 0;
  kills = 0;
  end = '';
  wave = 0;
  next = 0;
  gunCd = 0;
  cool = 0;
  lock = 0;
  missile = false;
  danger = 0;
  safe = 0;
  flash = 0;
  hull = 100;
  combo = 0;
  constructor(ship, op, prefs, emit = () => {}) {
    this.flight = new Flight();
    this.free = op === 3;
    this.story = !this.free && !!prefs.story;
    this.contracts=0;
    this.retX=this.retY=0;
    this.visits = 0;
    this.navigation = 0;
    this.hubs = system(this.flight, op);
    this.explosions = [];
    this.ordnance = [];
    this.stars = Array.from({ length: 290 }, (_, i) =>
      this.flight.point(2.39996 * i, Math.asin(1 - (i + 0.5) / 145), 1),
    );
    this.sky = [];
    this.cameraLag = 0;
    this.volley = null;
    this.cannon = 3;
    this.ship = ship;
    this.op = op;
    this.config = profile(prefs);
    this.echoes = this.config.echoes;
    this.perks = this.echoes === 511 ? 4 : 0;
    this.wingCd = 0;
    this.choice = null;
    this.trial = null;
    this.shieldAt = -100;
    this.emit = emit;
    this.sector = [1, 2, 4, 1][op];
    this.hp = this.max = (ship === 2 ? 135 : 100) + this.config.mods[1] * 16;
    this.total = this.story ? lengths[op] : [9, 10, 11, 12][op];
    this.bossName = ['Warden', 'Harvester', 'Dreadnought', 'Eclipse Prime'][op];
    this.pulse = 0;
    this.pulseIn = 0;
    this.stationWave = 0;
    this.guardCount = 0;
    this.jammed = false;
    this.beacon = this.hubs[0];
    this.objective = 'Fly through the relay';
    if(op===0){
      this.checkpoint=1
      this.beacon={name:'Waypoint 1 / 3',pos:this.flight.point(.13,.035,880),route:true}
      this.objective='Follow the gold waypoints'
      this.hubs[0].pos=this.flight.point(-1.25,.21,1850)
    }
    this.target = null;
    this.guided = op===0 && this.story && !!prefs.guided
    this.arrival = this.burst = 0
    this.auto = prefs.auto !== false;
    this.belt = debris(this.flight);
    this.nextBelt=1600;
    if (this.free) this.objective = 'Explore · Select a station';
    this.view();
  }
  cycle() {
    if (this.route || !this.free || this.foes.length || this.next || this.end) return;
    this.navigation = (this.navigation + 1) % this.hubs.length;
    this.beacon = this.hubs[this.navigation];
    this.view();
  }
  extract() {
    if (this.free && this.visits > 0 && !this.foes.length && !this.end)
      this.end = 'Patrol complete';
  }
  get escorting(){
    return (this.op===0 && this.wave===1) || this.op===1 || (this.escorted && this.wave>10 && this.wave<=13)
  }
  choose(i) {
    if(this.choice==='dock')return leaveDock(this,i===0);
    decide(this, i === 0);
  }
  skip() {
    if(this.transit)this.transit=0
    if(this.arrival) this.arrival=0.001
    this.intro = 0;
  }
  rollNow(dir) {
    if (this.rollCd > 0 || this.intro || this.end) return;
    this.roll = 0.55;
    this.rollCd = 2.25;
    this.dir = dir;
    this.safe = 0.65;
    if (this.ship === 1) this.cloak = 2;
    if (this.ship === 4) {
      this.danger = 0;
      this.energy = Math.min(100, this.energy + 20);
    }
    this.emit('roll');
  }
  fighter(j, hp, role, boss = false) {
    const flank = this.wave % 2 ? -1 : 1;
    const angle =
      role === 'Node'
        ? j
          ? -0.66
          : 0.66
        : j === 0
          ? 0.12
          : flank * (j % 2 ? 1 : -1) * (0.45 + 0.39 * j);
    const d = boss ? 620 : role === 'Node' ? 280 : 435 + 47 * j;
    this.foes.push({
      pos: this.flight.point(angle, (j % 2 ? 0.19 : -0.15) + 0.14 * Math.sin(this.wave + j), d),
      d,
      hp,
      max: hp,
      boss,
      role,
      stage: 0,
      k: boss ? 5 : role === 'Jammer' ? 6 : role === 'Node' ? 8 : (this.wave + j + this.op) % 9,
      seed: j + this.wave * 6,
      age: 0,
    });
  }
  spawn() {
    this.wave++;
    if (this.free) this.stationWave++;
    const final = this.free ? this.stationWave === 4 : this.wave === this.total;
    const assault = this.wave % 3 === 0;
    const n = 4 + (this.wave % 2 === 0 ? 1 : 0) + (this.op === 2 ? 1 : 0);
    this.pulse = 0;
    this.pulseIn = final ? 6 : assault ? 9 : Infinity;
    this.attack = 3.7;
    this.cannon = 1.9;
    this.next = 0;
    if (final) {
      this.fighter(0, 2800 + this.op * 380, 'Flagship', true);
      this.objective = this.bossName + ' · Breach the armour';
    } else {
      for (let j = 0; j < n; j++) {
        const role =
          j === 0 && assault
            ? 'Ace'
            : j === 1 && this.wave > 1
              ? 'Jammer'
              : j % 3 === 0
                ? 'Raider'
                : 'Striker';
        this.fighter(
          j,
          (255 + this.op * 21 + this.wave * 9) *
            (role === 'Ace' ? 2 : role === 'Jammer' ? 0.82 : 1),
          role,
        );
      }
      this.objective = assault
        ? 'Ace squad · Evade ion pulses'
        : this.escorting
          ? 'Hunt raiders · Defend Meridian'
          : 'Destroy the interceptors';
    }
    if(this.op===0 && this.wave===1)this.objective='Save Meridian · Eliminate raiders';
    storyWave(this);
    activate(this);
    this.emit('wave', this.objective);
  }
  view() {
    const f = this.flight,
      proj = (e) => f.project(e.pos);
    this.rocks = [];
    this.stations = [];
    for (const h of this.hubs) {
      if (!this.free && h.id > this.wave) continue;
      Object.assign(h, proj(h));
      if (h.inView && h.d > 12) this.stations.push(h);
    }
    for (const e of this.belt) {
      const v = proj(e);
      if(v.z<=.025 || v.d<4)continue;
      const radius=clamp(624*e.size*f.zoom/(v.d*v.z),1,550)
      if(Math.abs(v.x)<640+radius && Math.abs(v.y-360)<360+radius)
        this.rocks.push({ ...v,spin:e.spin+this.time*.037,variant:Math.floor(e.spin*7)%8,r:radius });
    }
    this.allies = [];
    if ((this.arrival || (this.escorting && this.wave)) && this.freighter?.pos) {
      const a = proj(this.freighter);
      if (a.inView) this.allies = [{ ...a, alive: true }];
    }
    if (this.perks & 4 && !this.duel) {
      this.wingPos = f.point(
        0.43 + 0.08 * Math.sin(this.time),
        0.09 + 0.08 * Math.cos(this.time * 0.7),
        105,
      );
      this.allies.push({ ...f.project(this.wingPos), alive: true, echo: true });
    }
    this.waypoint = this.beacon ? Object.assign(this.beacon, proj(this.beacon)) : null;
    this.guardCount = this.foes.filter((e) => e.role === 'Node').length;
    this.jammed = !this.keysStolen && this.foes.some((e) => e.role === 'Jammer' && e.hp > 0);
    this.enemies = [];
    this.boss = null;
    let angle = 100,
      closest = null;
    for (const e of this.foes) {
      const v = proj(e);
      Object.assign(e, v);
      const miss = this.retX || this.retY ? Math.acos(clamp((v.dx*this.retX-v.dy*this.retY+v.z)/Math.hypot(this.retX,this.retY,1),-1,1)) : e.angle;
      if (!(e.boss && this.guardCount) && miss < angle) {
        angle = miss;
        closest = e;
      }
      if (e.boss) {
        if (e.inView) this.boss = { ...v, phase: e.stage };
      } else if (e.inView) this.enemies.push(e);
    }
    this.aim = closest;
    this.aimError=angle;
    const target = angle < (closest?.boss ? 0.29 : 0.22) ? closest : null;
    if (this.target !== target) this.lock = 0;
    this.target = target;
  }
  get distance() {
    return this.distTravel;
  }
  hit(dmg) {
    if (this.shield || this.roll || this.safe || this.cloak || this.boost) return;
    this.damage += dmg;
    this.hp = Math.max(0, this.hp - dmg);
    this.emit('hit', this.p);
    if (this.ship === 5) {
      this.energy = Math.min(100, this.energy + 30);
      this.blast(this.target, 32);
    }
    if (!this.hp && this.ship === 6 && !this.revived) {
      this.revived = true;
      this.hp = this.max / 2;
      this.energy = 100;
    }
    if (!this.hp) this.end = 'Guardian down';
  }
  blast(e, dmg) {
    if (!e || e.hp <= 0) return;
    if (e.boss) {
      if (this.foes.some((o) => o.role === 'Node')) return;
      const threshold = (e.max * (2 - e.stage)) / 3;
      if (e.stage < 2 && e.hp - dmg <= threshold) {
        e.hp = threshold;
        e.stage++;
        const nodes = e.stage === 1 ? 1 : 2;
        for (let j = 0; j < nodes; j++) this.fighter(j, 200 + this.op * 22, 'Node');
        this.guardCount = nodes;
        this.target = null;
        this.lock = 0;
        if (this.op === 2 && e.stage === 2) this.fighter(2, 425, 'Ace');
        this.pulseIn = 4;
        this.emit('wave', 'Core sealed · Destroy the violet nodes');
        return;
      }
    }
    e.hp = Math.max(0, e.hp - dmg);
    this.flash = 0.095;
    if (!e.hp) {
      this.emit('burst', e);
      this.explosions.push({ pos: e.pos, age: 0, size: e.boss ? 2.3 : 1, seed: e.seed });
      if(e.callsign){
        this.objective='Clear the remaining patrol'
        this.emit('wave',e.callsign+' down · Flight codes recovered')
      }
      this.kills++;
      this.score += e.boss ? 5000 : 500;
      this.foes = this.foes.filter((f) => f !== e);
      if (e.role === 'Courier' && this.trial?.type === 1) resolveEcho(this, true);
      if (this.perks & 2) this.hp = Math.min(this.max, this.hp + 6);
      if (this.ship === 3) this.hp = Math.min(this.max, this.hp + 10);
      if (!this.foes.length) {
        if (this.trial) resolveEcho(this, false);
        this.volley = null;
        this.pulse = 0;
        this.danger = 0;
        this.next = 2.4;
        this.objective = (this.free ? this.stationWave === 4 : this.wave === this.total)
          ? 'Jump drive charging'
          : 'Scanning for hostiles';
      }
      this.target = null;
      this.lock = 0;
    }
  }
  tick(dt, u) {
    if (this.end || this.choice || this.briefing) return;
    if(this.landing){
      this.landing=Math.max(0,this.landing-dt)
      this.time+=dt
      this.speed=Math.floor(this.speed*Math.exp(-dt*4))
      if(!this.landing)this.end=this.route.contract?'Delivery complete':'Docked'
      return
    }
    if(this.transit){this.time+=dt;this.transit=Math.max(0,this.transit-dt);return}
    if(this.arrival){
      this.time+=dt
      this.arrival=Math.max(0,this.arrival-dt)
      const k=this.arrival/4
      this.freighter.pos=this.flight.point(-.37+1.12*k**3,-.09+.27*k,330+750*k*k)
      if(!this.arrival){
        this.spawn()
        this.attack=5
        this.cannon=2.2
        this.briefing=true
      }
      this.view()
      return
    }
    this.time += dt;
    this.explosions = this.explosions.filter((x) => (x.age += dt) < 1.65);

    if (this.intro > 0) {
      this.intro = Math.max(0, this.intro - dt);
      this.p.y = 508 - (10 * this.intro) / 4.2;
      return;
    }
    this.elapsed += dt;
    this.retX=(u.aimX||0)*.48
    this.retY=(u.aimY||0)*.34
    for (const k of ['impactCd', 'roll', 'rollCd', 'safe', 'cloak', 'gunCd', 'cool', 'flash'])
      this[k] = Math.max(0, this[k] - dt);
    const mx = clamp(u.x || 0, -1, 1),
      my = clamp(u.y || 0, -1, 1);
    this.bank += (mx * 0.81 - this.bank) * Math.min(1, dt * 6);
    const wasShield = this.shield;
    this.shield = !(this.pulse > 0 && u.boost) && !!u.shield && this.energy > 0 && !this.hot;
    if (this.shield && !wasShield) this.shieldAt = this.time;
    this.burst = u.brake || this.shield || this.dry ? 0 : Math.max(0,this.burst-dt)
    this.boost = !u.brake && (!!u.boost || this.burst>0) && this.thrust > 0 && !this.dry && !this.shield;
    if(this.guided && this.checkpoint===2 && this.boost)this.triedBoost=true
    this.energy = clamp(this.energy + dt * (this.shield ? -22 : 12), 0, 100);
    this.thrust = clamp(
      this.thrust + dt * (this.boost ? -30 : 13 + this.config.mods[2] * 3),
      0,
      100,
    );
    this.hot = this.energy <= 0 || (this.hot && this.energy < 24);
    this.dry = this.thrust <= 0 || (this.dry && this.thrust < 25);
    const rate = (this.boost ? 1.87 : 1.24) * fleet[this.ship][5];
    const f = this.flight,
      guide = this.retX || this.retY ? null : this.waypoint || this.aim;
    const cruise = (this.boost ? 782 : 348) * (0.94 + 0.06 * fleet[this.ship][5]);
    this.speed = Math.round(f.steer(dt, mx, my, rate, this.boost, guide, cruise, !!u.brake));
    // Barrel rolls displace the ship sideways throughout the manoeuvre.
    if (this.roll > 0)
      f.origin = add(
        f.origin,
        f.right,
        this.dir * dt * 155 * Math.sin((Math.PI * this.roll) / 0.55),
      );
    if(!this.duel && this.distTravel>this.nextBelt){
      this.nextBelt=this.distTravel+500
      // Recycle only remote rocks, well outside the visible approach.
      for(const rock of this.belt){
        const delta=add(rock.pos,f.origin,-1)
        if(dot(delta,delta)<4300**2)continue
        const a=rock.spin+this.time*.005
        rock.pos=rock.size>200?f.point((a%2>1?1:-1)*(.44+.18*Math.sin(a)),.32*Math.cos(a*3),3400+450*Math.sin(a*5)):f.point(Math.sin(a)*1.47,Math.cos(a*3.1)*.85,2000+600*Math.sin(a*5))
      }
    }
    if (!this.impactCd) {
      for (const rock of this.belt) {
        const dx = rock.pos[0] - f.origin[0],
          dy = rock.pos[1] - f.origin[1],
          dz = rock.pos[2] - f.origin[2];
        if (dx * dx + dy * dy + dz * dz > (rock.size + 3) ** 2) continue;
        this.impactCd = 0.65;
        this.explosions.push({ pos: rock.pos, age: 0, seed: rock.spin, size: 0.55 });
        this.belt.splice(this.belt.indexOf(rock), 1);
        if (this.boost || this.shield || this.safe) {
          this.score += 65;
          this.emit('spark', this.p);
        } else {
          this.hit(6);
          f.velocity = f.velocity.map((v) => v * 0.45);
          if (this.end) return;
        }
        break;
      }
    }
    this.yaw = Math.atan2(f.forward[0], f.forward[2]);
    this.pitch = Math.asin(clamp(f.forward[1], -1, 1));
    this.cameraLag += ((this.boost ? 1 : 0) - this.cameraLag) * (1 - Math.exp(-dt * 5));
    this.p.x += (-this.bank * 92 - this.p.x) * (1 - Math.exp(-dt * 9));
    this.p.y +=
      (497 - 23 * f.pitchRate + this.cameraLag * 34 + Math.sin(this.time * 2) * 2 - this.p.y) *
      (1 - Math.exp(-dt * 8));
    this.distTravel += (dt * this.speed) / 3.6;
    tickEcho(this, dt);
    if(this.job){
      tickJob(this,dt,u)
      if(this.end)return
      if(this.job){this.view();return}
    }
    if(this.route) {navigate(this,dt);if(this.end||this.transit)return}
    else if (this.beacon && !this.beacon.echo) {
      const v = f.project(this.beacon.pos);
      if (v.d < 74) {
        if(this.beacon.route && this.checkpoint<3){
          const turn=++this.checkpoint===2
          this.beacon={route:true,name:'Waypoint '+this.checkpoint+' / 3',pos:f.point(turn?-.24:.22,turn?-.085:.13,turn?1030:1180)}
          this.emit('wave',turn?'Meridian reports a distress call. Follow the signal.':'Raiders ahead. Find the freighter.')
          this.view()
          return
        }
        if(this.returning){this.end='Sector secure';return}
        const h = this.beacon;
        if (h.cleared) {
          this.hp = this.max;
          this.energy = this.thrust = 100;
          this.emit('wave', 'Docked · Hull restored');
          this.cycle();
        } else {
          this.freighter = { pos: f.point(-0.37, -0.09, 330) };
          this.beacon = null;
          if(this.guided && !this.wave){
            this.arrival=4
            this.freighter.pos=f.point(.75,.18,1080)
            this.boost=this.shield=false
            this.burst=this.retX=this.retY=0
            this.objective='Meridian  /  Distress signal'
            this.emit('wave','Meridian dropping out of warp. Raiders on its tail!')
            this.view()
            return
          }
          if(docking(this)){this.view();return}
          this.spawn();
          this.attack = 5;
          this.cannon = 2.2;
        }
      }
    }
    if (this.next > 0 && (this.next -= dt) <= 0) {
      this.next = 0;
      this.hp = Math.min(this.max, this.hp + 12);
      if (this.escorting) this.hull = Math.min(100, this.hull + 12);
      if (this.free && this.stationWave < 4) {
        this.spawn();
      } else if (this.free) {
        this.stationWave = 0;
        this.hubs[this.navigation].cleared = true;
        this.visits++;
        this.hp = Math.min(this.max, this.hp + 36);
        this.cycle();
        this.objective =
          this.visits === 3 ? 'All stations safe · Return' : 'Choose a station or return';
      } else {
        if (this.wave >= this.total) {
          if(this.story){
            this.beacon=this.hubs[0]
            this.beacon.pos=f.point(.64,.13,1000)
            this.objective='Return to Solace Yard'
            this.returning=true
            this.view()
            return
          }
          this.end = 'Sector secure';
          return;
        }
        this.beacon = this.hubs[this.wave % 3];
        this.beacon.pos = f.point(
          this.wave % 2 ? -0.98 : 1.32,
          this.wave % 2 ? 0.22 : -0.19,
          980 + this.wave * 60,
        );
        this.objective = this.story && [2,6,10,14,17].includes(this.wave) ? 'Dock at '+this.beacon.name : this.escorting ? 'Escort Meridian to the relay' : 'Cross the next relay';
        offer(this);
        if (this.choice) {
          this.view();
          return;
        }
      }
      if (!this.foes.length) this.emit('wave', this.objective);
    }
    if (this.freighter?.pos) {
      const dest = f.point(-0.4, -0.11, 370);
      this.freighter.pos = add(this.freighter.pos, add(dest, this.freighter.pos, -1), dt * 0.54);
    }
    for (const e of this.foes) {
      e.age += dt;
      pilotAI(this, e, dt);
    }
    this.view();
    const target = this.target;
    this.lock =
      target && (!this.jammed || target.role === 'Jammer') ? Math.min(1, this.lock + dt * 1.52) : 0;
    const gun = guns[this.config.gun],
      firing = u.fire || (this.auto && target);
    this.weapon = Math.min(100, this.weapon + dt * (firing ? 24 : 43));
    if (firing && !this.gunCd && this.weapon >= gun[4]) {
      this.weapon -= gun[4];
      this.gunCd = gun[2];
      const hit = target && (this.aimError < (target.boss ? 0.23 : 0.13) || this.lock >= 1);
      shoot(
        this,
        hit ? target : null,
        gun[3] * (this.overcharge?1.25:1) *
          fleet[this.ship][6] *
          (1 + this.config.mods[0] * 0.115) *
          (this.config.gun === 2 && target?.d > 400 ? 0.78 : 1),
        this.config.gun === 1,
      );
      if(this.guided && this.auto && target && !u.fire)this.autoHit=true
      this.emit('gun');
    }
    this.wingCd = Math.max(0, this.wingCd - dt);
    if (this.wingPos && target && !this.wingCd) {
      shoot(this, target, 19, true, 1650, this.wingPos);
      this.wingCd = 2.4;
    }
    stepShots(this, dt, (e, d) => this.blast(e, d));
    if (u.missile && !this.cool && this.lock >= 1 && this.target) {
      this.cool = this.perks & 1 ? 3.6 : 5;
      this.ordnance.push({ target, pos: [...f.origin], age: 0 });

      this.emit('salvo');
    }
    this.ordnance = this.ordnance.filter((m) => {
      m.age += dt;
      if (m.target.hp <= 0 || m.age > 4) return false;
      const v = add(m.target.pos, m.pos, -1),
        d = Math.sqrt(dot(v, v));
      if (d < 1350 * dt + 10) {
        this.blast(m.target, this.config.equipped?126:88);
        return false;
      }
      m.pos = add(m.pos, v, (1350 * dt) / d);
      return true;
    });
    this.traces = this.traces.filter((r) => (r.t -= dt) > 0);
    if (this.end) return;
    if (this.foes.length) {
      const flagship = this.foes.find((e) => e.boss);
      const phase = flagship?.stage || 0;
      if (flagship)
        this.objective =
          this.bossName +
          '  ' +
          ['I', 'II', 'III'][phase] +
          ' · ' +
          (this.guardCount
            ? 'Break nodes ×' + this.guardCount
            : ['Breach armour', 'Dodge railgun', 'Destroy core'][phase]);
      this.pulseIn -= dt;
      if (this.pulseIn <= 0 && !this.pulse) {
        this.pulse = 2.4;
        this.pulseIn = flagship ? (this.op === 0 ? 8 : 10) - phase * 1.45 : 13;
        this.emit('alert');
      }
      if (this.pulse > 0 && (this.pulse = Math.max(0, this.pulse - dt)) === 0) {
        if (this.safe || this.boost || this.cloak) {
          this.score += 450;
          this.emit('dodge');
        } else {
          this.shield = false;
          this.energy = 0;
          this.hot = true;
          if (this.escorting) this.hull = Math.max(0, this.hull - 12);
          this.hit(18 + phase * 4);
          if (this.end) return;
        }
      }
      this.attack -= dt * (1 + 0.2 * phase);
      this.cannon -= dt;
      if (!this.volley && this.cannon <= 0 && this.aim?.inView && this.attack > 1.5) {
        this.volley = {
          x: this.aim.x,
          y: this.aim.y,
          impact: add(f.origin, f.velocity, 1.1),
          source: this.aim,
          left: 1.1,
          boss: !!flagship,
        };
        this.cannon = flagship
          ? 3.2 - phase * 0.48
          : this.foes.some((e) => e.role === 'Ace')
            ? 3.3
            : 4.5;
      }
      if (this.volley) {
        const shot = this.volley;
        shot.left -= dt;
        if (shot.left <= 0) {
          this.volley = null;
          if (Math.hypot(...add(f.origin, shot.impact, -1)) < (shot.boss ? 44 : 26))
            this.hit(shot.boss ? 15 : 8);
          else {
            this.score += 120;
            this.emit('dodge');
          }
        }
      }
      if (this.end) return;
      if (this.attack <= 0 && !this.danger) {
        this.danger = 1.85;
        this.attack = (flagship ? 4.3 : 4.9) - 0.18 * Math.min(2, this.op);
        this.emit('alert');
      }
      if (this.escorting) {
        this.hull = Math.max(
          0,
          this.hull -
            dt *
              this.foes.reduce(
                (n, e) => n + (e.boss ? 0.15 : e.tactic === 'RAID' ? 0.27 : 0.07),
                0,
              ),
        );
        if (!this.hull) this.end = 'Meridian lost';
      }
    } else this.danger = 0;
    if (this.danger > 0 && (this.danger = Math.max(0, this.danger - dt)) === 0) {
      if (this.shield || this.safe || this.boost || this.cloak) {
        this.emit('parry');
        if (
          this.trial?.type === 2 &&
          this.trial.active &&
          this.shield &&
          this.time - this.shieldAt <= 0.6
        ) {
          if (++this.trial.progress === 2) resolveEcho(this, true);
          else this.emit('wave', 'Mirror code · One more late shield');
        }
        this.score += 200;
        if (this.shield && this.target) this.blast(this.target, this.ship === 0 ? 65 : 38);
      } else {
        this.hit(13 + this.op * 3);
      }
    }
  }
}
