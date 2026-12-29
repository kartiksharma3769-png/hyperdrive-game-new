import { effectsDefaults, type Effect } from '../game/graphics';
import { SHIPS_CATALOG, DEFAULT_SHIP_UPGRADES, createContract } from '../data/catalogs';
import { getDailySeedKey } from '../game/rules';
import type { PlayerProfile } from '../types/game';

export const SAVE_KEY = 'hyperdrive_solar_profile_v3';

const backupKey = SAVE_KEY + '_previous';
function legacyScore() {
  try {
    const n = Number(localStorage.getItem('hyperdrive_best'));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function createDefaultProfile(): PlayerProfile {
  return {
    credits: 1200,
    reviveGems: 2,
    pilotXp: 0,
    highScore: legacyScore(),
    dailyBestScore: 0,
    dailyBestDate: getDailySeedKey(),
    totalDistance: 0,
    totalTris: 0,
    totalRuns: 0,
    streakCount: 0,
    unlockedShips: ['VALKYRIE'],
    selectedShip: 'VALKYRIE',
    shipRuns: { VALKYRIE: 0 },
    shipUpgrades: {},
    unlockedTrails: ['DEFAULT'],
    selectedTrail: 'DEFAULT',
    unlockedDecals: ['NONE', 'SOLAR_CREST'],
    selectedDecalOne: 'NONE',
    selectedDecalTwo: 'NONE',
    unlockedCrashFx: ['DEFAULT'],
    selectedCrashFx: 'DEFAULT',
    unlockedHomeThemes: ['VOID_INDIGO'],
    selectedHomeTheme: 'VOID_INDIGO',
    unlockedMaps: ['DYNAMIC_WARP', 'SOLAR_VALLEY'],
    selectedMap: 'DYNAMIC_WARP',
    unlockedLiveries: ['SOLAR_WHITE', 'STEALTH'],
    selectedLivery: 'SOLAR_WHITE',
    unlockedAbilities: ['EMP'],
    selectedAbility: 'EMP',
    upgrades: {
      solar: 1,
      handling: 1,
      boost: 1,
      shield: 1,
      magnet: 1,
      jump: 1,
    },
    contracts: [createContract(0), createContract(1), createContract(2)],
    controlScheme: 'TOUCH_HALVES',
    sensitivity: 1.0,
    haptics: true,
    nitroToggleMode: false,
    showTouchHud: true,
    claimedAchievements: [],
    lastDailyClaim: 0,
    privacyAccepted: false,
    starterChallengeSeen: false,
    starterChallengeDone: false,
    tutorialCompleted: false,
    dismissedPromos: [],
    isPremium: false,
    starterPackClaimed: false,
    doubleTris: false,
    freeAdQuadsDate: getDailySeedKey(),
    freeAdQuadsRemaining: 3,
    musicVolume: 0.7,
    sfxVolume: 0.85,
    bloomEnabled: true,
    renderScale: 100,
    fpsLimit: 60,
    shadowsEnabled: true,
    portalPreview: true,
    showFps: false,
    cameraMode: 'CHASE',
    effects: { ...effectsDefaults },
    qualityPreset:
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
        ? 'MOBILE_HIGH'
        : 'HIGH',
  };
}

export function loadProfile(): PlayerProfile {
  for (const key of [SAVE_KEY, backupKey]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return decodeProfile(raw);
    } catch {
      /* Try the previous snapshot if the newest was damaged. */
    }
  }
  return createDefaultProfile();
}

export function decodeProfile(raw: string): PlayerProfile {
  const base = createDefaultProfile();
  const todayKey = getDailySeedKey();
  const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !('credits' in parsed))
    throw new Error('Invalid pilot save');
  for (const key of Object.keys(parsed)) {
    if (!Object.hasOwn(base, key) && key !== 'grantClaimed' && key !== 'lastPod')
      Reflect.deleteProperty(parsed, key);
  }
  for (const [key, value] of Object.entries(base)) {
    const item = Reflect.get(parsed, key);
    if (
      (typeof value === 'number' &&
        (!Number.isFinite(item) || item < 0 || item > Number.MAX_SAFE_INTEGER)) ||
      (typeof value === 'boolean' && typeof item !== 'boolean') ||
      (typeof value === 'string' && typeof item !== 'string') ||
      (Array.isArray(value) &&
        (!Array.isArray(item) ||
          (!item.length && value.length) ||
          (key !== 'contracts' && item.some((v) => typeof v !== 'string'))))
    ) {
      Reflect.set(parsed, key, value);
    }
  }
  const merged: PlayerProfile = {
    ...base,
    ...parsed,
    upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
    shipRuns: { ...base.shipRuns, ...(parsed.shipRuns || {}) },
    shipUpgrades: { ...base.shipUpgrades, ...(parsed.shipUpgrades || {}) },
  };
  for (const key of Object.keys(base.upgrades) as (keyof PlayerProfile['upgrades'])[]) {
    const level = merged.upgrades[key];
    if (!Number.isInteger(level) || level < 1 || level > 5) merged.upgrades[key] = 1;
  }
  merged.upgrades = Object.fromEntries(
    Object.keys(base.upgrades).map((key) => [key, Reflect.get(merged.upgrades, key)]),
  ) as PlayerProfile['upgrades'];
  merged.shipUpgrades = {};
  merged.shipRuns = {};
  for (const { id } of SHIPS_CATALOG) {
    const record = parsed.shipUpgrades?.[id];
    const count = parsed.shipRuns?.[id] ?? 0;
    merged.shipRuns[id] = Number.isSafeInteger(count) && count >= 0 ? count : 0;
    if (!record) continue;
    const stats = { ...DEFAULT_SHIP_UPGRADES };
    for (const stat of Object.keys(stats) as (keyof typeof stats)[]) {
      const level = record[stat];
      if (Number.isInteger(level) && level >= 0 && level <= 5) stats[stat] = level;
    }
    merged.shipUpgrades[id] = stats;
  }
  if (
    !SHIPS_CATALOG.some(
      (ship) => ship.id === merged.selectedShip && merged.unlockedShips.includes(ship.id),
    )
  ) {
    merged.selectedShip = base.selectedShip;
    merged.unlockedShips = [...new Set([...base.unlockedShips, ...merged.unlockedShips])];
  }
  if (
    merged.contracts.length !== 3 ||
    merged.contracts.some(
      (c) =>
        !c ||
        typeof c.title !== 'string' ||
        ![c.target, c.progress, c.reward, c.xpReward].every((n) => Number.isFinite(n) && n >= 0),
    )
  )
    merged.contracts = base.contracts;
  if (!['TOUCH_HALVES', 'SLIDE', 'GYRO', 'JOYSTICK'].includes(merged.controlScheme))
    merged.controlScheme = base.controlScheme;
  merged.musicVolume = Math.min(1, merged.musicVolume);
  merged.sfxVolume = Math.min(1, merged.sfxVolume);
  merged.sensitivity = Math.max(0.1, Math.min(3, merged.sensitivity));
  merged.freeAdQuadsRemaining = Math.min(3, Math.floor(merged.freeAdQuadsRemaining));
  if (merged.renderScale !== 50 && merged.renderScale !== 75 && merged.renderScale !== 100) {
    merged.renderScale = 100;
  }
  if (merged.fpsLimit !== 30 && merged.fpsLimit !== 60 && merged.fpsLimit !== 0) {
    merged.fpsLimit = 60;
  }
  if (typeof merged.bloomEnabled !== 'boolean') merged.bloomEnabled = true;
  if (typeof merged.shadowsEnabled !== 'boolean') merged.shadowsEnabled = true;
  if (typeof merged.portalPreview !== 'boolean') merged.portalPreview = true;
  if (typeof merged.showFps !== 'boolean') merged.showFps = false;
  if (
    merged.cameraMode !== 'CHASE' &&
    merged.cameraMode !== 'CLOSE' &&
    merged.cameraMode !== 'COCKPIT'
  ) {
    merged.cameraMode = 'CHASE';
  }
  if (
    merged.qualityPreset !== 'LOW' &&
    merged.qualityPreset !== 'MOBILE_HIGH' &&
    merged.qualityPreset !== 'HIGH' &&
    merged.qualityPreset !== 'ULTRA'
  ) {
    merged.qualityPreset = base.qualityPreset;
  }
  if (typeof merged.isPremium !== 'boolean') merged.isPremium = false;
  if (typeof merged.starterPackClaimed !== 'boolean') merged.starterPackClaimed = false;
  if (typeof merged.doubleTris !== 'boolean') merged.doubleTris = false;
  if (typeof merged.tutorialCompleted !== 'boolean') merged.tutorialCompleted = false;
  if (merged.freeAdQuadsDate !== todayKey) {
    merged.freeAdQuadsDate = todayKey;
    merged.freeAdQuadsRemaining = 3;
  } else if (
    typeof merged.freeAdQuadsRemaining !== 'number' ||
    Number.isNaN(merged.freeAdQuadsRemaining)
  ) {
    merged.freeAdQuadsRemaining = 3;
  }
  if (merged.dailyBestDate !== todayKey) {
    merged.dailyBestDate = todayKey;
    merged.dailyBestScore = 0;
  }
  merged.effects = { ...effectsDefaults };
  for (const k of Object.keys(effectsDefaults) as Effect[]) {
    if (parsed.effects?.[k] === false) merged.effects[k] = false;
  }
  return merged;
}

export function resetStoredProfile(): PlayerProfile {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(backupKey);
    localStorage.removeItem('hyperdrive_best');
  } catch {
    // Ignore storage removal errors
  }
  const fresh = createDefaultProfile();
  fresh.privacyAccepted = true;
  fresh.starterChallengeSeen = true;
  saveProfile(fresh);
  return fresh;
}

export function saveProfile(profile: PlayerProfile): boolean {
  try {
    const current = localStorage.getItem(SAVE_KEY);
    if (current) {
      try {
        decodeProfile(current);
        localStorage.setItem(backupKey, current);
      } catch {
        /* Never replace the backup with an invalid snapshot. */
      }
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function triggerHaptic(enabled: boolean, pattern: number | number[] = 18): void {
  if (
    !enabled ||
    (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === false)
  )
    return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore platforms without Vibration API support
  }
}
