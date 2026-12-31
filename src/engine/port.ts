import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Merge static gantries and habitat segments once. Trim and metal have separate passes.
export function port(id: number) {
  const structure: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = [];
  const root = new T.Group(),
    steel = 0x495871,
    porcelain = 0xe2d8c4,
    ink = 0x141e30;
  function place(geo: T.BufferGeometry, color: number, a = 0, r = 0, z = 0) {
    geo.translate(r, 0, z).rotateZ(a);
    if (!color) {
      lights.push(geo);
      return;
    }
    const tint = new T.Color(color),
      count = geo.attributes.position.count,
      colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    structure.push(geo);
  }
  const beam = (a: number, r: number, z: number, w: number, h: number, d: number, color: number) =>
    place(new T.BoxGeometry(w, h, d), color, a, r, z);
  const ring = (radius: number, width: number, z: number, color: number) =>
    place(new T.TorusGeometry(radius, width, 6, 80), color, 0, 0, z);
  ring(1, 0.066, 0, ink);
  ring(0.887, 0.015, 0.08, 0);
  ring(1.115, 0.012, -0.07, steel);
  ring(1.095, 0.009, 0.073, 0);
  const spokes = [4, 6, 3][id];
  for (let i = 0; i < 48; i++) {
    const a = (Math.PI * i) / 24;
    beam(a, 1, 0, 0.153, 0.115, 0.156, i % 4 === 0 ? steel : porcelain);
    beam(a, 1, 0.084, 0.119, 0.071, 0.027, steel);
    beam(a, 0.974, 0.101, 0.017, 0.055, 0.013, 0);
    if (i % 3 === 0) beam(a, 1.105, 0, 0.11, 0.052, 0.12, ink);
    if (i % (48 / spokes)) continue;
    beam(a, 1.39, 0, 0.84, 0.065, 0.085, steel);
    beam(a, 1.22, 0.04, 0.32, 0.149, 0.16, porcelain);
    beam(a, 1.24, 0.13, 0.15, 0.09, 0.04, ink);
    beam(a, 1.56, 0, 0.32, 0.74, 0.04, ink);
    for (let j = -3; j <= 3; j++) beam(a + j * 0.058, 1.56, 0.032, 0.29, 0.082, 0.017, 0x294c82);
    beam(a, 1.82, 0, 0.115, 0.16, 0.14, porcelain);
    beam(a, 1.88, 0, 0.13, 0.028, 0.055, 0);
  }
  const hull = new T.Mesh(
    mergeGeometries(structure),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.48 }),
  );
  const trim = new T.Mesh(
    mergeGeometries(lights),
    new T.MeshBasicMaterial({ color: [0x58f8ff, 0xffb758, 0xd887ff][id] }),
  );
  root.add(hull, trim);
  root.traverse((n) => n.layers.enable(3));
  return root;
}

export function skyShell(texture: T.Texture) {
  const uniforms = {
    art: { value: texture },
    clock: { value: 0 },
    rightDir: { value: new T.Vector3() },
    upDir: { value: new T.Vector3() },
    nose: { value: new T.Vector3() },
    zoom: { value: 1 },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 nd;void main(){nd=position.xy;gl_Position=vec4(nd,1.,1.);}`,
    fragmentShader: `varying vec2 nd;uniform sampler2D art;uniform vec3 nose,upDir,rightDir;uniform float zoom,clock;
 float hash(vec3 p){p=fract(p*vec3(.1021,.1137,.1379));p+=dot(p,p.yzx+31.32);return fract((p.x+p.z)*p.y);}
 void main(){
 vec3 d=normalize(nose*zoom+1.0264*nd.x*rightDir+.57735*nd.y*upDir);
 vec2 uv=vec2(.5)+d.xy/vec2(2.96,1.66)/max(.1,d.z);
 float inside=smoothstep(.0,.1,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)))*step(.0,d.z);
 vec3 base=texture2D(art,clamp(uv,0.,1.)).rgb;
 float nebula=pow(abs(sin(d.x*3.+d.z*2.2+d.y*1.5)),7.);
 vec3 bg=vec3(.001,.003,.011)+vec3(.013,.021,.06)*nebula;
 vec3 p=d*185.;float star=hash(floor(p));
 bg+=vec3(.47,.76,1.)*step(.985,star)*(1.-smoothstep(.015,.235,length(fract(p)-.5)));
 // Ray-sphere intersections in world space keep the second hemisphere populated.
 vec3 center=normalize(vec3(.54,-.23,-1.));
 float projection=dot(center,d);
 float h=.39*.39-1.+projection*projection;
 vec3 atmosphere=vec3(.12,.53,1.);
 if(projection>0.){
 if(h>0.){
 vec3 n=normalize((projection-sqrt(h))*d-center);
 float limb=1.-max(0.,dot(-d,n));
 float sun=max(0.,dot(normalize(vec3(-.78,.42,.29)),n));
 float lon=atan(n.z,n.x)+.019*clock;
 float lat=n.y+.024*sin(lon*4.+n.y*14.)*(1.-abs(n.y));
 float bands=.5+.23*sin(lat*51.)+.12*sin(lat*114.+sin(lon*8.))+.13*cos(lat*24.);
 vec3 gas=mix(vec3(.046,.088,.19),vec3(.65,.86,.93),bands);
 bg=gas*(.018+1.5*sun)+atmosphere*pow(limb,3.)*(.08+1.8*sun);
 }else bg+=atmosphere*exp(h*75.)*.28;
 }
 vec3 plane=normalize(vec3(.23,1.,-.03));
 float denom=dot(d,plane);
 if(abs(denom)>.001){
 float k=dot(center,plane)/denom;
 float r=length(k*d-center);
 if(k>0.&&r>.49&&r<.78&&(h<0.||k<projection-sqrt(max(h,0.)))){
 float opacity=.4+.12*sin(418.*r)+.18*sin(144.*r);
 if(abs(r-.65)>.011)bg=mix(bg,vec3(.82,.59,.42),opacity*(1.-smoothstep(.74,.78,r)));
 }
 }
 vec3 haze=mix(vec3(.017,.042,.105),vec3(.11,.23,.46),pow(max(0.,1.-abs(d.y)),2.));
 haze+=vec3(.16,.13,.08)*pow(max(0.,dot(d,normalize(vec3(.64,-.2,1.)))),5.);
 gl_FragColor=vec4(mix(bg,base,inside)*.60+haze,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.renderOrder = -999;
  mesh.frustumCulled = false;
  return mesh;
}
