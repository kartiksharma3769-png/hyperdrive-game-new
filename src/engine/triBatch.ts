import * as THREE from 'three';

// Shared model and halos. The gameplay entities keep their own position and pickup radius.
export class TriBatch {
  readonly root = new THREE.Group();
  private readonly transform = new THREE.Matrix4();
  // 35 existing pickups + a row of five + two bird drops, with room for tutorial pickups.
  private readonly capacity = 64;
  private readonly core = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.42, 2.48, 3),
    new THREE.MeshBasicMaterial({
      color: 0x22dcff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    this.capacity,
  );
  private readonly rim = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.47, 2.53, 3),
    new THREE.MeshBasicMaterial({ color: 0xb9ffff, wireframe: true }),
    this.capacity,
  );
  private readonly halo = new THREE.InstancedMesh(
    new THREE.RingGeometry(1.48, 2.14, 24),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 vLocal;
      void main(){
        vLocal=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 vLocal;
      void main(){
        float delta=abs(length(vLocal)-1.72);
        float rim=1.-smoothstep(.065,.15,delta);
        float halo=exp(-7.*delta);
        gl_FragColor=vec4(mix(vec3(0.,.81,1.),vec3(.74,1.,1.),rim),min(1.,rim+.82*halo));
      }`,
    }),
    this.capacity,
  );
  private readonly layers = [this.core, this.rim, this.halo];
  constructor() {
    for (const layer of this.layers) {
      layer.layers.enable(1);
      layer.frustumCulled = false;
      layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      layer.count = 0;
      this.root.add(layer);
    }
  }
  update(
    items: ReadonlyArray<{ group: THREE.Group; spinNode?: THREE.Object3D }>,
    range = Infinity,
  ) {
    let n = 0,
      near = 0;
    for (const { group, spinNode } of items) {
      if (!spinNode || !group.visible) continue;
      const { x, y, z } = group.position;
      this.transform.makeRotationY(spinNode.rotation.y).setPosition(x, y + spinNode.position.y, z);
      this.core.setMatrixAt(n, this.transform);
      if (z >= -range) this.rim.setMatrixAt(near++, this.transform);
      this.transform.makeTranslation(x, y + spinNode.position.y, z - 0.05);
      this.halo.setMatrixAt(n, this.transform);
      n++;
    }
    this.root.visible = n > 0;
    for (const layer of this.layers) {
      layer.count = layer === this.rim ? near : n;
      if (n) layer.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() {
    for (const layer of this.layers) {
      layer.dispose();
      layer.material.dispose();
      layer.geometry.dispose();
    }
    this.root.removeFromParent();
  }
}
