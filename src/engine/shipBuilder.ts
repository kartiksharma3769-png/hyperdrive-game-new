import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { attachDetail, makeDetail, type Detail } from './surfaceDetail';
import * as THREE from 'three';
import { DECALS_CATALOG, LIVERIES_CATALOG, TRAILS_CATALOG } from '../data/catalogs';
import type { DecalId, LiveryId, ShipId, TrailId } from '../types/game';

export interface ShipParts {
  leftWingPivot: THREE.Group | null;
  rightWingPivot: THREE.Group | null;
  plumes: THREE.Mesh[];
  wingTrails: THREE.Mesh[];
  omegaRing: THREE.Mesh | null;
  sphereBody: THREE.Mesh | null;
}

export interface ShipMaterialSet {
  hullPrimaryMat: THREE.MeshPhysicalMaterial;
  hullSecondaryMat: THREE.MeshStandardMaterial;
  solarCellMat: THREE.MeshStandardMaterial;
  hullTrimMat: THREE.MeshBasicMaterial;
  canopyGlassMat: THREE.MeshPhysicalMaterial;
  burnerGlowMat: THREE.MeshBasicMaterial;
  trailPrimaryMat: THREE.MeshBasicMaterial;
  trailSecondaryMat: THREE.MeshBasicMaterial;
  hullPanelTex: THREE.CanvasTexture;
  paint: Detail;
  probe: ReturnType<typeof createProbeUniforms>;
}

export function createHullBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#92969c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#4e545c';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    // Fine panel seam rivets & diagonal bevel hints
    ctx.strokeStyle = '#a8adb5';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i + 2, 0);
      ctx.lineTo(i + 2, 256);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createSolarCellTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#0a1f3d');
    grad.addColorStop(0.5, '#123a68');
    grad.addColorStop(1, '#081a34');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.36)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    // Subtle specular diagonal cell glints
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    for (let y = 0; y < 256; y += 32) {
      for (let x = (y / 32) % 2 === 0 ? 0 : 32; x < 256; x += 64) {
        ctx.fillRect(x + 2, y + 2, 28, 12);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createOrbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.5, '#b91c1c');
    grad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Crisp white & obsidian racing meridian stripes so rolling reads vividly!
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 114, 512, 28);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 123, 512, 10);

    // Longitudinal speed chevrons
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let x = 0; x < 512; x += 128) {
      ctx.fillRect(x, 0, 16, 256);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x + 20, 0, 6, 256);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    }
    // Polar dark alloy caps
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 28);
    ctx.fillRect(0, 228, 512, 28);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDecalTexture(decalId: DecalId): THREE.CanvasTexture | null {
  if (decalId === 'NONE') return null;
  const spec = DECALS_CATALOG.find((d) => d.id === decalId) || DECALS_CATALOG[1];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.translate(128, 128);
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 10;

    if (decalId === 'SOLAR_CREST') {
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(54, 48);
      ctx.lineTo(0, 18);
      ctx.lineTo(-54, 48);
      ctx.closePath();
      ctx.fill();
    } else if (decalId === 'ROBOTOKI') {
      ctx.beginPath();
      ctx.arc(0, 8, 76, 0, Math.PI * 2);
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.fillStyle = spec.accentHex;
      ctx.beginPath();
      ctx.arc(0, 8, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-26, -64);
      ctx.lineTo(-42, -98);
      ctx.moveTo(26, -64);
      ctx.lineTo(42, -98);
      ctx.stroke();
    } else if (decalId === 'DRACOGEN') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const rx = Math.cos(a) * 86;
        const ry = Math.sin(a) * 86;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = spec.accentHex;
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(44, 34);
      ctx.lineTo(-44, 34);
      ctx.closePath();
      ctx.fill();
    } else if (decalId === 'STARBURST') {
      ctx.strokeStyle = spec.accentHex;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24);
        ctx.lineTo(Math.cos(a) * 92, Math.sin(a) * 92);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    } else if (decalId === 'ECLIPSE_EYE') {
      ctx.fillStyle = spec.accentHex;
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(16, -6, 62, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = spec.accentHex;
      ctx.beginPath();
      ctx.moveTo(-78, 36);
      ctx.lineTo(0, -76);
      ctx.lineTo(78, 36);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fillStyle = spec.accentHex;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProbeUniforms() {
  return {
    hullProbe: { value: null as THREE.CubeTexture | null },
    probeWeight: { value: 0 },
    rimColor: { value: new THREE.Color(0x82eaff) },
    flakeStrength: { value: 0 },
  };
}

function coat(mat: THREE.MeshStandardMaterial, probe: ShipMaterialSet['probe'], core = false) {
  mat.customProgramCacheKey = () => (core ? 'solar-core-1' : 'aero-coat-1');
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, probe);
    shader.fragmentShader =
      `
      uniform samplerCube hullProbe;
      uniform float probeWeight,flakeStrength;
      uniform vec3 rimColor;
    ` +
      shader.fragmentShader
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          `
      #include <clearcoat_normal_fragment_maps>
      #if defined(USE_CLEARCOAT) && defined(USE_ROUGHNESSMAP)
        if(flakeStrength>0.){
          vec3 flake=texture2D(roughnessMap,vRoughnessMapUv*4.).arb-.5;
          clearcoatNormal=normalize(clearcoatNormal+flakeStrength*flake*vec3(.22,.18,.1));
        }
      #endif
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 eye=normalize(vViewPosition);
      float facing=saturate(dot(normal,eye));
      float rim=pow(1.-facing,3.);
      outgoingLight+=rimColor*rim*.66;
      if(probeWeight>0.){
        vec3 reflected=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        vec3 envSample=textureCube(hullProbe,reflected).rgb;
        outgoingLight=mix(outgoingLight,envSample,probeWeight*(.14+.46*rim)*(1.-roughnessFactor));
      }
      ${core ? 'float wrap=pow(saturate(dot(-normal,normalize(vec3(.2,.5,-1.)))+.3),3.); outgoingLight+=vec3(1.,.075,.012)*(.32*wrap+.52*rim);' : ''}
      #include <opaque_fragment>
    `,
        );
  };
}

export function createShipMaterialSet(
  liveryId: LiveryId,
  trailId: TrailId,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
): ShipMaterialSet {
  const hullPanelTex = createHullBumpTexture(maxAnisotropy);
  const solarCellTex = createSolarCellTexture(maxAnisotropy);

  const hullPrimaryMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    metalness: 0.34,
    roughness: 0.28,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    bumpMap: hullPanelTex,
    bumpScale: 0.012,
  });

  const hullSecondaryMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.28,
  });

  const solarCellMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: solarCellTex,
    metalness: 0.72,
    roughness: 0.18,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.35,
  });

  const hullTrimMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff });

  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b2545,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.2,
    metalness: 0.25,
    roughness: 0.06,
    transmission: 0, // The live probe supplies the canopy reflection without another scene pass.
    transparent: true,
    opacity: isSoftwareGl ? 0.78 : 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const burnerGlowMat = new THREE.MeshBasicMaterial({
    color: 0x00d4ff,
    transparent: true,
    opacity: 0.88,
  });

  const trailPrimaryMat = new THREE.MeshBasicMaterial({
    color: 0x00d4ff,
    transparent: true,
    opacity: 0.56,
  });

  const trailSecondaryMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.44,
  });

  const paint = makeDetail('paint');
  const probe = createProbeUniforms();
  for (const mat of [hullPrimaryMat, hullSecondaryMat, solarCellMat]) {
    attachDetail(mat, paint, 0.24);
    coat(mat, probe);
  }
  hullPrimaryMat.clearcoatNormalMap = paint.normal;
  hullPrimaryMat.clearcoatNormalScale.setScalar(0.16);
  coat(canopyGlassMat, probe);
  const materials: ShipMaterialSet = {
    paint,
    probe,
    hullPrimaryMat,
    hullSecondaryMat,
    solarCellMat,
    hullTrimMat,
    canopyGlassMat,
    burnerGlowMat,
    trailPrimaryMat,
    trailSecondaryMat,
    hullPanelTex,
  };

  applyLiveryColors(materials, liveryId);
  applyTrailColors(materials, trailId);
  return materials;
}

export function applyLiveryColors(materials: ShipMaterialSet, liveryId: LiveryId): void {
  const liv = LIVERIES_CATALOG.find((l) => l.id === liveryId) || LIVERIES_CATALOG[0];
  materials.hullPrimaryMat.color.setHex(liv.primary);
  materials.hullPrimaryMat.metalness = liv.metalness;
  materials.hullPrimaryMat.roughness = liv.roughness;
  materials.hullSecondaryMat.color.setHex(liv.secondary);
  materials.hullTrimMat.color.setHex(liv.trim);
}

export function applyTrailColors(materials: ShipMaterialSet, trailId: TrailId): void {
  const tr = TRAILS_CATALOG.find((t) => t.id === trailId) || TRAILS_CATALOG[0];
  materials.burnerGlowMat.color.setHex(tr.colorHex);
  materials.trailPrimaryMat.color.setHex(tr.colorHex);
  materials.trailSecondaryMat.color.setHex(tr.secondaryHex);
}

export function disposeShipGeometries(group: THREE.Group): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m && m.userData?.disposable) {
          const tex = (m as THREE.MeshStandardMaterial).map;
          if (tex && tex.userData?.disposable) {
            tex.dispose();
          }
          m.dispose();
        }
      });
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

function createExtrudedWing(points: Array<[number, number]>, depth = 0.085): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.028,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, depth * 0.5, 0);
  return geo;
}

function createDeltaWingGeometry(
  span: number,
  rootChord: number,
  tipSweep: number,
  tipChord = 0.52,
): THREE.ExtrudeGeometry {
  return createExtrudedWing([
    [0, 0],
    [span, tipSweep],
    [span, tipSweep + tipChord],
    [0, rootChord],
  ]);
}

function createCanopyGeometry(length = 1.5, width = 0.52, height = 0.28): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -length * 0.55);
  shape.lineTo(width * 0.5, -length * 0.08);
  shape.lineTo(width * 0.42, length * 0.48);
  shape.lineTo(-width * 0.42, length * 0.48);
  shape.lineTo(-width * 0.5, -length * 0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height * 0.65,
    bevelEnabled: true,
    bevelThickness: height * 0.42,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height * 0.52, 0);
  return geo;
}

function createTailFinGeometry(
  height: number,
  baseChord: number,
  tipSweep: number,
  tipChord: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(baseChord, 0);
  shape.lineTo(tipSweep + tipChord, height);
  shape.lineTo(tipSweep, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.02, 0, -baseChord * 0.5);
  return geo;
}

function addSolarTrail(
  root: THREE.Group,
  x: number,
  y: number,
  z: number,
  materials: ShipMaterialSet,
  parts: ShipParts,
  trailId: TrailId,
): void {
  const ribbonMat =
    parts.wingTrails.length % 2 === 0 ? materials.trailPrimaryMat : materials.trailSecondaryMat;
  if (trailId === 'SPIKE') {
    const spikeGeo = new THREE.ConeGeometry(0.085, 2.7, 4);
    spikeGeo.rotateX(Math.PI / 2);
    spikeGeo.translate(0, 0, 1.35);
    const trail = new THREE.Mesh(spikeGeo, ribbonMat);
    trail.position.set(x, y, z);
    root.add(trail);
    parts.wingTrails.push(trail);
  } else if (trailId === 'RAINBOW') {
    const palette = [0xef4444, 0xf59e0b, 0x10b981, 0x38bdf8, 0xa855f7];
    const rainbowHolder = new THREE.Group();
    palette.forEach((hex, idx) => {
      const m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.72 });
      m.userData.disposable = true;
      const stripGeo = new THREE.ConeGeometry(0.028, 2.65, 4);
      stripGeo.scale(1, 1, 0.35);
      stripGeo.rotateX(Math.PI / 2);
      stripGeo.translate(0, 0, 1.325);
      const strip = new THREE.Mesh(stripGeo, m);
      strip.position.set((idx - 2) * 0.042, 0, 0);
      rainbowHolder.add(strip);
    });
    rainbowHolder.position.set(x, y, z);
    root.add(rainbowHolder);
    parts.wingTrails.push(rainbowHolder.children[0] as THREE.Mesh);
  } else {
    // Sleek tapered horizontal ribbon pinned at z=0 so scaling z extends purely rearward
    const width = trailId === 'PLASMA' || trailId === 'GREEN' ? 0.095 : 0.068;
    const ribbonGeo = new THREE.ConeGeometry(width, 2.65, 4);
    ribbonGeo.scale(1, 1, 0.28);
    ribbonGeo.rotateX(Math.PI / 2);
    ribbonGeo.translate(0, 0, 1.325);
    const trail = new THREE.Mesh(ribbonGeo, ribbonMat);
    trail.position.set(x, y, z);
    root.add(trail);
    parts.wingTrails.push(trail);
  }
}

function addWingDecalPlate(
  root: THREE.Group,
  x: number,
  y: number,
  z: number,
  decalId: DecalId,
): void {
  const tex = createDecalTexture(decalId);
  if (!tex) return;
  tex.userData.disposable = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.userData.disposable = true;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), mat);
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(x, y, z);
  root.add(plate);
}

function addThrusterCluster(
  root: THREE.Group,
  materials: ShipMaterialSet,
  parts: ShipParts,
  nozzlePositions: Array<[number, number, number]>,
  scale = 1,
): void {
  nozzlePositions.forEach(([x, y, z]) => {
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.25 * scale, 0.56 * scale, 8),
      materials.hullSecondaryMat,
    );
    housing.rotation.x = Math.PI / 2;
    housing.position.set(x, y, z);
    housing.castShadow = true;
    root.add(housing);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.155 * scale, 0.025 * scale, 6, 16),
      materials.hullTrimMat,
    );
    glowRing.position.set(x, y, z + 0.27 * scale);
    root.add(glowRing);

    const plumeLen = 1.48 * scale;
    const plumeGeo = new THREE.ConeGeometry(0.145 * scale, plumeLen, 8);
    // Translate along local +Y so base sits flush at y=0 and apex points rearward (+Z after rotation.x)
    plumeGeo.translate(0, plumeLen * 0.5, 0);
    const plume = new THREE.Mesh(plumeGeo, materials.burnerGlowMat);
    plume.rotation.x = Math.PI / 2;
    plume.position.set(x, y, z + 0.24 * scale);
    root.add(plume);
    plume.layers.enable(1);
    parts.plumes.push(plume);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
    });
    coreMat.userData.disposable = true;
    const coreLen = 0.86 * scale;
    const coreGeo = new THREE.ConeGeometry(0.068 * scale, coreLen, 6);
    coreGeo.translate(0, coreLen * 0.5, 0);
    const innerCore = new THREE.Mesh(coreGeo, coreMat);
    innerCore.rotation.x = Math.PI / 2;
    innerCore.position.set(x, y, z + 0.24 * scale);
    innerCore.layers.enable(1);
    root.add(innerCore);
  });
}

function buildFuselageAndExhaust(
  root: THREE.Group,
  materials: ShipMaterialSet,
  parts: ShipParts,
  nozzlePositions: Array<[number, number, number]>,
  opts?: { wide?: boolean; sleek?: boolean; nozzleScale?: number },
): void {
  const wScale = opts?.wide ? 1.18 : opts?.sleek ? 0.88 : 1.0;

  // Sculpted beveled arrow fuselage body
  const bodyGeo = createExtrudedWing(
    [
      [0, -2.85],
      [0.34 * wScale, -1.15],
      [0.58 * wScale, 0.25],
      [0.54 * wScale, 1.65],
      [0, 1.86],
      [-0.54 * wScale, 1.65],
      [-0.58 * wScale, 0.25],
      [-0.34 * wScale, -1.15],
    ],
    0.22,
  );
  const body = new THREE.Mesh(bodyGeo, materials.hullPrimaryMat);
  body.position.set(0, 0.14, 0);
  body.castShadow = true;
  root.add(body);

  // Dark titanium lower belly keel for crisp contrast from every angle
  const belly = new THREE.Mesh(
    new THREE.BoxGeometry(0.68 * wScale, 0.12, 2.75),
    materials.hullSecondaryMat,
  );
  belly.position.set(0, 0.02, 0.25);
  root.add(belly);

  // Sleek needle nose probe
  const noseProbe = new THREE.Mesh(
    new THREE.ConeGeometry(0.11 * wScale, 0.95, 6),
    materials.hullSecondaryMat,
  );
  noseProbe.rotation.x = -Math.PI / 2;
  noseProbe.position.set(0, 0.14, -3.1);
  root.add(noseProbe);

  // Sculpted dorsal energy spine & trim line
  const spineRidge = new THREE.Mesh(
    new THREE.BoxGeometry(0.24 * wScale, 0.14, 1.8),
    materials.hullSecondaryMat,
  );
  spineRidge.position.set(0, 0.3, 0.78);
  root.add(spineRidge);

  const spineGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 1.62), materials.hullTrimMat);
  spineGlow.position.set(0, 0.38, 0.76);
  root.add(spineGlow);

  // Faceted futuristic glass cockpit canopy + framing arch
  const canopy = new THREE.Mesh(
    createCanopyGeometry(1.52, 0.56 * wScale, 0.28),
    materials.canopyGlassMat,
  );
  canopy.position.set(0, 0.25, -0.58);
  root.add(canopy);

  const canopyFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.54 * wScale, 0.05, 0.07),
    materials.hullSecondaryMat,
  );
  canopyFrame.position.set(0, 0.42, -0.45);
  root.add(canopyFrame);

  // Twin side ram-air thruster intakes with glowing lips
  ([-1, 1] as const).forEach((dir) => {
    const intake = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.2, 1.28),
      materials.hullSecondaryMat,
    );
    intake.position.set(dir * 0.54 * wScale, 0.14, 0.35);
    intake.rotation.y = -dir * 0.08;
    intake.castShadow = true;
    root.add(intake);

    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.04), materials.hullTrimMat);
    lip.position.set(dir * 0.59 * wScale, 0.15, -0.28);
    root.add(lip);
  });

  addThrusterCluster(root, materials, parts, nozzlePositions, opts?.nozzleScale ?? 1);
}

export function buildPlayerHoverJet(
  shipMeshGroup: THREE.Group,
  materials: ShipMaterialSet,
  shipId: ShipId,
  options?: {
    trailId?: TrailId;
    decalOne?: DecalId;
    decalTwo?: DecalId;
  },
): ShipParts {
  disposeShipGeometries(shipMeshGroup);

  const trailId = options?.trailId ?? 'DEFAULT';
  const decalOne = options?.decalOne ?? 'NONE';
  const decalTwo = options?.decalTwo ?? 'NONE';

  const parts: ShipParts = {
    leftWingPivot: null,
    rightWingPivot: null,
    plumes: [],
    wingTrails: [],
    omegaRing: null,
    sphereBody: null,
  };

  if (shipId === 'SPHERE') {
    // Stylized high-gloss crimson kinetic orb with racing stripes, gimbal rails & vector thruster
    const orbTex = createOrbTexture();
    orbTex.userData.disposable = true;
    const orbMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: orbTex,
      metalness: 0.2,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    attachDetail(orbMat, materials.paint, 0.15);
    coat(orbMat, materials.probe, true);
    orbMat.userData.disposable = true;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.06, 28, 22), orbMat);
    ball.position.set(0, 0.78, 0);
    ball.castShadow = true;

    // Outer gyroscopic titanium gimbal ring + glowing energy track
    const outerGimbal = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.075, 10, 36),
      materials.hullSecondaryMat,
    );
    outerGimbal.rotation.x = Math.PI / 2;
    outerGimbal.position.set(0, 0.78, 0);

    const energyBand = new THREE.Mesh(
      new THREE.TorusGeometry(1.31, 0.028, 8, 36),
      materials.hullTrimMat,
    );
    energyBand.rotation.x = Math.PI / 2;
    energyBand.position.set(0, 0.78, 0);

    // Side magnetic stabilizer winglets + vertical optic fins
    ([-1, 1] as const).forEach((dir) => {
      const fin = new THREE.Mesh(
        createExtrudedWing(
          [
            [0, -0.35],
            [0.72, 0.12],
            [0.64, 0.56],
            [0, 0.42],
          ],
          0.06,
        ),
        materials.hullSecondaryMat,
      );
      if (dir === -1) fin.scale.x = -1;
      fin.position.set(dir * 1.18, 0.78, 0.08);
      fin.rotation.z = dir * 0.24;

      const tipGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.14, 0.44),
        materials.hullTrimMat,
      );
      tipGlow.position.set(dir * 1.84, 0.68, 0.42);
      tipGlow.rotation.z = dir * 0.24;
      shipMeshGroup.add(fin, tipGlow);
    });

    // Sleek dark titanium aft crossbar anchoring the twin vector boosters cleanly to the gimbal ring
    const boosterBridge = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.14, 0.34),
      materials.hullSecondaryMat,
    );
    boosterBridge.position.set(0, 0.72, 1.06);
    shipMeshGroup.add(boosterBridge);

    // Twin sleek rear vector boosters
    addThrusterCluster(
      shipMeshGroup,
      materials,
      parts,
      [
        [-0.45, 0.72, 1.16],
        [0.45, 0.72, 1.16],
      ],
      1.02,
    );

    shipMeshGroup.add(ball, outerGimbal, energyBand);
    parts.sphereBody = ball;
    parts.omegaRing = energyBand;
    addSolarTrail(shipMeshGroup, -1.84, 0.68, 0.62, materials, parts, trailId);
    addSolarTrail(shipMeshGroup, 1.84, 0.68, 0.62, materials, parts, trailId);
    addWingDecalPlate(shipMeshGroup, 0, 1.88, 0, decalOne);
    fitInterceptor(shipMeshGroup, materials, shipId, parts);
    return parts;
  }

  if (shipId === 'RAINBOW') {
    // Prismatic Phoenix Bird: layered feathered gradient wings + dorsal crest + fanned tail plumage
    buildFuselageAndExhaust(
      shipMeshGroup,
      materials,
      parts,
      [
        [-0.38, 0.14, 1.82],
        [0.38, 0.14, 1.82],
      ],
      { sleek: true },
    );

    const rainbowCols = [0xf43f5e, 0xf97316, 0xfacc15, 0x10b981, 0x06b6d4, 0x8b5cf6];
    ([-1, 1] as const).forEach((dir) => {
      const pivot = new THREE.Group();
      pivot.position.set(dir * 0.26, 0.14, -0.52);

      rainbowCols.forEach((hex, idx) => {
        const featherMat = new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.34,
          metalness: 0.52,
          roughness: 0.2,
        });
        attachDetail(featherMat, materials.paint, 0.16);
        coat(featherMat, materials.probe);
        featherMat.userData.disposable = true;

        const span = 2.68 - idx * 0.3;
        const rootChord = 1.65 - idx * 0.14;
        const sweep = 0.72 + idx * 0.26;
        const feather = new THREE.Mesh(
          createExtrudedWing(
            [
              [0, 0],
              [span, sweep],
              [span * 0.94, sweep + 0.34],
              [0, rootChord],
            ],
            0.055,
          ),
          featherMat,
        );
        if (dir === -1) feather.scale.x = -1;
        feather.position.y = (rainbowCols.length - idx) * 0.018;
        feather.castShadow = true;
        pivot.add(feather);
      });

      // Glowing prismatic wingtip blade flush with outermost feather
      const blade = new THREE.Mesh(
        createTailFinGeometry(0.42, 0.52, 0.22, 0.24),
        materials.hullTrimMat,
      );
      blade.position.set(dir * 2.58, 0.14, 0.88);
      blade.rotation.z = -dir * 0.32;
      pivot.add(blade);

      shipMeshGroup.add(pivot);
      addSolarTrail(shipMeshGroup, dir * 2.86, 0.28, 0.62, materials, parts, trailId);
      if (dir === -1) parts.leftWingPivot = pivot;
      else parts.rightWingPivot = pivot;
    });

    // Fanned prismatic tail plumage positioned outboard clear of both thruster housings
    const tailMatA = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
    const tailMatB = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    tailMatA.userData.disposable = true;
    tailMatB.userData.disposable = true;
    const dorsalCrest = new THREE.Mesh(createTailFinGeometry(0.56, 0.85, 0.34, 0.24), tailMatA);
    dorsalCrest.position.set(0, 0.3, 1.15);
    shipMeshGroup.add(dorsalCrest);

    ([-1, 1] as const).forEach((dir) => {
      const tailFeather = new THREE.Mesh(createDeltaWingGeometry(0.82, 0.38, 0.48, 0.16), tailMatB);
      if (dir === -1) tailFeather.scale.x = -1;
      tailFeather.position.set(dir * 0.58, 0.16, 1.48);
      tailFeather.rotation.z = dir * 0.22;
      shipMeshGroup.add(tailFeather);
    });

    addWingDecalPlate(shipMeshGroup, -1.3, 0.3, 0.6, decalOne);
    addWingDecalPlate(shipMeshGroup, 1.3, 0.3, 0.6, decalTwo);
    fitInterceptor(shipMeshGroup, materials, shipId, parts);
    return parts;
  }

  if (shipId === 'PHANTOM') {
    // Forward-Swept Stealth Interceptor with twin nose prongs & canted stealth tail fins
    buildFuselageAndExhaust(
      shipMeshGroup,
      materials,
      parts,
      [
        [-0.4, 0.14, 1.82],
        [0.4, 0.14, 1.82],
      ],
      { sleek: true },
    );

    ([-1, 1] as const).forEach((dir) => {
      // Aggressive forward-swept stealth prong fused cleanly into nose shoulder
      const prong = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.1, 1.72),
        materials.hullSecondaryMat,
      );
      prong.position.set(dir * 0.29, 0.14, -1.58);
      prong.rotation.y = dir * 0.1;
      shipMeshGroup.add(prong);

      const prongTip = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.048, 0.82),
        materials.hullTrimMat,
      );
      prongTip.position.set(dir * 0.34, 0.19, -1.96);
      prongTip.rotation.y = dir * 0.1;
      shipMeshGroup.add(prongTip);

      // Small swept bridge fairing anchoring prong root to fuselage
      const prongRoot = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.09, 0.56),
        materials.hullSecondaryMat,
      );
      prongRoot.position.set(dir * 0.24, 0.14, -0.92);
      shipMeshGroup.add(prongRoot);

      // Forward-swept jagged stealth main wing
      const pivot = new THREE.Group();
      pivot.position.set(dir * 0.34, 0.14, 0.32);

      const wing = new THREE.Mesh(
        createExtrudedWing(
          [
            [0, -0.45],
            [1.2, -0.82],
            [2.38, -1.18],
            [2.26, -0.35],
            [1.15, 0.42],
            [0, 1.05],
          ],
          0.075,
        ),
        materials.hullPrimaryMat,
      );
      if (dir === -1) wing.scale.x = -1;
      wing.castShadow = true;

      const solarStrip = new THREE.Mesh(
        new THREE.BoxGeometry(1.52, 0.025, 0.46),
        materials.solarCellMat,
      );
      solarStrip.position.set(dir * 1.16, 0.08, -0.25);
      solarStrip.rotation.y = dir * 0.36;

      const wingBlade = new THREE.Mesh(
        createTailFinGeometry(0.54, 0.78, -0.22, 0.3),
        materials.hullSecondaryMat,
      );
      wingBlade.position.set(dir * 2.32, 0.14, -0.78);
      wingBlade.rotation.z = -dir * 0.34;

      const tipGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 0.86),
        materials.hullTrimMat,
      );
      tipGlow.position.set(dir * 2.34, 0.16, -0.75);

      pivot.add(wing, solarStrip, wingBlade, tipGlow);
      shipMeshGroup.add(pivot);

      // Twin tall outward-canted stealth vertical stabilizers
      const tailFin = new THREE.Mesh(
        createTailFinGeometry(0.76, 0.96, 0.42, 0.32),
        materials.hullSecondaryMat,
      );
      tailFin.position.set(dir * 0.56, 0.24, 1.32);
      tailFin.rotation.z = -dir * 0.42;
      const tailGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.56, 0.05),
        materials.hullTrimMat,
      );
      tailGlow.position.set(dir * 0.76, 0.52, 1.72);
      tailGlow.rotation.z = -dir * 0.42;
      shipMeshGroup.add(tailFin, tailGlow);

      addSolarTrail(shipMeshGroup, dir * 2.66, 0.16, -0.05, materials, parts, trailId);
      if (dir === -1) parts.leftWingPivot = pivot;
      else parts.rightWingPivot = pivot;
    });
  } else if (shipId === 'TITAN') {
    // Heavy Twin-Boom Catamaran Solar Cruiser with front Aegis energy crossbar
    buildFuselageAndExhaust(
      shipMeshGroup,
      materials,
      parts,
      [
        [-1.12, 0.16, 1.98],
        [0, 0.16, 1.92],
        [1.12, 0.16, 1.98],
      ],
      { wide: true, nozzleScale: 1.15 },
    );

    // Front Aegis armored bumper bar + glowing plasma rail connecting both booms
    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(2.58, 0.18, 0.26),
      materials.hullSecondaryMat,
    );
    bumper.position.set(0, 0.12, -1.78);
    const bumperGlow = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 0.06, 0.05),
      materials.hullTrimMat,
    );
    bumperGlow.position.set(0, 0.13, -1.92);
    shipMeshGroup.add(bumper, bumperGlow);

    ([-1, 1] as const).forEach((dir) => {
      // Massive twin catamaran booms
      const boom = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.28, 3.72),
        materials.hullSecondaryMat,
      );
      boom.position.set(dir * 1.12, 0.14, 0.02);
      boom.castShadow = true;

      // Pre-rotated geometry so square pyramid nose cap points straight forward (-Z) flush with boom
      const boomCapGeo = new THREE.ConeGeometry(0.315, 0.78, 4);
      boomCapGeo.rotateY(Math.PI / 4);
      boomCapGeo.rotateX(-Math.PI / 2);
      boomCapGeo.scale(1.0, 0.63, 1.0);
      const boomCap = new THREE.Mesh(boomCapGeo, materials.hullPrimaryMat);
      boomCap.position.set(dir * 1.12, 0.14, -2.21);

      const sideStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.07, 3.2),
        materials.hullTrimMat,
      );
      sideStrip.position.set(dir * 1.37, 0.15, 0.06);

      // Wide armored outer wing + recessed solar capacitor bay
      const wing = new THREE.Mesh(
        createExtrudedWing(
          [
            [0, -0.35],
            [2.42, 0.62],
            [2.32, 1.48],
            [0, 1.65],
          ],
          0.11,
        ),
        materials.hullPrimaryMat,
      );
      if (dir === -1) wing.scale.x = -1;
      wing.position.set(dir * 0.36, 0.14, -0.15);
      wing.castShadow = true;

      const solar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.03, 0.78), materials.solarCellMat);
      solar.position.set(dir * 1.75, 0.22, 0.85);
      solar.rotation.y = -dir * 0.26;

      // Twin armored vertical rudder fins on top of the booms
      const rudder = new THREE.Mesh(
        createTailFinGeometry(0.66, 0.92, 0.26, 0.42),
        materials.hullPrimaryMat,
      );
      rudder.position.set(dir * 1.12, 0.26, 1.35);

      shipMeshGroup.add(boom, boomCap, sideStrip, wing, solar, rudder);
      addSolarTrail(shipMeshGroup, dir * 2.7, 0.18, 1.24, materials, parts, trailId);
    });
  } else if (shipId === 'SERAPHIM') {
    // Annular Hypersonic Halo-Ring Dart anchored by 4 sculpted airfoil pylons
    buildFuselageAndExhaust(
      shipMeshGroup,
      materials,
      parts,
      [
        [-0.34, 0.14, 1.84],
        [0.34, 0.14, 1.84],
      ],
      { sleek: true },
    );

    // Outer beveled titanium ring wing
    const ringWing = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.13, 10, 40),
      materials.hullPrimaryMat,
    );
    ringWing.rotation.x = Math.PI / 2;
    ringWing.scale.set(1.24, 0.78, 1.0);
    ringWing.position.set(0, 0.15, 0.32);
    ringWing.castShadow = true;

    // Photovoltaic collector ring inlay
    const solarArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.055, 8, 40),
      materials.solarCellMat,
    );
    solarArc.rotation.x = Math.PI / 2;
    solarArc.scale.set(1.24, 0.78, 1.0);
    solarArc.position.set(0, 0.23, 0.32);

    // Elliptical holder so trimRing rotates cleanly inside the ellipse without wobbling off-axis
    const trimEllipseHolder = new THREE.Group();
    trimEllipseHolder.rotation.x = Math.PI / 2;
    trimEllipseHolder.scale.set(1.24, 0.78, 1.0);
    trimEllipseHolder.position.set(0, 0.16, 0.32);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.02, 0.036, 8, 40),
      materials.hullTrimMat,
    );
    // 4 subtle luminous pulse nodes orbiting smoothly along the halo ring
    const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    nodeMat.userData.disposable = true;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const node = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.09), nodeMat);
      node.position.set(Math.cos(a) * 2.02, Math.sin(a) * 2.02, 0);
      node.rotation.z = a;
      trimRing.add(node);
    }
    trimEllipseHolder.add(trimRing);

    // 4 sculpted airfoil struts bridging solidly from fuselage flanks into the elliptical ring wall
    ([-1, 1] as const).forEach((dir) => {
      const pairs: Array<{ x1: number; z1: number; x2: number; z2: number }> = [
        { x1: dir * 0.28, z1: -0.35, x2: dir * 2.18, z2: -0.22 },
        { x1: dir * 0.42, z1: 0.92, x2: dir * 2.02, z2: 1.04 },
      ];
      pairs.forEach(({ x1, z1, x2, z2 }) => {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz) + 0.16;
        const pylon = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.065, 0.19),
          materials.hullSecondaryMat,
        );
        pylon.position.set((x1 + x2) * 0.5, 0.15, (z1 + z2) * 0.5);
        pylon.rotation.y = Math.atan2(-dz, dx);
        shipMeshGroup.add(pylon);
      });
    });

    // Twin sleek rear dagger fins sweeping past the ring
    ([-1, 1] as const).forEach((dir) => {
      const dagger = new THREE.Mesh(
        createTailFinGeometry(0.55, 0.92, 0.42, 0.24),
        materials.hullPrimaryMat,
      );
      dagger.position.set(dir * 0.48, 0.24, 1.22);
      dagger.rotation.z = -dir * 0.58;
      shipMeshGroup.add(dagger);
    });

    shipMeshGroup.add(ringWing, solarArc, trimEllipseHolder);
    parts.omegaRing = trimRing;
    addSolarTrail(shipMeshGroup, -2.38, 0.16, 0.36, materials, parts, trailId);
    addSolarTrail(shipMeshGroup, 2.38, 0.16, 0.36, materials, parts, trailId);
  } else if (shipId === 'OMEGA') {
    // White Bird Prime: Quantum Solar Prototype with soaring gull wings & dorsal halo reactor
    buildFuselageAndExhaust(
      shipMeshGroup,
      materials,
      parts,
      [
        [-0.52, 0.14, 1.88],
        [0, 0.16, 1.98],
        [0.52, 0.14, 1.88],
      ],
      { sleek: true, nozzleScale: 1.08 },
    );

    ([-1, 1] as const).forEach((dir) => {
      // Needle forward canards
      const canard = new THREE.Mesh(
        createDeltaWingGeometry(0.95, 0.42, 0.28, 0.14),
        materials.hullPrimaryMat,
      );
      if (dir === -1) canard.scale.x = -1;
      canard.position.set(dir * 0.28, 0.14, -1.72);
      shipMeshGroup.add(canard);

      // Primary soaring gull wing + secondary lower trim winglet
      const pivot = new THREE.Group();
      pivot.position.set(dir * 0.3, 0.16, -0.45);

      const wing = new THREE.Mesh(
        createExtrudedWing(
          [
            [0, 0],
            [1.45, 0.42],
            [2.72, 1.28],
            [2.54, 1.66],
            [1.25, 1.24],
            [0, 1.72],
          ],
          0.085,
        ),
        materials.hullPrimaryMat,
      );
      if (dir === -1) wing.scale.x = -1;
      wing.castShadow = true;

      const solar = new THREE.Mesh(
        new THREE.BoxGeometry(1.58, 0.025, 0.56),
        materials.solarCellMat,
      );
      solar.position.set(dir * 1.18, 0.09, 0.88);
      solar.rotation.y = -dir * 0.42;

      // Dual leading-edge vein strips flush along both gull wing segments
      const veinInner = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.036, 0.048),
        materials.hullTrimMat,
      );
      veinInner.position.set(dir * 0.72, 0.095, 0.21);
      veinInner.rotation.y = -dir * Math.atan2(0.42, 1.45);

      const veinOuter = new THREE.Mesh(
        new THREE.BoxGeometry(1.48, 0.036, 0.048),
        materials.hullTrimMat,
      );
      veinOuter.position.set(dir * 2.08, 0.095, 0.85);
      veinOuter.rotation.y = -dir * Math.atan2(0.86, 1.27);

      const tipWinglet = new THREE.Mesh(
        createTailFinGeometry(0.62, 0.72, 0.28, 0.24),
        materials.hullSecondaryMat,
      );
      tipWinglet.position.set(dir * 2.58, 0.14, 1.44);
      tipWinglet.rotation.z = -dir * 0.3;

      const tipBeacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.5, 0.056),
        materials.hullTrimMat,
      );
      tipBeacon.position.set(dir * 2.68, 0.4, 1.62);
      tipBeacon.rotation.z = -dir * 0.3;

      pivot.add(wing, solar, veinInner, veinOuter, tipWinglet, tipBeacon);
      shipMeshGroup.add(pivot);
      addSolarTrail(shipMeshGroup, dir * 2.86, 0.24, 1.26, materials, parts, trailId);
      if (dir === -1) parts.leftWingPivot = pivot;
      else parts.rightWingPivot = pivot;

      // Twin dorsal pylons cradling the elevated halo reactor cleanly clear of the fuselage
      const pylon = new THREE.Mesh(
        createTailFinGeometry(0.62, 0.48, 0.16, 0.2),
        materials.hullSecondaryMat,
      );
      pylon.position.set(dir * 0.64, 0.26, 0.72);
      pylon.rotation.z = dir * 0.18;
      shipMeshGroup.add(pylon);
    });

    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.045, 8, 32),
      materials.hullTrimMat,
    );
    coreRing.position.set(0, 0.88, 0.72);
    const coreNodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    coreNodeMat.userData.disposable = true;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const n = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), coreNodeMat);
      n.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0);
      n.rotation.z = a;
      coreRing.add(n);
    }
    const outerAlloyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.04, 6, 32),
      materials.hullSecondaryMat,
    );
    outerAlloyRing.position.set(0, 0.88, 0.72);
    shipMeshGroup.add(coreRing, outerAlloyRing);
    parts.omegaRing = coreRing;
  } else {
    // VALKYRIE (SWALLOW MK1): Iconic hero swept-delta solar glider with canards & V-tail
    buildFuselageAndExhaust(shipMeshGroup, materials, parts, [
      [-0.36, 0.14, 1.82],
      [0.36, 0.14, 1.82],
    ]);

    ([-1, 1] as const).forEach((dir) => {
      // Sleek forward supersonic canard foreplane
      const canard = new THREE.Mesh(
        createDeltaWingGeometry(0.78, 0.44, 0.32, 0.16),
        materials.hullPrimaryMat,
      );
      if (dir === -1) canard.scale.x = -1;
      canard.position.set(dir * 0.3, 0.15, -1.55);
      shipMeshGroup.add(canard);

      // Primary swept delta solar wing
      const pivot = new THREE.Group();
      pivot.position.set(dir * 0.26, 0.14, -0.46);

      const wing = new THREE.Mesh(
        createExtrudedWing(
          [
            [0, 0],
            [2.32, 1.38],
            [2.26, 1.98],
            [0, 2.02],
          ],
          0.088,
        ),
        materials.hullPrimaryMat,
      );
      if (dir === -1) wing.scale.x = -1;
      wing.castShadow = true;

      // Recessed photovoltaic solar cell bay
      const solarPanel = new THREE.Mesh(
        new THREE.BoxGeometry(1.56, 0.025, 0.68),
        materials.solarCellMat,
      );
      solarPanel.position.set(dir * 1.08, 0.09, 1.24);
      solarPanel.rotation.y = -dir * 0.54;

      // Crisp leading-edge glowing trim strip
      const leadingGlow = new THREE.Mesh(
        new THREE.BoxGeometry(2.54, 0.036, 0.045),
        materials.hullTrimMat,
      );
      leadingGlow.position.set(dir * 1.15, 0.08, 0.7);
      leadingGlow.rotation.y = -dir * 0.53;

      // Rear dark titanium trailing-edge flap
      const rearEdgeTrim = new THREE.Mesh(
        new THREE.BoxGeometry(2.22, 0.045, 0.1),
        materials.hullSecondaryMat,
      );
      rearEdgeTrim.position.set(dir * 1.1, 0.03, 1.94);

      // Sculpted canted wingtip stabilizer fin with glowing apex edge
      const wingFin = new THREE.Mesh(
        createTailFinGeometry(0.54, 0.68, 0.24, 0.24),
        materials.hullSecondaryMat,
      );
      wingFin.position.set(dir * 2.26, 0.12, 1.68);
      wingFin.rotation.z = -dir * 0.26;

      const edgeTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.42, 0.06),
        materials.hullTrimMat,
      );
      edgeTrim.position.set(dir * 2.38, 0.36, 1.88);
      edgeTrim.rotation.z = -dir * 0.26;

      pivot.add(wing, solarPanel, leadingGlow, rearEdgeTrim, wingFin, edgeTrim);
      shipMeshGroup.add(pivot);

      // Canted twin V-tail stabilizers behind the cockpit
      const vTail = new THREE.Mesh(
        createTailFinGeometry(0.46, 0.62, 0.28, 0.2),
        materials.hullPrimaryMat,
      );
      vTail.position.set(dir * 0.44, 0.24, 1.38);
      vTail.rotation.z = -dir * 0.62;
      shipMeshGroup.add(vTail);

      addSolarTrail(shipMeshGroup, dir * 2.52, 0.22, 1.44, materials, parts, trailId);
      if (dir === -1) parts.leftWingPivot = pivot;
      else parts.rightWingPivot = pivot;
    });
  }

  addWingDecalPlate(shipMeshGroup, -1.35, 0.27, 0.72, decalOne);
  addWingDecalPlate(shipMeshGroup, 1.35, 0.27, 0.72, decalTwo);

  fitInterceptor(shipMeshGroup, materials, shipId, parts);
  return parts;
}

// Fixed parts share three draw calls per craft. The existing moving wings,
// gimbals, painted surfaces and plume anchors keep their own transforms.
function fitInterceptor(root: THREE.Group, m: ShipMaterialSet, id: ShipId, parts: ShipParts) {
  const colors: Record<ShipId, number> = {
    VALKYRIE: 0x27efff,
    PHANTOM: 0xff4728,
    TITAN: 0xffb01e,
    SERAPHIM: 0x72fff0,
    OMEGA: 0x9580ff,
    SPHERE: 0xff2448,
    RAINBOW: 0xff62c9,
  };
  const light = new THREE.MeshBasicMaterial({ color: colors[id] });
  light.color.multiplyScalar(2.25);
  light.userData.disposable = true;
  const plates = [m.hullSecondaryMat, m.hullPrimaryMat, light];
  const bins: THREE.BufferGeometry[][] = [[], [], []];
  function part(
    slot: number,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    roll = 0,
    pitch = 0,
  ) {
    geo.rotateX(pitch).rotateZ(roll).translate(x, y, z);
    bins[slot].push(geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
  }
  const center = id === 'SPHERE' ? 0.78 : 0.23;
  for (const side of [-1, 1]) {
    // Tapered segmented aerofoils with luminous inset edges.
    function foil(
      x: number,
      y: number,
      z: number,
      span: number,
      sweep: number,
      chord: number,
      bank: number,
      slot = 0,
    ) {
      const points: Array<[number, number]> = [
        [0, -chord * 0.55],
        [span * 0.45, sweep * 0.35 - chord * 0.38],
        [span, sweep],
        [span * 0.67, sweep + chord * 0.27],
        [0.08, chord * 0.53],
      ];
      const shape = (scale: number, d: number) =>
        createExtrudedWing(
          points.map(([a, b]) => [side * a * scale, b * scale]),
          d,
        );
      part(slot, shape(1, 0.115), side * x, y, z, side * bank);
      part(
        slot === 0 ? 1 : 0,
        shape(0.77, 0.05),
        side * (x + 0.025),
        y + 0.084,
        z + 0.025,
        side * bank,
      );
      const fin = createExtrudedWing(
        [
          [0, 0],
          [side * span * 0.94, sweep + chord * 0.49],
          [side * span * 0.72, sweep * 0.75 + chord * 0.45],
          [0, 0.065],
        ],
        0.019,
      );
      part(2, fin, side * x, y + 0.127, z - chord * 0.49, side * bank);
    }
    if (id === 'VALKYRIE') {
      foil(0.38, 0.21, -0.82, 2.83, 2.48, 1.08, 0.075);
      foil(0.63, 0.32, 0.44, 1.38, 1.46, 0.85, 0.59);
      foil(0.26, 0.18, -1.52, 0.82, 0.53, 0.45, -0.15, 1);
    } else if (id === 'PHANTOM') {
      foil(0.48, 0.24, 1.12, 2.65, -2.95, 1.32, 0.11);
      foil(0.71, 0.24, 1.02, 1.49, -2.66, 0.68, -0.25);
      foil(0.54, 0.21, 0.53, 0.95, 1.54, 0.71, 0.83);
    } else if (id === 'TITAN') {
      foil(0.56, 0.28, -0.69, 2.47, 1.38, 1.83, 0.16);
      foil(0.57, 0.39, 0.24, 1.88, 1.09, 1.31, 0.29);
      for (let j = 0; j < 4; j++)
        part(
          2,
          new THREE.BoxGeometry(0.43, 0.045, 0.064),
          side * 1.04,
          0.67,
          0.12 + j * 0.16,
          side * 0.23,
        );
    } else if (id === 'SERAPHIM') {
      for (let j = 0; j < 3; j++)
        foil(
          0.44,
          0.25,
          -0.74 + j * 0.55,
          2.64 - j * 0.2,
          1.06 + j * 0.19,
          0.62,
          0.49 - j * 0.34,
          1,
        );
    } else if (id === 'OMEGA') {
      foil(0.45, 0.24, 0.15, 2.88, -0.94, 1.07, 0.25, 1);
      foil(0.45, 0.29, 0.28, 2.71, 1.37, 0.83, -0.08);
      foil(0.42, 0.34, 0.55, 1.74, 1.69, 0.7, 0.61);
    } else if (id === 'SPHERE') {
      foil(0.9, 0.58, -0.26, 1.62, 1.13, 0.74, 0.41);
      foil(1, 0.7, 0.19, 1.29, -0.96, 0.66, -0.43);
    } else {
      for (let i = 0; i < 4; i++)
        foil(
          0.48 + i * 0.29,
          0.29,
          -0.28 + i * 0.19,
          2.75 - i * 0.28,
          1.81 + i * 0.14,
          0.48,
          0.39 - i * 0.12,
        );
    }
    if (id !== 'SPHERE') {
      // Recessed turbine ducts and swept dorsal armor frame the cockpit.
      const x = side * (id === 'TITAN' ? 1.99 : 1.52);
      const radius = id === 'TITAN' ? 0.37 : 0.215;
      part(
        0,
        new THREE.CylinderGeometry(radius * 0.56, radius, 1.86, 8),
        x,
        0.26,
        0.61,
        0,
        -Math.PI / 2,
      );
      part(
        1,
        new THREE.CylinderGeometry(radius * 1.04, radius * 1.04, 0.34, 8),
        x,
        0.26,
        1.22,
        0,
        Math.PI / 2,
      );
      part(2, new THREE.TorusGeometry(radius * 0.81, 0.032, 5, 16), x, 0.26, 1.55);
      part(0, createTailFinGeometry(0.79, 0.72, 0.43, 0.17), side * 0.4, 0.31, 0.88, -side * 0.42);
      part(2, new THREE.BoxGeometry(0.037, 0.046, 1.86), side * 0.33, 0.345, 0.32);
    }
  }
  if (id === 'SERAPHIM' || id === 'SPHERE' || id === 'OMEGA') {
    const radius = id === 'SPHERE' ? 1.55 : 1.23;
    for (let j = 0; j < 6; j++) {
      const arc = (r: number, t: number) =>
        new THREE.TorusGeometry(r, t, 6, 16, 0.82).rotateZ((j * Math.PI) / 3);
      part(0, arc(radius, 0.074), 0, center + 0.27, 0.56, 0, -0.47);
      part(2, arc(radius + 0.071, 0.029), 0, center + 0.27, 0.56, 0, -0.47);
    }
  }
  for (const jet of parts.plumes) {
    const { x, y, z } = jet.position;
    part(0, new THREE.TorusGeometry(0.206, 0.048, 6, 16), x, y, z + 0.015);
    part(2, new THREE.TorusGeometry(0.162, 0.028, 6, 16), x, y, z + 0.062);
  }
  bins.forEach((pieces, i) => {
    const merged = mergeGeometries(pieces)!;
    const shell = new THREE.Mesh(merged, plates[i]);
    shell.name = id + '-airframe-' + i;
    root.add(shell);
    pieces.forEach((g) => g.dispose());
  });
}
