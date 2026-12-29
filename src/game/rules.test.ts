import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShipPowerScore,
  getActiveShipStats,
  SHIPS_CATALOG,
} from '../data/catalogs';
import type { PlayerProfile } from '../types/game';
import {
  applyTriMultiplier,
  canExchangeCreditsForGem,
  collectTri,
  computePilotLevel,
  computeShipLevel,
  createSeededRng,
  formatQualityLabel,
  GEM_CREDIT_COST,
  getDailyFreeQuadsRemaining,
  getDailyResetCountdown,
  getDailySeedKey,
  getFlightLoadingTip,
  getLoadingStageIndex,
  getOfferCountdownLabel,
  getStarterChallengeSummary,
  isPointInShadowZone,
  FLIGHT_LOADING_TIPS,
  toRomanNumeral,
  mapLocalOffsetForRotation,
  mapPointerDeltaForRotation,
  resolveCrashProtection,
  resolveObstacleCollision,
  resolveSweptBoxCollision,
  resolvePostPrivacyPhase,
  resolvePostSplashPhase,
  resolveTunnelCollision,
  shouldOfferRevive,
  shouldUseLandscapeViewportRotation,
  landscapeStage,
  stepSunAndSolar,
  getTutorialPromptText,
  computeProportionalSteerFromNormX,
  computeRunIntroState,
  computeFlightCameraRig,
  computeIntroCameraPose,
  computeCrashCameraPose,
  computeEffectiveSteer,
  computeTargetFrameIntervalMs,
} from './rules';

test('createSeededRng is deterministic for the same daily seed', () => {
  const key = getDailySeedKey(new Date('2026-12-18T12:00:00Z'));
  assert.equal(key, '2026-12-18');
  const rngA = createSeededRng(key);
  const rngB = createSeededRng(key);
  const seqA = [rngA(), rngA(), rngA(), rngA()];
  const seqB = [rngB(), rngB(), rngB(), rngB()];
  assert.deepEqual(seqA, seqB);
});

test('isPointInShadowZone detects craft inside trailing directional shadow and clears when high enough', () => {
  const monolith = { x: 0, z: -20, width: 4, height: 10, depth: 2 };
  // Directly behind monolith on ground level -> inside shadow
  assert.equal(isPointInShadowZone(0, 1.1, -8, monolith, 0.4, 0), true);
  // Far to the side -> in sunlight
  assert.equal(isPointInShadowZone(8, 1.1, -8, monolith, 0.4, 0), false);
  // Jumping high above the shadow ceiling -> in sunlight
  assert.equal(isPointInShadowZone(0, 12, -8, monolith, 0.4, 0), false);
});

test('stepSunAndSolar drains battery in shadow, recharges in sun, and never sets in SUNRISE mode', () => {
  const inShadow = stepSunAndSolar({
    sunElevation: 0.5,
    solarBattery: 80,
    inShadow: true,
    inVoid: false,
    isBoosting: false,
    gameMode: 'ENDLESS',
    solarDecayRate: 30,
    solarRechargeRate: 20,
    dt: 1.0,
  });
  assert.equal(inShadow.solarBattery, 50);
  assert.ok(inShadow.sunElevation < 0.5);

  const inSunrise = stepSunAndSolar({
    sunElevation: 0.6,
    solarBattery: 40,
    inShadow: true,
    inVoid: false,
    isBoosting: false,
    gameMode: 'SUNRISE',
    solarDecayRate: 30,
    solarRechargeRate: 20,
    dt: 1.0,
  });
  assert.equal(inSunrise.sunsetReached, false);
  assert.ok(inSunrise.solarBattery > 40);
});

test('collectTri increases multiplier every 5 Tris', () => {
  let state = { trisInSet: 0, multiplier: 1, runTris: 0, completedSet: false };
  for (let i = 0; i < 4; i++) {
    state = collectTri(state);
    assert.equal(state.multiplier, 1);
    assert.equal(state.completedSet, false);
  }
  state = collectTri(state);
  assert.equal(state.multiplier, 2);
  assert.equal(state.trisInSet, 0);
  assert.equal(state.runTris, 5);
  assert.equal(state.completedSet, true);
});

test('resolveObstacleCollision separates direct hit, wingtip glance, and jump clear', () => {
  const direct = resolveObstacleCollision(0.2, 1.1, 0, 4.0, 6.0);
  assert.equal(direct.outcome, 'DIRECT_HIT');

  const glance = resolveObstacleCollision(2.3, 1.1, 0, 4.0, 6.0);
  assert.equal(glance.outcome, 'GLANCE');
  assert.equal(glance.pushDirection, 1);

  const cleared = resolveObstacleCollision(0, 7.0, 0, 4.0, 6.0);
  assert.equal(cleared.outcome, 'CLEARED_OVER');
});

test('computePilotLevel advances smoothly and grants multiplier bonus', () => {
  const lv1 = computePilotLevel(0);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.startingMultiplierBonus, 0);

  const lvUp = computePilotLevel(2000);
  assert.ok(lvUp.level >= 4);
  assert.ok(lvUp.startingMultiplierBonus >= 1);
});

test('landscape rotation helpers detect portrait mobile and remap coordinates cleanly', () => {
  assert.equal(shouldUseLandscapeViewportRotation(390, 844, true), true);
  assert.equal(shouldUseLandscapeViewportRotation(390, 844, false), false);
  assert.equal(shouldUseLandscapeViewportRotation(844, 390, true), false);
  assert.equal(shouldUseLandscapeViewportRotation(1440, 900, false), false);

  assert.deepEqual(mapPointerDeltaForRotation(10, 25, false), { dx: 10, dy: 25 });
  assert.deepEqual(mapPointerDeltaForRotation(10, 25, true), { dx: 25, dy: -10 });

  assert.deepEqual(mapLocalOffsetForRotation(120, 240, 100, 200, true), { x: 40, y: -20 });
});

test('landscape fits phones, tablets and narrow desktop windows without clipping', () => {
  for (const [w,h] of [[390,844],[844,390],[568,320],[1024,1366],[800,800],[1440,900],[360,740]]) {
    for(const touch of [true,false]) {
      const s = landscapeStage(w,h,touch);
      assert.equal(s.rotated, touch && h > w);
      assert.ok(s.width > s.height && s.width >= 640 && s.height >= 320);
      assert.ok((s.rotated ? s.height : s.width)*s.scale <= w+.001);
      assert.ok((s.rotated ? s.width : s.height)*s.scale <= h+.001);
    }
  }
  assert.deepEqual(landscapeStage(390,844,true), {width:844,height:390,rotated:true,scale:1});
  assert.deepEqual(landscapeStage(1440,900,false), {width:1440,height:900,rotated:false,scale:1});
});

test('tunnel collision, emergency portal rescue, and daily reset countdown work accurately', () => {
  assert.equal(resolveTunnelCollision(0, 1.15, 0), 'NONE');
  assert.equal(resolveTunnelCollision(0, 5.2, 0), 'DIRECT_HIT');
  assert.equal(resolveTunnelCollision(4.8, 1.15, 0), 'DIRECT_HIT');

  assert.equal(
    resolveCrashProtection({
      gameMode: 'SUNRISE',
      invulnerableTimer: 0,
      shieldCharges: 0,
      portalCharges: 0,
    }),
    'FATAL',
  );
  assert.equal(
    resolveCrashProtection({
      gameMode: 'SUNRISE',
      invulnerableTimer: 1.0,
      shieldCharges: 0,
      portalCharges: 0,
    }),
    'IMMUNE',
  );
  assert.equal(
    resolveCrashProtection({
      gameMode: 'ENDLESS',
      invulnerableTimer: 0,
      shieldCharges: 1,
      portalCharges: 1,
    }),
    'CONSUME_SHIELD',
  );
  assert.equal(
    resolveCrashProtection({
      gameMode: 'ENDLESS',
      invulnerableTimer: 0,
      shieldCharges: 0,
      portalCharges: 1,
    }),
    'TRIGGER_PORTAL',
  );
  assert.equal(
    resolveCrashProtection({
      gameMode: 'ENDLESS',
      invulnerableTimer: 0,
      shieldCharges: 0,
      portalCharges: 0,
    }),
    'FATAL',
  );

  assert.equal(getDailyResetCountdown(new Date('2026-12-18T22:30:00Z')), '01h 30m');

  assert.equal(shouldOfferRevive(false), true);
  assert.equal(shouldOfferRevive(true), false);
  assert.equal(canExchangeCreditsForGem(GEM_CREDIT_COST - 1), false);
  assert.equal(canExchangeCreditsForGem(GEM_CREDIT_COST), true);

  assert.equal(computeShipLevel({ float: 0, pickup: 0 }), 0);
  assert.equal(computeShipLevel({ float: 2, pickup: 2, boost: 2 }), 3);
  assert.equal(computeShipLevel({ float: 5, pickup: 5, boost: 5, xp: 5 }), 5);
  assert.equal(getStarterChallengeSummary(0).title, 'Starter Challenge 1: Play 1 round');
  assert.match(getStarterChallengeSummary(1).title, /Starter Challenge 2/);

  assert.equal(resolvePostSplashPhase(false, false), 'PRIVACY');
  assert.equal(resolvePostSplashPhase(false, true), 'PRIVACY');
  assert.equal(resolvePostSplashPhase(true, false), 'STARTER_POPUP');
  assert.equal(resolvePostSplashPhase(true, true), 'DONE');
  assert.equal(resolvePostPrivacyPhase(false), 'STARTER_POPUP');
  assert.equal(resolvePostPrivacyPhase(true), 'DONE');

  assert.equal(getLoadingStageIndex(0, 4), 0);
  assert.equal(getLoadingStageIndex(40, 4), 1);
  assert.equal(getLoadingStageIndex(80, 4), 2);
  assert.equal(getLoadingStageIndex(100, 4), 3);
  assert.equal(getLoadingStageIndex(-15, 4), 0);
  assert.equal(getLoadingStageIndex(150, 4), 3);
  assert.equal(getFlightLoadingTip(0), FLIGHT_LOADING_TIPS[0]);
  assert.equal(getFlightLoadingTip(-1), FLIGHT_LOADING_TIPS[1]);
});

test('store, packs, options helpers work accurately', () => {
  assert.equal(getDailyFreeQuadsRemaining('2026-12-18', 1, '2026-12-19'), 3);
  assert.equal(getDailyFreeQuadsRemaining('2026-12-19', 2, '2026-12-19'), 2);
  assert.equal(getDailyFreeQuadsRemaining('2026-12-19', -4, '2026-12-19'), 0);

  assert.equal(applyTriMultiplier(5, false), 5);
  assert.equal(applyTriMultiplier(5, true), 10);

  assert.equal(toRomanNumeral(1), 'I');
  assert.equal(toRomanNumeral(4), 'IV');
  assert.equal(toRomanNumeral(9), 'IX');
  assert.equal(formatQualityLabel('MOBILE_HIGH'), 'Medium');
  assert.match(getOfferCountdownLabel(Date.UTC(2026, 11, 19, 2, 0, 0)), /^\d+ day(s)? \d+ hour(s)?$/);
});

test('run intro timeline, tutorial prompts, and proportional steering behave accurately', () => {
  assert.equal(getTutorialPromptText('STEER', 5), 'Touch the sides of the screen to steer');
  assert.equal(getTutorialPromptText('GREAT', 5), 'Great');
  assert.equal(getTutorialPromptText('COLLECT_TRIS', 5), 'Collect 5 Tris');
  assert.equal(getTutorialPromptText('COLLECT_TRIS', 1), 'Collect 1 Tri');
  assert.equal(getTutorialPromptText('COMPLETE', 0), 'You did it');
  assert.equal(
    getTutorialPromptText('GENTLE_TIP', 0),
    'Touch closer to the center of the screen to steer gently',
  );
  assert.equal(getTutorialPromptText('DONE', 0), '');

  assert.equal(computeProportionalSteerFromNormX(0.5), 0);
  assert.ok(computeProportionalSteerFromNormX(0.05) < -0.85);
  assert.ok(computeProportionalSteerFromNormX(0.4) > -0.55 && computeProportionalSteerFromNormX(0.4) < 0);
  assert.ok(computeProportionalSteerFromNormX(0.95) > 0.85);

  const start = computeRunIntroState(0);
  assert.equal(start.phase, 'TITLE_SHOT');
  assert.equal(start.flashOpacity, 1);

  const midTitle = computeRunIntroState(1.0);
  assert.equal(midTitle.phase, 'TITLE_SHOT');
  assert.equal(midTitle.flashOpacity, 0);
  assert.equal(midTitle.titleAlpha, 1);

  const midSweep = computeRunIntroState(2.55);
  assert.equal(midSweep.phase, 'SWEEP_IN');
  assert.ok(midSweep.sweepT > 0.1 && midSweep.sweepT < 0.9);

  const done = computeRunIntroState(3.5);
  assert.equal(done.phase, 'DONE');
  assert.equal(done.sweepT, 1);
});

test('flight, intro, and crash camera rig helpers match smooth banking & rotation', () => {
  const neutral = computeFlightCameraRig({
    shipX: 0,
    shipY: 1.5,
    steerInput: 0,
    shipVelX: 0,
    shipVelY: 0,
    isBoosting: false,
    isPortrait: false,
    cameraModeIdx: 0,
    speedRatio: 0.5,
  });
  assert.equal(neutral.targetCamRoll, 0);
  assert.equal(neutral.targetCamX, 0);
  assert.equal(neutral.lookAtX, 0);

  const steerRight = computeFlightCameraRig({
    shipX: 5,
    shipY: 1.5,
    steerInput: 1,
    shipVelX: 20,
    shipVelY: 0,
    isBoosting: false,
    isPortrait: false,
    cameraModeIdx: 0,
    speedRatio: 0.6,
  });
  const steerLeft = computeFlightCameraRig({
    shipX: -5,
    shipY: 1.5,
    steerInput: -1,
    shipVelX: -20,
    shipVelY: 0,
    isBoosting: false,
    isPortrait: false,
    cameraModeIdx: 0,
    speedRatio: 0.6,
  });
  // Right turn banks ship right (negative mesh roll) and rotates camera positive Z so horizon tilts right-down
  assert.ok(steerRight.targetShipRoll < -0.45);
  assert.ok(steerRight.targetCamRoll > 0.1);
  assert.ok(steerRight.targetCamX < 5);
  assert.ok(steerRight.lookAtX > 5);
  // Symmetric mirror for left turn
  assert.equal(steerRight.targetCamRoll, -steerLeft.targetCamRoll);
  assert.equal(steerRight.targetShipRoll, -steerLeft.targetShipRoll);

  const boostRig = computeFlightCameraRig({
    shipX: 0,
    shipY: 1.5,
    steerInput: 0,
    shipVelX: 0,
    shipVelY: 0,
    isBoosting: true,
    isPortrait: false,
    cameraModeIdx: 0,
    speedRatio: 1,
  });
  assert.ok(boostRig.targetFov > neutral.targetFov + 5);

  const titleStart = computeIntroCameraPose('TITLE_SHOT', 0, 0, false);
  const titleMid = computeIntroCameraPose('TITLE_SHOT', 1.2, 0, false);
  assert.ok(titleStart.roll < -0.15);
  assert.notEqual(titleStart.camX, titleMid.camX);

  const sweepEnd = computeIntroCameraPose('SWEEP_IN', 3.1, 1, false);
  assert.equal(sweepEnd.roll, 0);
  assert.equal(sweepEnd.shipZ, 0);

  const crashLate = computeCrashCameraPose(1.5, 2, 1.5);
  assert.ok(crashLate.roll > 0.2);
  assert.ok(crashLate.camY > 6);
  assert.ok(crashLate.camZ > 15);
});

test('resolveSweptBoxCollision stops high-speed tunneling and respects exact solid bounds', () => {
  const monolith = { ox: 0, oz: 0, w: 4, h: 18, d: 4 };

  // Large single-frame Z jump (-5 -> +4) MUST register DIRECT_HIT instead of tunneling through
  assert.equal(
    resolveSweptBoxCollision(0, 1.5, -5, 4, 0, monolith).outcome,
    'DIRECT_HIT',
  );
  // Anywhere inside the solid block width + ship wing span (halfW 1.65) is DIRECT_HIT
  assert.equal(
    resolveSweptBoxCollision(3.2, 1.5, -3, 1, 0, monolith).outcome,
    'DIRECT_HIT',
  );
  // Just outside the wing span -> outer wingtip GLANCE (3.65..3.90)
  assert.equal(
    resolveSweptBoxCollision(3.75, 1.5, -3, 1, 0, monolith).outcome,
    'GLANCE',
  );
  // Completely clear to the side -> NONE
  assert.equal(
    resolveSweptBoxCollision(4.2, 1.5, -3, 1, 0, monolith).outcome,
    'NONE',
  );
  // Safe corridor between two ARCH pillars
  const leftPillar = { ox: -4.4, oz: 0, w: 2.4, h: 14, d: 3.8 };
  const rightPillar = { ox: 4.4, oz: 0, w: 2.4, h: 14, d: 3.8 };
  assert.equal(
    resolveSweptBoxCollision(0, 1.5, -4, 4, 0, leftPillar).outcome,
    'NONE',
  );
  assert.equal(
    resolveSweptBoxCollision(0, 1.5, -4, 4, 0, rightPillar).outcome,
    'NONE',
  );
  // Flying directly into left arch pillar -> DIRECT_HIT
  assert.equal(
    resolveSweptBoxCollision(-4.4, 1.5, -4, 4, 0, leftPillar).outcome,
    'DIRECT_HIT',
  );
  // Clearly in front or behind Z range -> NONE
  assert.equal(
    resolveSweptBoxCollision(0, 1.5, -18, -10, 0, monolith).outcome,
    'NONE',
  );
});

test('settings helpers compute accurate FPS pacing and sensitivity-aware steering', () => {
  assert.ok(Math.abs(computeTargetFrameIntervalMs(30) - 33.333) < 0.05);
  assert.ok(Math.abs(computeTargetFrameIntervalMs(60) - 16.666) < 0.05);
  assert.equal(computeTargetFrameIntervalMs(0), 0);

  assert.equal(computeEffectiveSteer(0, false, true, 0.5), 0.5);
  assert.equal(computeEffectiveSteer(0, false, true, 1.0), 1.0);
  assert.equal(computeEffectiveSteer(0, false, true, 1.8), 1.8);
  assert.equal(computeEffectiveSteer(0, true, false, 1.5), -1.5);
  // Clamps safely even when combining analog + keyboard at max sensitivity
  assert.equal(computeEffectiveSteer(1.2, false, true, 1.8), 1.8);
  assert.equal(computeEffectiveSteer(0, true, true, 1.4), 0);
});

test('SHIPS_CATALOG scales every power stat strictly upward with price and tier', () => {
  assert.equal(SHIPS_CATALOG.length, 7);
  assert.equal(SHIPS_CATALOG[0].id, 'VALKYRIE');
  assert.equal(SHIPS_CATALOG[0].cost, 0);
  assert.equal(SHIPS_CATALOG[0].tier, 1);

  const mockProfile: PlayerProfile = {
    credits: 0,
    reviveGems: 0,
    pilotXp: 0,
    highScore: 0,
    dailyBestScore: 0,
    dailyBestDate: '2026-01-01',
    totalDistance: 0,
    totalTris: 0,
    totalRuns: 0,
    streakCount: 0,
    unlockedShips: ['VALKYRIE'],
    selectedShip: 'VALKYRIE',
    shipRuns: {},
    shipUpgrades: {},
    unlockedTrails: ['DEFAULT'],
    selectedTrail: 'DEFAULT',
    unlockedDecals: ['NONE'],
    selectedDecalOne: 'NONE',
    selectedDecalTwo: 'NONE',
    unlockedCrashFx: ['DEFAULT'],
    selectedCrashFx: 'DEFAULT',
    unlockedHomeThemes: ['VOID_INDIGO'],
    selectedHomeTheme: 'VOID_INDIGO',
    unlockedMaps: ['SOLAR_VALLEY'],
    selectedMap: 'SOLAR_VALLEY',
    unlockedLiveries: ['SOLAR_WHITE'],
    selectedLivery: 'SOLAR_WHITE',
    unlockedAbilities: ['EMP'],
    selectedAbility: 'EMP',
    upgrades: { solar: 1, handling: 1, boost: 1, shield: 1, magnet: 1, jump: 1 },
    contracts: [],
    controlScheme: 'TOUCH_HALVES',
    sensitivity: 1.0,
    haptics: true,
    nitroToggleMode: false,
    showTouchHud: false,
    claimedAchievements: [],
    lastDailyClaim: 0,
    privacyAccepted: true,
    starterChallengeSeen: true,
    starterChallengeDone: false,
    tutorialCompleted: true,
    dismissedPromos: [],
    isPremium: false,
    starterPackClaimed: false,
    doubleTris: false,
    freeAdQuadsDate: '2026-01-01',
    freeAdQuadsRemaining: 3,
    musicVolume: 0.5,
    sfxVolume: 0.8,
    bloomEnabled: true,
    renderScale: 100,
    fpsLimit: 60,
    shadowsEnabled: true,
    portalPreview: true,
    showFps: false,
    cameraMode: 'CHASE',
    qualityPreset: 'ULTRA',
  };

  for (let i = 1; i < SHIPS_CATALOG.length; i++) {
    const prev = SHIPS_CATALOG[i - 1];
    const curr = SHIPS_CATALOG[i];

    // Strict price & tier order
    assert.ok(curr.tier === prev.tier + 1, `${curr.id} tier must be ${prev.tier + 1}`);
    assert.ok(curr.cost > prev.cost, `${curr.id} cost must exceed ${prev.id}`);

    // Strict raw spec progression
    assert.ok(curr.baseSpeed > prev.baseSpeed, `${curr.id} baseSpeed > ${prev.id}`);
    assert.ok(curr.maxSpeed > prev.maxSpeed, `${curr.id} maxSpeed > ${prev.id}`);
    assert.ok(curr.handling > prev.handling, `${curr.id} handling > ${prev.id}`);
    assert.ok(curr.solarCap > prev.solarCap, `${curr.id} solarCap > ${prev.id}`);
    assert.ok(curr.shieldLayers >= prev.shieldLayers, `${curr.id} shieldLayers >= ${prev.id}`);
    assert.ok(curr.creditMult > prev.creditMult, `${curr.id} creditMult > ${prev.id}`);
    assert.ok(
      computeShipPowerScore(curr) > computeShipPowerScore(prev),
      `${curr.id} power score must exceed ${prev.id}`,
    );

    // Strict computed in-game stats progression
    const prevStats = getActiveShipStats(mockProfile, prev.id);
    const currStats = getActiveShipStats(mockProfile, curr.id);
    assert.ok(currStats.baseSpeed > prevStats.baseSpeed);
    assert.ok(currStats.maxSpeed > prevStats.maxSpeed);
    assert.ok(currStats.handling > prevStats.handling);
    assert.ok(currStats.solarDecayRate < prevStats.solarDecayRate);
    assert.ok(currStats.solarRechargeRate > prevStats.solarRechargeRate);
    assert.ok(currStats.boostSunGain > prevStats.boostSunGain);
    assert.ok(currStats.boostDuration > prevStats.boostDuration);
    assert.ok(currStats.invulnDuration > prevStats.invulnDuration);
    assert.ok(currStats.magnetRadius > prevStats.magnetRadius);
    assert.ok(currStats.creditMultiplier > prevStats.creditMultiplier);
    assert.ok(currStats.xpMultiplier > prevStats.xpMultiplier);
    assert.ok(currStats.maxShields >= prevStats.maxShields);
  }

  // Per-ship BOOST TIME upgrade must increase real boostDuration and boostSunGain
  const boostedProfile: PlayerProfile = {
    ...mockProfile,
    shipUpgrades: {
      VALKYRIE: { float: 0, pickup: 0, boost: 3, xp: 0, battery: 0 },
    },
  };
  const baseValk = getActiveShipStats(mockProfile, 'VALKYRIE');
  const upValk = getActiveShipStats(boostedProfile, 'VALKYRIE');
  assert.ok(upValk.boostDuration > baseValk.boostDuration + 0.7);
  assert.ok(upValk.boostSunGain > baseValk.boostSunGain);
});


