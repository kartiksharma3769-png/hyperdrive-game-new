export type ShipId =
  | 'VALKYRIE'
  | 'PHANTOM'
  | 'TITAN'
  | 'SERAPHIM'
  | 'OMEGA'
  | 'SPHERE'
  | 'RAINBOW';

export type UpgradeId = 'solar' | 'handling' | 'boost' | 'shield' | 'magnet' | 'jump';
export type ShipUpgradeStatId = 'float' | 'pickup' | 'boost' | 'xp' | 'battery';

export type TrailId = 'DEFAULT' | 'PURPLE' | 'GREEN' | 'TEAL' | 'SPIKE' | 'RAINBOW' | 'PLASMA';
export type DecalId =
  | 'NONE'
  | 'SOLAR_CREST'
  | 'DRACOGEN'
  | 'ROBOTOKI'
  | 'STARBURST'
  | 'ECLIPSE_EYE'
  | 'PRISM_WINGS';
export type CrashFxId = 'DEFAULT' | 'BLACK_HOLE' | 'BLACK_GOO' | 'NUKE';
export type HomeThemeId = 'VOID_INDIGO' | 'SUNSET_MESA' | 'EMERALD_CYBER' | 'CRIMSON_ABYSS';
export type CustomizeCategory =
  | 'TRAIL'
  | 'DECAL_ONE'
  | 'DECAL_TWO'
  | 'ATTACHMENT'
  | 'CRASH_FX'
  | 'HOME_THEME';

export type MapId =
  | 'SOLAR_VALLEY'
  | 'DYNAMIC_WARP'
  | 'AMBER_DUNES'
  | 'OBSIDIAN_RIDGE'
  | 'CRYO_HORIZON'
  | 'VOID_ECLIPSE';
export type LiveryId = 'SOLAR_WHITE' | 'STEALTH' | 'CRIMSON' | 'AURUM' | 'COBALT' | 'NEBULA';
export type AbilityId = 'EMP' | 'CLOAK' | 'VORTEX';

export type ControlScheme = 'TOUCH_HALVES' | 'JOYSTICK' | 'SLIDE' | 'GYRO';
export type GameMode = 'DAILY' | 'ENDLESS' | 'SUNRISE' | 'APOCALYPSE';
export type QualityPreset = 'LOW' | 'MOBILE_HIGH' | 'HIGH' | 'ULTRA';
export type PlayMode = 'MENU' | 'PLAYING' | 'REVIVE_PROMPT' | 'PAUSED' | 'GAMEOVER';
export type RunIntroPhase = 'NONE' | 'TITLE_SHOT' | 'SWEEP_IN' | 'DONE';
export type TutorialPhase = 'NONE' | 'STEER' | 'GREAT' | 'COLLECT_TRIS' | 'COMPLETE' | 'GENTLE_TIP' | 'DONE';
export type MenuView = 'SPLASH' | 'MAIN' | 'MARKETPLACE' | 'CUSTOMIZE';
export type BootPhase = 'SPLASH' | 'PRIVACY' | 'STARTER_POPUP' | 'DONE';
export type LobbyTab = 'LOBBY' | 'GARAGE' | 'MISSIONS' | 'SUPPLY';
export type CameraMode = 'CHASE' | 'CLOSE' | 'COCKPIT';
export type HangarCameraPreset = 'CHASE' | 'TOP' | 'ORBIT';
export type ContractType = 'distance' | 'tris' | 'boosts' | 'portals' | 'perfect_region';

export interface ShipSpec {
  id: ShipId;
  tier: number;
  name: string;
  tagline: string;
  role: string;
  cost: number;
  gemCost?: number;
  unlockHint?: string;
  baseSpeed: number;
  maxSpeed: number;
  handling: number;
  solarCap: number;
  shieldLayers: number;
  creditMult: number;
  desc: string;
}

export interface UpgradeSpec {
  id: UpgradeId;
  name: string;
  baseCost: number;
  desc: string;
}

export interface ShipUpgradeStatSpec {
  id: ShipUpgradeStatId;
  name: string;
  cost: number;
  requiresShipLevel?: number;
  desc: string;
}

export interface TrailSpec {
  id: TrailId;
  name: string;
  desc: string;
  cost: number;
  trisCost?: number;
  originalTrisCost?: number;
  bundleOnly?: boolean;
  gemCost?: number;
  colorHex: number;
  secondaryHex: number;
  discountBadge?: string;
}

export interface DecalSpec {
  id: DecalId;
  name: string;
  unlockLevel: number;
  gemCost: number;
  accentHex: string;
}

export interface CrashFxSpec {
  id: CrashFxId;
  name: string;
  desc: string;
  cost: number;
  gemCost?: number;
  primaryHex: number;
  secondaryHex: number;
}

export interface HomeThemeSpec {
  id: HomeThemeId;
  name: string;
  desc: string;
  cost: number;
  wallHex: number;
  floorHex: number;
  portalHex: number;
  rimHex: number;
}

export interface MapSpec {
  id: MapId;
  name: string;
  cost: number;
  creditMult: number;
  skyColor: number;
  fogColor: number;
  groundColor: number;
  sunColor: number;
  obstacleColor: number;
  accentColor: number;
  desc: string;
}

export interface LiverySpec {
  id: LiveryId;
  name: string;
  cost: number;
  primary: number;
  secondary: number;
  trim: number;
  metalness: number;
  roughness: number;
}

export interface AbilitySpec {
  id: AbilityId;
  name: string;
  cost: number;
  cooldown: number;
  duration: number;
  desc: string;
}

export interface ContractItem {
  type: ContractType;
  title: string;
  target: number;
  reward: number;
  xpReward: number;
  progress: number;
}

export type ShipUpgradeRecord = Record<ShipUpgradeStatId, number>;

export interface PlayerProfile {
  credits: number;
  reviveGems: number;
  pilotXp: number;
  highScore: number;
  dailyBestScore: number;
  dailyBestDate: string;
  totalDistance: number;
  totalTris: number;
  totalRuns: number;
  streakCount: number;
  unlockedShips: ShipId[];
  selectedShip: ShipId;
  shipRuns: Partial<Record<ShipId, number>>;
  shipUpgrades: Partial<Record<ShipId, ShipUpgradeRecord>>;
  unlockedTrails: TrailId[];
  selectedTrail: TrailId;
  unlockedDecals: DecalId[];
  selectedDecalOne: DecalId;
  selectedDecalTwo: DecalId;
  unlockedCrashFx: CrashFxId[];
  selectedCrashFx: CrashFxId;
  unlockedHomeThemes: HomeThemeId[];
  selectedHomeTheme: HomeThemeId;
  unlockedMaps: MapId[];
  selectedMap: MapId;
  unlockedLiveries: LiveryId[];
  selectedLivery: LiveryId;
  unlockedAbilities: AbilityId[];
  selectedAbility: AbilityId;
  upgrades: Record<UpgradeId, number>;
  contracts: ContractItem[];
  controlScheme: ControlScheme;
  sensitivity: number;
  haptics: boolean;
  nitroToggleMode: boolean;
  showTouchHud: boolean;
  claimedAchievements: string[];
  lastDailyClaim: number;
  grantClaimed?: boolean;
  lastPod?: string;
  privacyAccepted: boolean;
  starterChallengeSeen: boolean;
  starterChallengeDone: boolean;
  tutorialCompleted: boolean;
  dismissedPromos: string[];
  isPremium: boolean;
  starterPackClaimed: boolean;
  doubleTris: boolean;
  freeAdQuadsDate: string;
  freeAdQuadsRemaining: number;
  musicVolume: number;
  sfxVolume: number;
  bloomEnabled: boolean;
  renderScale: 50 | 75 | 100;
  fpsLimit: 30 | 60 | 0;
  shadowsEnabled: boolean;
  portalPreview: boolean;
  showFps: boolean;
  cameraMode?: CameraMode;
  qualityPreset?: QualityPreset;
  effects?: Record<import('../game/graphics').Effect,boolean>;
}

export interface AchievementSpec {
  id: string;
  name: string;
  desc: string;
  reward: number;
  check: (p: PlayerProfile) => boolean;
  progress: (p: PlayerProfile) => [number, number];
}

export interface ComputedShipStats {
  ship: ShipSpec;
  shipLevel: number;
  baseSpeed: number;
  maxSpeed: number;
  handling: number;
  solarDecayRate: number;
  solarRechargeRate: number;
  boostSunGain: number;
  boostDuration: number;
  startingJumps: number;
  startingPortals: number;
  maxShields: number;
  invulnDuration: number;
  magnetRadius: number;
  creditMultiplier: number;
  xpMultiplier: number;
}

export interface HudTelemetry {
  mode: PlayMode;
  runIntroPhase: RunIntroPhase;
  introFlashOpacity: number;
  tutorialPhase: TutorialPhase;
  tutorialTrisLeft: number;
  tutorialSteerActive: 'LEFT' | 'RIGHT' | 'NONE';
  worldRevealProgress: number;
  gameMode: GameMode;
  cameraMode: CameraMode;
  quality: QualityPreset;
  score: number;
  distance: number;
  runCredits: number;
  speedKmh: number;
  multiplier: number;
  trisInSet: number;
  runTris: number;
  sunElevation: number; // 0 (sunset) .. 1 (high sun)
  solarBattery: number; // 0 .. 100
  inShadow: boolean;
  inVoid: boolean;
  voidTimer: number;
  jumpCharges: number;
  maxJumpCharges: number;
  portalCharges: number;
  isBoosting: boolean;
  isCloaked: boolean;
  shieldCharges: number;
  maxShieldCharges: number;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  abilityActiveTimer: number;
  activeBiomeName: string;
  regionIndex: number;
  regionProgress: number; // 0 .. 1
  dailySeedKey: string;
  endReason: string;
  isNewRecord: boolean;
  gyroAngle: number;
  isNitroLatched: boolean;
  fps?: number;
  portalAhead?: { active: boolean; normX: number };
}

export interface CalloutMessage {
  id: number;
  text: string;
  colorClass: string;
}
