import * as T from 'three';
import { createSeededRng } from '../game/rules';

// R = baked cavity occlusion, G = roughness, B = relief, A = flake density.
// Periodic value noise keeps the seams and their normal gradients continuous.
export function makeDetail(kind: 'paint' | 'stone' | 'deck') {
  const side = 256,
    mask = side - 1,
    count = side * side;
  const random = createSeededRng(kind);
  const height = new Float32Array(count);
  for (const cells of [8, 16, 32, 64, 128]) {
    const values = Float32Array.from({ length: cells * cells }, () => random() - 0.5);
    const sample = (x: number, y: number) => values[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const u = (x * cells) / side,
          v = (y * cells) / side,
          i = Math.floor(u),
          j = Math.floor(v);
        const f = u - i,
          g = v - j;
        height[y * side + x] +=
          ((1 - g) * ((1 - f) * sample(i, j) + f * sample(i + 1, j)) +
            g * ((1 - f) * sample(i, j + 1) + f * sample(i + 1, j + 1))) *
          Math.sqrt(8 / cells);
      }
  }
  const n = new Uint8Array(count * 4),
    o = new Uint8Array(count * 4);
  const index = (x: number, y: number) => (y & mask) * side + (x & mask);
  const byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)));
  for (let i = 0; i < count; i++) {
    const x = i & mask,
      y = i >> 8;
    height[i] = 0.59 + height[i] * (kind === 'stone' ? 0.44 : 0.16);
    if (kind !== 'stone' && (x % 64 < 2 || y % 64 < 2)) height[i] -= 0.29;
  }
  for (let i = 0; i < 85; i++) {
    const x = (random() * side) | 0,
      y = (random() * side) | 0,
      len = 3 + random() * 34;
    for (let j = 0; j < len; j++) height[index(x + j, y + Math.floor(j * 0.22))] -= 0.16;
  }
  for (let i = 0; i < count; i++) {
    const x = i & mask,
      y = i >> 8,
      k = i * 4,
      h = height[i];
    const a = height[index(x - 1, y)],
      b = height[index(x + 1, y)],
      c = height[index(x, y - 1)],
      d = height[index(x, y + 1)];
    const dx = (a - b) * 2.6,
      dy = (c - d) * 2.6,
      z = 0.5 / Math.hypot(dx, dy, 1);
    n[k] = byte(0.5 + dx * z);
    n[k + 1] = byte(0.5 + dy * z);
    n[k + 2] = byte(0.5 + z);
    n[k + 3] = 255;
    o[k] = byte(1 - Math.max(0, (a + b + c + d) * 0.25 - h) * 2.6 - 0.35 * Math.max(0, 0.6 - h));
    o[k + 1] = byte(0.9 - 0.32 * (h - 0.5) + 0.14 * (random() - 0.5));
    o[k + 2] = byte(h);
    o[k + 3] = byte(random());
  }
  const texture = (data: Uint8Array) => {
    const t = new T.DataTexture(data, side, side);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const normal = texture(n),
    packed = texture(o);
  return {
    normal,
    packed,
    dispose() {
      normal.dispose();
      packed.dispose();
    },
  };
}
export type Detail = ReturnType<typeof makeDetail>;
export function attachDetail(mat: T.MeshStandardMaterial, maps: Detail, strength: number) {
  mat.normalMap = maps.normal;
  mat.normalScale.setScalar(strength);
  mat.roughnessMap = maps.packed;
  mat.aoMap = maps.packed;
  mat.aoMapIntensity = 0.92;
}

export const parallaxGLSL = `
vec2 reliefUV(sampler2D field,vec2 uv,vec2 slope,int steps,float scale){
  vec2 gradX=dFdx(uv),gradY=dFdy(uv);
  if(steps<1 || scale<=0.)return uv;
  vec2 path=clamp(slope,vec2(-3.),vec2(3.))*scale;
  float layer=1./float(steps);
  vec2 stepUV=path*layer;
  vec2 p=uv+path*.5;
  float depth=0.,diff=1.-textureGrad(field,p,gradX,gradY).b;
  for(int i=0;i<12;i++){
    if(i>=steps||diff<=0.)break;
    float previous=diff;
    p-=stepUV;depth+=layer;
    diff=1.-textureGrad(field,p,gradX,gradY).b-depth;
    if(diff<0.)p+=stepUV*clamp(-diff/max(previous-diff,.0001),0.,1.);
  }
  return p;
}
`;
