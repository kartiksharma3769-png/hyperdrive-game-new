import * as THREE from 'three';

// Shared maps keep the hangar and city detail independent of obstacle count.
export function panelMap(kind: 'runway' | 'tower') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#08142b';
  c.fillRect(0, 0, 512, 512);
  const runway = kind === 'runway';
  const w = runway ? 128 : 64,
    h = runway ? 256 : 32;
  for (let y = 0; y < 512; y += h)
    for (let x = 0; x < 512; x += w) {
      const n = ((x / w) * 31 + (y / h) * 17) % 11;
      c.fillStyle = runway ? '#8598b6' : n < 4 ? '#8490a5' : '#a8b9cb';
      c.fillRect(x + 1, y + 1, w - 2, h - 2);
      c.fillStyle = '#43556f';
      c.fillRect(x + 5, y + 4, w - 10, 3);
      c.fillRect(x + 5, y + 4, 3, h - 8);
      if (runway) {
        c.fillStyle = '#a2b7cb';
        for (let j = 0; j < 6; j++) c.fillRect(x + 14, y + 12 + j * 6, 24, 3);
        c.fillStyle = '#d2ffff';
        c.fillRect(x + 1, y + 46, 4, 134);
      } else {
        c.fillStyle = n < 3 ? '#ffb660' : n < 6 ? '#56dfff' : '#121e35';
        c.fillRect(x + 12, y + 12, 38, 5);
      }
    }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (runway) tex.repeat.set(1, 12);
  return tex;
}

// A distant, backlit moon and a tilted ice ring, evaluated in sky direction.
export const orbitalSky = `
  vec2 uv = dir.xy / max(0.01,-dir.z);
  vec2 q = (uv - vec2(-0.48,0.29)) / 0.154;
  float r = length(q);
  float arc = length(vec2(q.x,(q.y-0.27*q.x)*5.8));
  float band = smoothstep(1.15,1.22,arc)*(1.0-smoothstep(1.86,1.9,arc));
  if (r<1.0) {
    vec3 N = vec3(q,sqrt(max(0.0,1.0-r*r)));
    float light = max(0.0,dot(N,normalize(vec3(0.95,-0.38,-0.44))));
    vec3 moon = mix(vec3(0.026,0.066,0.16), vec3(0.93,0.64,0.46),light);
    moon += vec3(0.2,0.56,0.86)*pow(r,16.0);
    col=mix(col,moon,0.88);
    if(q.y>q.x*0.27) band=0.0;
  }
  col += band*vec3(0.36,0.57,0.66)*(0.44+0.17*sin(arc*96.0));
  vec2 grid=uv*248.0;
  float star=fract(sin(dot(floor(grid),vec2(74.33,13.57)))*43758.5453);
  if (r>1.0 && star>0.991) col+=smoothstep(0.72,1.0,1.0-length(fract(grid)-0.5))*smoothstep(0.08,0.44,h);
`;
