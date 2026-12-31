import * as T from 'three';
import { createSeededRng } from '../game/rules';

// Collision coordinates live in the flight corridor. Terrain is far below its zero.
export const seaLevel = -20;

export class Airspace {
  readonly root = new T.Group();
  private uniforms = {
    travel: { value: 0 },
    time: { value: 0 },
    mist: { value: new T.Color() },
    sun: { value: new T.Color() },
    noiseMap: { value: new T.Texture() },
    layers: { value: 3 },
  };
  private banks = new T.Mesh(
    new T.PlaneGeometry(1040, 920),
    new T.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
      fragmentShader: `
      varying vec3 wp;
      uniform float travel,time;
      uniform sampler2D noiseMap;
      uniform vec3 mist,sun;
      uniform int layers;
      float cloud(vec2 p){
        float n=texture2D(noiseMap,p).b*.61;
        n+=texture2D(noiseMap,p*2.15+time*.003).b*.28;
        n+=texture2D(noiseMap,p*5.4).b*.11;
        return smoothstep(.46,.69,n);
      }
      void main(){
        vec3 ray=wp-cameraPosition;
        float dist=length(ray);
        vec3 sum=vec3(0.);
        float opacity=0.;
        for(int j=0;j<5;j++){
          if(j>=layers)break;
          float h=float(j)/float(layers);
          vec2 p=(cameraPosition.xz+ray.xz*(.72+h*.77)-vec2(time*.83,travel))*.0033;
          float mass=cloud(p);
          float edge=clamp(.48+2.45*(mass-cloud(p+vec2(.002,-.009))),0.,1.);
          vec3 shade=mix(mist*.46+vec3(.025,.05,.11),vec3(.64,.71,.85)+sun*.53,edge);
          float a=(1.-opacity)*mass*.69;
          sum+=a*shade*(1.-h*.43); opacity+=a;
        }
        vec3 c=mix(sum/max(.001,opacity),mist,smoothstep(65.,340.,dist));
        gl_FragColor=vec4(c,opacity*(1.-smoothstep(245.,450.,dist)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  private towers = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial({ color: 0x556880 }),
    192,
  );
  private glints = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0x81dfff }),
    192,
  );
  private matrix = new T.Matrix4();
  private blocks: { x: number; z: number; w: number; h: number }[] = [];
  constructor(texture: T.Texture) {
    this.uniforms.noiseMap.value = texture;
    this.banks.rotation.x = -Math.PI / 2;
    this.banks.position.set(0, -12, -240);
    this.banks.renderOrder = -2;
    const rng = createSeededRng('cloud-city');
    for (let i = 0; i < 192; i++) {
      this.blocks.push({
        x: (rng() - 0.5) * 380,
        z: rng() * 420,
        w: 3 + rng() * 10,
        h: 3 + rng() * 13,
      });
    }
    for (const mesh of [this.towers, this.glints]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.layers.enable(3);
    }
    this.root.add(this.banks, this.towers, this.glints);
    this.root.visible = false;
  }
  step(x: number, dz: number, time: number, mist: T.Color, sun: T.Color, quality: number) {
    this.banks.position.x = x;
    const u = this.uniforms;
    u.travel.value += dz;
    u.time.value = time;
    u.mist.value.copy(mist);
    u.sun.value.copy(sun);
    u.layers.value = quality;
    const count = quality === 2 ? 72 : quality === 3 ? 128 : 192;
    for (let i = 0; i < count; i++) {
      const b = this.blocks[i],
        z = ((b.z + u.travel.value) % 420) - 376;
      const px = b.x + 380 * Math.round((x - b.x) / 380);
      this.towers.setMatrixAt(
        i,
        this.matrix.makeScale(b.w, b.h, b.w).setPosition(px, seaLevel + b.h / 2, z),
      );
      this.glints.setMatrixAt(
        i,
        this.matrix
          .makeScale(b.w + 0.15, 0.44, b.w + 0.15)
          .setPosition(px, seaLevel + b.h - 1.1, z),
      );
    }
    for (const mesh of [this.towers, this.glints]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() {
    for (const mesh of [this.banks, this.towers, this.glints]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.towers.dispose();
    this.glints.dispose();
    this.root.removeFromParent();
  }
}
