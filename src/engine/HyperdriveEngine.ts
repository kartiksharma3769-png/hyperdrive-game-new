import { port, skyShell } from './port';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { SunRig } from './lighting';
import { Airspace, seaLevel } from './airspace';
import { FlightWorld, landscapes } from './flightWorld';
import { Cinematic } from './cinematic';
import {
  buildPlayerHoverJet,
  createShipMaterialSet,
  applyLiveryColors,
  type ShipParts,
} from './shipBuilder';
import { graphicsBudget, type Effect } from '../game/graphics';
import type { QualityPreset } from '../types/game';
const terrains = [
  'SOLAR_VALLEY',
  'OBSIDIAN_RIDGE',
  'CRYO_HORIZON',
  'AMBER_DUNES',
  'VOID_ECLIPSE',
] as const;
const ships = ['VALKYRIE', 'PHANTOM', 'TITAN', 'SERAPHIM', 'OMEGA', 'SPHERE', 'RAINBOW'] as const;
const paints = [
  'SOLAR_WHITE',
  'STEALTH',
  'AURUM',
  'SOLAR_WHITE',
  'NEBULA',
  'CRIMSON',
  'COBALT',
] as const;
const colors = [0x60edff, 0xff7756, 0xffbd42, 0x67ffc9, 0xb68aff, 0xff4764, 0xff87ef];
type Shot = { pos: number[]; v: number[]; heavy: boolean };
type Point = {
  z?: number;
  v?: number[];
  x: number;
  y: number;
  lean?: number;
  r?: number;
  d?: number;
};
interface Flight {
  bolts?: Shot[];
  incoming?: Shot[];
  flight?: {
    origin: number[];
    forward: number[];
    right: number[];
    up: number[];
    zoom: number;
    pitchRate: number;
  };
  waypoint?: Point & { inView:boolean };
  job?: { kind:string };
  stations?: Array<Point & { id: number; z: number }>;
  previewAngle?: number;
  cameraLag?: number;

  op?: number;
  guardCount?: number;
  orbital?: boolean;
  yaw: number;
  pitch: number;
  intro: number;
  ship: number;
  sector: number;
  distance: number;
  time: number;
  p: Point;
  speed: number;
  boost: boolean;
  bank: number;
  roll: number;
  dir: number;
  wings: number;
  shield: boolean;
  emp: number;
  damage: number;
  cloak: number;
  allies: (Point & { alive: boolean; echo?: boolean })[];
  enemies: (Point & { hp: number; k: number })[];
  rocks: (Point & { spin: number })[];
  tris: Point[];
  boss: null | (Point & { phase: number });
  escape: boolean;
}
const metal = (color: number) =>
  new T.MeshStandardMaterial({ color, metalness: 0.46, roughness: 0.37 });
function asteroid(detail: number) {
  const g = new T.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const r =
      0.93 + 0.14 * Math.sin(6 * x + 3 * y) * Math.cos(z * 8) + 0.13 * Math.sin(3 * y - 5 * z);
    pos.setXYZ(i, x * r, y * r, z * r);
  }
  g.computeVertexNormals();
  return g;
}
function batch(geometry: T.BufferGeometry, mat: T.Material, n = 32) {
  const mesh = new T.InstancedMesh(geometry, mat, n);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  return mesh;
}
// The perspective projection uses the same flight coordinates as collision checks.
const focal = 360 / Math.tan(Math.PI / 6);
function at(o: T.Object3D, p: Point, z: number, size: number) {
  const unit = z / focal;
  o.position.set(p.x * unit, 3 + (360 - p.y) * unit, 14 - z);
  o.scale.setScalar(unit * size);
}
function wing(enemy = false) {
  const surfaces: T.BufferGeometry[] = [];
  const plate = (geo: T.BufferGeometry, color: number, x = 0, y = 0, z = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.translate(x, y, z);
    g.computeVertexNormals();
    const tint = new T.Color(color),
      data = new Float32Array(3 * g.getAttribute('position').count);
    for (let j = 0; j < data.length; j += 3) tint.toArray(data, j);
    g.setAttribute('color', new T.BufferAttribute(data, 3));
    surfaces.push(g);
  };
  const dark = 0x223048,
    paint = enemy ? 0xeebec9 : 0xd6eeff;
  plate(new T.OctahedronGeometry().scale(0.27, 0.32, 1.25), paint);
  plate(new T.IcosahedronGeometry(1, 1).scale(0.145, 0.14, 0.43), dark, 0, 0.21, -0.28);
  for (const side of [-1, 1]) {
    const foil = new T.BufferGeometry();
    foil.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          0,
          0,
          -0.97,
          side * 1.12,
          0.06,
          enemy ? -0.32 : 0.6,
          0,
          0.16,
          0.4,
          side * 1.03,
          -0.03,
          0.79,
          0,
          -0.12,
          0.44,
        ],
        3,
      ),
    );
    foil.setIndex([0, 1, 2, 2, 1, 3, 0, 4, 1, 1, 4, 3, 3, 4, 2, 2, 4, 0]);
    plate(foil, paint);
    plate(
      new T.CylinderGeometry(0.12, 0.15, 0.98, 8).rotateX(Math.PI / 2),
      dark,
      0.39 * side,
      0.03,
      0.27,
    );
    plate(
      new T.CylinderGeometry(0.086, 0.1, 0.12, 8).rotateX(Math.PI / 2),
      0xb3eeff,
      0.39 * side,
      0.03,
      0.74,
    );
    plate(
      new T.BoxGeometry(0.055, 0.42, 0.42).rotateX(-0.57).rotateZ(-side * 0.27),
      dark,
      0.62 * side,
      0.18,
      0.49,
    );
    plate(
      new T.BoxGeometry(0.047, 0.06, 0.76).rotateY(side * 0.67),
      enemy ? 0xffffff : 0x249edd,
      0.71 * side,
      0.081,
      0.16,
    );
  }
  return mergeGeometries(surfaces);
}
function armor(color: number) {
  const mat = metal(color);
  mat.vertexColors = true;
  mat.side = T.DoubleSide;
  return mat;
}
function lifeboat() {
  const pod = new T.Group();
  const hull = new T.Mesh(new T.CapsuleGeometry(.48,.95,4,10),metal(0xe6f0f7));
  const glass = new T.Mesh(new T.SphereGeometry(.39,12,8),metal(0x142339));
  glass.position.set(0,.24,.27);
  const beacon = new T.MeshBasicMaterial({color:0xffab32});
  for(const y of [-.53,.53]){
    const band=new T.Mesh(new T.CylinderGeometry(.51,.51,.14,10),beacon);
    band.position.y=y;
    pod.add(band);
  }
  pod.add(hull,glass);
  return pod;
}
export class HyperdriveEngine {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(60, 16 / 9, 0.12, 810);
  private sun = new T.DirectionalLight(0xffdfac, 3.4);
  private spot = new T.Object3D();
  private veil = new T.TextureLoader().load('/veil.webp');
  private sky = new T.TextureLoader().load('/orbit.webp');
  private pod = lifeboat();
  private ports = [0, 1, 2].map(port);
  private dome = skyShell(this.veil);
  private frameRotation = new T.Quaternion();
  private zAxis = new T.Vector3(0, 0, 1);
  private tracers = batch(
    new T.CylinderGeometry(1, 0.36, 1, 6).rotateX(Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    96,
  );
  private player = new T.Group();
  private body = new T.Group();
  private paint = createShipMaterialSet('SOLAR_WHITE', 'DEFAULT', false, 4);
  private parts!: ShipParts;
  private floor = metal(0x425573);
  private stone = metal(0x67433a);
  private rig = new SunRig(this.floor, this.stone, this.paint);
  private air = new Airspace(this.rig.stone.packed);
  private world = new FlightWorld();
  private post = new Cinematic();
  private tile = new T.Mesh(new T.PlaneGeometry(740, 720), this.floor);
  private ridges = batch(new T.CylinderGeometry(0.31, 0.69, 1, 7), this.stone, 64);
  private rocks = [batch(asteroid(1), this.stone, 480), batch(asteroid(7), this.stone, 120)];
  private tri = [
    batch(new T.TetrahedronGeometry(), new T.MeshBasicMaterial({ color: 0x3fffff })),
    batch(new T.TorusGeometry(0.84, 0.17, 6, 3), new T.MeshBasicMaterial({ color: 0x47ffff })),
  ];
  private fleet = batch(wing(), armor(0xcedcec));
  private drones = batch(wing(true), armor(0xeeeeff));
  private jets = batch(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshBasicMaterial({ color: 0xffffff }),
    64,
  );
  private field = new T.Mesh(
    new T.IcosahedronGeometry(1, 2),
    new T.MeshBasicMaterial({
      color: 0x70eeff,
      transparent: true,
      opacity: 0.066,
      wireframe: true,
      depthWrite: false,
    }),
  );
  private core = new T.Group();
  private tmp = new T.Object3D();
  private fog = new T.FogExp2(0x669fca, 0.004);
  private last = -1;
  private prev = 0;
  private dmg = 0;
  private crash = 0;
  private fail = false;
  constructor(private r: T.WebGLRenderer) {
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    r.debug.onShaderError = () => {
      this.fail = true;
    };
    r.domElement.addEventListener('webglcontextlost', () => {
      this.fail = true;
    });
    this.camera.position.set(0, 3, 14);
    this.veil.colorSpace = T.SRGBColorSpace;
    this.sky.colorSpace = T.SRGBColorSpace;
    this.scene.background = this.sky;
    this.scene.fog = this.fog;
    const hemi = new T.HemisphereLight(0xd1ecff, 0x9e8cad, 2.25);
    const key = new T.DirectionalLight(0xbfeaff, 2);
    key.position.set(-6, 8, 3);
    const map = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    map.needsUpdate = true;
    // Reuse the procedural height field for mineral colour, including low tiers.
    const packed = this.rig.stone.packed.image
    if(!packed.data) throw new Error("Missing rock height field")
    const albedo = new Uint8Array(packed.data.length)
    for(let i=0;i<albedo.length;i+=4){
      const value = Math.max(45,Math.min(255, 180+(packed.data[i+2]-148)*2.4+(packed.data[i+3]-128)*.31))
      albedo[i]=albedo[i+1]=albedo[i+2]=value
      albedo[i+3]=255
    }
    const rockMap=new T.DataTexture(albedo,packed.width,packed.height)
    rockMap.wrapS=rockMap.wrapT=T.RepeatWrapping
    rockMap.repeat.set(4,3)
    rockMap.generateMipmaps=true
    rockMap.minFilter=T.LinearMipmapLinearFilter
    rockMap.magFilter=T.LinearFilter
    rockMap.needsUpdate=true
    this.stone.map=rockMap;
    this.floor.map = map;
    this.floor.map.needsUpdate = true;
    this.floor.map.wrapS = this.floor.map.wrapT = T.RepeatWrapping;
    this.floor.map.repeat.set(48, 48);
    this.tile.rotation.x = -Math.PI / 2;
    this.tile.position.set(0, seaLevel, -287);
    this.world.relief.mesaMap.value = this.rig.stone.packed;
    this.world.root.position.y = seaLevel;
    this.player.add(this.body);
    for (const m of [this.sun, key, hemi, this.world.root, this.ridges, this.fleet, this.drones])
      m.traverse((n) => n.layers.enable(3));
    for (const m of [this.ridges, this.fleet, this.drones, this.air.root, ...this.rocks])
      m.traverse((n) => n.layers.enable(2));
    for (const m of [this.field, this.jets, ...this.tri]) m.layers.enable(1);
    const orb = new T.Mesh(new T.IcosahedronGeometry(1, 3), metal(0x271222));
    this.core.add(orb);
    for (let i = 0; i < 3; i++) {
      const ring = new T.Mesh(
        new T.TorusGeometry(1.12 + i * 0.14, 0.052, 8, 48),
        new T.MeshBasicMaterial({ color: i === 1 ? 0x78eaff : 0xff9037 }),
      );
      this.core.add(ring);
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const claw = new T.Mesh(new T.ConeGeometry(0.35, 4 - i * 0.48, 5), metal(0x91394a));
        claw.rotation.z = -side * (1.34 + i * 0.14);
        claw.position.set(side * (2.52 - i * 0.28), 0.57 - i * 0.34, -0.3);
        this.core.add(claw);
      }
    this.tracers.layers.enable(1);
    this.scene.add(
      this.tracers,
      hemi,
      key,
      this.sun,
      this.spot,
      this.dome,
      this.pod,
      ...this.ports,
      this.world.root,
      this.air.root,
      this.tile,
      this.ridges,
      this.player,
      this.field,
      this.core,
      this.fleet,
      this.drones,
      this.jets,
      ...this.rocks,
      ...this.tri,
    );
  }
  private put(m: T.InstancedMesh, color?: number) {
    if (m.count >= m.instanceMatrix.count) return;
    this.tmp.updateMatrix();
    m.setMatrixAt(m.count, this.tmp.matrix);
    if (color !== undefined) {
      m.setColorAt(m.count, new T.Color(color));
      m.instanceColor!.needsUpdate = true;
    }
    m.count++;
    m.instanceMatrix.needsUpdate = true;
  }
  render(g: Flight, tier: QualityPreset, effects: Record<Effect, boolean>, w: number, h: number) {
    if (this.fail || this.r.getContext().isContextLost()) throw Error('WebGL unavailable');
    if (this.r.domElement.width !== w || this.r.domElement.height !== h)
      this.r.setSize(w, h, false);
    const b = graphicsBudget(tier, { effects, bloomEnabled: true, shadowsEnabled: true }, w < 980);
    const t = g.time,
      dt = Math.min(0.25, Math.max(0, t - this.prev)),
      dz = (dt * g.speed) / 3.6;
    this.prev = t;
    if (this.last !== g.ship) {
      this.last = g.ship;
      applyLiveryColors(this.paint, paints[g.ship]);
      this.paint.hullTrimMat.color.setHex(colors[g.ship]);
      this.parts = buildPlayerHoverJet(this.body, this.paint, ships[g.ship]);
      this.body.traverse((n) => {
        if (!n.layers.isEnabled(1)) n.layers.enable(2);
      });
      this.player.scale.setScalar(1);
      this.player.position.set(0, 0, 0);
      this.player.updateMatrixWorld(true);
      this.body.rotation.set(0, 0, 0);
      this.body.scale.setScalar(1);
      const bounds = new T.Box3().setFromObject(this.body, true).getSize(new T.Vector3());
      this.body.scale.setScalar(163 / Math.max(2, bounds.x, bounds.z * 0.72));
    }
    const orbit = !!g.orbital;
    const f = g.flight;
    this.scene.background = orbit ? null : this.sky;
    this.dome.visible = orbit;
    const marker = g.waypoint;
    this.pod.visible = !!(orbit && marker?.inView && g.job?.kind==='pods');
    if(this.pod.visible && marker){
      const distance=marker.d ?? 500;
      at(this.pod,marker,distance*.28,Math.min(96,11000/distance));
      this.pod.rotation.set(.2,t*.6,Math.sin(t)*.45);
    }
    for (const port of this.ports) port.visible = false;
    if (f && orbit) {
      const u = this.dome.material.uniforms;
      u.rightDir.value.fromArray(f.right);
      u.upDir.value.fromArray(f.up);
      u.nose.value.fromArray(f.forward);
      u.zoom.value = f.zoom;
      u.clock.value = t;
      for (const station of g.stations ?? []) {
        const mesh = this.ports[station.id],
          dist = station.d ?? 1;
        if (dist < 46) continue;
        mesh.visible = true;
        at(
          mesh,
          station,
          T.MathUtils.clamp(dist * station.z * 0.28, 18, 580),
          (focal * 92 * f.zoom) / Math.max(60, dist * station.z),
        );
        mesh.rotation.set(
          0.15 * Math.sin(station.id + t * 0.08),
          0.19 + station.x * 0.00028,
          t * 0.085 + station.id,
        );
      }
    }
    this.spot.visible = true;
    this.tile.visible = !orbit;
    this.ridges.visible = !orbit;
    at(this.player, g.p, 14, orbit ? 1.72 + 0.085 * g.intro - 0.2 * (g.cameraLag ?? 0) : 1);
    this.body.rotation.set(
      orbit ? 0.21 + (f?.pitchRate ?? 0) * 0.13 : 0.37,
      -g.bank * 0.19 + (orbit ? Math.pow(g.intro / 4.2, 2) * 2.46 : 0),
      -g.bank * 0.57 + (g.roll ? g.dir * Math.PI * 2 * (1 - g.roll / (orbit ? 0.55 : 0.52)) : 0),
    );
    if (g.previewAngle !== undefined) {
      at(this.player, g.p, 14, 1.95);
      this.body.rotation.set(0.59, g.previewAngle, -0.09);
    }
    this.body.visible = true;
    if (this.parts.omegaRing) this.parts.omegaRing.rotation.z = t * 2;
    if (this.parts.sphereBody) this.parts.sphereBody.rotation.x = -t * 2;
    for (const m of this.parts.plumes) m.scale.y = (g.boost ? 1.85 : 1) + 0.12 * Math.sin(t * 52);
    this.field.visible = g.shield || g.emp > 0 || g.cloak > 0;
    this.field.material.opacity = g.shield ? 0.045 : 0.08;
    this.field.material.color.setHex(g.emp ? 0xc477ff : 0x57dfff);
    at(this.field, g.p, 14, orbit ? 140 : 86);
    this.field.rotation.y = t;
    const id = terrains[g.sector],
      style = landscapes[id],
      elevation = 0.72 - 0.6 * Math.min(1, t / (orbit ? 600 : 445));
    this.sun.position.set(28, 120 * elevation + 18, -112);
    this.sun.color.setHex(style.sun);
    this.sky.repeat.set(0.94, 0.94);
    this.sky.offset.set(0.03 + g.p.x * 0.000018, 0.06 * (1 - elevation));
    this.spot.position.set(
      (-g.p.x * 0.000018 * 1280 * 410) / focal,
      3 + ((210 - 46 * (1 - elevation)) * 410) / focal,
      -396,
    );
    this.fog.density=orbit?.0015:.004;
    this.fog.color.setHex(style.haze).multiplyScalar(0.7);
    this.floor.color.setHex(style.ground);
    this.stone.color.setHex(orbit ? 0x586375 : style.stone);
    this.stone.roughness = orbit ? 0.91 : 0.46;
    this.stone.metalness = orbit ? 0.05 : 0.46;
    this.floor.roughness = g.sector === 2 ? 0.19 : 0.65;
    this.floor.map!.offset.y = -(g.distance / 15) % 1;
    this.world.relief.mesaSteps.value = b.relief;
    this.world.leafSun.value.copy(this.sun.position);
    this.world.root.visible = !orbit;
    if (!orbit) this.world.step(id, tier, 0, dz, dt, g.boost);
    this.air.root.visible = !orbit && tier !== 'LOW';
    if (!orbit)
      this.air.step(0, dz, t, this.fog.color, this.sun.color, b.ultra ? 4 : b.rich ? 3 : 2);
    this.air.root.children[0].visible = g.sector !== 2 && g.sector !== 3;
    for (const mesh of this.air.root.children.slice(1)) mesh.visible = g.sector === 0;
    const o = this.tmp;
    for (const m of [this.ridges, ...this.rocks, ...this.tri, this.fleet, this.drones, this.jets])
      m.count = 0;
    for (let i = 0; i < (orbit ? 0 : 48); i++) {
      let side = i % 2 ? 1 : -1,
        height = 5 + 11 * (0.5 + 0.5 * Math.sin(i * 5.4));
      o.position.set(
        side * (23 + Math.sin(i) * 3),
        seaLevel + height / 2,
        (((i >> 1) * 14 + g.distance) % 336) - 314,
      );
      o.rotation.set(0, i * 0.25, 0);
      o.scale.set(5, height, 7);
      this.put(this.ridges);
    }
    this.tracers.count = 0;
    if (orbit && f) {
      const basis = new T.Matrix4().set(
        ...([
          f.right[0],
          f.right[1],
          -f.right[2],
          0,
          f.up[0],
          f.up[1],
          -f.up[2],
          0,
          -f.forward[0],
          -f.forward[1],
          f.forward[2],
          0,
          0,
          0,
          0,
          1,
        ] as Parameters<T.Matrix4['set']>),
      );
      this.frameRotation.setFromRotationMatrix(basis);
      const cameraPos = new T.Vector3(f.origin[0], f.origin[1], -f.origin[2]);
      const dir = new T.Vector3();
      for (const list of [g.bolts, g.incoming])
        for (const s of list ?? []) {
          o.position
            .set(s.pos[0], s.pos[1], -s.pos[2])
            .sub(cameraPos)
            .applyQuaternion(this.frameRotation);
          if (o.position.z > -8 || o.position.z < -2100) continue;
          const d = -o.position.z;
          o.position.multiplyScalar(0.28);
          o.position.x *= f.zoom;
          o.position.y = o.position.y * f.zoom + 3;
          o.position.z += 14;
          dir.set(s.v[0], s.v[1], -s.v[2]).normalize().applyQuaternion(this.frameRotation);
          o.quaternion.setFromUnitVectors(this.zAxis, dir);
          const width = 0.28 * Math.max(0.06, d * 0.002);
          o.scale.set(width, width, Math.min(d * 0.105, 8));
          this.put(this.tracers, list === g.incoming ? 0xff3210 : s.heavy ? 0xff42ed : 0x53ffff);
        }
      for (const station of g.stations ?? []) {
        const port = this.ports[station.id];
        if (!port.visible) continue;
        port.quaternion.copy(this.frameRotation);
        port.rotateY([0.12, -1.1, 2.2][station.id]);
        port.rotateX([0.22, 0.45, -0.41][station.id]);
        port.rotateZ(t * 0.085 + station.id);
      }
    }
    for (const a of g.rocks) {
      at(
        o,
        a,
        orbit
          ? T.MathUtils.clamp((a.d ?? 300) * (a.z ?? 1) * 0.28, 16, 570)
          : 19 + Math.max(0, 400 - a.y) * 0.09,
        a.r ?? 29,
      );
      o.rotation.set(a.spin, a.spin * 0.7, 0);
      if (orbit) o.quaternion.premultiply(this.frameRotation);
      if (orbit) o.scale.y *= 0.82 + 0.18 * Math.sin(a.spin);
      this.put(this.rocks[+(tier !== 'LOW' && (orbit ? (a.r ?? 0)>28 : a.y>230))]);
    }
    for (const a of g.tris) {
      at(o, a, 20 + Math.max(0, 400 - a.y) * 0.08, 18);
      o.rotation.set(0.22, 0.45 * Math.sin(t * 2), t);
      this.put(this.tri[+(a.y > 180)]);
    }
    for (const a of g.allies)
      if (a.alive) {
        at(o, a, orbit ? 45 : 12, a.echo ? 36 : orbit ? 90 : 39);
        o.rotation.set(0.32, 0, 0);
        this.put(this.fleet);
        for (const dir of [-1, 1]) {
          at(o, { x: a.x + dir * 16, y: a.y + 20 }, 11, 5);
          this.put(this.jets, 0x55ffff);
        }
      }
    for (const a of g.enemies)
      if (a.hp > 0) {
        at(
          o,
          a,
          orbit ? T.MathUtils.clamp((a.d ?? 300) * (a.z ?? 1) * 0.28, 18, 550) : 30,
          orbit
            ? T.MathUtils.clamp((15500 * (f?.zoom ?? 1)) / ((a.d ?? 320) * (a.z ?? 1)), 19, 95)
            : a.k === 1
              ? 21
              : a.k === 5
                ? 49
                : 32,
        );
        o.rotation.set(
          -0.48,
          Math.PI + (a.lean ?? 0) * 0.62,
          0.31 * Math.sin(t * 2 + a.x * 0.01) + (a.lean ?? 0) * 0.47,
        );
        if (orbit && a.v) {
          const heading = new T.Vector3(a.v[0], a.v[1], -a.v[2]).applyQuaternion(
            this.frameRotation,
          );
          if (heading.lengthSq() > 1) {
            o.quaternion.setFromUnitVectors(this.zAxis, heading.normalize().negate());
            o.rotateZ((a.lean ?? 0) * 0.66);
          }
        }
        o.scale.x *= 1 + (a.k % 3) * 0.2;
        this.put(
          this.drones,
          [
            0xe84142, 0xf87a23, 0xd34164, 0xf63a12, 0x9a34e4, 0x27b2cb, 0xd89c41, 0xbb64fa,
            0xfb24da,
          ][a.k],
        );
      }
    const boss = g.boss;
    this.core.visible = !!boss && !g.escape;
    if (boss && !g.escape) {
      at(
        this.core,
        boss,
        orbit ? T.MathUtils.clamp((boss.d ?? 420) * 0.28, 22, 450) : 62,
        orbit ? T.MathUtils.clamp(25000 / (boss.d ?? 420), 35, 100) : 57,
      );
      const kind = orbit ? (g.op ?? 0) : 4;
      const rate = 0.45 + boss.phase * 0.25;
      this.core.rotation.z =
        kind === 0
          ? t * rate
          : kind === 1
            ? Math.PI / 2 + 0.21 * Math.sin(t)
            : kind === 3
              ? -t * rate
              : 0.08 * Math.sin(t * rate);
      this.core.children.slice(4).forEach((claw, i) => {
        const side = i < 4 ? -1 : 1,
          blade = i % 4;
        const tilt =
          kind === 0
            ? 0.39 + blade * 0.78
            : kind === 1
              ? 1.25 + 0.42 * Math.sin(rate * t + blade * 0.7)
              : kind === 3
                ? 0.6 + blade * 0.66
                : 1.34 + blade * 0.14;
        const r = 2.15 + boss.phase * 0.13;
        claw.rotation.z = -side * tilt;
        claw.position.set(
          side * r * Math.sin(tilt),
          r * Math.cos(tilt),
          -0.3 + 0.27 * Math.sin(t + blade),
        );
        const mat = (claw as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material;
        mat.color.setHex([0x387cb1, 0x268e73, 0xa83346, 0x964baf, 0x91394a][kind]);
        mat.emissive.setHex(g.guardCount ? 0x482384 : boss.phase === 2 ? 0x731e03 : 0);
      });
      this.core.children
        .slice(1, 4)
        .forEach((ring, i) => ring.rotation.set(0.68 * Math.sin(t + i), 0.83 * Math.cos(t + i), t));
      (
        this.core.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      ).material.emissive.setHex([0x166397, 0x94224c, 0xff4110][boss.phase]);
    }
    this.crash = g.damage > this.dmg ? 1 : Math.max(0, this.crash - dt * 2);
    this.dmg = g.damage;
    if (orbit) {
      b.cascades = 0;
      this.spot.position.set(
        ((-290 - 250 * Math.sin(g.yaw)) * 410) / focal,
        ((160 + 130 * Math.sin(g.pitch)) * 410) / focal,
        -396,
      );
      this.fog.color.setHex(0x284365);
      if (f) {
        const light = [-0.65, 0.38, 1];
        const axis = (v: number[]) => v[0] * light[0] + v[1] * light[1] + v[2];
        this.spot.position.set(
          axis(f.right) * 310,
          3 + axis(f.up) * 310,
          14 - axis(f.forward) * 310,
        );
        this.spot.visible = axis(f.forward) > 0.22;
        this.sun.position.set(axis(f.right) * 110, axis(f.up) * 110, -axis(f.forward) * 110);
      }
    }
    this.rig.render(
      this.r,
      this.scene,
      this.camera,
      this.sun,
      this.player,
      b,
      t,
      !orbit && g.sector === 2,
      true,
      false,
    );
    this.post.render(
      this.r,
      this.scene,
      this.camera,
      b,
      true,
      this.spot,
      elevation,
      this.sun.color,
      this.player,
      this.parts.plumes,
      t,
      g.speed / 3.1,
      g.boost,
      this.crash,
    );
    if (this.fail) throw Error('Shader compilation failed');
  }
}
export function create(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!context) return null;
  return new HyperdriveEngine(new T.WebGLRenderer({ canvas, context }));
}
