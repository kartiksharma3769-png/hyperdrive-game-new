import {panelMap} from './artDirection';
import * as THREE from 'three';
import { HOME_THEMES_CATALOG } from '../data/catalogs';
import type { HomeThemeId } from '../types/game';

interface TunnelSegment {
  group: THREE.Group;
  z: number;
}

export class HangarTunnelStage {
  public readonly tunnelGroup = new THREE.Group();
  public readonly splashGroup = new THREE.Group();

  private readonly wallMat: THREE.MeshStandardMaterial;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly rimMat: THREE.MeshBasicMaterial;
  private readonly portalMat: THREE.MeshBasicMaterial;
  private readonly portalHaloMat: THREE.MeshBasicMaterial;

  private readonly splashLight: THREE.PointLight;
  private readonly splashBlockMat: THREE.MeshStandardMaterial;
  private readonly splashSunMat: THREE.MeshBasicMaterial;

  private segments: TunnelSegment[] = [];
  private readonly segmentSpacing = 11;
  private readonly segmentCount = 16;

  constructor(scene: THREE.Scene, themeId: HomeThemeId) {
    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0x3b2d68,
      metalness: 0.25,
      roughness: 0.62,
      map: panelMap('tower'),
      flatShading: true,
    });
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0x2a1f4d,
      metalness: 0.45,
      roughness: 0.82,
      map: panelMap('runway'),
    });
    this.rimMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.85,
    });
    this.portalMat = new THREE.MeshBasicMaterial({
      color: 0xdcf7ff,
    });
    this.portalHaloMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });

    // Sleek mirrored corridor runway floor & angled lower walls
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 190), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.02, -80);
    this.tunnelGroup.add(floor);

    const centerStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 190), this.rimMat);
    centerStrip.rotation.x = -Math.PI / 2;
    centerStrip.position.set(0, 0.01, -80);
    centerStrip.position.x = 3.85;
    const otherStrip = centerStrip.clone();
    otherStrip.position.x = -3.85;
    this.tunnelGroup.add(centerStrip,otherStrip);
    const light = new THREE.PointLight(0x36dcff, 32, 10);
    light.position.set(-2, 2.2, -2.4);
    this.tunnelGroup.add(light);

    ([-1, 1] as const).forEach((side) => {
      const bevelWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 190), this.floorMat);
      bevelWall.position.set(side * 6.4, 1.3, -80);
      bevelWall.rotation.z = side * 0.24;
      this.tunnelGroup.add(bevelWall);

      const railStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 190), this.rimMat);
      railStrip.position.set(side * 5.7, 2.7, -80);
      this.tunnelGroup.add(railStrip);
    });

    // Stepped futuristic geometric monolith ribs scrolling along corridor walls & ceiling
    const colGeo = new THREE.BoxGeometry(2.6, 8.2, 3.6);
    const beamGeo = new THREE.BoxGeometry(15.2, 1.6, 2.8);
    const stepGeo = new THREE.BoxGeometry(1.6, 2.2, 2.6);

    for (let i = 0; i < this.segmentCount; i++) {
      const segGroup = new THREE.Group();
      const z = 12 - i * this.segmentSpacing;

      const leftPillar = new THREE.Mesh(colGeo, this.wallMat);
      leftPillar.position.set(-7.6, 4.1, 0);
      const rightPillar = new THREE.Mesh(colGeo, this.wallMat);
      rightPillar.position.set(7.6, 4.1, 0);

      const leftCluster = new THREE.Mesh(stepGeo, this.wallMat);
      leftCluster.position.set(-5.8, 3.1 + (i % 3) * 1.1, 0.5);
      const rightCluster = new THREE.Mesh(stepGeo, this.wallMat);
      rightCluster.position.set(5.8, 3.4 + ((i + 1) % 3) * 1.0, -0.4);

      const topBeam = new THREE.Mesh(beamGeo, this.wallMat);
      topBeam.position.set(0, 8.2 + (i % 2) * 0.45, 0);

      const lightSlit = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 0.35), this.rimMat);
      lightSlit.position.set(0, 7.35, 1.3);

      for (const side of [-1,1]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12,4.3,0.14),this.portalMat);
        lamp.position.set(side*6.2,5.25,1.84);
        lamp.rotation.z=side*0.32;
        segGroup.add(lamp);
      }
      segGroup.add(
        leftPillar,
        rightPillar,
        leftCluster,
        rightCluster,
        topBeam,
        lightSlit,
      );
      segGroup.position.z = z;
      this.tunnelGroup.add(segGroup);
      this.segments.push({ group: segGroup, z });
    }

    // Blazing Cyan Horizon Portal Arch at end of corridor
    const portalBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), this.portalHaloMat);
    portalBackdrop.position.set(0, 4.2, -162);
    const portalDoor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.2), this.portalMat);
    portalDoor.position.set(0, 3.8, -161);
    this.tunnelGroup.add(portalBackdrop, portalDoor);

    // ==================== ANIMATED SPLASH MONOLITH STAGE ====================
    this.splashBlockMat = new THREE.MeshStandardMaterial({
      color: 0x18102a,
      roughness: 0.72,
      metalness: 0.18,
      flatShading: true,
    });
    const splashBlocks: Array<[number, number, number, number, number, number]> = [
      [0, -1.6, -5.5, 9.5, 6.2, 5.2],
      [-5.6, -0.8, -4.8, 5.4, 7.8, 4.8],
      [5.8, -1.2, -5.2, 5.8, 6.8, 5.0],
      [-2.2, 3.8, -6.2, 7.8, 4.6, 5.2],
      [3.2, 4.4, -5.8, 6.2, 4.0, 4.8],
      [0, 6.8, -7.2, 11.4, 3.8, 4.2],
    ];
    splashBlocks.forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.splashBlockMat);
      m.position.set(x, y, z);
      this.splashGroup.add(m);
    });

    // Warm rising sun disc in upper-right cosmic splash sky
    this.splashSunMat = new THREE.MeshBasicMaterial({ color: 0xe6bfab });
    const splashSun = new THREE.Mesh(new THREE.CircleGeometry(3.4, 36), this.splashSunMat);
    splashSun.position.set(6.2, 6.2, -16);
    this.splashGroup.add(splashSun);

    // Bright cyan-violet thruster point light casting dramatic glow onto dark blocks
    this.splashLight = new THREE.PointLight(0x6d5dfc, 48, 22, 1.5);
    this.splashLight.position.set(0, 1.8, -2.2);
    this.splashGroup.add(this.splashLight);

    this.tunnelGroup.visible = false;
    this.splashGroup.visible = false;

    scene.add(this.tunnelGroup);
    scene.add(this.splashGroup);

    this.applyTheme(themeId);
  }

  applyTheme(themeId: HomeThemeId): void {
    const theme = HOME_THEMES_CATALOG.find((t) => t.id === themeId) || HOME_THEMES_CATALOG[0];
    this.wallMat.color.setHex(theme.wallHex).multiplyScalar(0.24);
    this.floorMat.color.setHex(theme.floorHex).multiplyScalar(0.52);
    this.portalMat.color.setHex(theme.portalHex);
    this.portalHaloMat.color.setHex(theme.portalHex);
    this.rimMat.color.setHex(theme.rimHex);
  }

  step(dt: number, elapsedSec: number, viewMode: 'SPLASH' | 'TUNNEL' | 'HIDDEN'): void {
    if (viewMode === 'SPLASH') {
      this.splashGroup.visible = true;
      this.tunnelGroup.visible = false;
      this.splashLight.intensity = 46 + Math.sin(elapsedSec * 6.5) * 10;
      this.splashLight.position.x = Math.sin(elapsedSec * 1.4) * 1.4;
      this.splashLight.position.y = 1.8 + Math.cos(elapsedSec * 2.1) * 0.4;
      this.splashGroup.position.z = Math.sin(elapsedSec * 0.9) * 0.35;
      return;
    }

    if (viewMode === 'TUNNEL') {
      this.splashGroup.visible = false;
      this.tunnelGroup.visible = true;
      const travel = dt * 9;
      this.floorMat.map!.offset.y = (this.floorMat.map!.offset.y + travel * 12 / 190) % 1;
      const totalSpan = this.segmentCount * this.segmentSpacing;
      for (let i = 0; i < this.segments.length; i++) {
        const seg = this.segments[i];
        seg.z += travel;
        if (seg.z > 16) {
          seg.z -= totalSpan;
        }
        seg.group.position.z = seg.z;
      }
      return;
    }

    this.splashGroup.visible = false;
    this.tunnelGroup.visible = false;
  }

  dispose(): void {
    const disposeGroup = (g: THREE.Group) => {
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).geometry?.dispose();
        }
      });
    };
    disposeGroup(this.tunnelGroup);
    disposeGroup(this.splashGroup);
    this.wallMat.map?.dispose();
    this.floorMat.map?.dispose();
    this.wallMat.dispose();
    this.floorMat.dispose();
    this.rimMat.dispose();
    this.portalMat.dispose();
    this.portalHaloMat.dispose();
    this.splashBlockMat.dispose();
    this.splashSunMat.dispose();
  }
}
