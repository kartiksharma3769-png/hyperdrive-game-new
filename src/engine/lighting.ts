import { seaLevel } from './airspace';
import * as T from 'three';
import { attachDetail, makeDetail, parallaxGLSL } from './surfaceDetail';
import type { GraphicsBudget } from '../game/graphics';
import type { ShipMaterialSet } from './shipBuilder';

const shadowGLSL = `
uniform sampler2D sunNear,sunMid,sunFar;
uniform mat4 depthNear,depthMid,depthFar;
uniform float texel;
uniform int bands;
varying vec3 surfacePosition;
float visibility(sampler2D atlas,mat4 project,vec3 p){
 vec3 s=(project*vec4(p,1.)).xyz*.5+.5;
 if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.))))return 1.;
 float lit=0.;
 float bias=.00034+min(.003,fwidth(s.z));
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)
   lit+=step(s.z-bias,texture2D(atlas,s.xy+vec2(float(x),float(y))*texel).r);
 return mix(.32,1.,lit/9.);
}
float sunlight(float d){
 if(bands==0)return 1.;
 if(d<29.||bands==1)return visibility(sunNear,depthNear,surfacePosition);
 if(bands==2||d<94.)return visibility(sunMid,depthMid,surfacePosition);
 return visibility(sunFar,depthFar,surfacePosition);
}
`;
const iceGLSL = `
uniform sampler2D iceMap;
uniform mat4 iceProjection;
uniform float ice,clockTime,hasMirror;
vec2 ripples(vec2 p){
 vec2 v=vec2(0.);
 for(int i=0;i<3;i++){
   vec2 delta=mod(p+vec2(7.31,11.52)*float(i),16.)-8.;
   float r=length(delta);
   float t=mod(clockTime*2.1+float(i)*2.3,7.);
   v+=delta/max(.01,r)*cos(7.*(r-t))*exp(-abs(r-t)*1.5)*(1.-smoothstep(4.,7.,t));
 }
 return v;
}
`;

// Orthographic sun frusta in flight coordinates. Each slice includes upstream
// occluders, with its center snapped in light space to avoid shadow shimmer.
export class SunRig {
  readonly deck = makeDetail('deck');
  readonly stone = makeDetail('stone');
  private shadows: T.WebGLRenderTarget[] = [];
  private depth = new T.MeshDepthMaterial();
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 650);
  private mirror = new T.PerspectiveCamera();
  private mirrorTarget?: T.WebGLRenderTarget;
  private cube?: T.CubeCamera;
  private frame = 0;
  private dir = new T.Vector3();
  private center = new T.Vector3();
  private u = {
    depthNear: { value: new T.Matrix4() },
    depthMid: { value: new T.Matrix4() },
    depthFar: { value: new T.Matrix4() },
    sunNear: { value: null as T.Texture | null },
    sunMid: { value: null as T.Texture | null },
    sunFar: { value: null as T.Texture | null },
    clockTime: { value: 0 },
    texel: { value: 0 },
    bands: { value: 0 },
    stepsPOM: { value: 0 },
    iceMap: { value: null as T.Texture | null },
    iceProjection: { value: new T.Matrix4() },
    ice: { value: 0 },
    hasMirror: { value: 0 },
  };
  constructor(
    ground: T.MeshStandardMaterial,
    blocks: T.MeshStandardMaterial,
    private ship: ShipMaterialSet,
  ) {
    this.camera.layers.set(2);
    this.mirror.layers.set(3);
    this.depth.colorWrite = false;
    for (const mat of [ground, blocks]) {
      const floor = mat === ground;
      const maps = floor ? this.deck : this.stone;
      attachDetail(mat, maps, floor ? 0.24 : 0.42);
      const original = mat.onBeforeCompile;
      mat.customProgramCacheKey = () => (floor ? 'deck-relief' : 'barrier-relief');
      mat.onBeforeCompile = (shader, r) => {
        original.call(mat, shader, r);
        Object.assign(shader.uniforms, this.u);
        shader.vertexShader =
          'varying vec3 surfacePosition;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
        #include <project_vertex>
        vec4 worldP=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          worldP=instanceMatrix*worldP;
        #endif
        surfacePosition=(modelMatrix*worldP).xyz;
      `,
          );
        shader.fragmentShader =
          shadowGLSL +
          parallaxGLSL +
          'uniform int stepsPOM;\n' +
          (floor ? iceGLSL : '') +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
         vec3 viewRay=normalize(cameraPosition-surfacePosition);
         float rangeToEye=length(vViewPosition);
         vec2 baseUV=vMapUv;
         vec2 slope=${floor ? 'vec2(viewRay.x,-viewRay.z)/max(.16,viewRay.y)' : 'vec2(viewRay.x,viewRay.y)/max(.28,abs(viewRay.z))'};
         vec2 hit=reliefUV(roughnessMap,baseUV,slope,stepsPOM,(1.-smoothstep(12.,64.,rangeToEye))*${floor ? '.005' : '.021'});
         vec2 detailUV=hit;
         diffuseColor*=texture2D(map,hit);
         diffuseColor.rgb*=.81+.34*texture2D(roughnessMap,detailUV).b;
       `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              T.ShaderChunk.roughnessmap_fragment.replaceAll('vRoughnessMapUv', 'detailUV'),
            )
            .replace(
              '#include <normal_fragment_maps>',
              T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'detailUV'),
            )
            .replace(
              '#include <aomap_fragment>',
              T.ShaderChunk.aomap_fragment.replaceAll('vAoMapUv', 'detailUV') +
                `
           float sunFactor=sunlight(-geometryPosition.z);
           reflectedLight.directDiffuse*=sunFactor;
           reflectedLight.directSpecular*=sunFactor;
           reflectedLight.indirectDiffuse*=mix(.62,1.,sunFactor);
       `,
            );
        if (floor)
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
       if(ice>.5){
         vec2 p=baseUV*vec2(87.5,100.);
         vec2 wave=ripples(p);
         float channel=1.-smoothstep(.10,.14,abs(fract(baseUV.x*4.)-.48));
         float focus=sin(p.x*1.4+sin(p.y+clockTime)+wave.x)+cos(p.y*1.2+cos(p.x-clockTime*.72)+wave.y);
         outgoingLight+=vec3(.21,.77,1.)*exp(-abs(focus)*9.)*(.06+.28*channel)*sunFactor;
         if(hasMirror>.5){
           vec4 clip=iceProjection*vec4(surfacePosition,1.);
           vec2 st=clip.xy/max(clip.w,.001)*.5+.5+wave*(.002+.012*channel);
           vec3 mirrorColor=texture2D(iceMap,clamp(st,.001,.999)).rgb;
           float fresnel=pow(1.-clamp(viewRay.y,0.,1.),3.);
           outgoingLight=mix(outgoingLight,mirrorColor,.1+.23*fresnel+.19*channel);
         }
       }
       #include <opaque_fragment>
      `,
          );
      };
    }
  }
  render(
    r: T.WebGLRenderer,
    scene: T.Scene,
    cam: T.PerspectiveCamera,
    sun: T.DirectionalLight,
    player: T.Group,
    b: GraphicsBudget,
    time: number,
    ice: boolean,
    flight: boolean,
    paused: boolean,
  ) {
    const u = this.u;
    const idx = this.frame++;
    u.stepsPOM.value = b.relief;
    u.clockTime.value = time;
    u.ice.value = +ice;
    const probe = this.ship.probe;
    probe.flakeStrength.value = b.ultra ? 1 : b.rich ? 0.64 : 0;
    probe.rimColor.value.copy(sun.color).lerp(this.ship.hullTrimMat.color, 0.62);
    const n = flight ? b.cascades : 0;
    u.bands.value = n;
    const textures = [u.sunNear, u.sunMid, u.sunFar],
      matrices = [u.depthNear, u.depthMid, u.depthFar];
    while (this.shadows.length > n) {
      this.shadows.pop()!.dispose();
      textures[this.shadows.length].value = null;
    }
    const oldTarget = r.getRenderTarget(),
      back = scene.background,
      override = scene.overrideMaterial;
    try {
      scene.background = null;
      scene.overrideMaterial = this.depth;
      const size = b.shadowSize;
      u.texel.value = 1 / size;
      this.dir.subVectors(sun.position, sun.target.position).normalize();
      for (let i = 0; i < n; i++) {
        const fresh = !this.shadows[i] || this.shadows[i].width !== size;
        const target = (this.shadows[i] ??= new T.WebGLRenderTarget(size, size, {
          depthTexture: new T.DepthTexture(size, size),
        }));
        if (!fresh && (paused || (i > 0 && idx % (i + 1) !== 0))) continue;
        target.setSize(size, size);
        const radius = n === 1 ? 64 : i === 0 ? 36 : i === 1 ? (n === 2 ? 165 : 108) : 265;
        const c = this.camera;
        c.left = c.bottom = -radius;
        c.right = c.top = radius;
        c.updateProjectionMatrix();
        this.center.set(player.position.x, 0, i === 0 ? -10 : i === 1 ? -68 : -168);
        c.position.copy(this.dir).multiplyScalar(310);
        c.lookAt(0, 0, 0);
        c.updateMatrixWorld();
        const step = (radius * 2) / size;
        this.center
          .applyMatrix4(c.matrixWorldInverse)
          .divideScalar(step)
          .round()
          .multiplyScalar(step)
          .applyMatrix4(c.matrixWorld);
        c.position.add(this.center);
        c.updateMatrixWorld();
        matrices[i].value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
        textures[i].value = target.depthTexture;
        r.setRenderTarget(target);
        r.render(scene, c);
      }
      scene.background = back;
      scene.overrideMaterial = override;
      const live = b.reflections && flight;
      const probeSize = b.ultra ? 96 : 64;
      if (this.cube && (!live || this.cube.renderTarget.width !== probeSize)) {
        this.cube.renderTarget.dispose();
        this.cube = undefined;
      }
      if (live && (!this.cube || (!paused && idx % b.captureInterval === 0))) {
        if (!this.cube) {
          this.cube = new T.CubeCamera(0.4, 600, new T.WebGLCubeRenderTarget(probeSize));
          this.cube.layers.set(3);
        }
        this.cube.position.copy(player.position);
        this.cube.update(r, scene);
      }
      probe.hullProbe.value = this.cube?.renderTarget.texture ?? null;
      probe.probeWeight.value = live ? 0.85 : 0;
      const reflect = ice && flight && b.iceMirror;
      u.hasMirror.value = +reflect;
      if (reflect && (!this.mirrorTarget || (!paused && idx % b.mirrorInterval === 1))) {
        const c = this.mirror;
        c.projectionMatrix.copy(cam.projectionMatrix);
        c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
        c.position.copy(cam.position);
        c.position.y = 2 * seaLevel - cam.position.y;
        cam.getWorldDirection(this.dir);
        this.dir.y *= -1;
        c.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
        c.up.y *= -1;
        c.lookAt(this.dir.add(c.position));
        c.updateMatrixWorld();
        u.iceProjection.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
        const width = b.ultra ? 640 : 384;
        const target = (this.mirrorTarget ??= new T.WebGLRenderTarget(
          width,
          Math.round(width / cam.aspect),
        ));
        target.setSize(width, Math.min(768, Math.round(width / cam.aspect)));
        u.iceMap.value = target.texture;
        r.setRenderTarget(target);
        r.render(scene, c);
      }
      if (!reflect && this.mirrorTarget) {
        this.mirrorTarget.dispose();
        this.mirrorTarget = undefined;
        u.iceMap.value = null;
      }
    } finally {
      scene.overrideMaterial = override;
      scene.background = back;
      r.setRenderTarget(oldTarget);
    }
  }
  dispose() {
    this.depth.dispose();
    this.deck.dispose();
    this.stone.dispose();
    this.cube?.renderTarget.dispose();
    this.mirrorTarget?.dispose();
    this.shadows.forEach((t) => t.dispose());
  }
}
