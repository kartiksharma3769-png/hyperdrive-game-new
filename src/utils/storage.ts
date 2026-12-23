import { createContract } from '../data/catalogs';
import { getDailySeedKey } from '../game/rules';
import type { PlayerProfile } from '../types/game';

export const SAVE_KEY = 'hyperdrive_solar_profile_v3';

export function createDefaultProfile(): PlayerProfile {
  return {
    credits: 1200,
    reviveGems: 2,
    pilotXp: 0,
    highScore: parseInt(localStorage.getItem('hyperdrive_best') || '0', 10) || 0,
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
    qualityPreset: 'ULTRA',
  };
}

export function loadProfile(): PlayerProfile {
  const base = createDefaultProfile();
  const todayKey = getDailySeedKey();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const merged: PlayerProfile = {
      ...base,
      ...parsed,
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
      shipRuns: { ...base.shipRuns, ...(parsed.shipRuns || {}) },
      shipUpgrades: { ...base.shipUpgrades, ...(parsed.shipUpgrades || {}) },
    };
    if (typeof merged.reviveGems !== 'number' || Number.isNaN(merged.reviveGems)) {
      merged.reviveGems = base.reviveGems;
    }
    if (typeof merged.totalRuns !== 'number' || Number.isNaN(merged.totalRuns)) {
      merged.totalRuns = 0;
    }
    if (typeof merged.streakCount !== 'number' || Number.isNaN(merged.streakCount)) {
      merged.streakCount = 0;
    }
    if (!Array.isArray(merged.unlockedTrails) || merged.unlockedTrails.length === 0) {
      merged.unlockedTrails = base.unlockedTrails;
    }
    if (!Array.isArray(merged.unlockedDecals) || merged.unlockedDecals.length === 0) {
      merged.unlockedDecals = base.unlockedDecals;
    }
    if (!Array.isArray(merged.unlockedCrashFx) || merged.unlockedCrashFx.length === 0) {
      merged.unlockedCrashFx = base.unlockedCrashFx;
    }
    if (!Array.isArray(merged.unlockedHomeThemes) || merged.unlockedHomeThemes.length === 0) {
      merged.unlockedHomeThemes = base.unlockedHomeThemes;
    }
    if (!Array.isArray(merged.dismissedPromos)) {
      merged.dismissedPromos = [];
    }
    if (!Array.isArray(merged.contracts) || merged.contracts.length < 3) {
      merged.contracts = [createContract(0), createContract(1), createContract(2)];
    }
    if (!Array.isArray(merged.claimedAchievements)) {
      merged.claimedAchievements = [];
    }
    if (typeof merged.sensitivity !== 'number' || Number.isNaN(merged.sensitivity)) {
      merged.sensitivity = 1.0;
    }
    if (typeof merged.musicVolume !== 'number' || Number.isNaN(merged.musicVolume)) {
      merged.musicVolume = 0.7;
    }
    if (typeof merged.sfxVolume !== 'number' || Number.isNaN(merged.sfxVolume)) {
      merged.sfxVolume = 0.85;
    }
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
      merged.qualityPreset = 'ULTRA';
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
    return merged;
  } catch {
    return base;
  }
}

export function resetStoredProfile(): PlayerProfile {
  try {
    localStorage.removeItem(SAVE_KEY);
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

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(profile));
    localStorage.setItem('hyperdrive_best', String(Math.floor(profile.highScore)));
  } catch {
    // Ignore quota/private-mode storage errors gracefully
  }
}

export function triggerHaptic(enabled: boolean, pattern: number | number[] = 18): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore platforms without Vibration API support
  }
}
