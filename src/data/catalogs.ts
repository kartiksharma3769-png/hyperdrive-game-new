import { computeShipLevel } from '../game/rules';
import type {
  AbilitySpec,
  AchievementSpec,
  CameraMode,
  ComputedShipStats,
  ContractItem,
  CrashFxSpec,
  DecalSpec,
  HomeThemeSpec,
  LiverySpec,
  MapId,
  MapSpec,
  PlayerProfile,
  ShipId,
  ShipSpec,
  ShipUpgradeRecord,
  ShipUpgradeStatSpec,
  TrailSpec,
  UpgradeSpec,
} from '../types/game';

export const CONFIG = {
  roamWidth: 96,
  hoverHeight: 1.15,
  jumpVelocity: 18.5,
  gravity: 43.0,
  boostMultiplier: 1.58,
  regionLengthMeters: 1200,
} as const;

export const CAMERA_MODES: CameraMode[] = ['CHASE', 'CLOSE', 'COCKPIT'];

export const DEFAULT_SHIP_UPGRADES: ShipUpgradeRecord = {
  float: 0,
  pickup: 0,
  boost: 0,
  xp: 0,
  battery: 0,
};

export const SHIPS_CATALOG: ShipSpec[] = [
  {
    id: 'VALKYRIE',
    tier: 1,
    name: 'SWALLOW MK1',
    tagline: 'Original solar-winged glider',
    role: 'TIER 1 · STARTER GLIDER',
    cost: 0,
    baseSpeed: 62,
    maxSpeed: 118,
    handling: 34,
    solarCap: 100,
    shieldLayers: 1,
    creditMult: 1.0,
    desc: 'Default swept-wing solar glider balanced for steady ridge skimming and tight weaving.',
  },
  {
    id: 'PHANTOM',
    tier: 2,
    name: 'CRAWLER X-7',
    tagline: 'Boost-focused twin interceptor',
    role: 'TIER 2 · INTERCEPTOR',
    cost: 1600,
    baseSpeed: 66,
    maxSpeed: 124,
    handling: 36,
    solarCap: 112,
    shieldLayers: 1,
    creditMult: 1.15,
    desc: 'Forward-swept photovoltaic wings deliver faster cruise speed and sharper lateral roll response.',
  },
  {
    id: 'SPHERE',
    tier: 3,
    name: 'RED RUBBER BALL',
    tagline: 'Bounces when you jump!',
    role: 'TIER 3 · KINETIC ORB',
    cost: 2200,
    gemCost: 5,
    unlockHint: 'Unlock with Credits or Gems',
    baseSpeed: 69,
    maxSpeed: 129,
    handling: 38,
    solarCap: 122,
    shieldLayers: 1,
    creditMult: 1.25,
    desc: 'Spherical kinetic core craft that ricochets vertically on touch-down with stronger solar reserve.',
  },
  {
    id: 'TITAN',
    tier: 4,
    name: 'HELIOS AEGIS',
    tagline: 'Twin-boom armored solar cruiser',
    role: 'TIER 4 · AEGIS CRUISER',
    cost: 3000,
    baseSpeed: 72,
    maxSpeed: 134,
    handling: 40,
    solarCap: 132,
    shieldLayers: 2,
    creditMult: 1.35,
    desc: 'Twin-hull solar cruiser upgrading speed, handling, capacitors, and adding a second shield layer.',
  },
  {
    id: 'SERAPHIM',
    tier: 5,
    name: 'ZENITH HALO',
    tagline: 'Annular light-ring hypersonic dart',
    role: 'TIER 5 · HALO DART',
    cost: 4800,
    baseSpeed: 75,
    maxSpeed: 140,
    handling: 42,
    solarCap: 142,
    shieldLayers: 2,
    creditMult: 1.5,
    desc: 'Annular solar-collector wing ring that harvests light aggressively at hypersonic speed.',
  },
  {
    id: 'RAINBOW',
    tier: 6,
    name: 'RAINBOW BIRD',
    tagline: 'Prismatic full-spectrum solar wing',
    role: 'TIER 6 · PRISMATIC WING',
    cost: 5600,
    gemCost: 8,
    unlockHint: 'Prismatic spectrum wings',
    baseSpeed: 78,
    maxSpeed: 146,
    handling: 44,
    solarCap: 152,
    shieldLayers: 2,
    creditMult: 1.65,
    desc: 'Multi-chromatic wing array emitting radiant plasma arcs with elite speed and solar endurance.',
  },
  {
    id: 'OMEGA',
    tier: 7,
    name: 'WHITE BIRD PRIME',
    tagline: 'What if you were the bird?',
    role: 'TIER 7 · APEX PROTOTYPE',
    cost: 7500,
    baseSpeed: 82,
    maxSpeed: 154,
    handling: 47,
    solarCap: 165,
    shieldLayers: 3,
    creditMult: 1.85,
    desc: 'Ultimate flagship bird with triple shields, top speed, razor handling, and maximum sun efficiency.',
  },
];

export function computeShipPowerScore(ship: ShipSpec): number {
  return Math.round(
    ship.maxSpeed * 0.45 +
      ship.handling * 0.8 +
      ship.solarCap * 0.25 +
      ship.shieldLayers * 18 +
      ship.creditMult * 20,
  );
}

export const SHIP_STAT_UPGRADES_CATALOG: ShipUpgradeStatSpec[] = [
  {
    id: 'float',
    name: 'FLOAT TIME',
    cost: 450,
    desc: 'Extends air suspension glide after every jump.',
  },
  {
    id: 'pickup',
    name: 'PICKUP RANGE',
    cost: 500,
    desc: 'Expands magnetic capture field around your craft.',
  },
  {
    id: 'boost',
    name: 'BOOST TIME',
    cost: 550,
    desc: 'Increases speed-pad duration and sun elevation gain.',
  },
  {
    id: 'xp',
    name: 'XP MULTIPLIER',
    cost: 600,
    desc: 'Earns bonus Pilot XP and Score Credits per run.',
  },
  {
    id: 'battery',
    name: 'BATTERY',
    cost: 800,
    requiresShipLevel: 2,
    desc: 'Unlocks deep shadow capacity (Requires Ship Level 2+).',
  },
];

export const TRAILS_CATALOG: TrailSpec[] = [
  {
    id: 'DEFAULT',
    name: 'SOLAR BLUE',
    desc: 'Standard ionized wingtip exhaust streams.',
    cost: 0,
    trisCost: 0,
    colorHex: 0x00d4ff,
    secondaryHex: 0x38bdf8,
  },
  {
    id: 'PURPLE',
    name: 'PURPLE TRAILS',
    desc: 'Violet plasma exhaust ribbons.',
    cost: 100,
    trisCost: 100,
    colorHex: 0xa855f7,
    secondaryHex: 0xc084fc,
  },
  {
    id: 'GREEN',
    name: 'GREEN TRAILS',
    desc: 'Green trails coming from your ship.',
    cost: 10,
    trisCost: 10,
    colorHex: 0x10b981,
    secondaryHex: 0x6ee7b7,
  },
  {
    id: 'SPIKE',
    name: 'SPIKE TRAILS',
    desc: 'Classic Spike Trails.',
    cost: 350,
    trisCost: 350,
    originalTrisCost: 500,
    gemCost: 2,
    colorHex: 0xf8fafc,
    secondaryHex: 0x94a3b8,
    discountBadge: '-30%',
  },
  {
    id: 'TEAL',
    name: 'BLUE FLAME TRAILS',
    desc: 'Soaring Blue Flame Trails.',
    cost: 500,
    trisCost: 500,
    colorHex: 0x14b8a6,
    secondaryHex: 0x38bdf8,
  },
  {
    id: 'RAINBOW',
    name: 'RAINBOW TRAILS',
    desc: 'Full prismatic spectrum contrails.',
    cost: 1000,
    trisCost: 1000,
    colorHex: 0xf43f5e,
    secondaryHex: 0xfbbf24,
  },
  {
    id: 'PLASMA',
    name: 'PLASMA TRAILS',
    desc: 'Exclusive to the Starter Pack. To Unlock: Get the Starter Pack.',
    cost: 0,
    bundleOnly: true,
    colorHex: 0xf59e0b,
    secondaryHex: 0xfef08a,
  },
];

export const DECALS_CATALOG: DecalSpec[] = [
  { id: 'NONE', name: 'NONE', unlockLevel: 1, gemCost: 0, accentHex: '#64748b' },
  { id: 'SOLAR_CREST', name: 'EXPLORATION', unlockLevel: 1, gemCost: 0, accentHex: '#38bdf8' },
  { id: 'DRACOGEN', name: 'DRACOGEN', unlockLevel: 2, gemCost: 1, accentHex: '#f59e0b' },
  { id: 'ROBOTOKI', name: 'ROBOTOKI', unlockLevel: 3, gemCost: 2, accentHex: '#a855f7' },
  { id: 'STARBURST', name: 'STARBURST', unlockLevel: 4, gemCost: 2, accentHex: '#22d3ee' },
  { id: 'ECLIPSE_EYE', name: 'ECLIPSE', unlockLevel: 5, gemCost: 3, accentHex: '#f43f5e' },
  { id: 'PRISM_WINGS', name: 'PRISM CORE', unlockLevel: 6, gemCost: 3, accentHex: '#10b981' },
];

export const CRASH_FX_CATALOG: CrashFxSpec[] = [
  {
    id: 'DEFAULT',
    name: 'DEFAULT EXPLOSION',
    desc: 'Classic fiery solar hull shatter burst.',
    cost: 0,
    primaryHex: 0xff6b00,
    secondaryHex: 0xfef08a,
  },
  {
    id: 'BLACK_HOLE',
    name: 'BLACK HOLE',
    desc: 'Collapsing violet singularity vortex blast.',
    cost: 650,
    gemCost: 2,
    primaryHex: 0x7c3aed,
    secondaryHex: 0x090d16,
  },
  {
    id: 'BLACK_GOO',
    name: 'BLACK GOO',
    desc: 'Heavy obsidian ferrofluid scatter.',
    cost: 900,
    gemCost: 2,
    primaryHex: 0x1e293b,
    secondaryHex: 0x38bdf8,
  },
  {
    id: 'NUKE',
    name: 'NUKE',
    desc: 'White-hot jagged radial shockwave detonation!',
    cost: 1500,
    gemCost: 3,
    primaryHex: 0xffffff,
    secondaryHex: 0xfbbf24,
  },
];

export const HOME_THEMES_CATALOG: HomeThemeSpec[] = [
  {
    id: 'VOID_INDIGO',
    name: 'CLASSIC CORRIDOR',
    desc: 'Deep violet-indigo hangar blocks & cyan horizon gate.',
    cost: 0,
    wallHex: 0x3b2d68,
    floorHex: 0x2a1f4d,
    portalHex: 0x7dd3fc,
    rimHex: 0x8b5cf6,
  },
  {
    id: 'SUNSET_MESA',
    name: 'SOLAR DAWN',
    desc: 'Warm amber canyon tunnel illuminated by golden rays.',
    cost: 600,
    wallHex: 0x7c2d12,
    floorHex: 0x451a03,
    portalHex: 0xfde047,
    rimHex: 0xf97316,
  },
  {
    id: 'EMERALD_CYBER',
    name: 'EMERALD MATRIX',
    desc: 'Sub-zero teal & emerald lattice corridor.',
    cost: 950,
    wallHex: 0x0f3b3a,
    floorHex: 0x062324,
    portalHex: 0x6ee7b7,
    rimHex: 0x10b981,
  },
  {
    id: 'CRIMSON_ABYSS',
    name: 'CRIMSON APOCALYPSE',
    desc: 'Dark volcanic monolith tunnel with fiery ember gate.',
    cost: 1300,
    wallHex: 0x4c1020,
    floorHex: 0x260812,
    portalHex: 0xfb7185,
    rimHex: 0xe11d48,
  },
];

export const UPGRADES_CATALOG: UpgradeSpec[] = [
  {
    id: 'solar',
    name: 'SOLAR BATTERY CELL',
    baseCost: 380,
    desc: 'Slows power drain inside obstacle shadows and boosts sunlight recharge.',
  },
  {
    id: 'handling',
    name: 'TURN BOOST SERVOS',
    baseCost: 360,
    desc: 'Sharpens lateral banking speed for tight last-second monolith dodges.',
  },
  {
    id: 'boost',
    name: 'SUN-THRUST AMPLIFIER',
    baseCost: 420,
    desc: 'Yellow Boost pads push the setting sun higher back into the sky.',
  },
  {
    id: 'jump',
    name: 'JUMP CAPACITOR',
    baseCost: 450,
    desc: 'Grants +1 starting Jump Charge (up to 3) to clear walls and snag air boosts.',
  },
  {
    id: 'magnet',
    name: 'TRI-COLLECTOR MAGNET',
    baseCost: 400,
    desc: 'Pulls nearby glowing Tris and pickups cleanly into your flight path.',
  },
  {
    id: 'shield',
    name: 'EMERGENCY PORTAL & AEGIS',
    baseCost: 520,
    desc: 'Stores +1 Emergency Void Portal at Lv.3+ and adds +1 Shield layer at Lv.4+.',
  },
];

export const MAPS_CATALOG: MapSpec[] = [
  {
    id: 'DYNAMIC_WARP',
    name: 'HORIZON REGIONS (AUTO)',
    cost: 0,
    creditMult: 1.15,
    skyColor: 0x87b8d8,
    fogColor: 0xd9c2a3,
    groundColor: 0xe6dcc8,
    sunColor: 0xfff4b8,
    obstacleColor: 0x2c3444,
    accentColor: 0x00d4ff,
    desc: 'Progresses automatically through sequential solar regions every 1,200m just like classic runs.',
  },
  {
    id: 'SOLAR_VALLEY',
    name: 'SUNLIT STEPPE',
    cost: 0,
    creditMult: 1.0,
    skyColor: 0x7cb6d9,
    fogColor: 0xe5d3b3,
    groundColor: 0xeae0ce,
    sunColor: 0xfff3b0,
    obstacleColor: 0x333c4d,
    accentColor: 0x06b6d4,
    desc: 'Crisp desert light, sharp monolith silhouettes, and warm golden-hour horizons.',
  },
  {
    id: 'AMBER_DUNES',
    name: 'AMBER MESA',
    cost: 1200,
    creditMult: 1.25,
    skyColor: 0xc26d4a,
    fogColor: 0xf4a261,
    groundColor: 0xe9c496,
    sunColor: 0xffe066,
    obstacleColor: 0x2b1d24,
    accentColor: 0xffbe0b,
    desc: 'High-contrast burnt-orange canyon atmosphere with sweeping desert spires.',
  },
  {
    id: 'CRYO_HORIZON',
    name: 'CRYO GLACIER',
    cost: 2200,
    creditMult: 1.35,
    skyColor: 0x6ba8c9,
    fogColor: 0xc7e6f5,
    groundColor: 0xdceef7,
    sunColor: 0xffffff,
    obstacleColor: 0x1e2d3d,
    accentColor: 0x38bdf8,
    desc: 'Sub-zero reflective ice plain pierced by towering obsidian monoliths.',
  },
  {
    id: 'OBSIDIAN_RIDGE',
    name: 'TWILIGHT RIDGE',
    cost: 3400,
    creditMult: 1.5,
    skyColor: 0x4b2c5e,
    fogColor: 0x9d4edd,
    groundColor: 0x2c1b3d,
    sunColor: 0xff9e00,
    obstacleColor: 0x140d1c,
    accentColor: 0x00f5d4,
    desc: 'Deep violet dusk ridge lit by a massive low orange sun on the horizon.',
  },
  {
    id: 'VOID_ECLIPSE',
    name: 'SOLAR ECLIPSE',
    cost: 4800,
    creditMult: 1.75,
    skyColor: 0x290c18,
    fogColor: 0x6e1423,
    groundColor: 0x201018,
    sunColor: 0xff4d4d,
    obstacleColor: 0x0d060a,
    accentColor: 0xfbbf24,
    desc: 'Crimson solar eclipse plateau with maximum 1.75x Credit payout.',
  },
];

export const REGION_PALETTES: MapSpec[] = MAPS_CATALOG.filter((m) => m.id !== 'DYNAMIC_WARP');

export const LIVERIES_CATALOG: LiverySpec[] = [
  {
    id: 'SOLAR_WHITE',
    name: 'SOLAR MATTE WHITE',
    cost: 0,
    primary: 0xf4f6f8,
    secondary: 0x1e293b,
    trim: 0x00d4ff,
    metalness: 0.25,
    roughness: 0.45,
  },
  {
    id: 'STEALTH',
    name: 'CARBON GRAPHITE',
    cost: 0,
    primary: 0x262e3d,
    secondary: 0x0f172a,
    trim: 0xffbe0b,
    metalness: 0.6,
    roughness: 0.35,
  },
  {
    id: 'CRIMSON',
    name: 'SUNBURST CRIMSON',
    cost: 800,
    primary: 0xc81e32,
    secondary: 0x1c1917,
    trim: 0xfef08a,
    metalness: 0.55,
    roughness: 0.3,
  },
  {
    id: 'AURUM',
    name: 'HELIO GOLD',
    cost: 1500,
    primary: 0xf59e0b,
    secondary: 0x1e1b4b,
    trim: 0x38bdf8,
    metalness: 0.88,
    roughness: 0.18,
  },
  {
    id: 'COBALT',
    name: 'AZURE VECTOR',
    cost: 2100,
    primary: 0x0284c7,
    secondary: 0x0f172a,
    trim: 0xfacc15,
    metalness: 0.72,
    roughness: 0.24,
  },
  {
    id: 'NEBULA',
    name: 'VOID ULTRAVIOLET',
    cost: 2800,
    primary: 0x6d28d9,
    secondary: 0x090d16,
    trim: 0x22d3ee,
    metalness: 0.82,
    roughness: 0.2,
  },
];

export const ABILITIES_CATALOG: AbilitySpec[] = [
  {
    id: 'EMP',
    name: 'SOLAR FLARE PULSE',
    cost: 0,
    cooldown: 14,
    duration: 0.8,
    desc: 'Emits a solar shockwave that shatters obstacles directly ahead.',
  },
  {
    id: 'CLOAK',
    name: 'PHASE SHIFT',
    cost: 1800,
    cooldown: 16,
    duration: 4.5,
    desc: 'Shifts your craft into light-phase, passing safely through monoliths.',
  },
  {
    id: 'VORTEX',
    name: 'TRI-VORTEX MAGNET',
    cost: 2800,
    cooldown: 18,
    duration: 6.5,
    desc: 'Pulls all Tris across the horizon and doubles Credit pickups.',
  },
];

export const ACHIEVEMENTS_CATALOG: AchievementSpec[] = [
  {
    id: 'first_flight',
    name: 'SUN CHASER',
    desc: 'Fly a total career distance of 3,000 Meters.',
    reward: 800,
    check: (p) => p.totalDistance >= 3000,
    progress: (p) => [Math.min(3000, Math.floor(p.totalDistance)), 3000],
  },
  {
    id: 'tris_100',
    name: 'TRI COLLECTOR',
    desc: 'Collect 100 glowing Tris across your solar runs.',
    reward: 1000,
    check: (p) => p.totalTris >= 100,
    progress: (p) => [Math.min(100, p.totalTris), 100],
  },
  {
    id: 'score_25k',
    name: 'HORIZON ACE',
    desc: 'Reach a single-run Score of 25,000+ points.',
    reward: 1400,
    check: (p) => p.highScore >= 25000,
    progress: (p) => [Math.min(25000, p.highScore), 25000],
  },
  {
    id: 'fleet_collector',
    name: 'SOLAR FLEET',
    desc: 'Unlock at least 3 Solar Crafts in the Hangar.',
    reward: 1800,
    check: (p) => p.unlockedShips.length >= 3,
    progress: (p) => [p.unlockedShips.length, 3],
  },
  {
    id: 'max_engineer',
    name: 'CHIEF ENGINEER',
    desc: 'Upgrade any Attachment to Max Level (Lv.5).',
    reward: 2400,
    check: (p) => Object.values(p.upgrades).some((v) => v >= 5),
    progress: (p) => [Math.max(...Object.values(p.upgrades)), 5],
  },
];

const CONTRACT_TEMPLATES: Omit<ContractItem, 'progress'>[] = [
  { type: 'distance', title: 'SKY MARATHON', target: 6000, reward: 1500, xpReward: 950 },
  { type: 'tris', title: 'COLLECT TRIS', target: 80, reward: 1750, xpReward: 1100 },
  { type: 'boosts', title: 'HIT SPEED BOOSTS', target: 16, reward: 1550, xpReward: 1000 },
  { type: 'portals', title: 'ENTER VOID PORTALS', target: 6, reward: 1700, xpReward: 1100 },
  { type: 'perfect_region', title: 'CLEAR PERFECT REGIONS', target: 4, reward: 2400, xpReward: 1600 },
];

export function createContract(typeIndex: number): ContractItem {
  return { ...CONTRACT_TEMPLATES[typeIndex % CONTRACT_TEMPLATES.length], progress: 0 };
}

// Cycle through all five goals, skipping those already on the pilot's board.
export function nextContract(board:ContractItem[], index:number):ContractItem{
  const start=CONTRACT_TEMPLATES.findIndex(t=>t.type===board[index].type);
  for(let offset=1;offset<=CONTRACT_TEMPLATES.length;offset++){
    const next=createContract(start+offset);
    if(!board.some(c=>c.type===next.type))return next;
  }
  return createContract(index);
}

export function upgradeContracts(board:ContractItem[]):ContractItem[]{
  const active:ContractItem[]=[];
  for(const old of board){
    const tpl=CONTRACT_TEMPLATES.find(t=>t.type===old.type);
    if(!tpl||active.some(c=>c.type===old.type))continue;
    // Keep the earned fraction and scale up the reward with the longer objective.
    const fraction=old.target>0?Math.min(1,old.progress/old.target):0;
    active.push({...tpl,progress:old.target===tpl.target?Math.min(old.progress,tpl.target):fraction*tpl.target});
  }
  for(let i=0;active.length<3;i++){
    const c=createContract(i);
    if(!active.some(a=>a.type===c.type))active.push(c);
  }
  return active;
}

export function getShipUpgradeRecord(
  profile: PlayerProfile,
  shipId: ShipId = profile.selectedShip,
): ShipUpgradeRecord {
  const rec = profile.shipUpgrades?.[shipId];
  return {
    float: rec?.float || 0,
    pickup: rec?.pickup || 0,
    boost: rec?.boost || 0,
    xp: rec?.xp || 0,
    battery: rec?.battery || 0,
  };
}

export function getActiveShipStats(
  profile: PlayerProfile,
  shipId: ShipId = profile.selectedShip,
): ComputedShipStats {
  const ship = SHIPS_CATALOG.find((s) => s.id === shipId) || SHIPS_CATALOG[0];
  const up = profile.upgrades;
  const perShip = getShipUpgradeRecord(profile, shipId);
  const shipLevel = computeShipLevel(perShip);

  const solarTier = up.solar || 1;
  const handlingTier = up.handling || 1;
  const boostTier = up.boost || 1;
  const jumpTier = up.jump || 1;
  const magnetTier = up.magnet || 1;
  const shieldTier = up.shield || 1;

  const tierIndex = Math.max(0, ship.tier - 1);
  const baseSpeed = ship.baseSpeed + (boostTier - 1) * 2.5 + perShip.boost * 1.4;
  const maxSpeed = ship.maxSpeed + (boostTier - 1) * 5.0 + perShip.boost * 2.5;
  const handling = ship.handling * (1 + (handlingTier - 1) * 0.08 + perShip.float * 0.03);
  const solarDecayRate = Math.max(8, 32 - tierIndex * 1.8 - (solarTier - 1) * 4.2 - perShip.battery * 2.2);
  const solarRechargeRate = 22 + tierIndex * 2.5 + (solarTier - 1) * 4.5 + perShip.battery * 2.5;
  const boostSunGain = 0.095 + tierIndex * 0.008 + (boostTier - 1) * 0.018 + perShip.boost * 0.008;
  const boostDuration = 2.2 + tierIndex * 0.12 + (boostTier - 1) * 0.35 + perShip.boost * 0.25;
  const startingJumps = jumpTier >= 4 ? 3 : jumpTier >= 2 ? 2 : 1;
  const startingPortals = shieldTier >= 3 ? 1 : 0;
  const bonusShield = shieldTier >= 4 ? 1 : 0;
  const invulnDuration = 1.6 + tierIndex * 0.1 + (shieldTier - 1) * 0.35;
  const magnetRadius = 3.2 + tierIndex * 0.45 + (magnetTier - 1) * 2.8 + perShip.pickup * 1.4;
  const creditMultiplier = ship.creditMult * (1 + perShip.xp * 0.08);
  const xpMultiplier = 1 + tierIndex * 0.08 + perShip.xp * 0.15;

  return {
    ship,
    shipLevel,
    baseSpeed,
    maxSpeed,
    handling,
    solarDecayRate,
    solarRechargeRate,
    boostSunGain,
    boostDuration,
    startingJumps,
    startingPortals,
    maxShields: ship.shieldLayers + bonusShield,
    invulnDuration,
    magnetRadius,
    creditMultiplier,
    xpMultiplier,
  };
}

export function resolveActiveSector(
  selectedMapId: MapId,
  distance: number,
): { map: MapSpec; regionIndex: number } {
  const selected = MAPS_CATALOG.find((m) => m.id === selectedMapId) || MAPS_CATALOG[0];
  if (selected.id === 'DYNAMIC_WARP') {
    const idx = Math.floor(distance / CONFIG.regionLengthMeters) % REGION_PALETTES.length;
    return {
      map: REGION_PALETTES[idx],
      regionIndex: Math.floor(distance / CONFIG.regionLengthMeters) + 1,
    };
  }
  const regionIndex = Math.floor(distance / CONFIG.regionLengthMeters) + 1;
  return { map: selected, regionIndex };
}
