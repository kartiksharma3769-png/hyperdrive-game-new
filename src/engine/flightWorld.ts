import { parallaxGLSL } from './surfaceDetail';
import * as THREE from 'three';
import { createSeededRng } from '../game/rules';
import type { MapId, QualityPreset } from '../types/game';

type Region = Exclude<MapId, 'DYNAMIC_WARP'>;
export const landscapes = {
  SOLAR_VALLEY: {
    haze: 0x69a9c8,
    zenith: 0x060e36,
    ground: 0x16355b,
    sun: 0xff9b58,
    light: 0x60efff,
    stone: 0x29456d,
    wind: 0.6,
    fall: 0.35,
  },
  AMBER_DUNES: {
    haze: 0xff995c,
    zenith: 0x392044,
    ground: 0x793b30,
    sun: 0xffcf6b,
    light: 0xffbc59,
    stone: 0x973f2c,
    wind: 7,
    fall: 1.4,
  },
  CRYO_HORIZON: {
    haze: 0x7ddbea,
    zenith: 0x0a2157,
    ground: 0x4b859f,
    sun: 0xc4faff,
    light: 0x91fff9,
    stone: 0x4598be,
    wind: 2.5,
    fall: 5.5,
  },
  OBSIDIAN_RIDGE: {
    haze: 0xb571cf,
    zenith: 0x1e0b3e,
    ground: 0x332249,
    sun: 0xff8265,
    light: 0x43ffce,
    stone: 0x4b337c,
    wind: -2,
    fall: -1.4,
  },
  VOID_ECLIPSE: {
    haze: 0xc64549,
    zenith: 0x170b24,
    ground: 0x451e32,
    sun: 0xff612a,
    light: 0xff7b44,
    stone: 0x542536,
    wind: 3,
    fall: -3.5,
  },
} satisfies Record<Region, Record<string, number>>;

export function sceneryBudget(q: QualityPreset) {
  if (q === 'LOW') return { rows: 8, particles: 0 };
  if (q === 'MOBILE_HIGH') return { rows: 12, particles: 84 };
  if (q === 'HIGH') return { rows: 16, particles: 156 };
  return { rows: 22, particles: 260 };
}

// One merged, repeating strip per landscape. All decorative geometry stays outside the corridor.
const span = 440;
export function horizonGeometry(id: Region, rows: number) {
  const rng = createSeededRng('skyline/' + id);
  const vertices: number[] = [],
    colors: number[] = [],
    uv: number[] = [];
  const base = new THREE.Color(landscapes[id].stone);
  const rim = new THREE.Color(landscapes[id].light).multiplyScalar(2);
  const tint = new THREE.Color();
  function tier(
    x: number,
    z: number,
    y: number,
    h: number,
    r: number,
    top: number,
    sides: number,
    lean: number,
    brightness: number,
    lit = false,
  ) {
    function corner(i: number, upper: boolean) {
      const a = (2 * Math.PI * (i + 0.5)) / sides,
        rad = upper ? top : r;
      vertices.push(
        x + Math.cos(a) * rad + (upper ? lean : 0),
        y + (upper ? h : 0),
        z + Math.sin(a) * rad * 0.82,
      );
      // A second UV component of zero suppresses the facade on cliffs and caps.
      uv.push(i % 2, (id === 'SOLAR_VALLEY' || id === 'VOID_ECLIPSE') && h > 20 && upper ? 1 : 0);
      const shade = lit ? 1 : brightness * (upper ? 1 : 0.62);
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    for (let i = 0; i < sides; i++) {
      const face = 0.72 + 0.42 * Math.cos((i * 2 * Math.PI) / sides);
      tint.copy(lit ? rim : base).multiplyScalar(lit ? 1 : face);
      corner(i, false);
      corner(i, true);
      corner(i + 1, true);
      corner(i, false);
      corner(i + 1, true);
      corner(i + 1, false);
      if (top > 0 && i > 0 && i < sides - 1) {
        corner(0, true);
        corner(i + 1, true);
        corner(i, true);
      }
    }
  }
  for (let i = 0; i < rows; i++)
    for (const side of [-1, 1]) {
      const z = (-(i + rng() * 0.5) * span) / rows;
      const x = side * (86 + rng() * 82);
      const h = 18 + rng() * 54;
      const w = 6 + rng() * 12;
      if (id === 'AMBER_DUNES') {
        let y = -2;
        for (let j = 0; j < 5; j++) {
          const rad = w * (1.7 - 0.19 * j);
          tier(x, z, y, h * 0.18, rad, rad * (0.7 + rng() * 0.38), 8, 0, j % 2 ? 0.53 : 0.93);
          y += h * 0.18;
        }
      } else if (id === 'CRYO_HORIZON' || id === 'OBSIDIAN_RIDGE') {
        const ice = id === 'CRYO_HORIZON';
        for (let j = -1; j <= 1; j++) {
          const height = h * (j === 0 ? 1 : 0.52);
          const tilt = side * height * (0.16 + j * 0.16);
          tier(x + w * j, z + j * 3, -2, height, w * 0.86, ice ? 1 : 3, ice ? 5 : 4, tilt, 1.2);
          if (!ice) tier(x + w * j + tilt, z + j * 3, height - 2, 1, 3, 3, 4, 0, 1, true);
        }
      } else {
        const eclipse = id === 'VOID_ECLIPSE';
        const n = eclipse ? 8 : 4;
        tier(x, z, -1, h, w, w * 0.66, n, 0, 1);
        tier(x, z, h - 1, 0.9, w * 0.69, w * 0.69, n, 0, 1, true);
        tier(x, z, h - 0.1, h * 0.16, w * 0.65, w * 0.39, n, 0, 1.1);
        tier(x, z, h * 1.16 - 0.1, 11, eclipse ? 4 : 0.65, 0.15, n, 0, 1.1);
        if (i % 3 === 0) tier(x, z, h * 0.75, 1.35, w * 1.25, w * 1.25, n, 0, 0.65);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

export class FlightWorld {
  readonly root = new THREE.Group();
  private material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private strip = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private repeat = this.strip.clone();
  private weather = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      size: 0.13,
    }),
  );
  private key = '';
  private distance = 0;
  private drift = 0;
  private drop = 0;
  private seed = new Float32Array(260 * 3);
  private streaks = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      transparent: true,
      depthWrite: false,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    }),
  );

  readonly relief = {
    mesaMap: { value: null as THREE.Texture | null },
    mesaSteps: { value: 0 },
    rocky: { value: 0 },
  };
  private readonly leaves = new THREE.InstancedMesh(
    new THREE.BufferGeometry(),
    new THREE.MeshLambertMaterial({ color: 0x7a933a, side: THREE.DoubleSide }),
    360,
  );
  readonly leafSun = { value: new THREE.Vector3() };
  private travel = { value: 0 };

  constructor() {
    // One instanced draw for wind-bent rosettes outside the playable corridor.
    const blade = this.leaves.geometry;
    blade.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, 0, -0.23, 0.85, 0.31, 0, 1, 0.4, 0.23, 0.85, 0.31, 0, 1.38, 1.42],
        3,
      ),
    );
    blade.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
    blade.computeVertexNormals();
    const rng = createSeededRng('steppe-grass'),
      stem = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      stem.position.set((i % 2 ? 1 : -1) * (43 + 21 * rng()), -0.08, -i * 8);
      for (let j = 0; j < 10; j++) {
        stem.rotation.y = j * 2.4;
        stem.scale.setScalar(1.1 + 1.45 * rng());
        stem.updateMatrix();
        this.leaves.setMatrixAt(i * 10 + j, stem.matrix);
      }
    }
    this.leaves.frustumCulled = false;
    this.leaves.material.onBeforeCompile = (shader) => {
      shader.uniforms.travel = this.travel;
      shader.uniforms.leafSun = this.leafSun;
      shader.vertexShader =
        'uniform float travel;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float z=instanceMatrix[3].z;
        transformed.z+=mod(z+travel+264.,288.)-264.-z;
        transformed.x+=.095*position.y*sin(travel*.15+z);
      `,
        );
      shader.fragmentShader =
        'uniform vec3 leafSun;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 incoming=normalize(mat3(viewMatrix)*leafSun);
        float through=max(0.,dot(-normal,incoming));
        outgoingLight+=vec3(.62,.61,.075)*through*(.22+.78*pow(max(0.,dot(-incoming,normalize(vViewPosition))),4.));
        #include <opaque_fragment>
      `,
        );
    };
    this.leaves.visible = false;
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.relief);
      shader.vertexShader =
        'varying vec2 facade; varying vec3 cliff, cliffEye;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nfacade=uv; cliff=position; cliffEye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;',
        );
      shader.fragmentShader =
        parallaxGLSL +
        'uniform sampler2D mesaMap; uniform int mesaSteps; uniform float rocky;\n' +
        'varying vec2 facade; varying vec3 cliff, cliffEye;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        if(rocky>.5){
          float fade=1.-smoothstep(105.,205.,length(cliffEye));
          vec2 coords=vec2(cliff.x+cliff.z,cliff.y*2.)*.073;
          vec2 slope=vec2(cliffEye.x+cliffEye.z,cliffEye.y)/max(12.,length(cliffEye.xz));
          vec2 rockUV=reliefUV(mesaMap,coords,slope,mesaSteps,.085*fade);
          vec3 strata=texture2D(mesaMap,rockUV).rgb;
          float erosion=.85+.15*sin(rockUV.y*41.+strata.b*7.);
          diffuseColor.rgb*=mix(1.,strata.r*(.62+strata.b)*erosion,fade);
        }
        if(facade.y>.02 && facade.y<.98) {
          vec2 cells=facade*vec2(9.,36.);
          vec2 windowUv=fract(cells);
          float noise=fract(dot(floor(cells),vec2(.735,.417)));
          float pane=step(.25,windowUv.x)*step(.5,windowUv.y);
          diffuseColor.rgb+=vec3(.44,.72,1.)*pane*step(.76,noise)*.45;
          diffuseColor.rgb*=.72+.28*step(.17,windowUv.x);
        }
      `,
        );
    };
    const random = createSeededRng('weather');
    for (let i = 0; i < this.seed.length; i++) this.seed[i] = random();
    this.weather.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(this.seed.length), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    this.weather.frustumCulled = false;
    this.streaks.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(48 * 6), 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.streaks.frustumCulled = false;
    this.root.add(this.strip, this.repeat, this.weather, this.streaks, this.leaves);
    this.reset();
  }
  reset() {
    this.root.visible = false;
    this.distance = this.drift = this.drop = 0;
    this.streaks.material.opacity = 0;
  }
  step(
    id: Region,
    q: QualityPreset,
    x: number,
    dz: number,
    dt: number,
    boost: boolean,
    reveal = 1,
  ) {
    const style = landscapes[id];
    const budget = sceneryBudget(q);
    if (this.key !== id + q) {
      this.strip.geometry.dispose();
      this.strip.geometry = this.repeat.geometry = horizonGeometry(id, budget.rows);
      this.weather.material.color.setHex(style.light);
      this.streaks.material.color.setHex(style.light);
      this.weather.geometry.setDrawRange(0, budget.particles);
      this.weather.visible = budget.particles > 0;
      this.key = id + q;
    }
    this.root.visible = true;
    this.root.position.x = x;
    this.distance = (this.distance + dz) % (span * 100);
    this.relief.rocky.value = +(id === 'AMBER_DUNES' || id === 'OBSIDIAN_RIDGE');
    this.travel.value = (this.travel.value + dz) % 288;
    this.leaves.visible = id === 'SOLAR_VALLEY' && q !== 'LOW';
    this.leaves.scale.y = Math.max(0.001, reveal);
    this.strip.scale.y = this.repeat.scale.y = Math.max(0.001, reveal);
    this.strip.position.x = this.repeat.position.x = -14 * Math.sin(x / 44);
    this.strip.position.z = (this.distance * 0.5) % span;
    this.repeat.position.z = this.strip.position.z - span;
    this.streaks.material.opacity = THREE.MathUtils.damp(
      this.streaks.material.opacity,
      boost ? 0.62 : 0,
      10,
      dt,
    );
    this.streaks.visible = this.weather.visible && this.streaks.material.opacity > 0.01;
    if (this.streaks.visible) {
      const lines = this.streaks.geometry.getAttribute('position');
      for (let i = 0; i < 48; i++) {
        const x = (i % 2 === 0 ? 1 : -1) * (5 + this.seed[i] * 22);
        const y = this.seed[i + 48] * 10;
        const z = ((this.seed[i + 96] * 60 + this.distance * 1.5) % 60) - 54;
        lines.setXYZ(2 * i, x, y, z);
        lines.setXYZ(2 * i + 1, x, y, z - 2 - this.seed[i + 144] * 6);
      }
      lines.needsUpdate = true;
    }
    if (!this.weather.visible) return;
    this.drift = (this.drift + style.wind * dt) % 84;
    this.drop = (this.drop + style.fall * dt) % 30;
    const pos = this.weather.geometry.getAttribute('position');
    this.weather.material.size = boost ? 0.21 : 0.13;
    for (let i = 0; i < budget.particles; i++) {
      const k = i * 3;
      const px = ((this.seed[k] * 84 + this.drift + 168 - (x % 84)) % 84) - 42;
      const py = (this.seed[k + 1] * 30 - this.drop + 30) % 30;
      const pz = ((this.seed[k + 2] * 88 + this.distance) % 88) - 83;
      pos.setXYZ(i, px, py, pz);
    }
    pos.needsUpdate = true;
  }
  dispose() {
    this.strip.geometry.dispose();
    this.leaves.dispose();
    this.leaves.material.dispose();
    this.leaves.geometry.dispose();
    this.material.dispose();
    this.weather.geometry.dispose();
    this.weather.material.dispose();
    this.streaks.geometry.dispose();
    this.streaks.material.dispose();
    this.root.removeFromParent();
  }
}
