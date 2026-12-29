import { Cinematic } from './cinematic';
import { SunRig } from './lighting';
import { FrameBudget, graphicsBudget, type GraphicsBudget } from '../game/graphics';
import { TriBatch } from './triBatch';
import { FlightWorld, landscapes } from './flightWorld';
import { softDisc, panelMap, orbitalSky, lightFacades, lightSurface } from './artDirection';
import { intersectsTunnel, passBonus } from '../game/progression';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CyberSoundEngine } from '../audio/CyberSoundEngine';
import {
  ABILITIES_CATALOG,
  CAMERA_MODES,
  CONFIG,
  CRASH_FX_CATALOG,
  getActiveShipStats,
  getShipUpgradeRecord,
  HOME_THEMES_CATALOG,
  resolveActiveSector,
} from '../data/catalogs';
import {
  collectTri,
  computeCrashCameraPose,
  computeEffectiveSteer,
  computeFlightCameraRig,
  computeIntroCameraPose,
  computePilotLevel,
  computeRunIntroState,
  computeTargetFrameIntervalMs,
  createSeededRng,
  getDailySeedKey,
  isPointInShadowZone,
  resolveCrashProtection,
  resolveSweptBoxCollision,
  resolveTunnelCollision,
  shouldOfferRevive,
  stepSunAndSolar,
  type ObstacleCollider,
} from '../game/rules';
import type {
  CameraMode,
  ContractType,
  CrashFxId,
  GameMode,
  HangarCameraPreset,
  HomeThemeId,
  HudTelemetry,
  LiveryId,
  MenuView,
  PlayerProfile,
  PlayMode,
  QualityPreset,
  RunIntroPhase,
  ShipId,
  TrailId,
  TutorialPhase,
} from '../types/game';
import { triggerHaptic } from '../utils/storage';
import { HangarTunnelStage } from './hangarTunnel';
import {
  applyLiveryColors,
  applyTrailColors,
  buildPlayerHoverJet,
  createShipMaterialSet,
  disposeShipGeometries,
  type ShipMaterialSet,
  type ShipParts,
} from './shipBuilder';

interface ObstacleEntity {
  group: THREE.Group;
  shadowMesh: THREE.Mesh;
  type:
    | 'MONOLITH'
    | 'SKYLINE_CLUSTER'
    | 'SOLID_BLOCK'
    | 'LOW_BARRIER'
    | 'MOVING_PILLAR'
    | 'TILTING_TOWER'
    | 'ARCH'
    | 'LASER'
    | 'ROLLING_SPHERE'
    | 'TUNNEL_ROOF'
    | 'ROGUE_DRONE';
  baseX: number;
  width: number;
  height: number;
  depth: number;
  colliders: ObstacleCollider[];
  phase: number;
  rollSpeed: number;
  tilted: boolean;
  glanced: boolean;
}

interface CloudClusterEntity {
  group: THREE.Group;
  shadowMesh: THREE.Mesh;
  driftX: number;
  shadowHalfW: number;
  shadowHalfD: number;
}

interface CollectibleEntity {
  group: THREE.Group;
  type: 'TRI' | 'BOOST' | 'JUMP' | 'SHIELD' | 'PORTAL';
  spinNode?: THREE.Object3D;
}

interface ParticleEntity {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  expandRate?: number;
  fadeMat?: THREE.MeshBasicMaterial;
  rotVel?: THREE.Vector3;
  baseOpacity?: number;
  extraMats?: THREE.Material[];
  gravity?: number;
}

export interface EngineCallbacks {
  onTelemetry: (telemetry: HudTelemetry) => void;
  onCallout: (text: string, colorClass: string) => void;
  onContractAdvance: (type: ContractType, amount: number) => void;
  onRunComplete: (result: {
    gameMode: GameMode;
    seed: string;
    score: number;
    distance: number;
    runCredits: number;
    runTris: number;
    xpEarned: number;
    reason: string;
    isNewRecord: boolean;
  }) => void;
  onTutorialComplete?: () => void;
  onContextLostChange?: (lost: boolean) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class HyperdriveEngine {
  private container: HTMLElement;
  private sound: CyberSoundEngine;
  private callbacks: EngineCallbacks;
  private profile: PlayerProfile;

  private readonly isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  // Pre-allocated math helpers for zero GC in loop
  private readonly tmpSky = new THREE.Color();
  private readonly tmpFog = new THREE.Color();
  private readonly tmpGround = new THREE.Color();
  private readonly tmpSun = new THREE.Color();
  private readonly tmpObs = new THREE.Color();
  private readonly tmpZenith = new THREE.Color();
  private readonly tmpSunsetTint = new THREE.Color(0xf97316);
  private readonly tmpTwilightTint = new THREE.Color(0x1e1b4b);
  private readonly tmpVoidSky = new THREE.Color(0x09051a);
  private readonly tmpVoidGround = new THREE.Color(0x120a2e);
  private readonly tmpApocalypseSky = new THREE.Color(0x3b0a14);
  private readonly tmpMonoZenith = new THREE.Color(0x06143b);
  private readonly tmpMonoHorizon = new THREE.Color(0x78c2ec);
  private readonly tmpMonoGround = new THREE.Color(0x304668);
  private readonly tmpMonoObs = new THREE.Color(0x334b72);
  private readonly tmpVec = new THREE.Vector3();

  // Realistic Environment & Atmosphere references
  private skyDome: THREE.Mesh;
  private skyDomeMat: THREE.ShaderMaterial;
  private terrainTex: THREE.CanvasTexture;
  private monoTerrainTex: THREE.CanvasTexture;
  private sunCoronaTex: THREE.CanvasTexture;
  private groundMesh: THREE.Mesh;
  private groundMat: THREE.MeshStandardMaterial;
  private roadGridHelper: THREE.GridHelper;
  private sunGroup: THREE.Group;
  private sunDisc: THREE.Mesh;
  private sunDiscMat: THREE.MeshBasicMaterial;
  private sunHalo: THREE.Mesh;
  private sunHaloMat: THREE.MeshBasicMaterial;
  private sunCoronaMat: THREE.SpriteMaterial;
  private sunCoronaSprite: THREE.Sprite;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private contactShadow: THREE.Mesh;
  private hangarPlatformGroup: THREE.Group;
  private hangarTunnel!: HangarTunnelStage;
  private mountainMat: THREE.MeshStandardMaterial;
  private mountainRidges: THREE.Mesh[] = [];
  private cloudMat: THREE.MeshStandardMaterial;
  private cloudClusters: CloudClusterEntity[] = [];
  private birdFlockGroup: THREE.Group;
  private birdWings: THREE.Mesh[] = [];
  private birdTimer = 14;
  private birdDropCount = 0;
  private dustGeo: THREE.BufferGeometry;
  private dustField: THREE.Points;
  private introHouseGroup!: THREE.Group;
  private readonly world = new FlightWorld();
  private readonly accent = new THREE.Color(0x60efff);
  private readonly accentTarget = new THREE.Color();
  private readonly sunTint = new THREE.Color();
  private sceneryRandom = createSeededRng('flight');
  private readonly blockTransforms = new WeakMap<THREE.Group, THREE.Matrix4[]>();
  private readonly instanceTransform = new THREE.Matrix4();
  private readonly cinematic = new Cinematic();
  private readonly sunRig: SunRig;
  private budget!: GraphicsBudget;
  private pacing = new FrameBudget();
  private baseRatio = 1;
  private lastModel?: ShipParts;
  private distant!: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
  private blocks!: THREE.InstancedMesh;
  private introContrails: THREE.Mesh[] = [];
  private contrailTex: THREE.CanvasTexture | null = null;

  // Player ship references
  private playerGroup = new THREE.Group();
  private shipMeshGroup = new THREE.Group();
  private shieldBubble: THREE.Mesh;
  private shipMaterials: ShipMaterialSet;
  private shipParts: ShipParts;

  // Shared obstacle / collectible / shadow geometries & materials
  private readonly obstacleMat = new THREE.MeshStandardMaterial({
    color: 0x2c3444,
    map: panelMap('tower'),
    metalness: 0.04,
    roughness: 0.9,
    flatShading: true,
  });
  private readonly obstacleAccentMat = new THREE.MeshBasicMaterial({ color: 0xff9e00 });
  private readonly laserBeamMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
  private readonly boulderMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    metalness: 0.08,
    roughness: 0.92,
    flatShading: true,
  });
  private readonly shadowMat = new THREE.MeshBasicMaterial({
    color: 0x11151b,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  private readonly cloudShadowMat = new THREE.MeshBasicMaterial({
    color: 0x090d16,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  private readonly triBatch = new TriBatch();
  private readonly glowMap = softDisc();
  private readonly nozzleMaterial = new THREE.SpriteMaterial({
    map: this.glowMap,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  private readonly nozzleGlows: THREE.Sprite[] = [];
  private readonly boostMat = new THREE.MeshBasicMaterial({ color: 0xffd000 });
  private readonly jumpItemMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  private readonly shieldItemMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
  });
  private readonly portalItemMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
  private readonly particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  private readonly shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);

  // Shared immutable geometries (ZERO runtime CPU allocation, EdgesGeometry, or GPU buffer churn)
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly boostRingGeo = new THREE.TorusGeometry(1.55, 0.16, 6, 14);
  private readonly boostCoreGeo = new THREE.OctahedronGeometry(0.65, 0);
  private readonly jumpArrowGeo = new THREE.ConeGeometry(0.72, 1.45, 4);
  private readonly shieldOrbGeo = new THREE.IcosahedronGeometry(0.88, 1);
  private readonly portalRingGeo = new THREE.TorusGeometry(2.6, 0.22, 6, 20);
  private readonly sphereBoulderGeo = new THREE.IcosahedronGeometry(2.3, 1);
  private readonly droneHullGeo = new THREE.ConeGeometry(1.4, 3.2, 4);
  private readonly laserBeamGeo = new THREE.CylinderGeometry(0.18, 0.18, 8.6, 6);
  private readonly tiltingConeGeo = new THREE.ConeGeometry(2.21, 18, 4);
  private readonly flashSphereGeo = new THREE.SphereGeometry(1.25, 10, 8);
  private readonly burstRingGeo = new THREE.RingGeometry(1.35, 1.82, 24);
  private readonly shockRingGeo = new THREE.RingGeometry(0.45, 0.92, 20);
  private readonly shockCoreGeo = new THREE.SphereGeometry(0.75, 10, 8);
  private readonly triShardGeo = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([-0.55, -0.38, 0, 0.55, -0.38, 0, 0.06, 0.72, 0]),
        3,
      ),
    );
    g.computeVertexNormals();
    return g;
  })();
  private readonly triShardEdgeGeo = new THREE.EdgesGeometry(this.triShardGeo);
  private readonly explosionMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private readonly maxActiveObstacles = 44;
  private readonly maxActiveParticles = 96;

  // Active entity pools
  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private particles: ParticleEntity[] = [];

  // Runtime state
  private mode: PlayMode = 'MENU';
  private menuView: MenuView = 'SPLASH';
  private lobbyEntryTimer = 0;
  private hangarCameraPreset: HangarCameraPreset = 'CHASE';
  private gameMode: GameMode = 'ENDLESS';
  private previewShipId: ShipId;
  private quality: QualityPreset = 'ULTRA';
  private cameraModeIdx = 0;

  private rng: () => number = Math.random;
  private flightTime = 0;
  private passChain = 0;
  private lastPass = -Infinity;
  private dailySeedKey = getDailySeedKey();

  private score = 0;
  private distance = 0;
  private runCredits = 0;
  private speed = 64;
  private multiplier = 1;
  private trisInSet = 0;
  private runTris = 0;
  private sunElevation = 0.88;
  private solarBattery = 100;
  private inShadow = false;
  private inVoid = false;
  private voidTimer = 0;
  private boostTimer = 0;
  private jumpCharges = 1;
  private maxJumpCharges = 2;
  private portalCharges = 0;
  private shieldCharges = 1;
  private maxShieldCharges = 1;
  private invulnerableTimer = 0;
  private abilityCooldown = 0;
  private abilityMaxCooldown = 14;
  private abilityActiveTimer = 0;
  private lastRegionIndex = 1;
  private regionClean = true;
  private shakeIntensity = 0;
  private crashElapsed = 0;
  private pendingEndMode: 'NONE' | 'REVIVE_PROMPT' | 'GAMEOVER' = 'NONE';
  private pendingEndTimer = 0;
  private camRollCurrent = 0;
  private camLookX = 0;
  private camLookY = 1.62;
  private camLookZ = -48;
  private apocalypseFlashTimer = 0;
  private spawnAccum = 0;
  private endReason = 'COLLISION DETECTED';
  private isNewRecord = false;
  private hasRevivedThisRun = false;

  // Run intro & first-run interactive tutorial state
  private runIntroPhase: RunIntroPhase = 'NONE';
  private runIntroTimer = 0;
  private introFlashOpacity = 0;
  private introPinned = false;
  private tutorialPhase: TutorialPhase = 'NONE';
  private tutorialTimer = 0;
  private tutorialTrisLeft = 5;
  private tutorialTriSpawnAccum = 0;
  private tutorialSteeredLeft = false;
  private tutorialSteeredRight = false;
  private tutorialSteerHoldAccum = 0;
  private tutorialSteerActive: 'NONE' | 'LEFT' | 'RIGHT' = 'NONE';
  private worldRevealProgress = 1;
  private monochromeModeActive = false;

  // Ship physics
  private shipX = 0;
  private shipY: number = CONFIG.hoverHeight;
  private shipVelX = 0;
  private shipVelY = 0;
  private shipRoll = 0;
  private shipPitch = 0;
  private wingSweep = 0;
  private isJumping = false;

  // Inputs
  private keys = { left: false, right: false, nitro: false };
  private nitroLatched = false;
  private analogSteer = 0;
  private gyroBaselineGamma: number | null = null;
  private gyroCurrentAngle = 0;
  private turntableUserYaw = 0;

  // Loop & context handling
  private frameId = 0;
  private lastTime = performance.now();
  private lastTelemetryEmit = 0;
  private fpsSmoothed = 60;
  private lastPacedRenderTime = 0;
  private portalAheadActive = false;
  private portalAheadNormX = 0.5;
  private disposed = false;
  private contextLost = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialProfile: PlayerProfile,
    sound: CyberSoundEngine,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.profile = initialProfile;
    this.previewShipId = initialProfile.selectedShip;
    this.sound = sound;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87b8d8);
    this.scene.fog = new THREE.FogExp2(0xe5d3b3, 0.0044);

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    const aspect = width / height;

    this.camera = new THREE.PerspectiveCamera(aspect < 1 ? 70 : 62, aspect, 0.1, 600);
    this.camera.position.set(0, 4.2, 11);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );
    // SunRig owns depth targets and schedules cascade updates separately.
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Studio Environment Map (RoomEnvironment + PMREMGenerator)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.56;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Fallback gracefully if PMREM fails
    }

    // Sunlight & Sky Hemisphere Rig
    this.hemiLight = new THREE.HemisphereLight(0x9bd3f5, 0xcab99b, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 1.85);
    this.sunLight.position.set(16, 48, -180);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Atmospheric Scattering Sky Dome (Zenith -> Horizon Haze -> Solar Scattering Halo)
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x4b8ec4) },
        uHorizonColor: { value: new THREE.Color(0xe8d5b8) },
        uSunGlowColor: { value: new THREE.Color(0xffe082) },
        uSunGlowStrength: { value: 1.0 },
        uFlightTime: { value: 0 },
        uMist: { value: 0 },
        uEclipse: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0.14, -1).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunGlowColor;
        uniform float uSunGlowStrength;
        uniform vec3 uSunDir;
        uniform float uFlightTime;
        uniform float uMist;
        uniform float uEclipse;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          float skyCurve = 1.-exp(-max(0.,h)*5.6);
          vec3 col = mix(uHorizonColor, uZenithColor, skyCurve);
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunHaze = pow(sunDot, 5.0) * 0.42 + pow(sunDot, 36.0) * 0.65;
          col += uSunGlowColor * sunHaze * uSunGlowStrength * (1.0 - smoothstep(0.45, 0.95, h));
          ${orbitalSky}
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(540, 28, 18), this.skyDomeMat);
    this.scene.add(this.skyDome);

    // Sunlit Windswept Sandstone Terrain + High-Speed Monochrome Asphalt Streaks
    this.terrainTex = this.createTerrainTexture();
    this.terrainTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.monoTerrainTex = this.createMonoTerrainTexture();
    this.monoTerrainTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0xefe3ce,
      map: this.terrainTex,
      metalness: 0.04,
      roughness: 0.92,
    });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1200), this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.set(0, 0, -340);
    this.groundMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(this.groundMesh);

    this.roadGridHelper = new THREE.GridHelper(640, 24, 0xffffff, 0xcbbba0);
    this.roadGridHelper.position.set(0, 0.02, -200);
    this.roadGridHelper.visible = false;
    this.scene.add(this.roadGridHelper);

    // Giant Radiant Setting Sun + Atmospheric Corona Glow on the Distant Horizon
    this.sunGroup = new THREE.Group();
    this.sunGroup.position.set(0, 52, -455);
    this.sunDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.sunDisc = new THREE.Mesh(new THREE.CircleGeometry(36, 40), this.sunDiscMat);
    this.sunHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffe082,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.sunHalo = new THREE.Mesh(new THREE.RingGeometry(36, 62, 40), this.sunHaloMat);
    this.sunHalo.position.z = -1;
    this.sunCoronaTex = this.createSunCoronaTexture();
    this.sunCoronaMat = new THREE.SpriteMaterial({
      map: this.sunCoronaTex,
      color: 0xffcf66,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.sunCoronaSprite = new THREE.Sprite(this.sunCoronaMat);
    this.sunCoronaSprite.scale.set(220, 220, 1);
    this.sunCoronaSprite.position.z = -2;
    this.sunGroup.add(this.sunCoronaSprite, this.sunHalo, this.sunDisc);
    this.scene.add(this.sunGroup);

    // Layered Jagged Low-Poly Mountain Chains flanking Left & Right Horizons
    this.mountainMat = new THREE.MeshStandardMaterial({
      color: 0x8ea2b8,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    });
    const ridgeGeo = this.createMountainRidgeGeometry(110, 44, 6);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = i % 3;
      const ridge = new THREE.Mesh(ridgeGeo, this.mountainMat);
      ridge.scale.set(1 + tier * 0.45, 0.85 + tier * 0.65, 1 + (i % 2) * 0.3);
      ridge.rotation.y = side * (Math.PI * 0.5 + (tier - 1) * 0.14);
      ridge.position.set(side * (105 + tier * 52), -0.5, -40 - Math.floor(i / 2) * 78);
      this.scene.add(ridge);
      this.mountainRidges.push(ridge);
    }

    // High-Altitude Low-Poly Volumetric Clouds & Dynamic Ground Cloud Shadows
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff8ee,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0.92,
    });
    const cloudCount = this.isSoftwareGl ? 6 : 9;
    for (let i = 0; i < cloudCount; i++) {
      const cGroup = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const puffW = 14 + ((i + p) % 3) * 6;
        const puffH = 4.2 + (p % 2) * 2.2;
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), this.cloudMat);
        puff.scale.set(puffW, puffH, 9 + (p % 2) * 4);
        puff.position.set((p - puffs * 0.5) * 11, (p % 2) * 2.1, ((p % 3) - 1) * 4);
        cGroup.add(puff);
      }
      const cX = (i - cloudCount * 0.5) * 26 + ((i % 2) * 9 - 4);
      const cY = 46 + (i % 3) * 8;
      const cZ = -70 - i * 48;
      cGroup.position.set(cX, cY, cZ);
      this.scene.add(cGroup);

      const shadowMesh = new THREE.Mesh(this.shadowPlaneGeo, this.cloudShadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      const shW = 36 + (i % 3) * 10;
      const shD = 26 + (i % 2) * 8;
      shadowMesh.scale.set(shW, shD, 1);
      shadowMesh.position.set(cX, 0.028, cZ + 18);
      this.scene.add(shadowMesh);

      this.cloudClusters.push({
        group: cGroup,
        shadowMesh,
        driftX: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.6),
        shadowHalfW: shW * 0.44,
        shadowHalfD: shD * 0.44,
      });
    }

    // V-Formation Flocking Geometric Sky Birds (Race The Sun classic detail)
    this.birdFlockGroup = new THREE.Group();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, side: THREE.DoubleSide });
    for (let b = 0; b < 5; b++) {
      const birdHolder = new THREE.Group();
      const wingGeo = new THREE.BufferGeometry();
      const verts = new Float32Array([
        0, 0, -0.7, -1.1, 0.15, 0.5, 0, 0.08, 0.1, 0, 0, -0.7, 0, 0.08, 0.1, 1.1, 0.15, 0.5,
      ]);
      wingGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      wingGeo.computeVertexNormals();
      const birdMesh = new THREE.Mesh(wingGeo, birdMat);
      birdHolder.add(birdMesh);
      const offsetIdx = b - 2;
      birdHolder.position.set(
        offsetIdx * 3.4,
        Math.abs(offsetIdx) * 0.65,
        Math.abs(offsetIdx) * 2.2,
      );
      this.birdFlockGroup.add(birdHolder);
      this.birdWings.push(birdMesh);
    }
    this.birdFlockGroup.position.set(-28, 12, -190);
    this.scene.add(this.birdFlockGroup);

    // Drifting Sunlight Dust Motes (Speed Reference — always kept ahead of camera)
    const dustCount = 340;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 160;
      dustPositions[i * 3 + 1] = Math.random() * 22 + 0.5;
      dustPositions[i * 3 + 2] = -12 - Math.random() * 320;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dustField = new THREE.Points(
      this.dustGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.36 }),
    );
    this.scene.add(this.dustField);

    // Hangar / Launch Pedestal (subtle solar compass disc in menu)
    this.hangarPlatformGroup = new THREE.Group();
    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.7, 0.18, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.6 }),
    );
    padDisc.position.y = -0.09;
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(3.85, 4.08, 36),
      new THREE.MeshBasicMaterial({ color: 0x00d4ff, side: THREE.DoubleSide }),
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.02;
    this.hangarPlatformGroup.add(padDisc, padRing);
    this.scene.add(this.hangarPlatformGroup);

    // Soft Ground Contact Shadow beneath Player Solar Craft
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 5.1),
      new THREE.MeshBasicMaterial({
        color: 0x030714,
        map: this.glowMap,
        transparent: true,
        opacity: 0.77,
        depthWrite: false,
      }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.025;
    this.scene.add(this.contactShadow);

    // Player Solar Craft Assembly
    this.playerGroup.add(this.shipMeshGroup);
    this.shieldBubble = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.4, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.24,
      }),
    );
    this.playerGroup.add(this.shieldBubble);
    this.scene.add(this.playerGroup);

    this.hangarTunnel = new HangarTunnelStage(this.scene, initialProfile.selectedHomeTheme);

    // Low-poly pitched-roof house landmark for the cinematic title intro (Race The Sun opening shot)
    this.introHouseGroup = this.buildIntroHouseLandmark();
    this.introHouseGroup.visible = false;
    this.scene.add(this.introHouseGroup);

    // One GPU draw per architectural LOD. Moving props retain local colliders.
    this.blocks = new THREE.InstancedMesh(this.unitBoxGeo, this.obstacleMat, 256);
    this.blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.blocks.frustumCulled = false;
    this.blocks.count = 0;
    lightFacades(this.obstacleMat, this.accent);
    lightSurface(this.groundMat, this.accent, this.sunTint);
    this.scene.add(this.world.root, this.blocks, this.triBatch.root);

    // Soft feathered white atmospheric vapor contrails behind the wingtips
    const contrailCanvas = document.createElement('canvas');
    contrailCanvas.width = 64;
    contrailCanvas.height = 128;
    const cctx = contrailCanvas.getContext('2d');
    if (cctx) {
      const gradX = cctx.createLinearGradient(0, 0, 64, 0);
      gradX.addColorStop(0, 'rgba(255,255,255,0)');
      gradX.addColorStop(0.5, 'rgba(255,255,255,1)');
      gradX.addColorStop(1, 'rgba(255,255,255,0)');
      cctx.fillStyle = gradX;
      cctx.fillRect(0, 0, 64, 128);
      cctx.globalCompositeOperation = 'destination-in';
      const gradY = cctx.createLinearGradient(0, 0, 0, 128);
      gradY.addColorStop(0, 'rgba(255,255,255,0.68)');
      gradY.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      gradY.addColorStop(1, 'rgba(255,255,255,0)');
      cctx.fillStyle = gradY;
      cctx.fillRect(0, 0, 64, 128);
    }
    this.contrailTex = new THREE.CanvasTexture(contrailCanvas);
    const contrailGeo = new THREE.PlaneGeometry(0.95, 16.5);
    contrailGeo.rotateX(-Math.PI / 2);
    contrailGeo.translate(0, 0, 8.6);
    const contrailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.contrailTex,
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let t = 0; t < 2; t++) {
      const side = t === 0 ? -1 : 1;
      const ribbon = new THREE.Mesh(contrailGeo, contrailMat);
      ribbon.position.set(side * 1.62, -0.32, 0.65);
      // Fan gently outward behind the wingtips like the sweeping contrails in Race The Sun
      ribbon.rotation.y = side * 0.22;
      this.shipMeshGroup.add(ribbon);
      this.introContrails.push(ribbon);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shipMaterials = createShipMaterialSet(
      initialProfile.selectedLivery,
      initialProfile.selectedTrail,
      this.isSoftwareGl,
      maxAniso,
    );
    this.shipParts = buildPlayerHoverJet(
      this.shipMeshGroup,
      this.shipMaterials,
      initialProfile.selectedShip,
      {
        trailId: initialProfile.selectedTrail,
        decalOne: initialProfile.selectedDecalOne,
        decalTwo: initialProfile.selectedDecalTwo,
      },
    );

    this.sunRig = new SunRig(this.groundMat, this.obstacleMat, this.shipMaterials);
    this.world.relief.mesaMap.value = this.sunRig.stone.packed;
    this.distant = new THREE.InstancedMesh(this.unitBoxGeo, new THREE.MeshLambertMaterial(), 256);
    this.distant.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.distant.frustumCulled = false;
    this.distant.count = 0;
    this.scene.add(this.distant);
    this.mountainRidges.forEach((mesh) => mesh.layers.enable(3));
    this.cloudClusters.forEach((cluster) =>
      cluster.group.traverse((node) => node.layers.enable(3)),
    );
    // 1 = bloom emitters, 2 = sun occluders, 3 = reflection scenery.
    this.shieldBubble.layers.enable(1);
    for (const mesh of [this.blocks, this.distant]) mesh.layers.enable(2);
    for (const object of [
      this.world.root,
      this.blocks,
      this.distant,
      this.skyDome,
      this.sunGroup,
      this.hemiLight,
      this.sunLight,
    ]) {
      object.traverse((node) => node.layers.enable(3));
    }
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    const initCamIdx = CAMERA_MODES.indexOf(initialProfile.cameraMode || 'CHASE');
    this.cameraModeIdx = initCamIdx >= 0 ? initCamIdx : 0;
    this.applyQuality(initialProfile.qualityPreset || 'ULTRA');

    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.emitTelemetry(true);
    this.syncMenuViewScene();
    this.renderFrame();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  syncViewport(): void {
    this.handleResize();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.fov = aspect < 1 ? 70 : h <= 500 ? 58 : 62;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderFrame();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLostChange?.(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextLostChange?.(false);
    this.handleResize();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateNozzles(): void {
    const plumes = this.shipParts.plumes;
    const enabled = this.profile.bloomEnabled && this.quality !== 'LOW' && this.playerGroup.visible;
    if (enabled) {
      this.nozzleMaterial.color.copy(this.shipMaterials.burnerGlowMat.color);
      this.nozzleMaterial.opacity = this.mode === 'MENU' ? 0.54 : 0.82;
    }
    while (this.nozzleGlows.length < plumes.length) {
      const flare = new THREE.Sprite(this.nozzleMaterial);
      flare.layers.enable(1);
      this.nozzleGlows.push(flare);
    }
    for (let i = 0; i < this.nozzleGlows.length; i++) {
      const glow = this.nozzleGlows[i];
      const plume = plumes[i];
      glow.visible = enabled && !!plume;
      if (!glow.visible) continue;
      if (glow.parent !== plume.parent) plume.parent?.add(glow);
      glow.position.copy(plume.position);
      glow.position.z += 0.24;
      glow.scale.setScalar(0.88 + 0.46 * plume.scale.y);
    }
  }

  private renderFrame(): void {
    if (this.contextLost || this.disposed) return;
    const lod = this.budget.ultra
      ? 300
      : this.budget.rich
        ? 210
        : this.quality === 'LOW'
          ? 85
          : 130;
    this.triBatch.update(this.collectibles, lod * 0.72);
    if (this.lastModel !== this.shipParts) {
      this.lastModel = this.shipParts;
      this.shipMeshGroup.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material.isMeshStandardMaterial)
          node.layers.enable(2);
      });
    }
    let far = 0;
    this.updateNozzles();
    let count = 0;
    for (const obstacle of this.obstacles) {
      if (!obstacle.group.visible) continue;
      const blocks = this.blockTransforms.get(obstacle.group);
      if (!blocks) continue;
      obstacle.group.updateMatrix();
      for (const local of blocks) {
        this.instanceTransform.multiplyMatrices(obstacle.group.matrix, local);
        if (obstacle.group.position.z < -lod)
          this.distant.setMatrixAt(far++, this.instanceTransform);
        else this.blocks.setMatrixAt(count++, this.instanceTransform);
      }
    }
    this.blocks.count = count;
    this.blocks.visible = count > 0;
    if (count) this.blocks.instanceMatrix.needsUpdate = true;
    this.distant.count = far;
    this.distant.visible = far > 0;
    this.distant.material.color.copy(this.obstacleMat.color);
    if (far) this.distant.instanceMatrix.needsUpdate = true;
    const flight = this.mode !== 'MENU' && this.runIntroPhase === 'DONE' && !this.inVoid;
    const ice =
      flight &&
      this.gameMode !== 'APOCALYPSE' &&
      resolveActiveSector(this.profile.selectedMap, this.distance).map.id === 'CRYO_HORIZON';
    this.world.relief.mesaSteps.value = this.budget.relief;
    this.world.leafSun.value.subVectors(this.sunLight.position, this.sunLight.target.position);
    this.sunRig.render(
      this.renderer,
      this.scene,
      this.camera,
      this.sunLight,
      this.playerGroup,
      this.budget,
      this.flightTime,
      ice,
      flight,
      this.mode === 'PAUSED',
    );
    this.cinematic.render(
      this.renderer,
      this.scene,
      this.camera,
      this.budget,
      flight,
      this.sunGroup,
      this.sunElevation,
      this.sunLight.color,
      this.playerGroup,
      this.shipParts.plumes,
      this.flightTime,
      this.speed,
      this.boostTimer > 0 || this.keys.nitro || this.nitroLatched,
      this.crashElapsed,
    );
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      const minFrameMs = computeTargetFrameIntervalMs(this.profile.fpsLimit);
      if (minFrameMs > 0 && now - this.lastPacedRenderTime < minFrameMs - 1.5) {
        this.scheduleNextFrame();
        return;
      }
      // Keep fractional frame credit on 90/144 Hz displays, but discard long stalls.
      const late = now - this.lastPacedRenderTime - minFrameMs;
      this.lastPacedRenderTime = minFrameMs > 0 && Math.abs(late) < minFrameMs ? now - late : now;
    }
    const previousTime = this.lastTime;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (
      !this.isSoftwareGl &&
      this.mode === 'PLAYING' &&
      this.pacing.step(now - previousTime, Number(this.profile.fpsLimit))
    ) {
      this.renderer.setPixelRatio(this.baseRatio * this.pacing.scale);
    }
    const instantFps = 1000 / Math.max(1, now - previousTime);
    this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, instantFps) * 0.1;

    if (this.mode !== 'MENU' && this.mode !== 'PAUSED') this.updateAtmosphereAndSun(dt);

    if (this.mode === 'MENU') {
      this.updateParticles(dt);
      const isPortrait = this.camera.aspect < 1;
      const isCompactLandscape =
        !isPortrait && (this.container.clientHeight || window.innerHeight) <= 520;
      const elapsedSec = now * 0.001;

      if (this.menuView === 'SPLASH') {
        this.hangarTunnel.step(dt, elapsedSec, 'SPLASH');
        this.skyDome.visible = false;
        this.groundMesh.visible = false;
        this.sunGroup.visible = false;
        this.birdFlockGroup.visible = false;
        this.dustField.visible = false;
        this.hangarPlatformGroup.visible = false;
        this.contactShadow.visible = false;
        this.cloudClusters.forEach((c) => {
          c.group.visible = false;
          c.shadowMesh.visible = false;
        });
        this.mountainRidges.forEach((m) => (m.visible = false));
        this.scene.background = new THREE.Color(0x030208);

        this.playerGroup.position.set(0, 0.25 + Math.sin(elapsedSec * 2.4) * 0.14, 0.4);
        this.playerGroup.rotation.set(0.72, 0.18, -0.14);
        this.shipMeshGroup.rotation.set(0, 0, Math.sin(elapsedSec * 1.8) * 0.08);
        this.shipParts.plumes.forEach((p) => {
          p.scale.set(1.25, 2.1 + Math.sin(now * 0.04) * 0.28, 1.25);
        });
        this.camera.position.set(0, -1.6, 8.2);
        this.camera.lookAt(0, 1.8, -4.5);
        this.renderFrame();
        this.scheduleNextFrame();
        return;
      }

      // 3D Moving Hangar Corridor (MAIN Lobby, SHIPS Marketplace, CUSTOMIZE)
      const theme =
        HOME_THEMES_CATALOG.find((t) => t.id === this.profile.selectedHomeTheme) ||
        HOME_THEMES_CATALOG[0];
      this.hangarTunnel.step(dt, elapsedSec, 'TUNNEL');
      this.skyDome.visible = false;
      this.groundMesh.visible = false;
      this.sunGroup.visible = false;
      this.birdFlockGroup.visible = false;
      this.dustField.visible = false;
      this.hangarPlatformGroup.visible = false;
      this.cloudClusters.forEach((c) => {
        c.group.visible = false;
        c.shadowMesh.visible = false;
      });
      this.mountainRidges.forEach((m) => (m.visible = false));
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(theme.floorHex);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(theme.portalHex);
      }

      this.playerGroup.position.set(
        Math.sin(elapsedSec * 1.3) * 0.35,
        (isPortrait ? 1.55 : isCompactLandscape ? 1.25 : 1.45) + Math.sin(now * 0.003) * 0.09,
        0,
      );
      this.playerGroup.rotation.set(0, 0, 0);
      if (this.menuView === 'MAIN') {
        this.shipMeshGroup.rotation.set(
          Math.sin(elapsedSec * 1.6) * 0.04,
          this.turntableUserYaw,
          Math.cos(elapsedSec * 1.3) * 0.14,
        );
      } else {
        this.shipMeshGroup.rotation.set(0, this.turntableUserYaw + dt * 0.35, 0);
        this.turntableUserYaw += dt * 0.35;
      }
      this.shieldBubble.visible = false;
      this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
      this.contactShadow.position.set(this.playerGroup.position.x, 0.03, 0);
      this.contactShadow.scale.set(0.95, 0.95, 1);

      this.shipParts.plumes.forEach((p) => {
        p.scale.set(1, 1.35 + Math.sin(now * 0.035) * 0.14, 1);
      });

      let camTargetX = 0;
      let camTargetY = isPortrait ? 3.2 : isCompactLandscape ? 2.25 : 2.55;
      let camTargetZ = isPortrait ? 10.6 : isCompactLandscape ? 7.6 : 8.2;
      let lookAtY = isPortrait ? 0.65 : 1.1;
      let lookAtZ = -22;

      if (this.menuView === 'MAIN') {
        camTargetY = 3.15;
        camTargetZ = Math.max(4.0, 5.2 / this.camera.aspect);
        lookAtZ = 0;
        lookAtY = 1.52;
        this.shipMeshGroup.rotation.y += 0.48 + 0.22 * Math.sin(elapsedSec * 0.52);
      }
      if (this.lobbyEntryTimer > 0) {
        this.lobbyEntryTimer = Math.max(0, this.lobbyEntryTimer - dt);
        const entryEase = this.lobbyEntryTimer;
        camTargetY += entryEase * 1.8;
        camTargetZ += entryEase * 3.2;
        this.playerGroup.position.z = -entryEase * 1.2;
      }

      if (this.menuView === 'MARKETPLACE' || this.menuView === 'CUSTOMIZE') {
        if (this.hangarCameraPreset === 'TOP') {
          camTargetX = 0;
          camTargetY = 8.4;
          camTargetZ = 1.8;
          lookAtY = 0.6;
          lookAtZ = 0;
        } else if (this.hangarCameraPreset === 'ORBIT') {
          camTargetX = -4.2;
          camTargetY = 2.6;
          camTargetZ = 5.4;
          lookAtY = 1.1;
          lookAtZ = 0;
        } else {
          camTargetX = 0;
          camTargetY = isPortrait ? 2.75 : 2.45;
          camTargetZ = isPortrait ? 8.8 : 7.0;
          lookAtY = 1.15;
          lookAtZ = -10;
        }
      }

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camTargetX, 10, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camTargetY, 10, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camTargetZ, 10, dt);
      this.camera.lookAt(0, lookAtY, lookAtZ);

      this.renderFrame();
      this.scheduleNextFrame();
      return;
    }

    // Active gameplay restores outdoor solar plateau & hides tunnel
    this.hangarTunnel.step(dt, now * 0.001, 'HIDDEN');
    this.skyDome.visible = true;
    this.groundMesh.visible = true;
    this.sunGroup.visible = true;
    this.birdFlockGroup.visible = true;
    this.dustField.visible = true;
    const showOutdoorScenery =
      !this.monochromeModeActive && !this.inVoid && this.worldRevealProgress > 0.05;
    this.mountainRidges.forEach((m) => (m.visible = showOutdoorScenery));
    this.cloudClusters.forEach((c) => {
      c.group.visible = showOutdoorScenery;
    });

    if (
      this.mode === 'PAUSED' ||
      this.mode === 'GAMEOVER' ||
      this.mode === 'REVIVE_PROMPT' ||
      this.pendingEndMode !== 'NONE'
    ) {
      this.updateParticles(dt);
      const isCrashing =
        this.mode === 'REVIVE_PROMPT' || this.mode === 'GAMEOVER' || this.pendingEndMode !== 'NONE';
      if (isCrashing) {
        this.crashElapsed += dt;
        if (this.pendingEndMode !== 'NONE') {
          this.pendingEndTimer -= dt;
          if (this.pendingEndTimer <= 0) {
            const target = this.pendingEndMode;
            this.pendingEndMode = 'NONE';
            this.pendingEndTimer = 0;
            if (target === 'REVIVE_PROMPT') {
              this.mode = 'REVIVE_PROMPT';
              this.emitTelemetry(true);
            } else {
              this.finalizeGameOver(this.endReason);
            }
          }
        }
        const crashPose = computeCrashCameraPose(this.crashElapsed, this.shipX, this.shipY);
        const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
        const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
        if (this.shakeIntensity > 0) {
          this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
        }
        this.camera.position.x =
          THREE.MathUtils.damp(this.camera.position.x, crashPose.camX, 3.2, dt) + shakeX;
        this.camera.position.y =
          THREE.MathUtils.damp(this.camera.position.y, crashPose.camY, 3.2, dt) + shakeY;
        this.camera.position.z = THREE.MathUtils.damp(
          this.camera.position.z,
          crashPose.camZ,
          3.2,
          dt,
        );
        this.camLookX = THREE.MathUtils.damp(this.camLookX, crashPose.lookAtX, 3.5, dt);
        this.camLookY = THREE.MathUtils.damp(this.camLookY, crashPose.lookAtY, 3.5, dt);
        this.camLookZ = THREE.MathUtils.damp(this.camLookZ, crashPose.lookAtZ, 3.5, dt);
        this.camRollCurrent = THREE.MathUtils.damp(this.camRollCurrent, crashPose.roll, 2.8, dt);
        this.camera.lookAt(this.camLookX, this.camLookY, this.camLookZ);
        this.camera.rotation.z = this.camRollCurrent;
      }
      this.renderFrame();
      this.scheduleNextFrame();
      return;
    }

    // ==================== ACTIVE SOLAR GLIDE ====================
    const stats = getActiveShipStats(this.profile, this.profile.selectedShip);

    // 1) Cinematic Run Intro: White Flash -> Tilted Drifting House + Title -> Curved Sweep onto Glider
    if (this.runIntroPhase !== 'DONE' && this.runIntroPhase !== 'NONE') {
      if (!this.introPinned) {
        this.runIntroTimer += dt;
      }
      const intro = computeRunIntroState(this.runIntroTimer);
      this.introFlashOpacity = intro.flashOpacity;
      this.runIntroPhase = intro.phase;

      // Keep crisp open silver-grey horizon during intro
      this.monochromeModeActive = true;
      this.birdFlockGroup.visible = false;
      this.mountainRidges.forEach((m) => (m.visible = false));
      this.cloudClusters.forEach((c) => {
        c.group.visible = false;
        c.shadowMesh.visible = false;
      });
      this.world.root.visible = false;
      this.sunGroup.position.set(0, 74, -455);
      this.sunGroup.scale.setScalar(0.38);
      this.sunLight.position.set(36, 42, -160);
      this.sunLight.target.position.set(-4, 0, -16);
      this.skyDome.position.set(0, 0, 0);
      this.groundMesh.position.x = 0;

      const isPortrait = this.camera.aspect < 1;

      if (intro.phase === 'TITLE_SHOT') {
        const pose = computeIntroCameraPose(
          'TITLE_SHOT',
          this.runIntroTimer,
          0,
          isPortrait,
          CONFIG.hoverHeight,
        );
        this.introHouseGroup.visible = true;
        this.introHouseGroup.position.set(-3.6, 0, -16);
        this.playerGroup.visible = false;
        this.contactShadow.visible = false;
        this.camera.position.set(pose.camX, pose.camY, pose.camZ);
        if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
          this.camera.fov = pose.fov;
          this.camera.updateProjectionMatrix();
        }
        this.camera.lookAt(pose.lookAtX, pose.lookAtY, pose.lookAtZ);
        this.camera.rotation.z = pose.roll;
        this.camRollCurrent = pose.roll;
        this.camLookX = pose.lookAtX;
        this.camLookY = pose.lookAtY;
        this.camLookZ = pose.lookAtZ;
        this.sound.setEngineTelemetry(0.1, false, false);
        if (now - this.lastTelemetryEmit >= 40) {
          this.emitTelemetry();
          this.lastTelemetryEmit = now;
        }
        this.renderFrame();
        this.scheduleNextFrame();
        return;
      }

      if (intro.phase === 'SWEEP_IN') {
        const s = intro.sweepT;
        const pose = computeIntroCameraPose(
          'SWEEP_IN',
          this.runIntroTimer,
          s,
          isPortrait,
          CONFIG.hoverHeight,
        );
        this.introHouseGroup.visible = s < 0.72;
        this.introHouseGroup.position.z = -16 + s * 46;
        this.playerGroup.visible = true;
        this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);

        // Ship dives gracefully along the arc down to hover height with gentle banking settle
        this.shipX = 0;
        this.shipY = pose.shipY;
        this.playerGroup.position.set(0, this.shipY, pose.shipZ);
        this.playerGroup.rotation.set(0, 0, 0);
        this.shipMeshGroup.rotation.set(pose.shipPitch, 0, pose.shipRoll);
        this.contactShadow.position.set(0, 0.025, this.playerGroup.position.z);
        this.contactShadow.scale.setScalar(THREE.MathUtils.lerp(0.55, 1, s));

        this.introContrails.forEach((r) => {
          r.visible = true;
        });

        this.camera.position.set(pose.camX, pose.camY, pose.camZ);
        if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
          this.camera.fov = pose.fov;
          this.camera.updateProjectionMatrix();
        }
        this.camera.lookAt(pose.lookAtX, pose.lookAtY, pose.lookAtZ);
        this.camera.rotation.z = pose.roll;
        this.camRollCurrent = pose.roll;
        this.camLookX = pose.lookAtX;
        this.camLookY = pose.lookAtY;
        this.camLookZ = pose.lookAtZ;

        this.scrollEnvironment(stats.baseSpeed * 0.9, dt);
        this.sound.setEngineTelemetry(0.35 + s * 0.25, false, true, false);
        if (now - this.lastTelemetryEmit >= 40) {
          this.emitTelemetry();
          this.lastTelemetryEmit = now;
        }
        this.renderFrame();
        this.scheduleNextFrame();
        return;
      }

      // Sweep finished -> enter tutorial (if active) or full run
      this.introHouseGroup.visible = false;
      this.playerGroup.visible = true;
      this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
      this.camera.rotation.z = 0;
      this.camRollCurrent = 0;
      this.introFlashOpacity = 0;
      if (this.tutorialPhase === 'NONE') {
        this.tutorialPhase = 'DONE';
      }
      if (this.tutorialPhase === 'DONE') {
        this.worldRevealProgress = 1;
        this.monochromeModeActive = this.gameMode === 'ENDLESS';
        this.spawnInitialRunEntities();
      }
      this.emitTelemetry(true);
    }

    const inTutorial = this.tutorialPhase !== 'DONE' && this.tutorialPhase !== 'NONE';
    const { map: activeMap, regionIndex } = resolveActiveSector(
      this.profile.selectedMap,
      this.distance,
    );

    if (!inTutorial && regionIndex > this.lastRegionIndex) {
      this.lastRegionIndex = regionIndex;
      const regionTitle =
        this.gameMode === 'APOCALYPSE'
          ? `APOCALYPSE · ${regionIndex}`
          : `R${regionIndex} · ${activeMap.name}`;
      if (this.regionClean) {
        this.score += 1500 * this.multiplier;
        this.runCredits += 120;
        this.sound.playRegionClear();
        this.callbacks.onContractAdvance('perfect_region', 1);
        this.callbacks.onCallout(`PERFECT ${regionTitle}! +1,500`, 'text-emerald-300 font-black');
      } else {
        this.callbacks.onCallout(regionTitle, 'text-amber-200 font-bold');
      }
      this.regionClean = true;
    }

    // Void dimension countdown
    if (this.inVoid) {
      this.voidTimer -= dt;
      if (this.voidTimer <= 0) {
        this.inVoid = false;
        this.invulnerableTimer = Math.max(this.invulnerableTimer, 1.6);
        this.callbacks.onCallout('RETURNING TO SOLAR HORIZON', 'text-amber-200 font-bold');
      }
    }

    // Check whether ship is inside any obstacle's directional shadow OR drifting cloud shadow
    this.inShadow = false;
    if (!inTutorial && !this.inVoid && this.gameMode !== 'SUNRISE') {
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        if (obs.group.position.z < 5 && obs.group.position.z > -90) {
          if (
            isPointInShadowZone(
              this.shipX,
              this.shipY,
              0,
              {
                x: obs.group.position.x,
                z: obs.group.position.z,
                width: obs.width,
                height: obs.height,
                depth: obs.depth,
              },
              this.sunElevation,
              0,
            )
          ) {
            this.inShadow = true;
            break;
          }
        }
      }
      if (!this.inShadow && !this.monochromeModeActive && this.worldRevealProgress > 0.05) {
        for (let i = 0; i < this.cloudClusters.length; i++) {
          const cl = this.cloudClusters[i];
          if (
            Math.abs(cl.shadowMesh.position.z) <= cl.shadowHalfD &&
            Math.abs(this.shipX - cl.shadowMesh.position.x) <= cl.shadowHalfW
          ) {
            this.inShadow = true;
            break;
          }
        }
      }
    }

    if (this.boostTimer > 0) this.boostTimer -= dt;
    const manualBoost = !inTutorial && (this.keys.nitro || this.nitroLatched);
    const isBoosting = this.boostTimer > 0 || manualBoost;

    const solarStep = stepSunAndSolar({
      sunElevation: this.sunElevation,
      solarBattery: this.solarBattery,
      inShadow: this.inShadow,
      inVoid: this.inVoid || inTutorial,
      isBoosting,
      gameMode: inTutorial ? 'SUNRISE' : this.gameMode,
      solarDecayRate: stats.solarDecayRate,
      solarRechargeRate: stats.solarRechargeRate,
      dt,
    });

    this.sunElevation = solarStep.sunElevation;
    this.solarBattery = Math.max(
      0,
      solarStep.solarBattery - (manualBoost && this.boostTimer <= 0 ? 55 * dt : 0),
    );
    if (this.solarBattery === 0) {
      this.keys.nitro = false;
      this.nitroLatched = false;
    }

    if (!inTutorial && solarStep.sunsetReached) {
      this.endGame('THE SUN HAS SET');
      this.renderFrame();
      this.scheduleNextFrame();
      return;
    }

    // Speed scales with region progression, drops in shadow when battery is low, surges on boost
    const modeSpeedMult = this.gameMode === 'APOCALYPSE' ? 1.18 : 1.0;
    const baseTarget = inTutorial
      ? stats.baseSpeed * 0.92
      : Math.min(
          stats.maxSpeed * modeSpeedMult,
          (stats.baseSpeed + this.distance * 0.0075) * modeSpeedMult,
        );
    const shadowSpeedFactor = this.inShadow ? (this.solarBattery < 20 ? 0.68 : 0.85) : 1.0;
    const targetSpeed =
      (isBoosting ? baseTarget * CONFIG.boostMultiplier : baseTarget) * shadowSpeedFactor;
    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 4.2, dt);

    this.flightTime += dt;
    const distDelta = this.speed * dt * 0.48;
    this.distance += distDelta;
    this.score += distDelta * 10 * this.multiplier * (this.gameMode === 'APOCALYPSE' ? 1.5 : 1);
    if (!inTutorial) {
      this.callbacks.onContractAdvance('distance', distDelta);
    }

    if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;
    if (this.abilityCooldown > 0) this.abilityCooldown = Math.max(0, this.abilityCooldown - dt);
    if (this.abilityActiveTimer > 0)
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);

    // Free open-horizon lateral gliding (sensitivity applies uniformly across touch, gyro & keyboard!)
    const steerInput = computeEffectiveSteer(
      this.analogSteer,
      this.keys.left,
      this.keys.right,
      this.profile.sensitivity,
    );

    this.shipVelX = THREE.MathUtils.damp(this.shipVelX, steerInput * stats.handling, 10, dt);
    this.shipX += this.shipVelX * dt;

    if (this.isJumping) {
      this.shipY += this.shipVelY * dt;
      const floatUp = getShipUpgradeRecord(this.profile, this.profile.selectedShip).float || 0;
      const gravMult = Math.max(0.68, 1 - floatUp * 0.055);
      this.shipVelY -= CONFIG.gravity * gravMult * dt;
      if (this.shipY <= CONFIG.hoverHeight) {
        this.shipY = CONFIG.hoverHeight;
        // Signature Red Rubber Ball Craft bounces dynamically when landing!
        if (this.profile.selectedShip === 'SPHERE' && this.shipVelY < -6.5) {
          this.shipVelY = Math.abs(this.shipVelY) * 0.56;
          this.sound.playJump();
        } else {
          this.shipVelY = 0;
          this.isJumping = false;
        }
      }
    } else {
      this.shipY = CONFIG.hoverHeight + Math.sin(now * 0.008) * 0.07;
    }
    if (this.shipParts.sphereBody) {
      this.shipParts.sphereBody.rotation.x -= this.speed * dt * 0.35;
    }

    const isPortraitCam = this.camera.aspect < 1;
    const speedRatio = Math.max(
      0,
      Math.min(
        1.5,
        (this.speed - stats.baseSpeed) / Math.max(10, stats.maxSpeed - stats.baseSpeed),
      ),
    );
    const camRig = computeFlightCameraRig({
      shipX: this.shipX,
      shipY: this.shipY,
      steerInput,
      shipVelX: this.shipVelX,
      shipVelY: this.shipVelY,
      isBoosting,
      isPortrait: isPortraitCam,
      cameraModeIdx: this.cameraModeIdx,
      speedRatio,
      hoverHeight: CONFIG.hoverHeight,
    });

    const bankClearanceY = Math.abs(this.shipRoll) * 0.78;
    this.playerGroup.position.set(this.shipX, this.shipY + bankClearanceY, 0);
    this.playerGroup.rotation.set(0, 0, 0);

    this.shipRoll = THREE.MathUtils.damp(this.shipRoll, camRig.targetShipRoll, 9.5, dt);
    this.shipPitch = THREE.MathUtils.damp(this.shipPitch, camRig.targetShipPitch, 8, dt);
    this.shipMeshGroup.rotation.set(this.shipPitch, 0, this.shipRoll);

    const targetSweep = isBoosting ? 0.3 : 0;
    this.wingSweep = THREE.MathUtils.damp(this.wingSweep, targetSweep, 6, dt);
    if (this.shipParts.leftWingPivot) this.shipParts.leftWingPivot.rotation.y = this.wingSweep;
    if (this.shipParts.rightWingPivot) this.shipParts.rightWingPivot.rotation.y = -this.wingSweep;
    if (this.shipParts.omegaRing) this.shipParts.omegaRing.rotation.z += dt * 3.0;

    const plumeScale = isBoosting
      ? 1.7 + Math.sin(now * 0.05) * 0.25
      : 0.9 + Math.sin(now * 0.03) * 0.1;
    this.shipParts.plumes.forEach((p) => p.scale.set(1, plumeScale, 1));
    this.shipParts.wingTrails.forEach((t) => {
      t.scale.z = isBoosting ? 1.85 : 1.0;
    });

    const shadowScale = Math.max(0.35, 1 - (this.shipY - CONFIG.hoverHeight) * 0.08);
    this.contactShadow.position.set(this.shipX, 0.025, 0);
    this.contactShadow.scale.set(shadowScale, shadowScale, 1);

    this.shieldBubble.visible = this.invulnerableTimer > 0;
    this.shieldBubble.rotation.y += dt * 2.2;

    this.scrollEnvironment(this.speed, dt, isBoosting);

    // Tutorial progression: STEER -> GREAT -> COLLECT_TRIS -> COMPLETE -> GENTLE_TIP -> DONE
    if (inTutorial) {
      const steerDir: 'LEFT' | 'RIGHT' | 'NONE' =
        steerInput < -0.1 ? 'LEFT' : steerInput > 0.1 ? 'RIGHT' : 'NONE';
      this.tutorialSteerActive = steerDir;

      if (this.tutorialPhase === 'STEER') {
        this.worldRevealProgress = 0;
        if (steerDir === 'LEFT') this.tutorialSteeredLeft = true;
        if (steerDir === 'RIGHT') this.tutorialSteeredRight = true;
        if (steerDir !== 'NONE') this.tutorialSteerHoldAccum += dt;
        if (
          (this.tutorialSteeredLeft && this.tutorialSteeredRight) ||
          this.tutorialSteerHoldAccum >= 0.72
        ) {
          this.tutorialPhase = 'GREAT';
          this.tutorialTimer = 0;
          this.sound.playPickup('core');
          this.emitTelemetry(true);
        }
      } else if (this.tutorialPhase === 'GREAT') {
        this.tutorialTimer += dt;
        if (this.tutorialTimer >= 1.25) {
          this.tutorialPhase = 'COLLECT_TRIS';
          this.tutorialTimer = 0;
          this.tutorialTrisLeft = 5;
          this.spawnTutorialTrisBatch();
          this.emitTelemetry(true);
        }
      } else if (this.tutorialPhase === 'COLLECT_TRIS') {
        this.tutorialTriSpawnAccum += dt;
        const activeTris = this.collectibles.filter((c) => c.type === 'TRI').length;
        if (activeTris < 4 && this.tutorialTriSpawnAccum > 0.85) {
          this.tutorialTriSpawnAccum = 0;
          const xOff = this.shipX + (this.rng() - 0.5) * 28;
          this.addCollectible('TRI', xOff, 0, -245 - this.rng() * 55);
        }
      } else if (this.tutorialPhase === 'COMPLETE') {
        this.tutorialTimer += dt;
        if (this.tutorialTimer >= 1.2) {
          this.tutorialPhase = 'GENTLE_TIP';
          this.tutorialTimer = 0;
          this.sound.playWorldRise();
          this.callbacks.onTutorialComplete?.();
          // Seed full-width monumental city skyline across left, center, and right horizon!
          for (let z = -255; z >= -465; z -= 34) {
            this.spawnObstacle(z, 'CENTER');
            this.spawnObstacle(z - 10, 'LEFT');
            this.spawnObstacle(z - 14, 'RIGHT');
          }
          this.emitTelemetry(true);
        }
      } else if (this.tutorialPhase === 'GENTLE_TIP') {
        this.tutorialTimer += dt;
        this.worldRevealProgress = Math.min(1, this.tutorialTimer / 1.9);
        if (this.tutorialTimer >= 2.65) {
          this.tutorialPhase = 'DONE';
          this.worldRevealProgress = 1;
          this.monochromeModeActive = this.gameMode === 'ENDLESS';
          this.emitTelemetry(true);
        }
      }
    } else {
      this.tutorialSteerActive = 'NONE';
      this.worldRevealProgress = Math.min(1, this.worldRevealProgress + dt * 1.4);
    }

    // Spawn ahead across FULL map width with smart density cap so frame rate stays silky 60fps
    const shouldSpawnObstacles = !inTutorial || this.tutorialPhase === 'GENTLE_TIP';
    if (shouldSpawnObstacles) {
      this.spawnAccum += dt * this.speed;
      const labyrinthFactor = regionIndex >= 5 ? 0.86 : 1.0;
      const spawnSpacing = this.inVoid
        ? 28
        : this.monochromeModeActive
          ? Math.max(26, 36 - Math.min(regionIndex, 5) * 1.4)
          : Math.max(22, (36 - Math.min(regionIndex, 6) * 2.0) * labyrinthFactor);
      if (this.spawnAccum > spawnSpacing) {
        this.spawnAccum -= spawnSpacing;
        if (!this.inVoid && this.obstacles.length < this.maxActiveObstacles) {
          this.spawnObstacle(-410, 'CENTER');
          if (this.monochromeModeActive) {
            if (this.rng() < 0.55) this.spawnObstacle(-422, 'CENTER');
            this.spawnObstacle(-412, 'LEFT');
            this.spawnObstacle(-418, 'RIGHT');
          } else {
            if (this.rng() < (regionIndex >= 5 ? 0.72 : 0.5)) this.spawnObstacle(-425, 'CENTER');
            if (this.rng() < 0.65) this.spawnObstacle(-420, 'LEFT');
            if (this.rng() < 0.65) this.spawnObstacle(-424, 'RIGHT');
          }
        }
        if (this.collectibles.length < 36 && this.rng() < (this.inVoid ? 0.88 : 0.76)) {
          this.spawnCollectibleRow(-415);
        }
      }
    }

    // Obstacles, Dynamic Shadows & Swept-Z Multi-Box Collisions (ZERO pass-through!)
    const isCloaked = this.profile.selectedAbility === 'CLOAK' && this.abilityActiveTimer > 0;
    const shadowLengthScale = 1.5 + (1 - Math.max(0.08, this.sunElevation)) * 5.2;
    const revealEase = this.worldRevealProgress;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const prevZ = obs.group.position.z;
      const zVel = obs.type === 'ROGUE_DRONE' ? this.speed * 1.24 : this.speed;
      const currZ = prevZ + zVel * dt;
      obs.group.position.z = currZ;
      obs.group.scale.y = Math.max(0.01, revealEase);
      obs.group.visible = revealEase > 0.02;

      if (obs.type === 'MOVING_PILLAR') {
        obs.group.position.x = obs.baseX + Math.sin(this.flightTime * 2.4 + obs.phase) * 7.5;
      } else if (obs.type === 'ROLLING_SPHERE') {
        const dx = Math.cos(this.flightTime * 2.2 + obs.phase) * 9.5;
        obs.group.position.x = obs.baseX + Math.sin(this.flightTime * 2.2 + obs.phase) * 9.5;
        obs.group.children[0].rotation.z -= dx * dt * 0.35;
        obs.group.children[0].rotation.x += obs.rollSpeed * dt;
      } else if (obs.type === 'ROGUE_DRONE') {
        obs.group.position.x += obs.rollSpeed * dt;
        obs.group.children[0].rotation.z = -obs.rollSpeed * 0.04;
      } else if (obs.type === 'TILTING_TOWER' && !obs.tilted && currZ > -120) {
        obs.tilted = true;
      }
      if (obs.type === 'TILTING_TOWER' && obs.tilted) {
        obs.group.rotation.z = THREE.MathUtils.damp(
          obs.group.rotation.z,
          obs.phase > Math.PI ? 0.38 : -0.38,
          3.5,
          dt,
        );
      }

      // Scale visible ground shadow stretch dynamically with sun elevation
      const sLen = Math.min(68, obs.height * shadowLengthScale) * revealEase;
      obs.shadowMesh.scale.set(obs.width * 1.04, Math.max(0.1, sLen), 1);
      obs.shadowMesh.position.set(0, 0.03, obs.depth * 0.5 + sLen * 0.5);
      obs.shadowMesh.visible =
        (!this.budget.cascades || !this.blockTransforms.has(obs.group)) &&
        Boolean(this.profile.shadowsEnabled) &&
        !this.inVoid &&
        obs.type !== 'ROGUE_DRONE' &&
        revealEase > 0.12;

      const zBandNear = prevZ <= 18 && currZ >= -obs.depth - 18;
      const collisionsActive =
        !inTutorial || (this.tutorialPhase === 'GENTLE_TIP' && revealEase >= 0.85);
      if (zBandNear && !isCloaked && revealEase > 0.5 && collisionsActive) {
        let collisionOutcome: 'NONE' | 'CLEARED_OVER' | 'GLANCE' | 'DIRECT_HIT' = 'NONE';
        let pushDir: -1 | 1 = this.shipX >= obs.group.position.x ? 1 : -1;

        if (obs.type === 'TUNNEL_ROOF') {
          if (intersectsTunnel(prevZ, currZ, obs.depth)) {
            collisionOutcome = resolveTunnelCollision(
              this.shipX,
              this.shipY,
              obs.group.position.x,
              3.8,
              6.2,
              4.6,
              7.2,
              1.35,
            );
          }
        } else {
          for (let c = 0; c < obs.colliders.length; c++) {
            const col = obs.colliders[c];
            const res = resolveSweptBoxCollision(
              this.shipX,
              this.shipY,
              prevZ,
              currZ,
              obs.group.position.x,
              col,
            );
            if (res.outcome === 'DIRECT_HIT') {
              collisionOutcome = 'DIRECT_HIT';
              pushDir = res.pushDirection;
              break;
            }
            if (res.outcome === 'GLANCE' && collisionOutcome === 'NONE') {
              collisionOutcome = 'GLANCE';
              pushDir = res.pushDirection;
            }
          }
        }

        if (
          collisionOutcome === 'NONE' &&
          obs.type === 'TUNNEL_ROOF' &&
          prevZ < 0 &&
          currZ >= 0 &&
          Math.abs(this.shipX - obs.group.position.x) < 2.8 &&
          this.shipY < 4.2 &&
          !obs.glanced &&
          this.invulnerableTimer <= 0
        ) {
          const bonus = passBonus(this.passChain, this.lastPass, this.distance);
          this.passChain = bonus.chain;
          this.lastPass = this.distance;
          this.score += bonus.points;
          this.callbacks.onCallout(
            'THREAD ×' + bonus.chain + '  +' + bonus.points,
            'text-cyan-200 font-black',
          );
          triggerHaptic(this.profile.haptics, 16);
        }
        if (collisionOutcome !== 'NONE') this.passChain = 0;
        if (collisionOutcome === 'DIRECT_HIT') {
          const rescue = resolveCrashProtection({
            gameMode: this.gameMode,
            invulnerableTimer: this.invulnerableTimer,
            shieldCharges: this.shieldCharges,
            portalCharges: this.portalCharges,
          });
          if (rescue === 'IMMUNE') {
            this.spawnExplosion(obs.group.position, 0x38bdf8, 12);
            this.removeObstacleAt(i);
            continue;
          } else if (rescue === 'CONSUME_SHIELD') {
            this.shieldCharges--;
            this.regionClean = false;
            this.invulnerableTimer = stats.invulnDuration;
            this.shakeIntensity = 0.55;
            this.sound.playShieldShatter();
            this.spawnShockwave(this.playerGroup.position, 0x68efff, 0.55, 19, true);
            triggerHaptic(this.profile.haptics, [35, 30, 50]);
            this.callbacks.onCallout('SHIELD ABSORBED CRASH!', 'text-sky-300 font-black');
            this.spawnExplosion(obs.group.position, 0x38bdf8, 22);
            this.removeObstacleAt(i);
            continue;
          } else if (rescue === 'TRIGGER_PORTAL') {
            this.portalCharges--;
            this.activateVoidWarp(true);
            this.removeObstacleAt(i);
            continue;
          } else {
            this.endGame('SOLAR CRAFT DESTROYED');
            this.renderFrame();
            this.scheduleNextFrame();
            return;
          }
        } else if (collisionOutcome === 'GLANCE' && !obs.glanced) {
          obs.glanced = true;
          this.regionClean = false;
          this.multiplier = Math.max(1, Math.floor(this.multiplier * 0.5));
          this.speed *= 0.72;
          this.shipVelX = pushDir * 24;
          this.shakeIntensity = 0.38;
          this.sound.playGlance();
          triggerHaptic(this.profile.haptics, 28);
          this.tmpVec.set(this.shipX, this.shipY, 0);
          this.spawnExplosion(this.tmpVec, 0xffbe0b, 10);
          this.callbacks.onCallout('GLANCING HIT! MULTIPLIER HALVED', 'text-amber-300 font-black');
        }
      }

      if (obs.group.position.z > 28 || Math.abs(obs.group.position.x - this.shipX) > 290) {
        this.removeObstacleAt(i);
      }
    }

    // Collectibles: Tris, Yellow Sun-Boosts, Jump Charges, Shields, Void Portals
    const vortexActive = this.profile.selectedAbility === 'VORTEX' && this.abilityActiveTimer > 0;
    const pullRadius = vortexActive ? 36 : stats.magnetRadius;

    let nearestPortalZ = -9999;
    let nearestPortalX = this.shipX;
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.group.position.z += this.speed * dt;
      if (
        col.type === 'PORTAL' &&
        col.group.position.z > -220 &&
        col.group.position.z < -6 &&
        col.group.position.z > nearestPortalZ
      ) {
        nearestPortalZ = col.group.position.z;
        nearestPortalX = col.group.position.x;
      }
      if (col.type === 'TRI' && col.spinNode) {
        // Spin only the translucent cyan pyramid; outer halo stays round facing camera (+Z)
        col.spinNode.rotation.y += dt * 2.25;
      } else {
        col.group.rotation.y += dt * 2.5;
      }

      const distToPlayer = Math.hypot(col.group.position.x - this.shipX, col.group.position.z);
      if (distToPlayer < pullRadius && col.group.position.z < 5) {
        col.group.position.x = THREE.MathUtils.damp(col.group.position.x, this.shipX, 9, dt);
      }

      if (
        Math.abs(col.group.position.z) < 2.2 &&
        Math.abs(col.group.position.x - this.shipX) < 2.4 &&
        Math.abs(col.group.position.y + 1.4 - this.shipY) < 3.6
      ) {
        if (col.type === 'TRI') {
          const triRes = collectTri({
            trisInSet: this.trisInSet,
            multiplier: this.multiplier,
            runTris: this.runTris,
          });
          this.trisInSet = triRes.trisInSet;
          this.multiplier = triRes.multiplier;
          this.runTris = this.runTris + (this.profile.doubleTris ? 2 : 1);

          const creditGain = Math.round(12 * stats.creditMultiplier * (vortexActive ? 2 : 1));
          this.runCredits += creditGain;
          this.score += 120 * this.multiplier;
          this.sound.playTri(triRes.completedSet ? 4 : Math.max(0, this.trisInSet - 1));
          this.callbacks.onContractAdvance('tris', 1);
          if (triRes.completedSet) {
            this.callbacks.onCallout(`MULTIPLIER x${this.multiplier}!`, 'text-cyan-300 font-black');
          }
          this.spawnTriShatter(col.group.position);
        } else if (col.type === 'BOOST') {
          this.boostTimer = Math.max(this.boostTimer, stats.boostDuration);
          this.sunElevation = Math.min(1, this.sunElevation + stats.boostSunGain);
          this.solarBattery = Math.min(100, this.solarBattery + 30);
          this.score += 350 * this.multiplier;
          this.runCredits += 25;
          this.sound.playBoost();
          this.callbacks.onContractAdvance('boosts', 1);
          this.callbacks.onCallout('SPEED BOOST · SUN RISING!', 'text-amber-300 font-black');
          this.spawnExplosion(col.group.position, 0xffd000, 14);
        } else if (col.type === 'JUMP') {
          // Jump feature removed — treat as harmless pickup
          this.score += 100 * this.multiplier;
          this.spawnExplosion(col.group.position, 0x00e5ff, 6);
        } else if (col.type === 'SHIELD') {
          this.shieldCharges = Math.min(this.maxShieldCharges + 1, this.shieldCharges + 1);
          this.sound.playPickup('shield');
          this.callbacks.onCallout('AEGIS SHIELD READY!', 'text-sky-300 font-black');
          this.spawnExplosion(col.group.position, 0x38bdf8, 12);
        } else {
          // VOID PORTAL
          this.inVoid = true;
          this.voidTimer = 9.5;
          this.boostTimer = Math.max(this.boostTimer, stats.boostDuration * 0.85);
          this.score += 600 * this.multiplier;
          this.runCredits += 60;
          this.sound.playPickup('portal');
          this.callbacks.onContractAdvance('portals', 1);
          this.callbacks.onCallout('VOID PORTAL WARP!', 'text-purple-300 font-black');
          this.spawnExplosion(col.group.position, 0xc084fc, 18);
        }
        triggerHaptic(this.profile.haptics, 16);
        this.removeCollectibleAt(i);
        continue;
      }

      if (col.group.position.z > 24 || Math.abs(col.group.position.x - this.shipX) > 130) {
        this.removeCollectibleAt(i);
      }
    }

    if (this.profile.portalPreview && nearestPortalZ > -9999 && !this.inVoid) {
      this.portalAheadActive = true;
      const dx = nearestPortalX - this.shipX;
      this.portalAheadNormX = Math.max(0.08, Math.min(0.92, 0.5 + dx / 52));
    } else {
      this.portalAheadActive = false;
      this.portalAheadNormX = 0.5;
    }

    this.updateParticles(dt);

    // Video-matched dynamic rotating chase camera: horizon bank roll, elastic lateral lag, look-ahead yaw & FOV breathing
    let camX = camRig.targetCamX;
    let camY = camRig.targetCamY;
    const camZ = camRig.targetCamZ;

    if (this.shakeIntensity > 0) {
      camX += (Math.random() - 0.5) * this.shakeIntensity;
      camY += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 5.2, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camY, 6.2, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 5.8, dt);
    this.camLookX = THREE.MathUtils.damp(this.camLookX, camRig.lookAtX, 5.8, dt);
    this.camLookY = THREE.MathUtils.damp(this.camLookY, camRig.lookAtY, 6.0, dt);
    this.camLookZ = THREE.MathUtils.damp(this.camLookZ, camRig.lookAtZ, 5.5, dt);
    this.camRollCurrent = THREE.MathUtils.damp(this.camRollCurrent, camRig.targetCamRoll, 4.6, dt);

    const nextFov = THREE.MathUtils.damp(this.camera.fov, camRig.targetFov, 4.0, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.camLookX, this.camLookY, this.camLookZ);
    // CRITICAL: apply horizon bank roll AFTER lookAt so Three.js doesn't strip rotation.z
    this.camera.rotation.z = this.camRollCurrent;

    // Keep sky dome, terrain texture offset, ground, grid, sun, and light synced with shipX
    this.skyDome.position.set(this.shipX, 0, 0);
    const activeTex = this.monochromeModeActive ? this.monoTerrainTex : this.terrainTex;
    activeTex.offset.x = (this.shipX / 1400) * activeTex.repeat.x;
    this.groundMesh.position.x = this.shipX;
    this.roadGridHelper.position.x = Math.round(this.shipX / 10) * 10;
    this.sunGroup.position.x = this.shipX;
    this.sunLight.color.setRGB(1, 0.54 + 0.4 * this.sunElevation, 0.3 + 0.55 * this.sunElevation);
    this.sunLight.position.set(this.shipX + 14, 10 + this.sunElevation * 58, -160);
    this.sunLight.target.position.set(this.shipX, 0, -10);

    this.sound.setEngineTelemetry(this.speed / stats.maxSpeed, isBoosting, true, this.inShadow);

    if (now - this.lastTelemetryEmit >= 100) {
      this.emitTelemetry();
      this.lastTelemetryEmit = now;
    }

    this.renderFrame();
    this.scheduleNextFrame();
  };

  private scrollEnvironment(speed: number, dt: number, boost = false): void {
    const dz = speed * dt;
    const activeTex = this.monochromeModeActive ? this.monoTerrainTex : this.terrainTex;
    activeTex.offset.y = (activeTex.offset.y + (dz * activeTex.repeat.y) / 1200) % 1;
    this.roadGridHelper.position.z += dz;
    if (this.roadGridHelper.position.z > -190) this.roadGridHelper.position.z -= 10;

    const showWorldProps = this.runIntroPhase === 'DONE' && this.worldRevealProgress > 0.05;
    const hideMountainsForMono = this.monochromeModeActive || this.inVoid;
    for (let i = 0; i < this.mountainRidges.length; i++) {
      const ridge = this.mountainRidges[i];
      ridge.visible = showWorldProps && !hideMountainsForMono;
      ridge.position.z += dz * 0.32;
      if (ridge.position.z > 65) {
        ridge.position.z -= 470;
        const side = i % 2 === 0 ? -1 : 1;
        const tier = i % 3;
        ridge.position.x = this.shipX + side * (105 + tier * 52);
      }
    }

    if (showWorldProps && !this.inVoid) {
      const { map } = resolveActiveSector(this.profile.selectedMap, this.distance);
      const sector = this.gameMode === 'APOCALYPSE' ? 'VOID_ECLIPSE' : map.id;
      const regionOffset = this.distance % CONFIG.regionLengthMeters;
      const dynamic = this.profile.selectedMap === 'DYNAMIC_WARP' && this.gameMode !== 'APOCALYPSE';
      const edge = Math.min(
        CONFIG.regionLengthMeters - regionOffset,
        this.distance < CONFIG.regionLengthMeters ? Infinity : regionOffset,
      );
      const reveal = dynamic ? THREE.MathUtils.smoothstep(edge, 0, 35) : 1;
      this.world.step(
        sector === 'DYNAMIC_WARP' ? 'SOLAR_VALLEY' : sector,
        this.quality,
        this.shipX,
        dz,
        dt,
        boost,
        reveal * this.worldRevealProgress,
      );
    } else this.world.root.visible = false;

    for (let i = 0; i < this.cloudClusters.length; i++) {
      const cl = this.cloudClusters[i];
      cl.group.visible = showWorldProps && !hideMountainsForMono;
      cl.group.position.z += dz * 0.52;
      cl.group.position.x += cl.driftX * dt;
      cl.shadowMesh.position.z = cl.group.position.z + 18 + (1 - this.sunElevation) * 16;
      cl.shadowMesh.position.x = cl.group.position.x;
      cl.shadowMesh.visible =
        Boolean(this.profile.shadowsEnabled) &&
        !this.inVoid &&
        this.mode === 'PLAYING' &&
        showWorldProps &&
        !hideMountainsForMono;
      if (cl.group.position.z > 45) {
        cl.group.position.z -= 430;
        cl.group.position.x = this.shipX + (this.sceneryRandom() - 0.5) * 170;
      }
    }

    // Swooping sky birds flock dropping occasional bonus Tris
    this.birdTimer -= dt;
    this.birdFlockGroup.position.x += dt * 9.5;
    this.birdFlockGroup.position.z += dz * 0.65;
    const flapT = performance.now() * 0.012;
    for (let b = 0; b < this.birdWings.length; b++) {
      this.birdWings[b].rotation.z = Math.sin(flapT + b * 0.5) * 0.28;
    }
    const allowBirdDrop =
      this.mode === 'PLAYING' &&
      !this.inVoid &&
      this.runIntroPhase === 'DONE' &&
      this.tutorialPhase === 'DONE';
    if (
      allowBirdDrop &&
      this.birdFlockGroup.position.z > -160 &&
      this.birdFlockGroup.position.z < -60 &&
      this.birdDropCount < 2
    ) {
      this.birdDropCount++;
      this.addCollectible(
        'TRI',
        this.birdFlockGroup.position.x,
        0.2,
        this.birdFlockGroup.position.z,
      );
    }
    if (this.birdTimer <= 0 || this.birdFlockGroup.position.z > 30) {
      this.birdTimer = 14 + this.sceneryRandom() * 8;
      this.birdDropCount = 0;
      this.birdFlockGroup.position.set(
        this.shipX - 55 + this.sceneryRandom() * 30,
        11 + this.sceneryRandom() * 7,
        -280,
      );
    }

    const posAttr = this.dustGeo.attributes.position as THREE.BufferAttribute;
    const pos = posAttr.array as Float32Array;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 2] += dz * 1.25;
      if (pos[i + 2] > -4) {
        pos[i + 2] -= 330;
        pos[i] = this.shipX + (Math.random() - 0.5) * 160;
      }
    }
    posAttr.needsUpdate = true;
  }

  private updateAtmosphereAndSun(dt: number): void {
    const { map } = resolveActiveSector(this.profile.selectedMap, this.distance);

    const style =
      landscapes[
        this.gameMode === 'APOCALYPSE'
          ? 'VOID_ECLIPSE'
          : map.id === 'DYNAMIC_WARP'
            ? 'SOLAR_VALLEY'
            : map.id
      ];
    this.accent.lerp(this.accentTarget.setHex(this.inVoid ? 0xbf65ff : style.light), dt * 3);
    if (this.gameMode === 'APOCALYPSE' && this.mode === 'PLAYING') {
      this.apocalypseFlashTimer -= dt;
      if (this.apocalypseFlashTimer <= 0) {
        this.apocalypseFlashTimer = 5.5 + Math.random() * 4.5;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
      }
    } else {
      this.apocalypseFlashTimer = 4;
    }

    if (this.inVoid) {
      this.tmpSky.copy(this.tmpVoidSky);
      this.tmpFog.copy(this.tmpVoidSky);
      this.tmpGround.copy(this.tmpVoidGround);
      this.tmpZenith.setHex(0x160936);
      this.tmpSun.setHex(0xc084fc);
    } else if (this.gameMode === 'APOCALYPSE') {
      const flash = this.apocalypseFlashTimer > 5.0 ? 0.45 : 0;
      this.tmpSky.copy(this.tmpApocalypseSky);
      this.tmpFog.setHex(flash > 0 ? 0xef4444 : 0x881337);
      this.tmpGround.setHex(0x2a1218);
      this.tmpZenith.setHex(flash > 0 ? 0x7f1d1d : 0x1a050b);
      this.tmpSun.setHex(0xff5400);
    } else {
      this.tmpSky.setHex(style.haze);
      this.tmpFog.setHex(style.haze);
      this.tmpGround.setHex(style.ground);
      this.tmpZenith.setHex(style.zenith);
      this.tmpSun.setHex(style.sun);

      // Blend daylight -> warm golden sunset -> indigo twilight as sunElevation drops
      if (this.sunElevation < 0.55) {
        const sunsetMix = Math.min(1, (0.55 - this.sunElevation) / 0.38);
        this.tmpSky.lerp(this.tmpSunsetTint, sunsetMix * 0.55);
        this.tmpFog.lerp(this.tmpSunsetTint, sunsetMix * 0.65);
        this.tmpSun.lerp(this.tmpSunsetTint, sunsetMix * 0.6);
      }
      if (this.sunElevation < 0.24) {
        const twilightMix = Math.min(1, (0.24 - this.sunElevation) / 0.24);
        this.tmpSky.lerp(this.tmpTwilightTint, twilightMix * 0.85);
        this.tmpZenith.lerp(this.tmpTwilightTint, twilightMix * 0.9);
        this.tmpFog.lerp(this.tmpTwilightTint, twilightMix * 0.72);
      }
    }

    this.tmpObs.setHex(map.obstacleColor);
    this.sunTint.lerp(this.tmpSun, dt * 3);
    this.skyDomeMat.uniforms.uFlightTime.value = this.flightTime;
    this.skyDomeMat.uniforms.uMist.value = this.quality === 'LOW' ? 0 : this.inVoid ? 0.06 : 0.18;
    this.skyDomeMat.uniforms.uEclipse.value = THREE.MathUtils.damp(
      this.skyDomeMat.uniforms.uEclipse.value,
      style === landscapes.VOID_ECLIPSE ? 1 : 0,
      4,
      dt,
    );

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(this.tmpSky, dt * 3.0);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(this.tmpFog, dt * 3.0);
    }
    (this.skyDomeMat.uniforms.uZenithColor.value as THREE.Color).lerp(this.tmpZenith, dt * 3.0);
    (this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).lerp(this.tmpFog, dt * 3.0);
    (this.skyDomeMat.uniforms.uSunGlowColor.value as THREE.Color).lerp(this.tmpSun, dt * 3.2);
    const sunElevY = (-14 + this.sunElevation * 94) / 455;
    (this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3).set(0, sunElevY, -1).normalize();

    this.groundMat.color.lerp(this.tmpGround, dt * 3.0);
    const desiredMap = this.monochromeModeActive ? this.monoTerrainTex : this.terrainTex;
    if (this.groundMat.map !== desiredMap) {
      this.groundMat.map = desiredMap;
      this.groundMat.needsUpdate = true;
    }
    this.mountainMat.color.lerp(this.tmpFog, dt * 2.5);
    this.cloudMat.color.setHex(0xffffff).lerp(this.tmpFog, 0.28).lerp(this.tmpSun, 0.12);
    this.obstacleMat.color.lerp(this.tmpObs, dt * 3.0);
    this.sunDiscMat.color.setHex(0xffffff).lerp(this.tmpSun, 0.12);
    this.sunHaloMat.color.lerp(this.tmpSun, dt * 3.5);
    this.sunCoronaMat.color.lerp(this.tmpSun, dt * 3.5);

    const bloomOn = Boolean(this.profile.bloomEnabled);
    this.sunCoronaSprite.visible = bloomOn;
    this.sunHalo.visible = bloomOn;
    const targetGlowStrength = bloomOn ? 0.54 : 0.0;
    const uGlow = this.skyDomeMat.uniforms.uSunGlowStrength;
    if (uGlow) {
      uGlow.value = THREE.MathUtils.damp(uGlow.value as number, targetGlowStrength, 6.0, dt);
    }
    const targetSunScale = this.monochromeModeActive ? 0.48 : 0.64;
    const curSunScale = THREE.MathUtils.damp(this.sunGroup.scale.x, targetSunScale, 3.0, dt);
    this.sunGroup.scale.setScalar(curSunScale);

    this.sunGroup.position.y = sunElevY * 455;
    this.sunLight.intensity = 0.65 + this.sunElevation * 1.35;
    this.hemiLight.intensity = 0.45 + this.sunElevation * 0.5;
  }

  private createMonoTerrainTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Subtle organic asphalt/desert speed streaks matching the smooth floor in the reference video
      ctx.fillStyle = '#aeb3ba';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) {
        const px = (i * 73 + (i % 7) * 19) % 256;
        const pw = 1 + (i % 4);
        const alpha = 0.012 + ((i * 29) % 10) * 0.0028;
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(52, 57, 64, ${alpha.toFixed(3)})`
            : `rgba(232, 236, 240, ${(alpha * 0.72).toFixed(3)})`;
        ctx.fillRect(px, 0, pw, 256);
      }
      ctx.fillStyle = '#40557b';
      for (let k = 0; k < 256; k += 32) {
        ctx.fillRect(k, 0, 1, 256);
        ctx.fillRect(0, k, 256, 1);
      }
      ctx.fillStyle = '#beffff';
      for (let k = 0; k < 256; k += 32) ctx.fillRect(k + 1, 4, 1, 16);
      // Faint fine concrete grain & sparse motion flecks
      for (let i = 0; i < 480; i++) {
        const px = (i * 97) % 256;
        const py = (i * 53) % 256;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 46, 52, 0.045)' : 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(px, py, 1, 18);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 12);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createTerrainTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#eee6d6';
      ctx.fillRect(0, 0, 256, 256);
      // Soft wind-blown sand ripples (no harsh bands that alias into dots at distance)
      for (let y = 0; y < 256; y += 2) {
        const wave = Math.sin((y / 256) * Math.PI * 6) * 0.5 + 0.5;
        ctx.fillStyle = `rgba(140, 122, 98, ${(0.03 + wave * 0.035).toFixed(3)})`;
        ctx.fillRect(0, y, 256, 2);
      }
      for (let i = 0; i < 900; i++) {
        const px = (i * 73) % 256;
        const py = (i * 137) % 256;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92,80,64,0.06)' : 'rgba(255,255,255,0.09)';
        ctx.fillRect(px, py, 3, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSunCoronaTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
      grad.addColorStop(0, 'rgba(255, 250, 215, 0.92)');
      grad.addColorStop(0.28, 'rgba(255, 200, 90, 0.55)');
      grad.addColorStop(0.65, 'rgba(249, 115, 22, 0.16)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createMountainRidgeGeometry(
    width: number,
    maxH: number,
    peaks: number,
  ): THREE.BufferGeometry {
    const verts: number[] = [];
    const step = width / peaks;
    for (let i = 0; i < peaks; i++) {
      const x0 = -width * 0.5 + i * step;
      const x1 = x0 + step * 0.5;
      const x2 = x0 + step;
      const h = maxH * (0.45 + Math.sin(i * 1.9 + 0.6) * 0.3 + (i % 2) * 0.22);
      const zDepth = 18 + (i % 2) * 8;
      // Front face
      verts.push(x0, 0, zDepth * 0.5, x2, 0, zDepth * 0.5, x1, h, 0);
      // Back face
      verts.push(x2, 0, -zDepth * 0.5, x0, 0, -zDepth * 0.5, x1, h, 0);
      // Left ridge flank
      verts.push(x0, 0, -zDepth * 0.5, x0, 0, zDepth * 0.5, x1, h, 0);
      // Right ridge flank
      verts.push(x2, 0, zDepth * 0.5, x2, 0, -zDepth * 0.5, x1, h, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  private addObstacleBlock(
    group: THREE.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    colliders?: ObstacleCollider[],
  ): void {
    let transforms = this.blockTransforms.get(group);
    if (!transforms) {
      transforms = [];
      this.blockTransforms.set(group, transforms);
    }
    transforms.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    if (colliders) {
      colliders.push({ ox: x, oz: z, w, h, d });
    }
  }

  private spawnObstacle(zPos: number, band: 'CENTER' | 'LEFT' | 'RIGHT' = 'CENTER'): void {
    const { regionIndex } = resolveActiveSector(this.profile.selectedMap, this.distance);
    const isMono = this.monochromeModeActive;
    const isFlank = band !== 'CENTER';

    const pool: ObstacleEntity['type'][] = isMono
      ? isFlank
        ? [
            'SKYLINE_CLUSTER',
            'SKYLINE_CLUSTER',
            'SKYLINE_CLUSTER',
            'MONOLITH',
            'SOLID_BLOCK',
            'SOLID_BLOCK',
          ]
        : [
            'MONOLITH',
            'MONOLITH',
            'SKYLINE_CLUSTER',
            'SKYLINE_CLUSTER',
            'SOLID_BLOCK',
            'SOLID_BLOCK',
            'ARCH',
            'MOVING_PILLAR',
            'TILTING_TOWER',
            'TUNNEL_ROOF',
          ]
      : regionIndex >= 3
        ? [
            'MONOLITH',
            'LOW_BARRIER',
            'MOVING_PILLAR',
            'TILTING_TOWER',
            'ARCH',
            'LASER',
            'ROLLING_SPHERE',
            'TUNNEL_ROOF',
            'ROGUE_DRONE',
          ]
        : regionIndex >= 2
          ? [
              'MONOLITH',
              'LOW_BARRIER',
              'MOVING_PILLAR',
              'ARCH',
              'LASER',
              'ROLLING_SPHERE',
              'ROGUE_DRONE',
            ]
          : ['MONOLITH', 'LOW_BARRIER', 'LASER', 'ROLLING_SPHERE', 'TUNNEL_ROOF', 'MONOLITH'];

    const type = pool[Math.floor(this.rng() * pool.length)];
    const group = new THREE.Group();
    const colliders: ObstacleCollider[] = [];

    let xPos: number;
    if (band === 'LEFT') {
      xPos = this.shipX - (68 + this.rng() * 165);
    } else if (band === 'RIGHT') {
      xPos = this.shipX + (68 + this.rng() * 165);
    } else {
      xPos = this.shipX + (this.rng() - 0.5) * (isMono ? 132 : 96);
      // Keep a clean open runway straight ahead right after launch
      if (zPos > -160 && Math.abs(xPos - this.shipX) < 12) {
        xPos += xPos >= this.shipX ? 15 : -15;
      }
    }

    let width = 4.2;
    let height = 14;
    let depth = 3.6;
    let rollSpeed = 0;

    if (type === 'SKYLINE_CLUSTER') {
      // Stepped monumental city-ruin cluster of 3–4 wide brutalist concrete blocks (fewer draw calls, wider horizon fill)
      const blockCount = isFlank ? 3 + Math.floor(this.rng() * 2) : 3;
      const specs: { bw: number; bh: number; bd: number }[] = [];
      let totalW = 0;
      let maxH = 0;
      let maxD = 0;
      const peakIdx = Math.floor(blockCount / 2);
      for (let b = 0; b < blockCount; b++) {
        const bw = (isFlank ? 8.5 : 4.4) + this.rng() * (isFlank ? 7.5 : 3.2);
        const distFromPeak = Math.abs(b - peakIdx);
        const basePeak = isFlank ? 19 + this.rng() * 17 : 14 + this.rng() * 10;
        const bh = Math.max(4.5, basePeak - distFromPeak * (3.2 + this.rng() * 2.2));
        const bd = (isFlank ? 7.5 : 4.4) + this.rng() * 4.5;
        specs.push({ bw, bh, bd });
        totalW += bw;
        if (bh > maxH) maxH = bh;
        if (bd > maxD) maxD = bd;
      }
      let cursorX = -totalW / 2;
      for (const s of specs) {
        const cx = cursorX + s.bw / 2;
        const cz = (this.rng() - 0.5) * 1.4;
        this.addObstacleBlock(group, s.bw, s.bh, s.bd, cx, s.bh / 2, cz, colliders);
        cursorX += s.bw;
      }
      width = totalW;
      height = maxH;
      depth = maxD;
    } else if (type === 'SOLID_BLOCK') {
      // Chunky brutalist concrete cube/slab matching the reference video foreground & midground
      width = (isFlank ? 13.5 : 6.0) + this.rng() * (isFlank ? 13.0 : 5.4);
      height = (isFlank ? 7.0 : 5.2) + this.rng() * (isFlank ? 9.5 : 5.8);
      depth = (isFlank ? 8.0 : 4.8) + this.rng() * (isFlank ? 6.5 : 4.2);
      this.addObstacleBlock(group, width, height, depth, 0, height / 2, 0, colliders);
    } else if (type === 'LOW_BARRIER') {
      width = 7.5;
      height = 1.85;
      depth = 2.0;
      this.addObstacleBlock(group, width, height, depth, 0, height / 2, 0, colliders);
      if (!isMono) {
        const stripe = new THREE.Mesh(this.unitBoxGeo, this.obstacleAccentMat);
        stripe.scale.set(width + 0.08, 0.25, depth + 0.08);
        stripe.position.y = height - 0.25;
        group.add(stripe);
      }
    } else if (type === 'LASER') {
      width = 9.2;
      height = 1.65;
      depth = 1.6;
      this.addObstacleBlock(group, 1.1, 4.4, 1.4, -4.3, 2.2, 0, colliders);
      this.addObstacleBlock(group, 1.1, 4.4, 1.4, 4.3, 2.2, 0, colliders);
      const beam = new THREE.Mesh(this.laserBeamGeo, this.laserBeamMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.y = 1.35;
      group.add(beam);
      colliders.push({ ox: 0, oz: 0, w: 8.4, h: 1.7, d: 1.0 });
    } else if (type === 'ROLLING_SPHERE') {
      width = 4.6;
      height = 4.6;
      depth = 4.6;
      rollSpeed = 2.8;
      const sphere = new THREE.Mesh(this.sphereBoulderGeo, this.boulderMat);
      sphere.position.y = 2.3;
      group.add(sphere);
      colliders.push({ ox: 0, oz: 0, w: 4.0, h: 4.4, d: 4.0 });
    } else if (type === 'TUNNEL_ROOF') {
      width = 12.4;
      height = 7.2;
      depth = 11.0;
      this.addObstacleBlock(group, 2.4, 7.2, depth, -5.0, 3.6, 0, colliders);
      this.addObstacleBlock(group, 2.4, 7.2, depth, 5.0, 3.6, 0, colliders);
      this.addObstacleBlock(group, 12.4, 2.6, depth, 0, 5.9, 0);
      {
        const warnStrip = new THREE.Mesh(this.unitBoxGeo, this.obstacleAccentMat);
        warnStrip.scale.set(7.6, 0.28, depth + 0.1);
        warnStrip.position.set(0, 4.65, 0);
        group.add(warnStrip);
      }
    } else if (type === 'ROGUE_DRONE') {
      width = 3.2;
      height = 2.4;
      depth = 3.6;
      rollSpeed = (this.rng() > 0.5 ? 1 : -1) * (10 + this.rng() * 8);
      const drone = new THREE.Group();
      const hull = new THREE.Mesh(this.droneHullGeo, this.obstacleMat);
      hull.rotation.x = Math.PI / 2;
      hull.position.y = 1.45;
      const coreGlow = new THREE.Mesh(this.unitBoxGeo, this.laserBeamMat);
      coreGlow.scale.set(2.8, 0.28, 0.7);
      coreGlow.position.y = 1.45;
      drone.add(hull, coreGlow);
      group.add(drone);
      colliders.push({ ox: 0, oz: 0, w: 2.8, h: 2.6, d: 3.2 });
    } else if (type === 'MOVING_PILLAR') {
      width = isMono ? 3.8 : 3.2;
      height = isMono ? 17.5 : 13.5;
      depth = isMono ? 3.8 : 3.2;
      this.addObstacleBlock(group, width, height, depth, 0, height / 2, 0, colliders);
      if (!isMono) {
        const beacon = new THREE.Mesh(this.unitBoxGeo, this.obstacleAccentMat);
        beacon.scale.set(width + 0.14, 0.45, depth + 0.14);
        beacon.position.y = 2.2;
        group.add(beacon);
      }
    } else if (type === 'TILTING_TOWER') {
      width = isMono ? 3.8 : 3.4;
      height = isMono ? 22 : 18;
      depth = isMono ? 3.8 : 3.4;
      if (isMono) {
        this.addObstacleBlock(group, width, height, depth, 0, height / 2, 0, colliders);
      } else {
        const spire = new THREE.Mesh(this.tiltingConeGeo, this.obstacleMat);
        spire.rotation.y = Math.PI / 4;
        spire.position.y = height / 2;
        group.add(spire);
        colliders.push({ ox: 0, oz: 0, w: width, h: height, d: depth });
      }
    } else if (type === 'ARCH') {
      width = 10.4;
      height = isMono ? 13.5 : 2.2;
      depth = isMono ? 3.8 : 2.4;
      this.addObstacleBlock(group, 2.4, 14, depth, -4.4, 7, 0, colliders);
      this.addObstacleBlock(group, 2.4, 14, depth, 4.4, 7, 0, colliders);
      this.addObstacleBlock(group, 11.2, 2.4, depth, 0, 12.8, 0);
      if (!isMono) {
        const sill = new THREE.Mesh(this.unitBoxGeo, this.obstacleAccentMat);
        sill.scale.set(6.4, 1.4, 1.2);
        sill.position.set(0, 0.7, 0);
        group.add(sill);
        colliders.push({ ox: 0, oz: 0, w: 6.4, h: 1.4, d: 1.2 });
      }
    } else {
      // MONOLITH: sleek tall brutalist concrete tower
      width = (isFlank ? 6.2 : 3.8) + this.rng() * (isFlank ? 5.2 : 3.0);
      height = (isFlank ? 22 : 18) + this.rng() * 18;
      depth = (isFlank ? 5.5 : 3.8) + this.rng() * 3.0;
      this.addObstacleBlock(group, width, height, depth, 0, height / 2, 0, colliders);
    }

    // Ground directional shadow strip stretched toward +Z
    const shadowMesh = new THREE.Mesh(this.shadowPlaneGeo, this.shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    group.add(shadowMesh);

    group.position.set(xPos, 0, zPos);
    this.scene.add(group);
    this.obstacles.push({
      group,
      shadowMesh,
      type,
      baseX: xPos,
      width,
      height,
      depth,
      colliders,
      phase: this.rng() * Math.PI * 2,
      rollSpeed,
      tilted: false,
      glanced: false,
    });
  }

  private activateVoidWarp(isEmergencyRescue: boolean): void {
    this.inVoid = true;
    this.voidTimer = isEmergencyRescue ? 9.0 : 9.5;
    this.invulnerableTimer = Math.max(this.invulnerableTimer, 1.8);
    const activeStats = getActiveShipStats(this.profile);
    this.boostTimer = Math.max(this.boostTimer, activeStats.boostDuration * 0.92);
    this.score += 600 * this.multiplier;
    this.runCredits += 60;
    this.sound.playPickup('portal');
    this.callbacks.onContractAdvance('portals', 1);
    this.callbacks.onCallout(
      isEmergencyRescue ? 'EMERGENCY PORTAL RESCUE!' : 'VOID PORTAL WARP!',
      'text-purple-300 font-black',
    );
    this.tmpVec.copy(this.playerGroup.position);
    this.spawnExplosion(this.tmpVec, 0xc084fc, 22);
    this.emitTelemetry(true);
  }

  private spawnCollectibleRow(zPos: number): void {
    const roll = this.rng();
    const xBase = this.shipX + (this.rng() - 0.5) * 78;

    if (roll < 0.62) {
      // Spawn a crisp line of 3-5 glowing Tris just like Race The Sun
      const count = 3 + Math.floor(this.rng() * 3);
      const drift = (this.rng() - 0.5) * 3.2;
      for (let i = 0; i < count; i++) {
        this.addCollectible('TRI', xBase + i * drift, 0, zPos - i * 8);
      }
    } else if (roll < 0.86) {
      this.addCollectible('BOOST', xBase, 0, zPos);
    } else if (roll < 0.94) {
      this.addCollectible('SHIELD', xBase, 0, zPos);
    } else if (!this.inVoid) {
      this.addCollectible('PORTAL', xBase, 0, zPos);
    }
  }

  private addCollectible(
    type: CollectibleEntity['type'],
    xPos: number,
    yOffset: number,
    zPos: number,
  ): void {
    const group = new THREE.Group();
    let spinNode: THREE.Object3D | undefined;

    if (type === 'TRI') {
      spinNode = new THREE.Object3D();
      spinNode.position.y = 1.6 + yOffset;
    } else if (type === 'BOOST') {
      const ring = new THREE.Mesh(this.boostRingGeo, this.boostMat);
      ring.position.y = 1.65 + yOffset;
      const core = new THREE.Mesh(this.boostCoreGeo, this.boostMat);
      core.position.y = 1.65 + yOffset;
      group.add(ring, core);
    } else if (type === 'JUMP') {
      const arrow = new THREE.Mesh(this.jumpArrowGeo, this.jumpItemMat);
      arrow.position.y = 1.5 + yOffset;
      group.add(arrow);
    } else if (type === 'SHIELD') {
      const orb = new THREE.Mesh(this.shieldOrbGeo, this.shieldItemMat);
      orb.layers.enable(1);
      orb.position.y = 1.5 + yOffset;
      group.add(orb);
    } else {
      const ring = new THREE.Mesh(this.portalRingGeo, this.portalItemMat);
      ring.position.y = 2.6 + yOffset;
      group.add(ring);
    }

    group.position.set(xPos, 0, zPos);
    this.scene.add(group);
    this.collectibles.push({ group, type, spinNode });
  }

  private getExplosionMat(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.explosionMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.explosionMatCache.set(colorHex, mat);
    }
    return mat;
  }

  private trimParticleBudget(): void {
    while (this.particles.length > this.maxActiveParticles) {
      const old = this.particles.shift()!;
      this.scene.remove(old.mesh);
      if (old.fadeMat) old.fadeMat.dispose();
      if (old.extraMats) {
        for (const em of old.extraMats) em.dispose();
      }
    }
  }

  private spawnTriShatter(pos: THREE.Vector3): void {
    const centerY = pos.y + 1.55;

    // 1. Bright pure-white central flash sphere (shared geo)
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const flashMesh = new THREE.Mesh(this.flashSphereGeo, flashMat);
    flashMesh.position.set(pos.x, centerY, pos.z);
    this.scene.add(flashMesh);
    this.particles.push({
      mesh: flashMesh,
      vel: new THREE.Vector3(0, 0.25, 0),
      life: 0.34,
      maxLife: 0.34,
      expandRate: 7.5,
      fadeMat: flashMat,
      baseOpacity: 0.96,
    });

    // 2. Expanding bright cyan circular halo ring facing the camera (+Z) (shared geo)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x9ef7ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.burstRingGeo, ringMat);
    ring.position.set(pos.x, centerY, pos.z + 0.1);
    this.scene.add(ring);
    this.particles.push({
      mesh: ring,
      vel: new THREE.Vector3(0, 0.2, 0),
      life: 0.46,
      maxLife: 0.46,
      expandRate: 9.2,
      fadeMat: ringMat,
      baseOpacity: 0.9,
    });

    // 3. Burst of 10 translucent cyan glass triangle shards with bright white-cyan edges (shared geo!)
    const shardCount = 10;
    for (let i = 0; i < shardCount; i++) {
      const shardMat = new THREE.MeshBasicMaterial({
        color: 0x62eeff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0xe6feff,
        transparent: true,
        opacity: 0.98,
      });

      const shardGroup = new THREE.Group();
      const triMesh = new THREE.Mesh(this.triShardGeo, shardMat);
      const triEdges = new THREE.LineSegments(this.triShardEdgeGeo, edgeMat);
      shardGroup.add(triMesh, triEdges);
      shardGroup.scale.set(0.7 + Math.random() * 0.95, 0.85 + Math.random() * 1.1, 1);
      shardGroup.position.set(
        pos.x + (Math.random() - 0.5) * 1.0,
        centerY + (Math.random() - 0.5) * 0.9,
        pos.z + (Math.random() - 0.5) * 0.8,
      );
      shardGroup.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      this.scene.add(shardGroup);

      const angle = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = 7.5 + Math.random() * 12.5;
      const life = 0.58 + Math.random() * 0.28;
      this.particles.push({
        mesh: shardGroup,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          Math.sin(angle) * speed * 0.72 + 2.6,
          (Math.random() - 0.35) * 10,
        ),
        life,
        maxLife: life,
        fadeMat: shardMat,
        baseOpacity: 0.42,
        extraMats: [edgeMat],
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
        ),
      });
    }
    this.trimParticleBudget();
  }

  private spawnExplosion(
    pos: THREE.Vector3,
    colorHex = 0x00e5ff,
    count = 14,
    speedScale = 1,
    sizeScale = 1.35,
    gravity = 0,
  ): void {
    const mat = this.getExplosionMat(colorHex);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(sizeScale * (0.7 + Math.random() * 0.7));
      this.scene.add(mesh);
      const life = 0.65 + Math.random() * 0.42;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 24 * speedScale,
          (Math.random() * 14 + 2.0) * speedScale,
          (Math.random() - 0.5) * 22 * speedScale,
        ),
        life,
        maxLife: life,
        gravity: gravity > 0 ? gravity : undefined,
      });
    }
    this.trimParticleBudget();
  }

  private spawnShipWreckage(
    pos: THREE.Vector3,
    hullColors: number[],
    edgeHex: number,
    count = 14,
  ): void {
    for (let i = 0; i < count; i++) {
      const shardMat = new THREE.MeshBasicMaterial({
        color: hullColors[i % hullColors.length],
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const edgeMat = new THREE.LineBasicMaterial({
        color: edgeHex,
        transparent: true,
        opacity: 0.98,
      });
      const shardGroup = new THREE.Group();
      const triMesh = new THREE.Mesh(this.triShardGeo, shardMat);
      const triEdges = new THREE.LineSegments(this.triShardEdgeGeo, edgeMat);
      shardGroup.add(triMesh, triEdges);
      shardGroup.scale.set(0.95 + Math.random() * 1.45, 1.1 + Math.random() * 1.55, 1);
      shardGroup.position.set(
        pos.x + (Math.random() - 0.5) * 1.6,
        Math.max(0.6, pos.y + (Math.random() - 0.3) * 1.2),
        pos.z + (Math.random() - 0.5) * 1.2,
      );
      shardGroup.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      this.scene.add(shardGroup);

      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const horizSpeed = 8.5 + Math.random() * 15.5;
      const life = 0.95 + Math.random() * 0.45;
      this.particles.push({
        mesh: shardGroup,
        vel: new THREE.Vector3(
          Math.cos(angle) * horizSpeed,
          7.5 + Math.random() * 11.5,
          Math.sin(angle) * horizSpeed * 0.65 - 2.5,
        ),
        life,
        maxLife: life,
        fadeMat: shardMat,
        baseOpacity: 0.95,
        extraMats: [edgeMat],
        gravity: 24,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
        ),
      });
    }
    this.trimParticleBudget();
  }

  private spawnShockwave(
    pos: THREE.Vector3,
    colorHex: number,
    maxLife = 0.85,
    expandRate = 11.5,
    emp = false,
  ): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.shockRingGeo, ringMat);
    if (emp) ring.layers.enable(1);
    ring.position.copy(pos);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    this.particles.push({
      mesh: ring,
      vel: new THREE.Vector3(0, 0.4, 0),
      life: maxLife,
      maxLife,
      expandRate,
      fadeMat: ringMat,
    });

    const coreMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this.shockCoreGeo, coreMat);
    if (emp) core.layers.enable(1);
    core.position.copy(pos);
    this.scene.add(core);
    this.particles.push({
      mesh: core,
      vel: new THREE.Vector3(0, 0.2, 0),
      life: maxLife * 0.72,
      maxLife: maxLife * 0.72,
      expandRate: expandRate * 0.45,
      fadeMat: coreMat,
    });
    this.trimParticleBudget();
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.gravity) {
        p.vel.y -= p.gravity * dt;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.gravity && p.mesh.position.y < 0.28) {
        p.mesh.position.y = 0.28;
        p.vel.y = Math.abs(p.vel.y) * 0.36;
        p.vel.x *= 0.78;
        p.vel.z *= 0.78;
      }
      if (p.rotVel) {
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
      }
      p.life -= dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      if (p.expandRate) {
        p.mesh.scale.addScalar(p.expandRate * dt);
        if (p.fadeMat) {
          p.fadeMat.opacity = ratio * (p.baseOpacity ?? 0.9);
        }
      } else if (p.rotVel) {
        if (p.fadeMat) {
          p.fadeMat.opacity = ratio * (p.baseOpacity ?? 0.42);
        }
        if (p.extraMats) {
          for (const em of p.extraMats) {
            (em as THREE.LineBasicMaterial).opacity = ratio * 0.98;
          }
        }
      } else {
        p.mesh.scale.multiplyScalar(Math.pow(0.18, dt));
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        if (p.fadeMat) p.fadeMat.dispose();
        if (p.extraMats) {
          for (const em of p.extraMats) em.dispose();
        }
        this.particles.splice(i, 1);
      }
    }
  }

  private removeObstacleAt(index: number): void {
    const obs = this.obstacles[index];
    this.scene.remove(obs.group);
    this.obstacles.splice(index, 1);
  }

  private removeCollectibleAt(index: number): void {
    const col = this.collectibles[index];
    this.scene.remove(col.group);
    this.collectibles.splice(index, 1);
  }

  private clearParticles(): void {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      if (p.fadeMat) p.fadeMat.dispose();
      if (p.extraMats) {
        for (const em of p.extraMats) em.dispose();
      }
    }
    this.particles = [];
  }

  private clearWorldEntities(): void {
    while (this.obstacles.length > 0) this.removeObstacleAt(this.obstacles.length - 1);
    while (this.collectibles.length > 0) this.removeCollectibleAt(this.collectibles.length - 1);
    this.clearParticles();
  }

  private triggerCrashVisual(pos: THREE.Vector3, fxId: CrashFxId): void {
    const fxSpec = CRASH_FX_CATALOG.find((c) => c.id === fxId) || CRASH_FX_CATALOG[0];
    this.sound.playCrashFx(fxId);

    // 1. Crisp radiant white-hot impact flash (fast punchy flare matching Race The Sun)
    const flashMat = new THREE.MeshBasicMaterial({
      color: fxId === 'BLACK_HOLE' ? 0xe9d5ff : 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashMesh = new THREE.Mesh(this.flashSphereGeo, flashMat);
    flashMesh.position.set(pos.x, Math.max(1.5, pos.y + 0.35), pos.z);
    flashMesh.scale.setScalar(1.05);
    this.scene.add(flashMesh);
    this.particles.push({
      mesh: flashMesh,
      vel: new THREE.Vector3(0, 0.5, 0),
      life: 0.28,
      maxLife: 0.28,
      expandRate: 6.8,
      fadeMat: flashMat,
      baseOpacity: 0.96,
    });

    // 2. Sleek expanding horizontal blast wave hugging the floor (zero ground clipping!)
    const haloColor =
      fxId === 'BLACK_HOLE'
        ? 0xa855f7
        : fxId === 'BLACK_GOO'
          ? 0x38bdf8
          : fxId === 'NUKE'
            ? 0xfef08a
            : 0xffb703;
    const haloMat = new THREE.MeshBasicMaterial({
      color: haloColor,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloRing = new THREE.Mesh(this.burstRingGeo, haloMat);
    haloRing.position.set(pos.x, 0.28, pos.z);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.scale.setScalar(0.85);
    this.scene.add(haloRing);
    this.particles.push({
      mesh: haloRing,
      vel: new THREE.Vector3(0, 0.08, 0),
      life: 0.58,
      maxLife: 0.58,
      expandRate: 13.5,
      fadeMat: haloMat,
      baseOpacity: 0.78,
    });

    // 3. Shockwave ring, fireball core, fiery debris & flying hull wreckage shards
    if (fxId === 'NUKE') {
      this.spawnShockwave(pos, 0xfef08a, 1.0, 14.5);
      this.spawnExplosion(pos, 0xffffff, 22, 1.25, 2.05, 14);
      this.spawnExplosion(pos, 0xfbbf24, 22, 1.05, 1.85, 18);
      this.spawnShipWreckage(pos, [0xffffff, 0xfef08a, 0x334155, 0xf97316], 0xffffff, 16);
    } else if (fxId === 'BLACK_HOLE') {
      this.spawnShockwave(pos, 0x8b5cf6, 0.92, 11);
      this.spawnExplosion(pos, 0x7c3aed, 22, 1.05, 1.85, 8);
      this.spawnExplosion(pos, 0x090d16, 16, 0.72, 2.0, 6);
      this.spawnShipWreckage(pos, [0x1e1b4b, 0x7c3aed, 0xe2e8f0], 0xc4b5fd, 14);
    } else if (fxId === 'BLACK_GOO') {
      this.spawnShockwave(pos, 0x38bdf8, 0.85, 9.8);
      this.spawnExplosion(pos, 0x0f172a, 24, 0.95, 1.95, 22);
      this.spawnExplosion(pos, 0x38bdf8, 14, 0.88, 1.65, 16);
      this.spawnShipWreckage(pos, [0x0f172a, 0x334155, 0x38bdf8], 0x7dd3fc, 14);
    } else {
      this.spawnShockwave(pos, fxSpec.primaryHex, 0.85, 11.5);
      this.spawnExplosion(pos, 0xff5a00, 20, 1.15, 1.95, 18);
      this.spawnExplosion(pos, 0xfef08a, 16, 1.25, 1.45, 12);
      this.spawnExplosion(pos, 0x334155, 10, 0.9, 1.75, 24);
      this.spawnShipWreckage(pos, [0xf8fafc, 0x94a3b8, 0x22d3ee, 0xff7b00], 0xfef9c3, 14);
    }
    this.trimParticleBudget();
  }

  triggerCrashFxPreview(fxId: CrashFxId): void {
    this.sound.init();
    this.clearParticles();
    this.tmpVec.copy(this.playerGroup.position);
    this.triggerCrashVisual(this.tmpVec, fxId);
    this.renderFrame();
  }

  clearHangarParticles(): void {
    if (this.particles.length === 0) return;
    this.clearParticles();
    if (this.mode === 'MENU') {
      this.renderFrame();
    }
  }

  private endGame(reasonText: string, immediateReveal = false): void {
    this.endReason = reasonText;
    this.nitroLatched = false;
    this.keys.nitro = false;
    this.playerGroup.visible = false;
    this.contactShadow.visible = false;
    this.sound.setEngineTelemetry(0, false, false);
    this.shakeIntensity = 1.65;
    triggerHaptic(this.profile.haptics, [60, 50, 120]);
    this.tmpVec.copy(this.playerGroup.position);
    this.triggerCrashVisual(this.tmpVec, this.profile.selectedCrashFx || 'DEFAULT');

    this.crashElapsed = 0;
    const offerRevive = shouldOfferRevive(this.hasRevivedThisRun);
    if (!immediateReveal) {
      // Let players clearly see & hear the ship explode before the Revive/GameOver overlay appears
      this.pendingEndMode = offerRevive ? 'REVIVE_PROMPT' : 'GAMEOVER';
      this.pendingEndTimer = 0.85;
      return;
    }

    this.pendingEndMode = 'NONE';
    this.pendingEndTimer = 0;
    if (offerRevive) {
      this.mode = 'REVIVE_PROMPT';
      this.emitTelemetry(true);
      return;
    }

    this.finalizeGameOver(reasonText);
  }

  private finalizeGameOver(reasonText: string): void {
    this.mode = 'GAMEOVER';
    const finalScore = Math.floor(this.score);
    const isNewRecord = finalScore > this.profile.highScore;
    this.isNewRecord = isNewRecord;
    const stats = getActiveShipStats(this.profile, this.profile.selectedShip);
    const rawXp = Math.max(40, Math.round(this.distance * 0.08 + this.runTris * 15));
    const xpEarned = Math.round(rawXp * stats.xpMultiplier);

    this.callbacks.onRunComplete({
      gameMode: this.gameMode,
      seed: this.dailySeedKey,
      score: finalScore,
      distance: Math.floor(this.distance),
      runCredits: Math.floor(this.runCredits),
      runTris: this.runTris,
      xpEarned,
      reason: reasonText,
      isNewRecord,
    });
    this.emitTelemetry(true);
  }

  skipRevive(): void {
    if (this.mode !== 'REVIVE_PROMPT') return;
    this.finalizeGameOver(this.endReason);
  }

  reviveRun(): boolean {
    if (this.mode !== 'REVIVE_PROMPT') return false;
    this.hasRevivedThisRun = true;
    this.mode = 'PLAYING';
    this.playerGroup.visible = true;
    this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
    this.invulnerableTimer = 3.0;
    this.shipY = CONFIG.hoverHeight;
    this.shipVelY = 0;
    this.shipVelX = 0;
    this.isJumping = false;
    this.sunElevation = Math.max(this.sunElevation, 0.56);
    this.solarBattery = Math.max(this.solarBattery, 88);
    this.jumpCharges = 0;
    this.crashElapsed = 0;
    this.pendingEndMode = 'NONE';
    this.pendingEndTimer = 0;
    this.camRollCurrent = 0;
    this.lastTime = performance.now();

    // Clear nearby obstacles cleanly so craft launches back into safe daylight
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      if (this.obstacles[i].group.position.z > -145) {
        this.spawnExplosion(this.obstacles[i].group.position, 0x38bdf8, 10);
        this.removeObstacleAt(i);
      }
    }

    this.sound.playPickup('portal');
    triggerHaptic(this.profile.haptics, [20, 30, 20]);
    this.callbacks.onCallout('SOLAR CRAFT REVIVED!', 'text-cyan-300 font-black');
    this.emitTelemetry(true);
    return true;
  }

  triggerOutPrompt(reason = 'SOLAR CRAFT SHATTERED', immediateReveal = true): void {
    if (this.mode !== 'PLAYING' || this.pendingEndMode !== 'NONE') return;
    this.endGame(reason, immediateReveal);
  }

  private emitTelemetry(_force = false): void {
    const { map, regionIndex } = resolveActiveSector(this.profile.selectedMap, this.distance);
    const regionProgress = (this.distance % CONFIG.regionLengthMeters) / CONFIG.regionLengthMeters;

    this.callbacks.onTelemetry({
      mode: this.mode,
      runIntroPhase: this.runIntroPhase,
      introFlashOpacity: this.introFlashOpacity,
      tutorialPhase: this.tutorialPhase,
      tutorialTrisLeft: this.tutorialTrisLeft,
      tutorialSteerActive: this.tutorialSteerActive,
      worldRevealProgress: this.worldRevealProgress,
      gameMode: this.gameMode,
      cameraMode: CAMERA_MODES[this.cameraModeIdx],
      quality: this.quality,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      runCredits: Math.floor(this.runCredits),
      speedKmh: Math.round(this.speed * 0.48 * 3.6),
      multiplier: this.multiplier,
      trisInSet: this.trisInSet,
      runTris: this.runTris,
      sunElevation: this.sunElevation,
      solarBattery: this.solarBattery,
      inShadow: this.inShadow,
      inVoid: this.inVoid,
      voidTimer: this.voidTimer,
      jumpCharges: this.jumpCharges,
      maxJumpCharges: this.maxJumpCharges,
      portalCharges: this.portalCharges,
      isBoosting: this.boostTimer > 0 || this.keys.nitro || this.nitroLatched,
      isCloaked: this.profile.selectedAbility === 'CLOAK' && this.abilityActiveTimer > 0,
      shieldCharges: this.shieldCharges,
      maxShieldCharges: this.maxShieldCharges,
      abilityCooldown: this.abilityCooldown,
      abilityMaxCooldown: this.abilityMaxCooldown,
      abilityActiveTimer: this.abilityActiveTimer,
      activeBiomeName: this.inVoid
        ? 'VOID DIMENSION'
        : this.gameMode === 'APOCALYPSE'
          ? 'APOCALYPSE'
          : regionIndex >= 5
            ? `${map.name} · LABYRINTH`
            : map.name,
      regionIndex,
      regionProgress,
      dailySeedKey: this.dailySeedKey,
      endReason: this.endReason,
      isNewRecord: this.isNewRecord,
      gyroAngle: this.gyroCurrentAngle,
      isNitroLatched: this.nitroLatched,
      fps: this.fpsSmoothed,
      portalAhead: this.portalAheadActive
        ? { active: true, normX: this.portalAheadNormX }
        : { active: false, normX: 0.5 },
    });
  }

  // ==================== PUBLIC CONTROLS & API ====================

  updateProfile(nextProfile: PlayerProfile): void {
    const shipChanged = nextProfile.selectedShip !== this.profile.selectedShip;
    const liveryChanged = nextProfile.selectedLivery !== this.profile.selectedLivery;
    const trailChanged = nextProfile.selectedTrail !== this.profile.selectedTrail;
    const decalsChanged =
      nextProfile.selectedDecalOne !== this.profile.selectedDecalOne ||
      nextProfile.selectedDecalTwo !== this.profile.selectedDecalTwo;
    const themeChanged = nextProfile.selectedHomeTheme !== this.profile.selectedHomeTheme;

    const gfxChanged =
      nextProfile.effects !== this.profile.effects ||
      nextProfile.renderScale !== this.profile.renderScale ||
      nextProfile.shadowsEnabled !== this.profile.shadowsEnabled ||
      nextProfile.bloomEnabled !== this.profile.bloomEnabled ||
      (nextProfile.qualityPreset && nextProfile.qualityPreset !== this.quality);

    const camChanged =
      nextProfile.cameraMode && nextProfile.cameraMode !== CAMERA_MODES[this.cameraModeIdx];

    this.profile = nextProfile;

    if (camChanged && nextProfile.cameraMode) {
      const nextIdx = CAMERA_MODES.indexOf(nextProfile.cameraMode);
      if (nextIdx >= 0) this.cameraModeIdx = nextIdx;
    }
    if (liveryChanged) {
      applyLiveryColors(this.shipMaterials, nextProfile.selectedLivery);
    }
    if (trailChanged) {
      applyTrailColors(this.shipMaterials, nextProfile.selectedTrail);
    }
    if (themeChanged) {
      this.hangarTunnel.applyTheme(nextProfile.selectedHomeTheme);
    }
    if (gfxChanged) {
      this.applyQuality(nextProfile.qualityPreset || this.quality);
    }
    if (!nextProfile.shadowsEnabled) {
      this.contactShadow.visible = false;
      this.obstacles.forEach((o) => {
        o.shadowMesh.visible = false;
      });
      this.cloudClusters.forEach((c) => {
        c.shadowMesh.visible = false;
      });
    } else if (this.mode === 'MENU' && this.menuView !== 'SPLASH') {
      this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
    }

    if (
      (shipChanged || trailChanged || decalsChanged) &&
      (this.mode !== 'MENU' || this.menuView === 'CUSTOMIZE' || this.menuView === 'MAIN')
    ) {
      const targetShip = this.mode === 'MENU' ? this.previewShipId : nextProfile.selectedShip;
      this.shipParts = buildPlayerHoverJet(this.shipMeshGroup, this.shipMaterials, targetShip, {
        trailId: nextProfile.selectedTrail,
        decalOne: nextProfile.selectedDecalOne,
        decalTwo: nextProfile.selectedDecalTwo,
      });
    }
  }

  private syncMenuViewScene(): void {
    const isPortrait = this.camera.aspect < 1;
    this.skyDome.visible = false;
    this.groundMesh.visible = false;
    this.sunGroup.visible = false;
    this.birdFlockGroup.visible = false;
    this.dustField.visible = false;
    this.hangarPlatformGroup.visible = false;
    this.cloudClusters.forEach((c) => {
      c.group.visible = false;
      c.shadowMesh.visible = false;
    });
    this.mountainRidges.forEach((m) => (m.visible = false));
    this.shieldBubble.visible = false;

    if (this.menuView === 'SPLASH') {
      this.hangarTunnel.step(0, 0, 'SPLASH');
      this.scene.background = new THREE.Color(0x030208);
      this.contactShadow.visible = false;
      this.playerGroup.position.set(0, 0.25, 0.4);
      this.playerGroup.rotation.set(0.72, 0.18, -0.14);
      this.camera.position.set(0, -1.6, 8.2);
      this.camera.lookAt(0, 1.8, -4.5);
    } else {
      const theme =
        HOME_THEMES_CATALOG.find((t) => t.id === this.profile.selectedHomeTheme) ||
        HOME_THEMES_CATALOG[0];
      this.hangarTunnel.step(0, 0, 'TUNNEL');
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(theme.floorHex);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(theme.portalHex);
      }
      this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
      this.playerGroup.position.set(0, isPortrait ? 1.55 : 1.45, 0);
      this.playerGroup.rotation.set(0, 0, 0);
      this.camera.position.set(0, isPortrait ? 3.2 : 2.55, isPortrait ? 10.6 : 8.2);
      this.camera.lookAt(0, isPortrait ? 0.65 : 1.1, -22);
    }
  }

  setMenuView(view: MenuView): void {
    const wasSplash = this.menuView === 'SPLASH';
    this.menuView = view;
    if (this.mode === 'MENU') {
      if (wasSplash && view === 'MAIN') {
        this.lobbyEntryTimer = 1.05;
      }
      this.syncMenuViewScene();
      if (this.lobbyEntryTimer > 0) {
        this.camera.position.z += 7.5;
        this.camera.position.y += 1.6;
        this.playerGroup.position.z = -5.5;
      }
      this.renderFrame();
    }
  }

  setHangarCameraPreset(preset: HangarCameraPreset): void {
    this.hangarCameraPreset = preset;
  }

  cycleHangarCameraPreset(): HangarCameraPreset {
    const order: HangarCameraPreset[] = ['CHASE', 'TOP', 'ORBIT'];
    const next = order[(order.indexOf(this.hangarCameraPreset) + 1) % order.length];
    this.hangarCameraPreset = next;
    return next;
  }

  setGameMode(gm: GameMode): void {
    this.gameMode = gm;
    this.emitTelemetry(true);
  }

  setPreviewShip(shipId: ShipId): void {
    this.previewShipId = shipId;
    this.shipParts = buildPlayerHoverJet(this.shipMeshGroup, this.shipMaterials, shipId, {
      trailId: this.profile.selectedTrail,
      decalOne: this.profile.selectedDecalOne,
      decalTwo: this.profile.selectedDecalTwo,
    });
  }

  setLivery(liveryId: LiveryId): void {
    applyLiveryColors(this.shipMaterials, liveryId);
  }

  setTrail(trailId: TrailId): void {
    applyTrailColors(this.shipMaterials, trailId);
    this.shipParts = buildPlayerHoverJet(
      this.shipMeshGroup,
      this.shipMaterials,
      this.mode === 'MENU' ? this.previewShipId : this.profile.selectedShip,
      {
        trailId,
        decalOne: this.profile.selectedDecalOne,
        decalTwo: this.profile.selectedDecalTwo,
      },
    );
  }

  setHomeTheme(themeId: HomeThemeId): void {
    this.hangarTunnel.applyTheme(themeId);
  }

  applyQuality(q: QualityPreset): void {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    const scaleMult = (this.profile.renderScale || 100) / 100;
    let targetRatio = 1;
    if (this.isSoftwareGl) {
      targetRatio = 1;
    } else if (q === 'LOW') {
      targetRatio = Math.max(0.5, 0.85 * scaleMult);
    } else if (q === 'MOBILE_HIGH') {
      targetRatio = Math.max(0.5, Math.min(dpr, 1.25) * scaleMult);
    } else if (q === 'HIGH') {
      targetRatio = Math.max(0.5, Math.min(dpr, 1.5) * scaleMult);
    } else {
      targetRatio = Math.max(0.5, Math.min(dpr, 1.75) * scaleMult);
    }
    const limited = this.isSoftwareGl || window.matchMedia('(pointer: coarse)').matches;
    this.budget = graphicsBudget(q, this.profile, limited);
    this.baseRatio = limited ? Math.min(targetRatio, 1.15) : targetRatio;
    this.pacing = new FrameBudget();
    this.renderer.setPixelRatio(this.baseRatio);
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height, false);

    const bloomOn = Boolean(this.profile.bloomEnabled);
    this.sunCoronaSprite.visible = bloomOn;
    this.sunHalo.visible = bloomOn;
    this.sunCoronaMat.opacity = bloomOn ? 0.88 : 0.0;
    this.sunHaloMat.opacity = bloomOn ? 0.42 : 0.0;
    if (this.skyDomeMat.uniforms.uSunGlowStrength) {
      this.skyDomeMat.uniforms.uSunGlowStrength.value = bloomOn
        ? this.monochromeModeActive
          ? 0.24
          : 1.0
        : 0.0;
    }
    this.emitTelemetry(true);
  }

  cycleQuality(dir: -1 | 1 = 1): QualityPreset {
    const order: QualityPreset[] = ['LOW', 'MOBILE_HIGH', 'HIGH', 'ULTRA'];
    const idx = Math.max(0, order.indexOf(this.quality));
    const next = order[(idx + dir + order.length) % order.length];
    this.applyQuality(next);
    return next;
  }

  cycleCamera(dir: -1 | 1 = 1): CameraMode {
    this.cameraModeIdx = (this.cameraModeIdx + dir + CAMERA_MODES.length) % CAMERA_MODES.length;
    this.emitTelemetry(true);
    return CAMERA_MODES[this.cameraModeIdx];
  }

  private buildIntroHouseLandmark(): THREE.Group {
    const group = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x6f737a,
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x5c6066,
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x26292e });

    const bodyGeo = new THREE.BoxGeometry(3.8, 2.75, 4.8);
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.y = 1.375;
    const bodyEdges = new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeo), edgeMat);
    bodyEdges.position.y = 1.375;

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-2.15, 0);
    roofShape.lineTo(2.15, 0);
    roofShape.lineTo(0, 1.95);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 5.2, bevelEnabled: false });
    roofGeo.translate(0, 0, -2.6);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 2.72;
    const roofEdges = new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo), edgeMat);
    roofEdges.position.y = 2.72;

    // Long crisp diagonal shadow stretching toward lower-left (-X, +Z) matching video
    const houseShadowMat = new THREE.MeshBasicMaterial({
      color: 0x1e2024,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(4.4, 24);
    const shadow = new THREE.Mesh(shadowGeo, houseShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.rotation.z = -0.58;
    shadow.position.set(-5.8, 0.03, 9.5);

    group.rotation.y = 0.42;
    group.add(shadow, body, bodyEdges, roof, roofEdges);
    return group;
  }

  private reattachIntroContrails(): void {
    this.introContrails.forEach((ribbon) => {
      if (ribbon.parent !== this.shipMeshGroup) {
        this.shipMeshGroup.add(ribbon);
      }
      ribbon.visible = this.mode === 'PLAYING' && this.monochromeModeActive;
    });
  }

  private spawnTutorialTrisBatch(): void {
    const offsets = [-6, 6, -12, 0, 12, -5, 7];
    offsets.forEach((xOff, idx) => {
      this.addCollectible('TRI', this.shipX + xOff, 0, -105 - idx * 38);
    });
  }

  private spawnInitialRunEntities(): void {
    const step = this.monochromeModeActive ? 42 : 46;
    for (let z = -115; z >= -410; z -= step) {
      this.spawnObstacle(z, 'CENTER');
      if (this.monochromeModeActive) {
        if (this.rng() < 0.55) this.spawnObstacle(z - 18, 'CENTER');
        this.spawnObstacle(z - 6, 'LEFT');
        this.spawnObstacle(z - 12, 'RIGHT');
      } else {
        this.spawnObstacle(z - 8, 'LEFT');
        this.spawnObstacle(z - 12, 'RIGHT');
      }
      if (this.rng() < 0.72) this.spawnCollectibleRow(z - 16);
    }
  }

  skipTutorial(): void {
    if (this.mode !== 'PLAYING') return;
    if (this.tutorialPhase === 'DONE' && this.runIntroPhase === 'DONE') return;
    this.runIntroPhase = 'DONE';
    this.introFlashOpacity = 0;
    this.introHouseGroup.visible = false;
    this.playerGroup.visible = true;
    this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
    this.camera.rotation.z = 0;
    this.tutorialPhase = 'DONE';
    this.tutorialSteerActive = 'NONE';
    this.worldRevealProgress = 1;
    this.monochromeModeActive = this.gameMode === 'ENDLESS';
    this.callbacks.onTutorialComplete?.();
    if (this.obstacles.length === 0) {
      this.spawnInitialRunEntities();
    }
    this.emitTelemetry(true);
  }

  startGame(options?: {
    skipIntro?: boolean;
    forceTutorial?: boolean;
    pinIntroAt?: number;
    startAtTutorial?: boolean;
  }): void {
    this.sound.init();
    this.clearWorldEntities();

    this.world.reset();
    this.skyDomeMat.uniforms.uEclipse.value = 0;
    this.flightTime = 0;
    this.passChain = 0;
    this.lastPass = -Infinity;
    this.dailySeedKey = getDailySeedKey();
    this.sceneryRandom = createSeededRng('sky:' + this.dailySeedKey);
    this.birdTimer = 14;
    this.birdDropCount = 0;
    this.birdFlockGroup.position.set(-28, 12, -190);
    this.cloudClusters.forEach((cl, i) => {
      const x = (i - this.cloudClusters.length * 0.5) * 26 + ((i % 2) * 9 - 4);
      cl.group.position.set(x, 46 + (i % 3) * 8, -70 - i * 48);
      cl.shadowMesh.position.set(x, 0.028, cl.group.position.z + 18);
    });
    this.rng = this.gameMode === 'DAILY' ? createSeededRng(this.dailySeedKey) : Math.random;

    const stats = getActiveShipStats(this.profile, this.profile.selectedShip);
    const abObj =
      ABILITIES_CATALOG.find((a) => a.id === this.profile.selectedAbility) || ABILITIES_CATALOG[0];
    const pilotInfo = computePilotLevel(this.profile.pilotXp);

    this.shipParts = buildPlayerHoverJet(
      this.shipMeshGroup,
      this.shipMaterials,
      this.profile.selectedShip,
      {
        trailId: this.profile.selectedTrail,
        decalOne: this.profile.selectedDecalOne,
        decalTwo: this.profile.selectedDecalTwo,
      },
    );
    this.hangarPlatformGroup.visible = false;
    this.hangarTunnel.step(0, 0, 'HIDDEN');
    this.skyDome.visible = true;
    this.groundMesh.visible = true;
    this.sunGroup.visible = true;
    this.dustField.visible = true;
    this.reattachIntroContrails();

    this.mode = 'PLAYING';
    this.score = 0;
    this.distance = 0;
    this.runCredits = 0;
    this.speed = stats.baseSpeed;
    this.multiplier = 1 + pilotInfo.startingMultiplierBonus;
    this.trisInSet = 0;
    this.runTris = 0;
    this.sunElevation = this.gameMode === 'SUNRISE' ? 0.72 : 0.92;
    this.solarBattery = 100;
    this.inShadow = false;
    this.inVoid = false;
    this.voidTimer = 0;
    this.boostTimer = 0;
    this.jumpCharges = 0;
    this.maxJumpCharges = 0;
    this.portalCharges = 0;
    this.nitroLatched = false;
    this.keys = { left: false, right: false, nitro: false };
    this.shieldCharges = 0;
    this.maxShieldCharges = stats.maxShields;
    this.invulnerableTimer = 0;
    this.abilityCooldown = 0;
    this.abilityMaxCooldown = abObj.cooldown;
    this.abilityActiveTimer = 0;
    this.lastRegionIndex = 1;
    this.regionClean = true;
    this.apocalypseFlashTimer = 4;
    this.shipX = 0;
    this.shipY = CONFIG.hoverHeight;
    this.shipVelX = 0;
    this.shipVelY = 0;
    this.shipRoll = 0;
    this.shipPitch = 0;
    this.isJumping = false;
    this.isNewRecord = false;
    this.hasRevivedThisRun = false;
    this.spawnAccum = 0;

    this.playerGroup.position.set(0, CONFIG.hoverHeight, 0);
    this.playerGroup.rotation.set(0, 0, 0);
    this.shipMeshGroup.rotation.set(0, 0, 0);
    this.skyDome.position.set(0, 0, 0);
    this.groundMesh.position.x = 0;
    this.monoTerrainTex.offset.set(0, 0);
    this.terrainTex.offset.set(0, 0);
    this.roadGridHelper.position.x = 0;
    this.sunGroup.position.x = 0;
    this.monochromeModeActive = this.gameMode === 'ENDLESS';
    this.introPinned = typeof options?.pinIntroAt === 'number';
    this.tutorialSteeredLeft = false;
    this.tutorialSteeredRight = false;
    this.tutorialSteerHoldAccum = 0;
    this.tutorialSteerActive = 'NONE';
    this.tutorialTrisLeft = 5;
    this.tutorialTriSpawnAccum = 0;
    this.tutorialTimer = 0;

    const shouldRunTutorial =
      Boolean(options?.forceTutorial) ||
      Boolean(options?.startAtTutorial) ||
      (!this.profile.tutorialCompleted && !options?.skipIntro);

    this.crashElapsed = 0;
    this.pendingEndMode = 'NONE';
    this.pendingEndTimer = 0;
    this.shakeIntensity = 0;
    this.camRollCurrent = 0;
    this.camLookX = 0;
    this.camLookY = 1.62;
    this.camLookZ = -48;
    // Snap monochrome atmosphere immediately so there's zero color flash from lobby purple
    if (this.monochromeModeActive) {
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.tmpMonoHorizon);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.tmpMonoHorizon);
      }
      (this.skyDomeMat.uniforms.uZenithColor.value as THREE.Color).copy(this.tmpMonoZenith);
      (this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).copy(this.tmpMonoHorizon);
      (this.skyDomeMat.uniforms.uSunGlowColor.value as THREE.Color).setHex(0xffffff);
      if (this.skyDomeMat.uniforms.uSunGlowStrength) {
        this.skyDomeMat.uniforms.uSunGlowStrength.value = 0.24;
      }
      this.sunGroup.scale.setScalar(0.36);
      this.sunGroup.position.y = 74;
      this.groundMat.color.copy(this.tmpMonoGround);
      this.groundMat.map = this.monoTerrainTex;
      this.groundMat.needsUpdate = true;
      this.obstacleMat.color.copy(this.tmpMonoObs);
    } else {
      this.groundMat.map = this.terrainTex;
      this.groundMat.needsUpdate = true;
    }

    if (options?.startAtTutorial) {
      this.runIntroPhase = 'DONE';
      this.introFlashOpacity = 0;
      this.introHouseGroup.visible = false;
      this.playerGroup.visible = true;
      this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
      this.camera.rotation.z = 0;
      this.tutorialPhase = 'STEER';
      this.worldRevealProgress = 0;
    } else if (options?.skipIntro) {
      this.runIntroPhase = 'DONE';
      this.introFlashOpacity = 0;
      this.introHouseGroup.visible = false;
      this.playerGroup.visible = true;
      this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
      this.camera.rotation.z = 0;
      this.tutorialPhase = 'DONE';
      this.worldRevealProgress = 1;
      this.spawnInitialRunEntities();
    } else {
      this.runIntroPhase = 'TITLE_SHOT';
      this.runIntroTimer = typeof options?.pinIntroAt === 'number' ? options.pinIntroAt : 0;
      this.introFlashOpacity = computeRunIntroState(this.runIntroTimer).flashOpacity;
      this.tutorialPhase = shouldRunTutorial ? 'STEER' : 'DONE';
      this.worldRevealProgress = shouldRunTutorial ? 0 : 1;
      this.introHouseGroup.visible = true;
      this.introHouseGroup.position.set(-3.6, 0, -16);
      this.playerGroup.visible = false;
      this.contactShadow.visible = false;
      this.camera.position.set(2.0, 2.25, 1.8);
      this.camera.lookAt(-0.4, 2.75, -24);
      this.camera.rotation.z = -0.14;
      this.sound.playIntroWhoosh();
    }

    this.reattachIntroContrails();
    this.emitTelemetry(true);
  }

  pauseGame(): void {
    if (this.mode !== 'PLAYING' || this.pendingEndMode !== 'NONE') return;
    this.keys = { left: false, right: false, nitro: false };
    this.nitroLatched = false;
    this.setAnalogSteer(0);
    this.mode = 'PAUSED';
    this.sound.setEngineTelemetry(0, false, false);
    this.emitTelemetry(true);
  }

  resumeGame(): void {
    if (this.mode !== 'PAUSED') return;
    this.mode = 'PLAYING';
    this.lastTime = performance.now();
    this.emitTelemetry(true);
  }

  returnToMenu(view: MenuView = 'MAIN'): void {
    this.clearWorldEntities();
    this.mode = 'MENU';
    this.menuView = view;
    this.runIntroPhase = 'NONE';
    this.tutorialPhase = 'NONE';
    this.introFlashOpacity = 0;
    this.introHouseGroup.visible = false;
    this.playerGroup.visible = true;
    this.contactShadow.visible = Boolean(this.profile.shadowsEnabled);
    this.world.root.visible = false;
    this.introContrails.forEach((r) => (r.visible = false));
    this.camera.rotation.z = 0;
    this.camRollCurrent = 0;
    this.crashElapsed = 0;
    this.pendingEndMode = 'NONE';
    this.pendingEndTimer = 0;
    this.shakeIntensity = 0;
    this.camera.fov = 61;
    this.camera.updateProjectionMatrix();
    this.sunGroup.scale.setScalar(1.0);
    if (this.skyDomeMat.uniforms.uSunGlowStrength) {
      this.skyDomeMat.uniforms.uSunGlowStrength.value = 1.0;
    }
    this.inVoid = false;
    this.inShadow = false;
    this.sunElevation = 0.86;
    this.nitroLatched = false;
    this.keys = { left: false, right: false, nitro: false };
    this.shipX = 0;
    this.previewShipId = this.profile.selectedShip;
    this.shipParts = buildPlayerHoverJet(
      this.shipMeshGroup,
      this.shipMaterials,
      this.profile.selectedShip,
      {
        trailId: this.profile.selectedTrail,
        decalOne: this.profile.selectedDecalOne,
        decalTwo: this.profile.selectedDecalTwo,
      },
    );
    this.hangarPlatformGroup.visible = true;
    this.groundMesh.position.x = 0;
    this.monoTerrainTex.offset.set(0, 0);
    this.terrainTex.offset.set(0, 0);
    this.roadGridHelper.position.x = 0;
    this.sunGroup.position.x = 0;
    this.sound.setEngineTelemetry(0, false, false);
    this.emitTelemetry(true);
  }

  triggerJump(): void {
    // Jump feature removed per user request
  }

  triggerEmergencyPortal(): void {
    if (
      this.mode !== 'PLAYING' ||
      this.pendingEndMode !== 'NONE' ||
      this.inVoid ||
      this.runIntroPhase !== 'DONE' ||
      this.tutorialPhase !== 'DONE'
    )
      return;
    if (this.portalCharges <= 0) return;
    this.portalCharges--;
    this.activateVoidWarp(true);
  }

  triggerAbility(): void {
    // Tech ability feature removed per user request
  }

  setKey(key: 'left' | 'right' | 'nitro', active: boolean): void {
    if (active && (this.mode !== 'PLAYING' || this.pendingEndMode !== 'NONE')) return;
    if (active && key === 'nitro' && this.solarBattery < 15) return;
    this.keys[key] = active;
  }

  toggleNitroLatch(): void {
    if (this.mode !== 'PLAYING' || (!this.nitroLatched && this.solarBattery < 15)) return;
    this.nitroLatched = !this.nitroLatched;
    this.emitTelemetry(true);
  }

  setNitroLatched(latched: boolean): void {
    this.nitroLatched = latched;
    this.emitTelemetry(true);
  }

  setAnalogSteer(value: number): void {
    this.analogSteer = value;
  }

  setGyroInput(rawAngle: number): void {
    if (this.gyroBaselineGamma === null) this.gyroBaselineGamma = rawAngle;
    const delta = rawAngle - this.gyroBaselineGamma;
    this.gyroCurrentAngle = delta;
    this.analogSteer = Math.max(-1, Math.min(1, delta / 24)) * this.profile.sensitivity;
  }

  recenterGyro(): void {
    this.gyroBaselineGamma = null;
    this.gyroCurrentAngle = 0;
    this.emitTelemetry(true);
  }

  addTurntableDrag(deltaX: number): void {
    if (this.mode !== 'MENU') return;
    this.turntableUserYaw += deltaX * 0.012;
  }

  getCurrentRunCredits(): number {
    return Math.floor(this.runCredits);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    this.clearWorldEntities();
    disposeShipGeometries(this.shipMeshGroup);
    this.hangarTunnel.dispose();
    this.world.dispose();
    this.triBatch.dispose();
    this.glowMap.dispose();
    this.nozzleMaterial.dispose();
    this.contactShadow.geometry.dispose();
    if (this.contactShadow.material instanceof THREE.Material)
      this.contactShadow.material.dispose();
    this.distant.material.dispose();
    this.distant.dispose();
    this.cinematic.dispose();
    this.sunRig.dispose();
    this.shipMaterials.paint.dispose();
    this.blocks.dispose();
    this.groundMat.dispose();
    this.groundMesh.geometry.dispose();
    this.mountainRidges[0]?.geometry.dispose();
    for (const cloud of this.cloudClusters)
      for (const puff of cloud.group.children)
        if (puff instanceof THREE.Mesh) puff.geometry.dispose();

    this.shipMaterials.hullPrimaryMat.dispose();
    this.shipMaterials.hullSecondaryMat.dispose();
    this.shipMaterials.solarCellMat.dispose();
    this.shipMaterials.hullTrimMat.dispose();
    this.shipMaterials.canopyGlassMat.dispose();
    this.shipMaterials.burnerGlowMat.dispose();
    this.shipMaterials.trailPrimaryMat.dispose();
    this.shipMaterials.trailSecondaryMat.dispose();
    this.shipMaterials.hullPanelTex.dispose();

    this.obstacleMat.map?.dispose();
    this.obstacleMat.dispose();
    this.obstacleAccentMat.dispose();
    this.laserBeamMat.dispose();
    this.boulderMat.dispose();
    this.mountainMat.dispose();
    this.cloudMat.dispose();
    this.cloudShadowMat.dispose();
    this.shadowMat.dispose();
    this.shadowPlaneGeo.dispose();
    this.skyDome.geometry.dispose();
    this.skyDomeMat.dispose();
    this.terrainTex.dispose();
    this.monoTerrainTex.dispose();
    this.sunCoronaTex.dispose();
    this.sunCoronaMat.dispose();
    this.contrailTex?.dispose();
    this.boostMat.dispose();
    this.jumpItemMat.dispose();
    this.shieldItemMat.dispose();
    this.portalItemMat.dispose();
    this.particleGeo.dispose();
    this.unitBoxGeo.dispose();
    this.boostRingGeo.dispose();
    this.boostCoreGeo.dispose();
    this.jumpArrowGeo.dispose();
    this.shieldOrbGeo.dispose();
    this.portalRingGeo.dispose();
    this.sphereBoulderGeo.dispose();
    this.droneHullGeo.dispose();
    this.laserBeamGeo.dispose();
    this.tiltingConeGeo.dispose();
    this.flashSphereGeo.dispose();
    this.burstRingGeo.dispose();
    this.shockRingGeo.dispose();
    this.shockCoreGeo.dispose();
    this.triShardGeo.dispose();
    this.triShardEdgeGeo.dispose();
    this.explosionMatCache.forEach((m) => m.dispose());
    this.explosionMatCache.clear();
    this.dustGeo.dispose();

    this.envRenderTarget?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
