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
  float dusk = clamp(1.-uSunDir.y*4.,.25,1.);
  float drift = uFlightTime*.047;
  if(uMist>0. && h>.015) {
    vec2 p=uv*vec2(3.,17.);
    float curl=sin(p.x+drift+sin(p.y*.25))*.76 + .32*sin(p.x*2.7-drift);
    float wisps=abs(sin(p.y+curl+.25*sin(p.x*4.+p.y))) ;
    float veil=pow(wisps,7.)*.38+pow(wisps,24.)*.23;
    col+=uSunGlowColor*veil*uMist*smoothstep(.02,.2,h)*(1.-smoothstep(.3,.66,h));
  }
  vec2 q = (uv - vec2(-0.54,0.32)) / 0.153;
  q.x+=uEclipse*1.3;
  float r = length(q);
  float arc = length(vec2(q.x,(q.y-0.27*q.x)*5.8));
  float band = smoothstep(1.15,1.22,arc)*(1.0-smoothstep(1.86,1.9,arc));
  if (r<1.0) {
    vec3 N = vec3(q,sqrt(max(0.0,1.0-r*r)));
    float light = max(0.0,dot(N,normalize(vec3(0.95,-0.38,-0.44))));
    vec3 moon = mix(vec3(0.026,0.066,0.16), vec3(0.93,0.64,0.46),light);
    float stripe=N.y*39.-N.x*10.+N.z*2.;
    moon*=.94+.06*sin(stripe+.6*sin(stripe*2.1))+.022*sin(stripe*7.);
    moon=mix(moon,vec3(.035,.004,.025),uEclipse);
    moon += mix(vec3(0.2,0.56,0.86),vec3(1.,.26,.04),uEclipse)*pow(r,16.0);
    col=mix(col,moon,0.88);
    if(q.y>q.x*0.27) band=0.0;
  }
  col+=mix(vec3(.06,.18,.38),vec3(1.,.2,.04),uEclipse)*exp(-abs(r-1.)*20.)*.56;
  col += (1.-uEclipse)*band*vec3(0.36,0.57,0.66)*(0.44+0.17*sin(arc*96.0));
  vec2 grid=uv*248.0;
  float star=fract(sin(dot(floor(grid),vec2(74.33,13.57)))*43758.5453);
  if (r>1.0 && star>0.991) col+=dusk*smoothstep(0.72,1.0,1.0-length(fract(grid)-0.5))*smoothstep(0.08,0.44,h);
`;

// The same local UVs work on a single tower and on each instance in a city block.
export function lightFacades(material: THREE.MeshStandardMaterial, accent: THREE.Color) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAccent = { value: accent };
    shader.fragmentShader =
      'uniform vec3 uAccent;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      vec2 face = vMapUv;
      vec2 aa = max(fwidth(face), vec2(.001));
      float edge = min(face.x,1.-face.x);
      float rail = 1.-smoothstep(.012,.012+aa.x,abs(edge-.085));
      float cap = 1.-smoothstep(.014,.014+aa.y,abs(face.y-.925));
      float beacon = step(.4,fract(face.x*9.))*step(.86,face.y)*step(face.y,.89);
      float panels=step(.22,edge)*step(.12,face.y)*step(face.y,.79);
      vec2 cell=face*vec2(8.,16.);
      float light=step(.64,fract(dot(floor(cell),vec2(.723,.354))));
      float slit=step(.72,fract(cell.y))*step(.22,fract(cell.x));
      diffuseColor.rgb*=.58+.45*panels+.28*step(.097,edge);
      float fade=1.-smoothstep(.03,.13,max(aa.x,aa.y));
      totalEmissiveRadiance+=uAccent*(rail*.28+cap*.45+beacon*.4+panels*light*slit*.88)*fade;
      `,
      );
  };
}

// Wet seams and long glints tied to world travel, independent of camera banking.
export function lightSurface(
  material: THREE.MeshStandardMaterial,
  accent: THREE.Color,
  sun: THREE.Color,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAccent = { value: accent };
    shader.uniforms.uSunTint = { value: sun };
    shader.fragmentShader =
      'uniform vec3 uAccent;\nuniform vec3 uSunTint;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      vec2 grid = vMapUv*vec2(4.,8.);
      vec2 aa=max(fwidth(grid),vec2(.0001));
      float lane=abs(fract(grid.x+.5)-.5);
      float line=1.-smoothstep(.002,.002+aa.x,lane);
      float marker=1.-smoothstep(.004,.004+aa.x,abs(lane-.018));
      float attenuation=1.-smoothstep(.02,.15,aa.x);
      float z=fract(grid.y);
      float pulse=smoothstep(.54,.58,z)*(1.-smoothstep(.9,.95,z));
      float reflection=exp(-abs(vViewPosition.x)*.24)*smoothstep(4.,42.,vViewPosition.z);
      float glint=.25+.75*fract(sin(floor(vMapUv.y*160.))*421.8);
      totalEmissiveRadiance+=uAccent*(line*.38+marker*pulse*.83)*attenuation;
      totalEmissiveRadiance+=uSunTint*reflection*(.042+.07*glint);
      `,
      );
  };
}

export function softDisc() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.25, '#ffffffad');
  g.addColorStop(0.65, '#ffffff32');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 96, 96);
  return new THREE.CanvasTexture(canvas);
}
