import {effectsDefaults} from './graphics';
import type { GameMode } from '../types/game';

/**
 * Deterministic 32-bit PRNG (Mulberry32) so Daily World produces the exact same track globally per day.
 */
export function hashSeedString(seedStr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr: string): () => number {
  let state = hashSeedString(seedStr) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailySeedKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface ShadowCasterBox {
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

/**
 * Checks whether the player's solar craft is inside the directional shadow cast by an obstacle.
 * Sun sits ahead on the horizon (around -Z with slight lateral offset `sunOffsetX`),
 * casting shadows toward +Z (behind obstacles toward the camera).
 */
export function isPointInShadowZone(
  shipX: number,
  shipY: number,
  shipZ: number,
  obstacle: ShadowCasterBox,
  sunElevation: number,
  sunOffsetX = 0,
): boolean {
  // High sun casts shorter shadows; low setting sun casts dramatic long shadows
  const elevationClamped = Math.max(0.08, Math.min(1, sunElevation));
  const shadowLength = Math.min(68, obstacle.height * (1.5 + (1 - elevationClamped) * 5.2));
  const shadowEndZ = obstacle.z + obstacle.depth * 0.5 + shadowLength;
  const shadowStartZ = obstacle.z + obstacle.depth * 0.5;

  if (shipZ < shadowStartZ || shipZ > shadowEndZ) {
    return false;
  }

  // Distance ratio along shadow from obstacle base
  const t = (shipZ - shadowStartZ) / Math.max(0.1, shadowLength);
  // Shadow tapers vertically from obstacle top down to ground level at shadow tip
  const shadowCeilingAtZ = obstacle.height * (1 - t);
  if (shipY > shadowCeilingAtZ + 0.35) {
    return false;
  }

  // Lateral slant away from sunOffsetX
  const lateralShift = -sunOffsetX * t * 0.35;
  const shadowCenterX = obstacle.x + lateralShift;
  const halfShadowWidth = obstacle.width * 0.52;

  return Math.abs(shipX - shadowCenterX) <= halfShadowWidth;
}

export interface SolarStepInput {
  sunElevation: number;
  solarBattery: number;
  inShadow: boolean;
  inVoid: boolean;
  isBoosting: boolean;
  gameMode: GameMode;
  solarDecayRate: number;
  solarRechargeRate: number;
  dt: number;
}

export interface SolarStepOutput {
  sunElevation: number;
  solarBattery: number;
  sunsetReached: boolean;
}

/**
 * Updates sun elevation and solar battery based on sunlight vs shadow exposure.
 */
export function stepSunAndSolar(input: SolarStepInput): SolarStepOutput {
  const {
    inShadow,
    inVoid,
    isBoosting,
    gameMode,
    solarDecayRate,
    solarRechargeRate,
    dt,
  } = input;

  let solarBattery = input.solarBattery;
  let sunElevation = input.sunElevation;

  if (inVoid || gameMode === 'SUNRISE') {
    solarBattery = Math.min(100, solarBattery + solarRechargeRate * 1.4 * dt);
  } else if (inShadow) {
    solarBattery = Math.max(0, solarBattery - solarDecayRate * dt);
  } else {
    solarBattery = Math.min(100, solarBattery + solarRechargeRate * dt);
  }

  if (gameMode === 'SUNRISE') {
    // Sun stays warmly poised above the horizon in Sunrise mode
    sunElevation = Math.max(0.55, Math.min(0.85, sunElevation));
    return { sunElevation, solarBattery, sunsetReached: false };
  }

  // Base sunset rate; Apocalypse sets faster; empty solar battery accelerates sunset
  const modeRate = gameMode === 'APOCALYPSE' ? 0.0155 : 0.0105;
  const shadowPenalty = inShadow && solarBattery <= 5 ? 0.022 : inShadow ? 0.006 : 0;
  const boostHold = isBoosting ? 0.004 : 0;
  const netRate = Math.max(0.001, modeRate + shadowPenalty - boostHold);

  if (!inVoid) {
    sunElevation = Math.max(0, sunElevation - netRate * dt);
  }

  return {
    sunElevation,
    solarBattery,
    sunsetReached: sunElevation <= 0,
  };
}

export interface TriCollectionState {
  trisInSet: number;
  multiplier: number;
  runTris: number;
  completedSet: boolean;
}

export function collectTri(
  state: Pick<TriCollectionState, 'trisInSet' | 'multiplier' | 'runTris'>,
  maxMultiplier = 30,
): TriCollectionState {
  const nextRunTris = state.runTris + 1;
  const nextInSet = state.trisInSet + 1;
  if (nextInSet >= 5) {
    return {
      trisInSet: 0,
      multiplier: Math.min(maxMultiplier, state.multiplier + 1),
      runTris: nextRunTris,
      completedSet: true,
    };
  }
  return {
    trisInSet: nextInSet,
    multiplier: state.multiplier,
    runTris: nextRunTris,
    completedSet: false,
  };
}

export type CollisionOutcome = 'NONE' | 'CLEARED_OVER' | 'GLANCE' | 'DIRECT_HIT';

/**
 * Distinguishes jumping cleanly over an obstacle, side-swiping the outer wing edge (Glance),
 * and a fatal head-on center collision (Direct Hit).
 */
export function resolveObstacleCollision(
  shipX: number,
  shipY: number,
  obsX: number,
  obsWidth: number,
  obsHeight: number,
  shipRadius = 0.85,
): { outcome: CollisionOutcome; pushDirection: -1 | 1 } {
  const dx = shipX - obsX;
  const absDx = Math.abs(dx);
  const fullHitThreshold = obsWidth * 0.5 + shipRadius;

  if (absDx >= fullHitThreshold) {
    return { outcome: 'NONE', pushDirection: dx >= 0 ? 1 : -1 };
  }

  // Vertical clearance (e.g., jumping over hurdles/monoliths)
  if (shipY - 0.45 > obsHeight) {
    return { outcome: 'CLEARED_OVER', pushDirection: dx >= 0 ? 1 : -1 };
  }

  // Outer wingtip graze zone (~outer 24% of hitbox) -> Glancing hit!
  const directCoreHalf = Math.max(0.4, obsWidth * 0.38);
  const pushDirection: -1 | 1 = dx >= 0 ? 1 : -1;
  if (absDx > directCoreHalf) {
    return { outcome: 'GLANCE', pushDirection };
  }

  return { outcome: 'DIRECT_HIT', pushDirection };
}

export interface ObstacleCollider {
  /** Local X offset from obstacle group center */
  ox: number;
  /** Local Z offset from obstacle group center */
  oz: number;
  /** Full width along X */
  w: number;
  /** Full height along Y (resting on y = 0) */
  h: number;
  /** Full depth along Z */
  d: number;
}

/**
 * Continuous swept-Z collision check against a concrete sub-block collider.
 * Prevents high-speed frame-step tunneling and guarantees direct impacts destroy
 * the craft instead of letting it pass through buildings or pillars.
 */
export function resolveSweptBoxCollision(
  shipX: number,
  shipY: number,
  prevObsZ: number,
  currObsZ: number,
  obsX: number,
  col: ObstacleCollider,
  shipHalfW = 1.65,
  shipHalfZ = 1.85,
  shipGrazeExtra = 0.25,
): { outcome: CollisionOutcome; pushDirection: -1 | 1 } {
  const minZ = Math.min(prevObsZ, currObsZ) + col.oz - col.d * 0.5 - shipHalfZ;
  const maxZ = Math.max(prevObsZ, currObsZ) + col.oz + col.d * 0.5 + shipHalfZ;
  if (0 < minZ || 0 > maxZ) {
    return { outcome: 'NONE', pushDirection: shipX >= obsX + col.ox ? 1 : -1 };
  }

  const dx = shipX - (obsX + col.ox);
  const absDx = Math.abs(dx);
  const pushDirection: -1 | 1 = dx >= 0 ? 1 : -1;
  const solidHalfW = col.w * 0.5 + shipHalfW;
  const grazeHalfW = solidHalfW + shipGrazeExtra;

  if (absDx >= grazeHalfW) {
    return { outcome: 'NONE', pushDirection };
  }

  if (shipY - 0.35 > col.h) {
    return { outcome: 'CLEARED_OVER', pushDirection };
  }

  if (absDx >= solidHalfW) {
    return { outcome: 'GLANCE', pushDirection };
  }

  return { outcome: 'DIRECT_HIT', pushDirection };
}

export function computePilotLevel(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  startingMultiplierBonus: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const maxLevel = 25;
  let level = 1;
  let threshold = 0;
  let step = 400;

  while (level < maxLevel && safeXp >= threshold + step) {
    threshold += step;
    level++;
    step = Math.round(step * 1.15);
  }

  const currentLevelXp = safeXp - threshold;
  const nextLevelXp = level >= maxLevel ? currentLevelXp : step;
  const progressPct =
    level >= maxLevel ? 100 : Math.min(100, Math.round((currentLevelXp / Math.max(1, step)) * 100));

  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progressPct,
    startingMultiplierBonus: Math.floor((level - 1) / 3),
  };
}

/**
 * Determines whether a portrait mobile viewport should be auto-rotated into a true landscape stage.
 */
export function shouldUseLandscapeViewportRotation(
  width: number,
  height: number,
  isCoarsePointer: boolean,
): boolean {
  if (width <= 0 || height <= 0) return false;
  return height > width && isCoarsePointer;
}

// A narrow desktop window stays upright. A phone with rotation locked gets
// a clockwise stage so its long edge still maps to the flight's horizontal axis.
export function landscapeStage(width: number, height: number, touch: boolean) {
  const rotated = shouldUseLandscapeViewportRotation(width, height, touch);
  const w = Math.max(1, rotated ? height : width);
  const h = Math.min(Math.max(1, rotated ? width : height), w * 0.8);
  const scale = Math.min(1, w / 640, h / 320);
  return { rotated, width: w / scale, height: h / scale, scale };
}

/**
 * Converts physical pointer deltas into visual stage deltas when rotated +90deg clockwise.
 */
export function mapPointerDeltaForRotation(
  dx: number,
  dy: number,
  rotatedClockwise90: boolean,
): { dx: number; dy: number } {
  if (!rotatedClockwise90) return { dx, dy };
  return { dx: dy, dy: -dx };
}

/**
 * Converts physical pointer offset from element center into local visual offset when rotated +90deg clockwise.
 */
export function mapLocalOffsetForRotation(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number,
  rotatedClockwise90: boolean,
): { x: number; y: number } {
  const px = clientX - centerX;
  const py = clientY - centerY;
  if (!rotatedClockwise90) return { x: px, y: py };
  return { x: py, y: -px };
}

/**
 * Checks collision for overhead shadow tunnels: flying cleanly between side pillars below roofBottomY is safe.
 */
export function resolveTunnelCollision(
  shipX: number,
  shipY: number,
  tunnelX: number,
  halfGap = 3.8,
  outerHalfWidth = 6.2,
  roofBottomY = 4.6,
  roofTopY = 7.2,
  shipRadius = 0.85,
): CollisionOutcome {
  const absDx = Math.abs(shipX - tunnelX);
  if (absDx >= outerHalfWidth + shipRadius) {
    return 'NONE';
  }
  // Inside open central tunnel corridor
  if (absDx + shipRadius * 0.7 < halfGap) {
    if (shipY + 0.35 < roofBottomY || shipY - 0.4 > roofTopY) {
      return 'NONE';
    }
    return 'DIRECT_HIT';
  }
  // Side pillars (any overlap past inner corridor wall is a solid pillar impact)
  if (shipY - 0.4 > roofTopY) {
    return 'CLEARED_OVER';
  }
  return absDx < halfGap ? 'GLANCE' : 'DIRECT_HIT';
}

export type CrashProtectionOutcome =
  | 'IMMUNE'
  | 'CONSUME_SHIELD'
  | 'TRIGGER_PORTAL'
  | 'FATAL';

/**
 * Priority order on fatal obstacle hit: Sunrise/Invuln -> Shield -> Emergency Portal -> Crash.
 */
export function resolveCrashProtection(input: {
  gameMode: GameMode;
  invulnerableTimer: number;
  shieldCharges: number;
  portalCharges: number;
}): CrashProtectionOutcome {
  if (input.invulnerableTimer > 0) {
    return 'IMMUNE';
  }
  if (input.shieldCharges > 0) {
    return 'CONSUME_SHIELD';
  }
  if (input.portalCharges > 0) {
    return 'TRIGGER_PORTAL';
  }
  return 'FATAL';
}

/**
 * Formats remaining time until next UTC daily world reset (HH:MM).
 */
export function getDailyResetCountdown(now = new Date()): string {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
  );
  const diffMin = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 60000));
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

export const GEM_CREDIT_COST = 400;

export function shouldOfferRevive(hasRevivedThisRun: boolean): boolean {
  return !hasRevivedThisRun;
}

export function canExchangeCreditsForGem(credits: number, cost = GEM_CREDIT_COST): boolean {
  return credits >= cost;
}

export function computeShipLevel(stats?: Partial<Record<'float' | 'pickup' | 'boost' | 'xp' | 'battery', number>>): number {
  if (!stats) return 0;
  const sum =
    (stats.float || 0) +
    (stats.pickup || 0) +
    (stats.boost || 0) +
    (stats.xp || 0) +
    (stats.battery || 0);
  return Math.min(5, Math.floor(sum / 2));
}

export function getStarterChallengeSummary(totalRuns: number): {
  title: string;
  completed: boolean;
  rewardText: string;
} {
  if (totalRuns < 1) {
    return {
      title: 'Starter Challenge 1: Play 1 round',
      completed: false,
      rewardText: '20 Tris + 20 XP + 1 Gem',
    };
  }
  return {
    title: 'Starter Challenge 2: Reach 1,500m in 1 run',
    completed: false,
    rewardText: '400 Credits + 250 XP',
  };
}

export function resolvePostSplashPhase(
  privacyAccepted: boolean,
  starterChallengeSeen: boolean,
): 'PRIVACY' | 'STARTER_POPUP' | 'DONE' {
  if (!privacyAccepted) return 'PRIVACY';
  if (!starterChallengeSeen) return 'STARTER_POPUP';
  return 'DONE';
}

export function resolvePostPrivacyPhase(
  starterChallengeSeen: boolean,
): 'STARTER_POPUP' | 'DONE' {
  return starterChallengeSeen ? 'DONE' : 'STARTER_POPUP';
}

export const FLIGHT_LOADING_TIPS: readonly string[] = [
  'Collect 5 cyan Tris in a row to boost your score multiplier.',
  'Stay in direct sunlight to recharge solar power—shadows drain your battery.',
  'Steer left and right to weave between monoliths and dodge drifting cloud shadows.',
  'Boosting pushes back the setting sun and charges extra speed.',
  'Graze the outer edge of a monolith for a Wingtip Glance instead of crashing.',
  'Upgrade Float Time, Pickup Range, and Boost Time per ship in the Hangar.',
];

export function getLoadingStageIndex(progress: number, stageCount: number): number {
  if (stageCount <= 1) return 0;
  const clamped = Math.max(0, Math.min(100, progress));
  if (clamped >= 98) return stageCount - 1;
  return Math.min(stageCount - 2, Math.floor((clamped / 98) * (stageCount - 1)));
}

export function getFlightLoadingTip(seed: number): string {
  const idx = Math.abs(Math.floor(seed)) % FLIGHT_LOADING_TIPS.length;
  return FLIGHT_LOADING_TIPS[idx];
}

export const DEFAULT_ADVANCED_OPTIONS = {
  effects: effectsDefaults,
  bloomEnabled: true,
  renderScale: 100 as 50 | 75 | 100,
  fpsLimit: 60 as 30 | 60 | 0,
  shadowsEnabled: true,
  portalPreview: true,
  showFps: false,
};

export function computeTargetFrameIntervalMs(fpsLimit: 30 | 60 | 0): number {
  if (fpsLimit === 30) return 1000 / 30;
  if (fpsLimit === 60) return 1000 / 60;
  return 0;
}

export function computeEffectiveSteer(
  analogSteer: number,
  leftHeld: boolean,
  rightHeld: boolean,
  sensitivity: number,
): number {
  const sens = Math.max(0.5, Math.min(1.8, sensitivity || 1));
  let keySteer = 0;
  if (leftHeld) keySteer -= 1;
  if (rightHeld) keySteer += 1;
  const combined = analogSteer + keySteer * sens;
  return Math.max(-1.8, Math.min(1.8, combined));
}

export function getDailyFreeQuadsRemaining(
  storedDate: string,
  storedRemaining: number,
  todayKey: string,
): number {
  if (storedDate !== todayKey) return 3;
  return Math.max(0, Math.min(3, Math.floor(storedRemaining)));
}

export function applyTriMultiplier(amount: number, doubleTris: boolean): number {
  return Math.max(0, Math.floor(amount)) * (doubleTris ? 2 : 1);
}

export function toRomanNumeral(num: number): string {
  const n = Math.max(1, Math.floor(num));
  const pairs: Array<[number, string]> = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of pairs) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function formatQualityLabel(q: string): string {
  if (q === 'LOW') return 'Low';
  if (q === 'MOBILE_HIGH') return 'Medium';
  if (q === 'HIGH') return 'High';
  return 'Ultra';
}

export function getOfferCountdownLabel(nowMs: number): string {
  const windowMs = 48 * 60 * 60 * 1000;
  const remaining = Math.max(0, windowMs - (nowMs % windowMs));
  const days = Math.floor(remaining / (24 * 60 * 60 * 1000));
  const hours = Math.floor((remaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  return `${days} day${days === 1 ? '' : 's'} ${hours} hour${hours === 1 ? '' : 's'}`;
}

export function getTutorialPromptText(
  phase: 'NONE' | 'STEER' | 'GREAT' | 'COLLECT_TRIS' | 'COMPLETE' | 'GENTLE_TIP' | 'DONE',
  trisLeft: number,
): string {
  switch (phase) {
    case 'STEER':
      return 'Touch the sides of the screen to steer';
    case 'GREAT':
      return 'Great';
    case 'COLLECT_TRIS': {
      const rem = Math.max(1, Math.floor(trisLeft));
      return `Collect ${rem} Tri${rem === 1 ? '' : 's'}`;
    }
    case 'COMPLETE':
      return 'You did it';
    case 'GENTLE_TIP':
      return 'Touch closer to the center of the screen to steer gently';
    default:
      return '';
  }
}

/**
 * Maps normalized horizontal pointer position (0 = left edge, 0.5 = center, 1 = right edge)
 * to gentle steering near the center and sharp steering near screen edges.
 */
export function computeProportionalSteerFromNormX(normX: number): number {
  const clamped = Math.max(0, Math.min(1, normX));
  const centered = (clamped - 0.5) * 2; // -1 .. +1
  const sign = centered < 0 ? -1 : 1;
  const mag = Math.abs(centered);
  if (mag < 0.04) return 0;
  // Minimum gentle turn 0.30 near center, ramping smoothly to 1.0 near the edge
  return sign * Math.min(1, 0.3 + mag * 0.7);
}

/**
 * Computes cinematic intro timeline state from elapsed run seconds:
 * flash fade -> tilted house + title shot -> sweeping pullback onto glider.
 */
export function computeRunIntroState(
  elapsedSec: number,
  titleDuration = 2.05,
  sweepDuration = 1.05,
): {
  phase: 'TITLE_SHOT' | 'SWEEP_IN' | 'DONE';
  flashOpacity: number;
  titleAlpha: number;
  sweepT: number;
} {
  const t = Math.max(0, elapsedSec);
  const flashOpacity = t < 0.62 ? Math.pow(1 - t / 0.62, 1.8) : 0;

  if (t < titleDuration) {
    const fadeIn = Math.min(1, t / 0.28);
    const fadeOut = t > titleDuration - 0.35 ? Math.max(0, (titleDuration - t) / 0.35) : 1;
    return {
      phase: 'TITLE_SHOT',
      flashOpacity,
      titleAlpha: Math.min(fadeIn, fadeOut),
      sweepT: 0,
    };
  }

  const sweepElapsed = t - titleDuration;
  if (sweepElapsed < sweepDuration) {
    const raw = Math.max(0, Math.min(1, sweepElapsed / sweepDuration));
    // Smooth cubic ease-in-out
    const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    return {
      phase: 'SWEEP_IN',
      flashOpacity: 0,
      titleAlpha: 0,
      sweepT: eased,
    };
  }

  return {
    phase: 'DONE',
    flashOpacity: 0,
    titleAlpha: 0,
    sweepT: 1,
  };
}

export interface FlightCameraRigInput {
  shipX: number;
  shipY: number;
  steerInput: number;
  shipVelX: number;
  shipVelY: number;
  isBoosting: boolean;
  isPortrait: boolean;
  cameraModeIdx: number;
  speedRatio: number;
  hoverHeight?: number;
}

export interface FlightCameraRigOutput {
  targetCamX: number;
  targetCamY: number;
  targetCamZ: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  targetCamRoll: number;
  targetFov: number;
  targetShipRoll: number;
  targetShipPitch: number;
}

/**
 * Pure camera & craft banking solver tuned to Race The Sun motion feel:
 * horizon rolls gently with the glider bank, camera lags laterally for agile carving,
 * look-at leads into turns for subtle sweeping yaw, and FOV breathes with speed/boost.
 */
export function computeFlightCameraRig(input: FlightCameraRigInput): FlightCameraRigOutput {
  const hover = input.hoverHeight ?? 1.5;
  const steer = Math.max(-1.25, Math.min(1.25, input.steerInput));
  const speedR = Math.max(0, Math.min(1.5, input.speedRatio));
  const absSteer = Math.abs(steer);

  const targetShipRoll = -steer * 0.54 || 0;
  const targetShipPitch = input.shipVelY * 0.024 - absSteer * 0.02 + (input.isBoosting ? -0.045 : 0);

  // Close / Nose camera modes preserve proportional banking and yaw lead
  if (input.cameraModeIdx === 1) {
    return {
      targetCamX: input.shipX - steer * 0.75,
      targetCamY: 2.95 + absSteer * 0.12,
      targetCamZ: 6.9 + (input.isBoosting ? 0.55 : 0),
      lookAtX: input.shipX + steer * 1.9 + input.shipVelX * 0.06,
      lookAtY: input.shipY + 0.45,
      lookAtZ: -44,
      targetCamRoll: steer * 0.11 || 0,
      targetFov: Math.min(75, 62 + speedR * 3 + (input.isBoosting ? 7.5 : 0)),
      targetShipRoll,
      targetShipPitch,
    };
  }
  if (input.cameraModeIdx === 2) {
    return {
      targetCamX: input.shipX,
      targetCamY: input.shipY + 0.62,
      targetCamZ: -0.65,
      lookAtX: input.shipX + steer * 3.0 + input.shipVelX * 0.08,
      lookAtY: input.shipY + 0.35,
      lookAtZ: -52,
      targetCamRoll: steer * 0.18 || 0,
      targetFov: Math.min(76, 65 + speedR * 3 + (input.isBoosting ? 7.5 : 0)),
      targetShipRoll,
      targetShipPitch,
    };
  }

  // Default elevated Chase view matched to the video framing
  const baseY = input.isPortrait ? 5.3 : 4.55;
  const baseZ = input.isPortrait ? 13.8 : 11.9;
  const boostZ = input.isBoosting ? 0.95 : 0;
  const boostY = input.isBoosting ? -0.18 : 0;
  const bankLiftY = absSteer * 0.18;

  return {
    targetCamX: input.shipX - steer * 1.35,
    targetCamY: baseY + bankLiftY + boostY + (input.shipY - hover) * 0.22,
    targetCamZ: baseZ + boostZ,
    lookAtX: input.shipX + steer * 2.4 + input.shipVelX * 0.08,
    lookAtY: input.isPortrait ? 1.75 : 1.62 + (input.shipY - hover) * 0.14,
    lookAtZ: -48,
    // Positive camera roll tilts rendered horizon right-down to match right-down wing bank
    targetCamRoll: steer * 0.145 || 0,
    targetFov: Math.min(74, 61 + speedR * 2.8 + absSteer * 1.8 + (input.isBoosting ? 7.0 : 0)),
    targetShipRoll,
    targetShipPitch,
  };
}

export interface IntroCameraPose {
  camX: number;
  camY: number;
  camZ: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  roll: number;
  fov: number;
  shipY: number;
  shipZ: number;
  shipPitch: number;
  shipRoll: number;
}

/**
 * Computes the tilted drifting house title shot and sweeping curved pullback onto the glider.
 */
export function computeIntroCameraPose(
  phase: 'TITLE_SHOT' | 'SWEEP_IN',
  elapsedSec: number,
  sweepT: number,
  isPortrait: boolean,
  hoverHeight = 1.5,
): IntroCameraPose {
  const t = Math.max(0, elapsedSec);
  const titleDrift = Math.min(1, t / 2.05);
  const titleCamX = 2.2 - titleDrift * 0.55;
  const titleCamY = 2.15 + titleDrift * 0.14;
  const titleCamZ = 2.0 - titleDrift * 0.8;
  const titleLookX = -0.6 + titleDrift * 0.18;
  const titleLookY = 2.75;
  const titleLookZ = -24;
  const titleRoll = -0.175 + titleDrift * 0.025;

  if (phase === 'TITLE_SHOT') {
    return {
      camX: titleCamX,
      camY: titleCamY,
      camZ: titleCamZ,
      lookAtX: titleLookX,
      lookAtY: titleLookY,
      lookAtZ: titleLookZ,
      roll: titleRoll,
      fov: 57,
      shipY: 4.5,
      shipZ: -15,
      shipPitch: -0.16,
      shipRoll: 0.12,
    };
  }

  const s = Math.max(0, Math.min(1, sweepT));
  const endCamY = isPortrait ? 5.3 : 4.55;
  const endCamZ = isPortrait ? 13.8 : 11.9;
  // Curved lateral swoop arc passing behind the glider as the horizon levels
  const arcSwing = Math.sin(s * Math.PI) * 1.9;
  const endLookY = isPortrait ? 1.75 : 1.62;
  const shipDropSettle = Math.sin(s * Math.PI) * -0.06;

  return {
    camX: titleCamX * (1 - s) + arcSwing * 0.35,
    camY: titleCamY + (endCamY - titleCamY) * s + Math.sin(s * Math.PI) * 0.55,
    camZ: titleCamZ + (endCamZ - titleCamZ) * s,
    lookAtX: titleLookX * (1 - s),
    lookAtY: titleLookY + (endLookY - titleLookY) * s,
    lookAtZ: titleLookZ + (-48 - titleLookZ) * s,
    roll: titleRoll * (1 - s) || 0,
    fov: 57 + (61 - 57) * s + Math.sin(s * Math.PI) * 2.5,
    shipY: 4.5 + (hoverHeight - 4.5) * s,
    shipZ: -15 * (1 - s) || 0,
    shipPitch: -0.16 * (1 - s) + shipDropSettle,
    shipRoll: 0.12 * (1 - s) - Math.sin(s * Math.PI * 1.4) * 0.08 * (1 - s),
  };
}

/**
 * Computes the dramatic tilted crash / revive camera tumbling slowly above the impact site.
 */
export function computeCrashCameraPose(
  crashElapsedSec: number,
  shipX: number,
  shipY: number,
): {
  camX: number;
  camY: number;
  camZ: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  roll: number;
} {
  const t = Math.max(0, crashElapsedSec);
  const settle = Math.min(1, t / 0.85);
  const eased = 1 - Math.pow(1 - settle, 3);
  const drift = Math.min(14, t * 2.1);

  return {
    camX: shipX - 2.6 * eased - Math.sin(t * 0.25) * 1.1,
    camY: Math.max(3.6, shipY + 2.4) + 5.8 * eased + Math.sin(t * 0.4) * 0.25,
    camZ: 10.5 + 8.5 * eased + drift * 0.35,
    lookAtX: shipX + 1.8 * eased,
    lookAtY: Math.max(0.8, shipY * 0.5) + 0.8 * eased,
    lookAtZ: -26 - drift,
    roll: 0.28 * eased + Math.sin(t * 0.35) * 0.035,
  };
}

// Start about halfway up each craft's speed range, preserving upgrade headroom.
export function launchSpeed(base: number, top: number) {
  return base + .52 * (top - base);
}

export function crossesPickup(start: number, end: number) {
  return start <= 2.2 && end >= -2.2;
}
