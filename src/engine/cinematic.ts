import * as T from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { GraphicsBudget } from '../game/graphics';

// Linear HDR until the last pass. Integrate the air column up to the closest
// opaque surface. The sun-facing samples use scene depth for beam occlusion.
const fragmentShader = `
varying vec2 st;
uniform sampler2D frameTex,depthTex,bloomTex;
uniform vec2 nearFar, sunUV, hull;
uniform vec3 air,solar;
uniform vec2 jets[6];
uniform int jetCount,rayCount;
uniform float aspect,clockTime,boost,speed,blur,smoke,crash,elevation,glow,altitude;
float distanceAt(vec2 p){
  return nearFar.x*nearFar.y/mix(nearFar.y,nearFar.x,texture2D(depthTex,p).r);
}
float hash(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);
}
float density(vec3 p){
 vec3 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec3 k=vec3(1.,0.,0.);
 return mix(mix(mix(hash(cell),hash(cell+k),f.x),mix(hash(cell+k.yxz),hash(cell+k.xxy),f.x),f.y),
 mix(mix(hash(cell+k.yyx),hash(cell+k.xyx),f.x),mix(hash(cell+k.yxx),hash(cell+1.),f.x),f.y),f.z);
}
float plume(vec2 q){
 if(dot(q,q)>1.)return 0.;
 float a=0.;
 for(int j=0;j<6;j++){
   vec3 v=vec3(q,float(j)*.333- .84);
   float n=density(v*3.+vec3(0.,clockTime*3.,clockTime));
   a+=(1.-a)*max(0.,1.-dot(v,v))*smoothstep(.26,.81,n)*.34;
 }
 return a;
}
void main(){
 vec2 uv=st,ratio=vec2(aspect,1.);
 float heat=0.,vapour=0.;
 for(int i=0;i<6;i++){
   if(i>=jetCount)break;
   vec2 q=(st-jets[i])*ratio;
   float tail=-q.y;
   if(tail<0. || tail>.34 || abs(q.x)>.14)continue;
   float width=.013+tail*.29;
   float weight=(1.-smoothstep(.01,.29,tail))*(1.-smoothstep(.0,width,abs(q.x)));
   heat=max(heat,weight);
   if(smoke>0.)vapour=max(vapour,plume(vec2(q.x/width,(tail-.17)/.17))*smoke);
 }
 uv.x+=heat*(.002+.003*boost)*sin(st.y*176.+clockTime*44.+sin(st.x*180.))/aspect;
 vec3 rgb=texture2D(frameTex,uv).rgb;
 float d=distanceAt(uv);
 vec2 dir=uv-vec2(.5,.54);
 float sweep=blur*speed*(.010+.047*boost)*smoothstep(.12,.54,length(dir*ratio))*smoothstep(6.,22.,d);
 if(sweep>.0005){
   for(int i=1;i<=4;i++)rgb+=texture2D(frameTex,uv-dir*sweep*(float(i)*.25)).rgb;
   rgb*=.2;
 }
 float reach=min(d,220.);
 float column=0.,lit=0.;
 for(int i=0;i<10;i++){
   if(i>=rayCount)break;
   float t=(float(i)+.5)/float(rayCount);
   float height=max(0.,altitude+(st.y-.52)*reach*t);
   column+=exp(-height*.065)*reach;
   vec2 p=mix(st,sunUV,t*.86);
   lit+=smoothstep(300.,470.,distanceAt(p))*(1.-t);
 }
 float dusk=1.-clamp(elevation,0.,1.);
 float fog=1.-exp(-column/float(rayCount)*(.00066+.0012*dusk));
 float sunDist=length((st-sunUV)*ratio);
 rgb=mix(rgb,air,fog);
 rgb+=solar*lit/float(rayCount)*exp(-sunDist*5.)*(.18+.48*dusk)*smoothstep(0.,.16,sunUV.y)*smoothstep(3.,34.,d);
 if(crash>0.)vapour+=plume(((st-hull)*ratio-vec2(0.,crash*.1))/(.05+.16*crash))*(1.-smoothstep(.4,1.6,crash));
 rgb=mix(rgb,mix(air,vec3(.08),crash>0.?.85:.34),min(.86,vapour));
 if(glow>0.)rgb+=min(vec3(.75),texture2D(bloomTex,st).rgb*.68);
 gl_FragColor=vec4(rgb,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export class Cinematic {
  private u = {
    frameTex: { value: null as T.Texture | null },
    depthTex: { value: null as T.Texture | null },
    bloomTex: { value: null as T.Texture | null },
    nearFar: { value: new T.Vector2() },
    sunUV: { value: new T.Vector2() },
    hull: { value: new T.Vector2() },
    jets: { value: Array.from({ length: 6 }, () => new T.Vector2()) },
    jetCount: { value: 0 },
    rayCount: { value: 0 },
    air: { value: new T.Color() },
    solar: { value: new T.Color() },
    altitude: { value: 0 },
    aspect: { value: 1 },
    clockTime: { value: 0 },
    boost: { value: 0 },
    speed: { value: 0 },
    blur: { value: 0 },
    smoke: { value: 0 },
    crash: { value: 0 },
    elevation: { value: 0 },
    glow: { value: 0 },
  };
  private shader = new T.ShaderMaterial({
    uniforms: this.u,
    vertexShader: 'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  private quad = new FullScreenQuad(this.shader);
  private hdr?: T.WebGLRenderTarget;
  private mask?: T.WebGLRenderTarget;
  private bloom?: UnrealBloomPass;
  private size = new T.Vector2();
  private color = new T.Color();
  private pos = new T.Vector3();
  private depth = new T.MeshDepthMaterial({ colorWrite: false });

  private emitters(r: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, w: number, h: number) {
    const mask = (this.mask ??= new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType }));
    const pass = (this.bloom ??= new UnrealBloomPass(new T.Vector2(w, h), 0.83, 0.35, 0.1));
    if (mask.width !== w || mask.height !== h) {
      mask.setSize(w, h);
      pass.setSize(w, h);
    }
    const old = cam.layers.mask,
      back = scene.background,
      override = scene.overrideMaterial,
      auto = r.autoClear,
      alpha = r.getClearAlpha();
    r.getClearColor(this.color);
    try {
      scene.background = null;
      r.setClearColor(0, 0);
      r.setRenderTarget(mask);
      cam.layers.set(2);
      scene.overrideMaterial = this.depth;
      r.render(scene, cam);
      r.autoClear = false;
      scene.overrideMaterial = null;
      cam.layers.set(1);
      r.render(scene, cam);
      pass.render(r, mask, mask, 0, false);
      this.u.bloomTex.value = pass.renderTargetsHorizontal[0].texture;
    } finally {
      cam.layers.mask = old;
      scene.overrideMaterial = override;
      scene.background = back;
      r.autoClear = auto;
      r.setClearColor(this.color, alpha);
    }
  }
  render(
    r: T.WebGLRenderer,
    scene: T.Scene,
    cam: T.PerspectiveCamera,
    b: GraphicsBudget,
    flight: boolean,
    sun: T.Object3D,
    elevation: number,
    light: T.Color,
    player: T.Group,
    jets: T.Mesh[],
    time: number,
    speed: number,
    boost: boolean,
    crash: number,
  ) {
    if (!flight || !b.rich || !r.extensions.has('EXT_color_buffer_float')) {
      this.release();
      r.render(scene, cam);
      return;
    }
    const { x: w, y: h } = r.getDrawingBufferSize(this.size);
    const hdr = (this.hdr ??= new T.WebGLRenderTarget(w, h, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(w, h),
    }));
    hdr.setSize(w, h);
    const u = this.u,
      old = r.getRenderTarget();
    try {
      r.setRenderTarget(hdr);
      r.render(scene, cam);
      u.frameTex.value = hdr.texture;
      u.depthTex.value = hdr.depthTexture;
      u.nearFar.value.set(cam.near, cam.far);
      u.rayCount.value = b.rays;
      u.altitude.value = cam.position.y;
      u.aspect.value = cam.aspect;
      u.clockTime.value = time + crash;
      u.boost.value = +boost;
      u.speed.value = T.MathUtils.clamp(speed / 105, 0, 1);
      u.elevation.value = elevation;
      u.air.value.copy(scene.fog?.color ?? light);
      u.solar.value.copy(light);
      u.blur.value = +b.speedBlur;
      u.glow.value = +b.bloom;
      u.smoke.value = b.smoke
        ? boost
          ? 0.4
          : 0.18 *
            T.MathUtils.smoothstep(speed, 70, 105) *
            (1 - T.MathUtils.smoothstep(player.position.y, 2, 6))
        : 0;
      u.crash.value = b.smoke ? crash : 0;
      const project = (node: T.Object3D, uv: T.Vector2) => {
        const v = node.getWorldPosition(this.pos).project(cam);
        uv.set(0.5 + 0.5 * v.x, 0.5 + 0.5 * v.y);
        return v.z < 1 && v.z > -1;
      };
      if (!project(sun, u.sunUV.value) || !sun.visible) u.solar.value.set(0);
      project(player, u.hull.value);
      u.jetCount.value = 0;
      if (player.visible)
        for (const jet of jets) {
          if (u.jetCount.value === 6) break;
          if (jet.visible && project(jet, u.jets.value[u.jetCount.value])) u.jetCount.value++;
        }
      if (b.bloom)
        this.emitters(
          r,
          scene,
          cam,
          Math.max(32, Math.ceil(w / 3)),
          Math.max(32, Math.ceil(h / 3)),
        );
      else this.releaseBloom();
    } finally {
      r.setRenderTarget(old);
    }
    this.quad.render(r);
  }
  private releaseBloom() {
    this.mask?.dispose();
    this.bloom?.dispose();
    this.mask = undefined;
    this.bloom = undefined;
    this.u.bloomTex.value = null;
  }
  release() {
    this.releaseBloom();
    this.hdr?.dispose();
    this.hdr = undefined;
    this.u.frameTex.value = this.u.depthTex.value = null;
  }
  dispose() {
    this.release();
    this.depth.dispose();
    this.shader.dispose();
    this.quad.dispose();
  }
}
