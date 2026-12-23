import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { CyberSoundEngine } from './audio/CyberSoundEngine';
import { GameOverModal } from './components/GameOverModal';
import { HudOverlay } from './components/HudOverlay';
import { LoadingScreen } from './components/LoadingScreen';
import { MobileLobbyShell } from './components/MobileLobbyShell';
import { PauseModal } from './components/PauseModal';
import { PlayStoreModal } from './components/PlayStoreModal';
import { PremiumModal, StarterPackModal } from './components/PackModals';
import { ReviveModal } from './components/ReviveModal';
import { SettingsModal } from './components/SettingsModal';
import { SplashIntroOverlay } from './components/SplashIntroOverlay';
import { StoreModal } from './components/StoreModal';
import {
  ABILITIES_CATALOG,
  ACHIEVEMENTS_CATALOG,
  CRASH_FX_CATALOG,
  createContract,
  DECALS_CATALOG,
  getShipUpgradeRecord,
  HOME_THEMES_CATALOG,
  LIVERIES_CATALOG,
  MAPS_CATALOG,
  SHIP_STAT_UPGRADES_CATALOG,
  SHIPS_CATALOG,
  TRAILS_CATALOG,
  UPGRADES_CATALOG,
} from './data/catalogs';
import { HyperdriveEngine } from './engine/HyperdriveEngine';
import {
  canExchangeCreditsForGem,
  computePilotLevel,
  computeShipLevel,
  DEFAULT_ADVANCED_OPTIONS,
  GEM_CREDIT_COST,
  getDailyFreeQuadsRemaining,
  getDailySeedKey,
  mapPointerDeltaForRotation,
  resolvePostPrivacyPhase,
  resolvePostSplashPhase,
  shouldUseLandscapeViewportRotation,
} from './game/rules';
import type {
  AbilityId,
  BootPhase,
  CalloutMessage,
  ContractType,
  ControlScheme,
  CrashFxId,
  DecalId,
  GameMode,
  HomeThemeId,
  HudTelemetry,
  LiveryId,
  LobbyTab,
  MapId,
  PlayerProfile,
  QualityPreset,
  ShipId,
  ShipUpgradeStatId,
  TrailId,
  UpgradeId,
} from './types/game';
import { loadProfile, resetStoredProfile, saveProfile, triggerHaptic } from './utils/storage';

const INITIAL_TELEMETRY: HudTelemetry = {
  mode: 'MENU',
  gameMode: 'ENDLESS',
  cameraMode: 'CHASE',
  quality: 'ULTRA',
  score: 0,
  distance: 0,
  runCredits: 0,
  speedKmh: 500,
  multiplier: 1,
  trisInSet: 0,
  runTris: 0,
  sunElevation: 0.9,
  solarBattery: 100,
  inShadow: false,
  inVoid: false,
  voidTimer: 0,
  jumpCharges: 1,
  maxJumpCharges: 2,
  portalCharges: 0,
  isBoosting: false,
  isCloaked: false,
  shieldCharges: 1,
  maxShieldCharges: 1,
  abilityCooldown: 0,
  abilityMaxCooldown: 14,
  abilityActiveTimer: 0,
  activeBiomeName: 'SUNLIT STEPPE',
  regionIndex: 1,
  regionProgress: 0,
  dailySeedKey: getDailySeedKey(),
  endReason: 'SOLAR CRAFT SHATTERED',
  isNewRecord: false,
  gyroAngle: 0,
  isNitroLatched: false,
  runIntroPhase: 'NONE',
  introFlashOpacity: 0,
  tutorialPhase: 'NONE',
  tutorialTrisLeft: 5,
  tutorialSteerActive: 'NONE',
  worldRevealProgress: 1,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HyperdriveEngine | null>(null);
  const soundRef = useRef<CyberSoundEngine | null>(null);
  const lastSfxTickRef = useRef(0);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const profileRef = useRef<PlayerProfile>(profile);

  const [telemetry, setTelemetry] = useState<HudTelemetry>(INITIAL_TELEMETRY);
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('LOBBY');
  const [previewShipId, setPreviewShipId] = useState<ShipId>(profile.selectedShip);
  const [muted, setMuted] = useState(false);

  const [introPhase, setIntroPhase] = useState<BootPhase>(() => {
    if (typeof window !== 'undefined') {
      const auto = new URLSearchParams(window.location.search).get('autostart');
      if (
        auto === '1' ||
        auto === 'intro' ||
        auto === 'tutorial' ||
        auto === 'revive' ||
        auto === 'lobby' ||
        auto === 'launch' ||
        auto === 'store' ||
        auto === 'options' ||
        auto === 'premium' ||
        auto === 'starter' ||
        auto === 'trails'
      ) {
        return 'DONE';
      }
      if (auto === 'privacy') return 'PRIVACY';
    }
    return 'SPLASH';
  });

  const [launchLoading, setLaunchLoading] = useState<{
    progress: number;
    fadingOut: boolean;
    gameMode: GameMode;
    pinned?: boolean;
  } | null>(() => {
    if (typeof window !== 'undefined') {
      const auto = new URLSearchParams(window.location.search).get('autostart');
      if (auto === 'launch') {
        return { progress: 64, fadingOut: false, gameMode: 'ENDLESS', pinned: true };
      }
    }
    return null;
  });
  const launchIntervalRef = useRef<number | null>(null);
  const launchFadeTimerRef = useRef<number | null>(null);
  const launchActiveRef = useRef(launchLoading !== null);
  launchActiveRef.current = launchLoading !== null;
  const gameModeRef = useRef<GameMode>(telemetry.gameMode);
  gameModeRef.current = telemetry.gameMode;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [storeNeededTris, setStoreNeededTris] = useState<number | null>(null);
  const [starterPackOpen, setStarterPackOpen] = useState(false);
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [initialCustomizeCategory, setInitialCustomizeCategory] = useState<'TRAIL' | null>(null);
  const [playStoreOpen, setPlayStoreOpen] = useState(false);
  const [lastMysteryResult, setLastMysteryResult] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [callouts, setCallouts] = useState<CalloutMessage[]>([]);
  const calloutSeqRef = useRef(0);

  const turntableDraggingRef = useRef(false);
  const prevDragPosRef = useRef({ x: 0, y: 0 });
  const landscapeRequestedRef = useRef(false);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
    isCoarsePointer:
      typeof window !== 'undefined'
        ? window.matchMedia?.('(pointer: coarse)').matches ?? false
        : false,
  }));

  const isLandscapeRotated = shouldUseLandscapeViewportRotation(
    viewport.width,
    viewport.height,
    viewport.isCoarsePointer,
  );
  const isLandscapeRotatedRef = useRef(isLandscapeRotated);
  isLandscapeRotatedRef.current = isLandscapeRotated;

  const effectiveWidth = isLandscapeRotated ? viewport.height : viewport.width;
  const effectiveHeight = isLandscapeRotated ? viewport.width : viewport.height;
  const compactLandscape = effectiveWidth > effectiveHeight && effectiveHeight <= 520;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2400);
  }, []);

  const pushCallout = useCallback((text: string, colorClass: string) => {
    const id = ++calloutSeqRef.current;
    setCallouts((prev) => [...prev.slice(-4), { id, text, colorClass }]);
    window.setTimeout(() => {
      setCallouts((prev) => prev.filter((item) => item.id !== id));
    }, 1150);
  }, []);

  const commitProfile = useCallback(
    (updater: (prev: PlayerProfile) => PlayerProfile) => {
      setProfile((prev) => {
        const next = updater(prev);
        profileRef.current = next;
        saveProfile(next);
        engineRef.current?.updateProfile(next);
        return next;
      });
    },
    [],
  );

  // Sync Splash timer -> Privacy Policy (first launch) or Starter Challenge / Lobby
  useEffect(() => {
    if (introPhase !== 'SPLASH') return;
    if (typeof window !== 'undefined') {
      const auto = new URLSearchParams(window.location.search).get('autostart');
      if (auto === 'splash') return;
    }
    const t = window.setTimeout(() => {
      const cur = profileRef.current;
      const nextPhase = resolvePostSplashPhase(cur.privacyAccepted, cur.starterChallengeSeen);
      setIntroPhase(nextPhase);
      engineRef.current?.setMenuView('MAIN');
    }, 3100);
    return () => window.clearTimeout(t);
  }, [introPhase]);

  const handleDismissSplash = useCallback(() => {
    soundRef.current?.init();
    const cur = profileRef.current;
    engineRef.current?.setMenuView('MAIN');
    setIntroPhase(resolvePostSplashPhase(cur.privacyAccepted, cur.starterChallengeSeen));
  }, []);

  const handleAcceptPrivacy = useCallback(() => {
    soundRef.current?.init();
    soundRef.current?.playPickup('buy');
    commitProfile((prev) => ({ ...prev, privacyAccepted: true }));
    setIntroPhase(resolvePostPrivacyPhase(profileRef.current.starterChallengeSeen));
  }, [commitProfile]);

  const handleDismissStarterPopup = useCallback(() => {
    soundRef.current?.init();
    commitProfile((prev) => ({ ...prev, starterChallengeSeen: true }));
    setIntroPhase('DONE');
  }, [commitProfile]);

  useEffect(() => {
    const syncViewportState = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setViewport({ width: w, height: h, isCoarsePointer: coarse });
    };
    window.addEventListener('resize', syncViewportState);
    window.addEventListener('orientationchange', syncViewportState);
    return () => {
      window.removeEventListener('resize', syncViewportState);
      window.removeEventListener('orientationchange', syncViewportState);
    };
  }, []);

  useEffect(() => {
    document.body.dataset.orientation =
      isLandscapeRotated || viewport.width >= viewport.height ? 'landscape' : 'portrait';
    const raf = requestAnimationFrame(() => {
      engineRef.current?.syncViewport();
    });
    return () => cancelAnimationFrame(raf);
  }, [isLandscapeRotated, viewport.height, viewport.width]);

  useEffect(() => {
    const mappedState = launchLoading
      ? 'loading'
      : telemetry.mode === 'MENU'
        ? introPhase === 'SPLASH'
          ? 'splash'
          : introPhase === 'PRIVACY'
            ? 'privacy'
            : 'title'
        : telemetry.mode === 'PLAYING'
          ? 'playing'
          : telemetry.mode === 'REVIVE_PROMPT'
            ? 'revive'
            : telemetry.mode === 'PAUSED'
              ? 'paused'
              : 'gameover';
    document.body.dataset.state = mappedState;
  }, [introPhase, launchLoading, telemetry.mode]);

  // Mount Three.js Engine & Web Audio Synthesizer once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sound = new CyberSoundEngine();
    sound.setMusicVolume(profileRef.current.musicVolume ?? 0.7);
    sound.setSfxVolume(profileRef.current.sfxVolume ?? 0.85);
    soundRef.current = sound;

    const engine = new HyperdriveEngine(mount, profileRef.current, sound, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onCallout: (text, colorClass) => {
        pushCallout(text, colorClass);
      },
      onContractAdvance: (type: ContractType, amount: number) => {
        const cur = profileRef.current;
        let completedReward = 0;
        let completedXp = 0;
        let updatedAny = false;
        const nextContracts = cur.contracts.map((c) => {
          if (c.type !== type) return c;
          updatedAny = true;
          const nextProg = c.progress + amount;
          if (nextProg >= c.target) {
            completedReward += c.reward;
            completedXp += c.xpReward;
            return createContract(Math.floor(Math.random() * 10));
          }
          return { ...c, progress: nextProg };
        });

        if (!updatedAny) return;

        const nextProfile: PlayerProfile = {
          ...cur,
          credits: cur.credits + completedReward,
          pilotXp: cur.pilotXp + completedXp,
          contracts: nextContracts,
        };
        profileRef.current = nextProfile;
        setProfile(nextProfile);

        if (completedReward > 0) {
          saveProfile(nextProfile);
          sound.playPickup('buy');
          pushCallout(
            `OBJECTIVE COMPLETE! +₡${completedReward} · +${completedXp} XP`,
            'text-amber-300 font-black',
          );
        }
        engineRef.current?.updateProfile(nextProfile);
      },
      onRunComplete: ({ score, distance, runCredits, runTris, xpEarned, isNewRecord }) => {
        const today = getDailySeedKey();
        commitProfile((prev) => {
          const isFirstRun = (prev.totalRuns || 0) === 0;
          const bonusTris = isFirstRun ? 20 : 0;
          const bonusXp = isFirstRun ? 20 : 0;
          const bonusGems = isFirstRun ? 1 : 0;
          const activeShip = prev.selectedShip;
          const prevShipRuns = prev.shipRuns?.[activeShip] || 0;
          return {
            ...prev,
            credits: prev.credits + runCredits,
            reviveGems: prev.reviveGems + bonusGems,
            pilotXp: prev.pilotXp + xpEarned + bonusXp,
            totalDistance: prev.totalDistance + distance,
            totalTris: prev.totalTris + runTris + bonusTris,
            totalRuns: (prev.totalRuns || 0) + 1,
            streakCount: (prev.streakCount || 0) + 1,
            shipRuns: { ...prev.shipRuns, [activeShip]: prevShipRuns + 1 },
            highScore: isNewRecord ? score : prev.highScore,
            dailyBestDate: today,
            dailyBestScore:
              prev.dailyBestDate === today ? Math.max(prev.dailyBestScore, score) : score,
            starterChallengeDone: true,
          };
        });
      },
      onTutorialComplete: () => {
        commitProfile((prev) => ({ ...prev, tutorialCompleted: true }));
      },
      onContextLostChange: (lost) => {
        setContextLost(lost);
      },
    });

    engineRef.current = engine;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const auto = params.get('autostart');
      if (auto === '1') {
        engine.setMenuView('MAIN');
        engine.startGame({ skipIntro: true });
      } else if (auto === 'intro') {
        engine.setMenuView('MAIN');
        engine.startGame({ forceTutorial: true, pinIntroAt: 0.9 });
      } else if (auto === 'tutorial') {
        engine.setMenuView('MAIN');
        engine.startGame({ startAtTutorial: true });
      } else if (auto === 'revive') {
        engine.setMenuView('MAIN');
        engine.startGame({ skipIntro: true });
        window.setTimeout(() => engine.triggerOutPrompt('SOLAR CRAFT SHATTERED', false), 450);
      } else if (auto === 'lobby' || auto === 'privacy' || auto === 'launch') {
        engine.setMenuView('MAIN');
      } else if (auto === 'store') {
        engine.setMenuView('MAIN');
        setStoreOpen(true);
      } else if (auto === 'options') {
        engine.setMenuView('MAIN');
        setSettingsOpen(true);
      } else if (auto === 'premium') {
        engine.setMenuView('MAIN');
        setPremiumOpen(true);
      } else if (auto === 'starter') {
        engine.setMenuView('MAIN');
        setStarterPackOpen(true);
      } else if (auto === 'trails') {
        engine.setMenuView('CUSTOMIZE');
        setInitialCustomizeCategory('TRAIL');
        setLobbyTab('GARAGE');
      } else {
        engine.setMenuView('SPLASH');
      }
    }

    return () => {
      engine.dispose();
      sound.dispose();
      engineRef.current = null;
      soundRef.current = null;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (launchIntervalRef.current !== null) {
        window.clearInterval(launchIntervalRef.current);
      }
      if (launchFadeTimerRef.current !== null) {
        window.clearTimeout(launchFadeTimerRef.current);
      }
    };
  }, [commitProfile, pushCallout]);

  const requestMobileLandscape = useCallback(() => {
    const isMobileViewport =
      viewport.isCoarsePointer || Math.min(viewport.width, viewport.height) <= 768;
    if (!isMobileViewport || landscapeRequestedRef.current) return;
    landscapeRequestedRef.current = true;

    if (document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement
        .requestFullscreen?.()
        .then(() => {
          const orientation = screen.orientation as
            | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
            | undefined;
          orientation?.lock?.('landscape').catch(() => {});
        })
        .catch(() => {});
    } else {
      const orientation = screen.orientation as
        | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
        | undefined;
      orientation?.lock?.('landscape').catch(() => {});
    }
  }, [viewport.height, viewport.isCoarsePointer, viewport.width]);

  const handleLaunchGame = useCallback(() => {
    if (launchActiveRef.current) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    requestMobileLandscape();
    soundRef.current?.init();
    triggerHaptic(profileRef.current.haptics, 18);
    setIntroPhase('DONE');
    setLobbyTab('LOBBY');

    if (launchIntervalRef.current !== null) {
      window.clearInterval(launchIntervalRef.current);
    }
    if (launchFadeTimerRef.current !== null) {
      window.clearTimeout(launchFadeTimerRef.current);
    }

    const modeForRun = gameModeRef.current;
    setLaunchLoading({ progress: 8, fadingOut: false, gameMode: modeForRun });

    let currentProgress = 8;
    launchIntervalRef.current = window.setInterval(() => {
      currentProgress = Math.min(100, currentProgress + 8);
      if (currentProgress >= 100) {
        if (launchIntervalRef.current !== null) {
          window.clearInterval(launchIntervalRef.current);
          launchIntervalRef.current = null;
        }
        setLaunchLoading({ progress: 100, fadingOut: false, gameMode: modeForRun });
        engineRef.current?.startGame();
        launchFadeTimerRef.current = window.setTimeout(() => {
          setLaunchLoading((prev) => (prev ? { ...prev, fadingOut: true } : null));
          launchFadeTimerRef.current = window.setTimeout(() => {
            setLaunchLoading(null);
            launchFadeTimerRef.current = null;
          }, 290);
        }, 180);
      } else {
        setLaunchLoading({ progress: currentProgress, fadingOut: false, gameMode: modeForRun });
      }
    }, 95);
  }, [requestMobileLandscape]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const engine = engineRef.current;
      if (!engine || launchActiveRef.current) return;

      if (introPhase === 'SPLASH' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        handleDismissSplash();
        return;
      }

      if (
        (code === 'Enter' || code === 'Space') &&
        telemetry.mode === 'MENU' &&
        introPhase === 'DONE' &&
        lobbyTab === 'LOBBY' &&
        !settingsOpen &&
        !playStoreOpen
      ) {
        e.preventDefault();
        handleLaunchGame();
        return;
      }

      if (code === 'ArrowLeft' || code === 'KeyA') engine.setKey('left', true);
      if (code === 'ArrowRight' || code === 'KeyD') engine.setKey('right', true);
      if (code === 'ShiftLeft' || code === 'ShiftRight') engine.setKey('nitro', true);
      if (code === 'KeyQ') engine.triggerEmergencyPortal();
      if (code === 'KeyC') {
        const nextCam = engine.cycleCamera();
        commitProfile((prev) => ({ ...prev, cameraMode: nextCam }));
      }
      if (code === 'Escape' || code === 'KeyP') {
        if (starterPackOpen) {
          setStarterPackOpen(false);
        } else if (premiumOpen) {
          setPremiumOpen(false);
        } else if (storeOpen) {
          setStoreOpen(false);
          setStoreNeededTris(null);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (playStoreOpen) {
          setPlayStoreOpen(false);
        } else if (telemetry.mode === 'REVIVE_PROMPT') {
          engine.skipRevive();
        } else if (telemetry.mode === 'PLAYING') {
          engine.pauseGame();
        } else if (telemetry.mode === 'PAUSED') {
          engine.resumeGame();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const engine = engineRef.current;
      if (!engine) return;
      if (code === 'ArrowLeft' || code === 'KeyA') engine.setKey('left', false);
      if (code === 'ArrowRight' || code === 'KeyD') engine.setKey('right', false);
      if (code === 'ShiftLeft' || code === 'ShiftRight') engine.setKey('nitro', false);
    };

    const clearHeldInputs = () => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setKey('left', false);
      engine.setKey('right', false);
      engine.setKey('nitro', false);
      engine.setAnalogSteer(0);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', clearHeldInputs);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', clearHeldInputs);
    };
  }, [
    handleDismissSplash,
    handleLaunchGame,
    introPhase,
    lobbyTab,
    playStoreOpen,
    premiumOpen,
    settingsOpen,
    starterPackOpen,
    storeOpen,
    telemetry.mode,
  ]);

  useEffect(() => {
    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (profileRef.current.controlScheme !== 'GYRO') return;
      const rawAngle = window.innerWidth > window.innerHeight ? e.beta || 0 : e.gamma || 0;
      engineRef.current?.setGyroInput(rawAngle);
    };
    window.addEventListener('deviceorientation', onDeviceOrientation);
    return () => window.removeEventListener('deviceorientation', onDeviceOrientation);
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (telemetry.mode !== 'MENU') return;
    turntableDraggingRef.current = true;
    prevDragPosRef.current = { x: e.clientX, y: e.clientY };
  };

  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      if (!turntableDraggingRef.current) return;
      const rawDx = e.clientX - prevDragPosRef.current.x;
      const rawDy = e.clientY - prevDragPosRef.current.y;
      prevDragPosRef.current = { x: e.clientX, y: e.clientY };
      const mapped = mapPointerDeltaForRotation(rawDx, rawDy, isLandscapeRotatedRef.current);
      engineRef.current?.addTurntableDrag(mapped.dx);
    };
    const onWindowPointerUp = () => {
      turntableDraggingRef.current = false;
    };
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
    };
  }, []);

  const handleSelectLobbyTab = (tab: LobbyTab) => {
    soundRef.current?.init();
    triggerHaptic(profile.haptics, 10);
    setLobbyTab(tab);

    if (tab === 'GARAGE') {
      setPreviewShipId(profileRef.current.selectedShip);
      engineRef.current?.setMenuView('MARKETPLACE');
      engineRef.current?.setPreviewShip(profileRef.current.selectedShip);
    } else {
      engineRef.current?.setMenuView('MAIN');
      engineRef.current?.setPreviewShip(profileRef.current.selectedShip);
    }
  };

  const handleToggleMute = () => {
    const sound = soundRef.current;
    if (!sound) return;
    sound.init();
    const isNowMuted = sound.toggleMute();
    setMuted(isNowMuted);
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleReturnToLobby = () => {
    if (telemetry.mode === 'PLAYING' || telemetry.mode === 'PAUSED') {
      const earned = engineRef.current?.getCurrentRunCredits() || 0;
      if (earned > 0) {
        commitProfile((prev) => ({
          ...prev,
          credits: prev.credits + earned,
        }));
      }
    }
    setLobbyTab('LOBBY');
    setPreviewShipId(profileRef.current.selectedShip);
    engineRef.current?.returnToMenu('MAIN');
  };

  const handleOpenGarageFromGameOver = () => {
    setLobbyTab('GARAGE');
    setPreviewShipId(profileRef.current.selectedShip);
    engineRef.current?.returnToMenu('MARKETPLACE');
    engineRef.current?.setPreviewShip(profileRef.current.selectedShip);
  };

  const handleSelectQuality = (q: QualityPreset) => {
    engineRef.current?.applyQuality(q);
    commitProfile((prev) => ({ ...prev, qualityPreset: q }));
    showToast(`GRAPHICS PRESET: ${q}`);
  };

  const handleCycleQuality = (dir: -1 | 1 = 1) => {
    const next = engineRef.current?.cycleQuality(dir);
    if (next) {
      commitProfile((prev) => ({ ...prev, qualityPreset: next }));
      showToast(`QUALITY: ${next}`);
    }
  };

  const handleCycleCamera = (dir: -1 | 1 = 1) => {
    const next = engineRef.current?.cycleCamera(dir);
    if (next) {
      commitProfile((prev) => ({ ...prev, cameraMode: next }));
    }
  };

  const handleSelectGameMode = (gm: GameMode) => {
    gameModeRef.current = gm;
    triggerHaptic(profile.haptics, 10);
    engineRef.current?.setGameMode(gm);
  };

  const handlePreviewShip = (shipId: ShipId) => {
    setPreviewShipId(shipId);
    engineRef.current?.setPreviewShip(shipId);
  };

  const handleResetPreviewToSelected = () => {
    const selected = profileRef.current.selectedShip;
    setPreviewShipId(selected);
    engineRef.current?.setPreviewShip(selected);
    engineRef.current?.setTrail(profileRef.current.selectedTrail);
    engineRef.current?.setHangarCameraPreset('CHASE');
    engineRef.current?.clearHangarParticles();
  };

  const handlePreviewTrail = (trailId: TrailId) => {
    engineRef.current?.setTrail(trailId);
  };

  const handlePreviewCrashFx = (fxId: CrashFxId) => {
    soundRef.current?.init();
    engineRef.current?.triggerCrashFxPreview(fxId);
  };

  const handleSelectOrBuyShip = (shipId: ShipId, useGems = false) => {
    soundRef.current?.init();
    const ship = SHIPS_CATALOG.find((s) => s.id === shipId);
    if (!ship) return;
    setPreviewShipId(shipId);

    if (profile.unlockedShips.includes(shipId)) {
      commitProfile((prev) => ({ ...prev, selectedShip: shipId }));
      engineRef.current?.setPreviewShip(shipId);
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 15);
      showToast(`${ship.name} SELECTED!`);
    } else if (useGems && ship.gemCost && profile.reviveGems >= ship.gemCost) {
      commitProfile((prev) => ({
        ...prev,
        reviveGems: prev.reviveGems - (ship.gemCost || 0),
        unlockedShips: [...prev.unlockedShips, shipId],
        selectedShip: shipId,
      }));
      engineRef.current?.setPreviewShip(shipId);
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, [18, 25, 18]);
      showToast(`UNLOCKED ${ship.name}!`);
    } else if (!useGems && profile.credits >= ship.cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - ship.cost,
        unlockedShips: [...prev.unlockedShips, shipId],
        selectedShip: shipId,
      }));
      engineRef.current?.setPreviewShip(shipId);
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, [18, 25, 18]);
      showToast(`UNLOCKED ${ship.name}!`);
    } else {
      showToast(useGems ? 'NOT ENOUGH GEMS' : 'INSUFFICIENT CREDITS — CLAIM GRANT IN SUPPLY');
    }
  };

  const handleUpgradeShipStat = (shipId: ShipId, statId: ShipUpgradeStatId) => {
    soundRef.current?.init();
    const spec = SHIP_STAT_UPGRADES_CATALOG.find((s) => s.id === statId);
    if (!spec) return;
    const rec = getShipUpgradeRecord(profile, shipId);
    const shipLevel = computeShipLevel(rec);
    if (spec.requiresShipLevel && shipLevel < spec.requiresShipLevel) {
      showToast(`REQUIRES SHIP LEVEL ${spec.requiresShipLevel}`);
      return;
    }
    const curVal = rec[statId] || 0;
    if (curVal >= 5) return;
    const cost = spec.cost + curVal * 250;
    if (profile.credits < cost) {
      showToast(`NEED ₡${cost} CREDITS`);
      return;
    }
    commitProfile((prev) => {
      const prevRec = getShipUpgradeRecord(prev, shipId);
      return {
        ...prev,
        credits: prev.credits - cost,
        shipUpgrades: {
          ...prev.shipUpgrades,
          [shipId]: { ...prevRec, [statId]: curVal + 1 },
        },
      };
    });
    soundRef.current?.playPickup('buy');
    triggerHaptic(profile.haptics, 16);
    showToast(`${spec.name} UPGRADED!`);
  };

  const handleOpenStore = (neededTris: number | null = null) => {
    soundRef.current?.init();
    setStoreNeededTris(neededTris);
    setStoreOpen(true);
  };

  const handleSelectOrBuyTrail = (trailId: TrailId) => {
    soundRef.current?.init();
    const spec = TRAILS_CATALOG.find((t) => t.id === trailId);
    if (!spec) return;
    const trisCost = spec.trisCost ?? spec.cost;
    if (profile.unlockedTrails.includes(trailId)) {
      commitProfile((prev) => ({ ...prev, selectedTrail: trailId }));
      engineRef.current?.setTrail(trailId);
      soundRef.current?.playPickup('buy');
      showToast(`${spec.name} EQUIPPED!`);
    } else if (spec.bundleOnly) {
      setStarterPackOpen(true);
    } else if (profile.totalTris >= trisCost) {
      commitProfile((prev) => ({
        ...prev,
        totalTris: prev.totalTris - trisCost,
        unlockedTrails: [...prev.unlockedTrails, trailId],
        selectedTrail: trailId,
      }));
      engineRef.current?.setTrail(trailId);
      soundRef.current?.playPickup('buy');
      showToast(`UNLOCKED ${spec.name}!`);
    } else {
      handleOpenStore(trisCost);
    }
  };

  const handleBuySpikeTrailOffer = () => {
    soundRef.current?.init();
    if (profileRef.current.unlockedTrails.includes('SPIKE')) return;
    if (profileRef.current.totalTris < 350) {
      setStoreNeededTris(350);
      showToast('NEED 350 TRIS — PICK A TRIS PACK BELOW');
      return;
    }
    commitProfile((prev) => ({
      ...prev,
      totalTris: prev.totalTris - 350,
      unlockedTrails: [...prev.unlockedTrails, 'SPIKE'],
      selectedTrail: 'SPIKE',
    }));
    engineRef.current?.setTrail('SPIKE');
    soundRef.current?.playPickup('buy');
    showToast('SPIKE TRAILS UNLOCKED (-30%)!');
  };

  const handleUnlockDoubleTris = () => {
    soundRef.current?.init();
    if (profileRef.current.doubleTris) return;
    commitProfile((prev) => ({ ...prev, doubleTris: true }));
    soundRef.current?.playPickup('buy');
    showToast('2X TRIS COLLECTED ACTIVATED!');
  };

  const handleTradeQuadsForTris = (quadCost: number, trisGain: number) => {
    soundRef.current?.init();
    if (profileRef.current.reviveGems < quadCost) {
      showToast(`NEED ${quadCost} QUADS TO TRADE`);
      return;
    }
    commitProfile((prev) => ({
      ...prev,
      reviveGems: prev.reviveGems - quadCost,
      totalTris: prev.totalTris + trisGain,
    }));
    soundRef.current?.playPickup('buy');
    showToast(`+${trisGain.toLocaleString()} TRIS ADDED!`);
  };

  const handleGrantTrisPack = (trisAmount: number, label: string) => {
    soundRef.current?.init();
    commitProfile((prev) => ({
      ...prev,
      totalTris: prev.totalTris + trisAmount,
    }));
    soundRef.current?.playPickup('buy');
    showToast(`ADDED ${label}!`);
  };

  const handleWatchAdForQuad = () => {
    soundRef.current?.init();
    const today = getDailySeedKey();
    const left = getDailyFreeQuadsRemaining(
      profileRef.current.freeAdQuadsDate,
      profileRef.current.freeAdQuadsRemaining,
      today,
    );
    if (left <= 0) {
      showToast('DAILY FREE QUADS LIMIT REACHED');
      return;
    }
    commitProfile((prev) => ({
      ...prev,
      freeAdQuadsDate: today,
      freeAdQuadsRemaining: Math.max(0, left - 1),
      reviveGems: prev.reviveGems + 1,
    }));
    soundRef.current?.playPickup('buy');
    showToast('+1 QUAD ADDED!');
  };

  const handleGrantQuadsPack = (quadAmount: number, label: string) => {
    soundRef.current?.init();
    commitProfile((prev) => ({
      ...prev,
      reviveGems: prev.reviveGems + quadAmount,
    }));
    soundRef.current?.playPickup('buy');
    showToast(`ADDED ${label}!`);
  };

  const handleClaimStarterPack = () => {
    soundRef.current?.init();
    if (profileRef.current.starterPackClaimed) return;
    commitProfile((prev) => ({
      ...prev,
      starterPackClaimed: true,
      totalTris: prev.totalTris + 5000,
      reviveGems: prev.reviveGems + 15,
      unlockedTrails: prev.unlockedTrails.includes('PLASMA')
        ? prev.unlockedTrails
        : [...prev.unlockedTrails, 'PLASMA'],
      selectedTrail: 'PLASMA',
    }));
    engineRef.current?.setTrail('PLASMA');
    soundRef.current?.playPickup('buy');
    setStarterPackOpen(false);
    showToast('STARTER PACK UNLOCKED (+5,000 TRIS · +15 QUADS · PLASMA)!');
  };

  const handleClaimPremium = () => {
    soundRef.current?.init();
    if (profileRef.current.isPremium) return;
    commitProfile((prev) => ({
      ...prev,
      isPremium: true,
      totalTris: prev.totalTris + 1000,
      reviveGems: prev.reviveGems + 20,
    }));
    soundRef.current?.playPickup('buy');
    setPremiumOpen(false);
    showToast('VIP PREMIUM UNLOCKED (+1,000 TRIS · +20 QUADS)!');
  };

  const handleChangeMusicVolume = (vol: number) => {
    soundRef.current?.init();
    soundRef.current?.setMusicVolume(vol);
    if (vol > 0 && muted) setMuted(false);
    commitProfile((prev) => ({ ...prev, musicVolume: vol }));
  };

  const handleChangeSfxVolume = (vol: number) => {
    soundRef.current?.init();
    soundRef.current?.setSfxVolume(vol);
    if (vol > 0 && muted) setMuted(false);
    const now = performance.now();
    if (vol > 0 && now - lastSfxTickRef.current > 120) {
      lastSfxTickRef.current = now;
      soundRef.current?.playVolumeTick();
    }
    commitProfile((prev) => ({ ...prev, sfxVolume: vol }));
  };

  const handleCycleRenderScale = (dir: -1 | 1) => {
    const scales: Array<50 | 75 | 100> = [50, 75, 100];
    commitProfile((prev) => {
      const idx = Math.max(0, scales.indexOf(prev.renderScale));
      return { ...prev, renderScale: scales[(idx + dir + scales.length) % scales.length] };
    });
  };

  const handleCycleFpsLimit = (dir: -1 | 1) => {
    const limits: Array<30 | 60 | 0> = [30, 60, 0];
    commitProfile((prev) => {
      const idx = Math.max(0, limits.indexOf(prev.fpsLimit));
      return { ...prev, fpsLimit: limits[(idx + dir + limits.length) % limits.length] };
    });
  };

  const handleResetAdvancedSettings = () => {
    const nextProfile = { ...profileRef.current, ...DEFAULT_ADVANCED_OPTIONS };
    commitProfile(() => nextProfile);
    engineRef.current?.updateProfile(nextProfile);
    engineRef.current?.applyQuality(nextProfile.qualityPreset || telemetry.quality);
    showToast('ADVANCED SETTINGS RESET');
  };

  const handleResetProgress = () => {
    const fresh = resetStoredProfile();
    profileRef.current = fresh;
    setProfile(fresh);
    soundRef.current?.setMuted(false);
    soundRef.current?.setMusicVolume(fresh.musicVolume);
    soundRef.current?.setSfxVolume(fresh.sfxVolume);
    setMuted(false);
    engineRef.current?.setAnalogSteer(0);
    engineRef.current?.recenterGyro();
    engineRef.current?.updateProfile(fresh);
    engineRef.current?.returnToMenu('MAIN');
    setSettingsOpen(false);
    setLobbyTab('LOBBY');
    setPreviewShipId(fresh.selectedShip);
    showToast('PROGRESS RESET');
  };

  const handleSelectOrBuyDecal = (slot: 1 | 2, decalId: DecalId, unlockWithGem = false) => {
    soundRef.current?.init();
    const spec = DECALS_CATALOG.find((d) => d.id === decalId);
    if (!spec) return;
    const pilotLv = computePilotLevel(profile.pilotXp).level;
    const unlocked = profile.unlockedDecals.includes(decalId) || pilotLv >= spec.unlockLevel;
    const field = slot === 1 ? 'selectedDecalOne' : 'selectedDecalTwo';

    if (unlocked) {
      commitProfile((prev) => ({ ...prev, [field]: decalId }));
      soundRef.current?.playPickup('buy');
      showToast(`DECAL ${slot}: ${spec.name} APPLIED`);
    } else if (unlockWithGem && profile.reviveGems >= spec.gemCost) {
      commitProfile((prev) => ({
        ...prev,
        reviveGems: prev.reviveGems - spec.gemCost,
        unlockedDecals: [...prev.unlockedDecals, decalId],
        [field]: decalId,
      }));
      soundRef.current?.playPickup('buy');
      showToast(`UNLOCKED DECAL ${spec.name}!`);
    } else {
      showToast(`REACH PILOT LV.${spec.unlockLevel} OR USE ${spec.gemCost} GEMS`);
    }
  };

  const handleSelectOrBuyCrashFx = (fxId: CrashFxId) => {
    soundRef.current?.init();
    const spec = CRASH_FX_CATALOG.find((c) => c.id === fxId);
    if (!spec) return;
    engineRef.current?.triggerCrashFxPreview(fxId);

    if (profile.unlockedCrashFx.includes(fxId)) {
      commitProfile((prev) => ({ ...prev, selectedCrashFx: fxId }));
      showToast(`CRASH FX: ${spec.name} EQUIPPED`);
    } else if (profile.credits >= spec.cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - spec.cost,
        unlockedCrashFx: [...prev.unlockedCrashFx, fxId],
        selectedCrashFx: fxId,
      }));
      soundRef.current?.playPickup('buy');
      showToast(`UNLOCKED ${spec.name}!`);
    } else {
      showToast(`NEED ₡${spec.cost.toLocaleString()} CREDITS`);
    }
  };

  const handleSelectOrBuyHomeTheme = (themeId: HomeThemeId) => {
    soundRef.current?.init();
    const spec = HOME_THEMES_CATALOG.find((t) => t.id === themeId);
    if (!spec) return;
    if (profile.unlockedHomeThemes.includes(themeId)) {
      commitProfile((prev) => ({ ...prev, selectedHomeTheme: themeId }));
      engineRef.current?.setHomeTheme(themeId);
      soundRef.current?.playPickup('buy');
      showToast(`TUNNEL THEME: ${spec.name}`);
    } else if (profile.credits >= spec.cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - spec.cost,
        unlockedHomeThemes: [...prev.unlockedHomeThemes, themeId],
        selectedHomeTheme: themeId,
      }));
      engineRef.current?.setHomeTheme(themeId);
      soundRef.current?.playPickup('buy');
      showToast(`UNLOCKED THEME: ${spec.name}!`);
    } else {
      showToast(`NEED ₡${spec.cost} CREDITS`);
    }
  };

  const handleBuyUpgrade = (upgradeId: UpgradeId) => {
    soundRef.current?.init();
    const u = UPGRADES_CATALOG.find((item) => item.id === upgradeId);
    if (!u) return;
    const tier = profile.upgrades[upgradeId] || 1;
    if (tier >= 5) return;
    const cost = u.baseCost * tier;
    if (profile.credits >= cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - cost,
        upgrades: { ...prev.upgrades, [upgradeId]: tier + 1 },
      }));
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 15);
      showToast(`${u.name} UPGRADED TO LV.${tier + 1}!`);
    } else {
      showToast('INSUFFICIENT CREDITS');
    }
  };

  const handleSelectOrBuyMap = (mapId: MapId) => {
    soundRef.current?.init();
    const m = MAPS_CATALOG.find((item) => item.id === mapId);
    if (!m) return;
    if (profile.unlockedMaps.includes(mapId)) {
      commitProfile((prev) => ({ ...prev, selectedMap: mapId }));
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 12);
      showToast(`REGION SET TO ${m.name}`);
    } else if (profile.credits >= m.cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - m.cost,
        unlockedMaps: [...prev.unlockedMaps, mapId],
        selectedMap: mapId,
      }));
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 20);
      showToast(`REGION UNLOCKED: ${m.name}`);
    } else {
      showToast('INSUFFICIENT CREDITS');
    }
  };

  const handleSelectOrBuyLivery = (liveryId: LiveryId) => {
    soundRef.current?.init();
    const l = LIVERIES_CATALOG.find((item) => item.id === liveryId);
    if (!l) return;
    if (profile.unlockedLiveries.includes(liveryId)) {
      commitProfile((prev) => ({ ...prev, selectedLivery: liveryId }));
      engineRef.current?.setLivery(liveryId);
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 12);
      showToast(`LIVERY APPLIED: ${l.name}`);
    } else if (profile.credits >= l.cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - l.cost,
        unlockedLiveries: [...prev.unlockedLiveries, liveryId],
        selectedLivery: liveryId,
      }));
      engineRef.current?.setLivery(liveryId);
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 18);
      showToast(`UNLOCKED LIVERY: ${l.name}`);
    } else {
      showToast('INSUFFICIENT CREDITS');
    }
  };

  const handleSelectOrBuyAbility = (abilityId: AbilityId) => {
    soundRef.current?.init();
    const a = ABILITIES_CATALOG.find((item) => item.id === abilityId);
    if (!a) return;
    if (profile.unlockedAbilities.includes(abilityId)) {
      commitProfile((prev) => ({ ...prev, selectedAbility: abilityId }));
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 12);
      showToast(`TECH EQUIPPED: ${a.name}`);
    } else if (profile.credits >= a.cost) {
      commitProfile((prev) => ({
        ...prev,
        credits: prev.credits - a.cost,
        unlockedAbilities: [...prev.unlockedAbilities, abilityId],
        selectedAbility: abilityId,
      }));
      soundRef.current?.playPickup('buy');
      triggerHaptic(profile.haptics, 18);
      showToast(`UNLOCKED TECH: ${a.name}`);
    } else {
      showToast('INSUFFICIENT CREDITS');
    }
  };

  const handleClaimInstantGrant = () => {
    soundRef.current?.init();
    commitProfile((prev) => ({ ...prev, credits: prev.credits + 2500 }));
    soundRef.current?.playPickup('buy');
    triggerHaptic(profile.haptics, 20);
    showToast('+₡ 2,500 SOLAR GRANT ADDED!');
  };

  const handleClaimDailyCrate = () => {
    soundRef.current?.init();
    const nowDay = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
    if (profile.lastDailyClaim === nowDay) {
      showToast('DAILY STIPEND ALREADY CLAIMED TODAY');
      return;
    }
    commitProfile((prev) => ({
      ...prev,
      lastDailyClaim: nowDay,
      credits: prev.credits + 1500,
      reviveGems: prev.reviveGems + 1,
    }));
    soundRef.current?.playPickup('buy');
    triggerHaptic(profile.haptics, 25);
    showToast('DAILY CRATE CLAIMED (+₡ 1,500 · +1 GEM)!');
  };

  const handleBuyReviveGem = () => {
    soundRef.current?.init();
    if (!canExchangeCreditsForGem(profileRef.current.credits, GEM_CREDIT_COST)) {
      showToast(`NEED ₡ ${GEM_CREDIT_COST} CREDITS FOR +1 GEM`);
      return;
    }
    commitProfile((prev) => ({
      ...prev,
      credits: prev.credits - GEM_CREDIT_COST,
      reviveGems: prev.reviveGems + 1,
    }));
    soundRef.current?.playPickup('buy');
    triggerHaptic(profile.haptics, 16);
    showToast('+1 REVIVE GEM ADDED!');
  };

  const handleReviveWithAd = () => {
    soundRef.current?.init();
    engineRef.current?.reviveRun();
  };

  const handleReviveWithGem = () => {
    soundRef.current?.init();
    if (profileRef.current.reviveGems < 1) {
      showToast(`NO GEMS — TAP + TO GET 1 FOR ₡ ${GEM_CREDIT_COST}`);
      return;
    }
    commitProfile((prev) => ({
      ...prev,
      reviveGems: Math.max(0, prev.reviveGems - 1),
    }));
    engineRef.current?.reviveRun();
  };

  const handleOpenMysteryPod = () => {
    soundRef.current?.init();
    if (profile.credits < 500) {
      showToast('NEED ₡ 500 — CLAIM FREE RESEARCH GRANT ABOVE!');
      return;
    }
    const roll = Math.random();
    let prize = 950;
    let rewardText = 'SUPPLY POD OPENED: +₡ 950 CREDITS!';
    if (roll < 0.18) {
      prize = 5000;
      rewardText = 'JACKPOT! +₡ 5,000 SOLAR CORE!';
    } else if (roll < 0.5) {
      prize = 1800;
      rewardText = 'RARE DROP! +₡ 1,800 CREDITS!';
    }
    commitProfile((prev) => ({
      ...prev,
      credits: prev.credits - 500 + prize,
    }));
    soundRef.current?.playPickup('portal');
    triggerHaptic(profile.haptics, [20, 30, 20]);
    setLastMysteryResult(rewardText);
    showToast(rewardText);
  };

  const handleClaimTrophy = (achId: string) => {
    const ach = ACHIEVEMENTS_CATALOG.find((a) => a.id === achId);
    if (!ach || profile.claimedAchievements.includes(achId) || !ach.check(profile)) return;
    commitProfile((prev) => ({
      ...prev,
      claimedAchievements: [...prev.claimedAchievements, achId],
      credits: prev.credits + ach.reward,
    }));
    soundRef.current?.playPickup('buy');
    triggerHaptic(profile.haptics, 20);
    showToast(`MILESTONE CLAIMED: +₡ ${ach.reward}!`);
  };

  const handleClaimAllTrophies = () => {
    soundRef.current?.init();
    const ready = ACHIEVEMENTS_CATALOG.filter(
      (a) => a.check(profile) && !profile.claimedAchievements.includes(a.id),
    );
    if (ready.length === 0) {
      showToast('NO UNCLAIMED MILESTONES READY');
      return;
    }
    const totalReward = ready.reduce((sum, a) => sum + a.reward, 0);
    const readyIds = ready.map((a) => a.id);
    commitProfile((prev) => ({
      ...prev,
      claimedAchievements: [...prev.claimedAchievements, ...readyIds],
      credits: prev.credits + totalReward,
    }));
    soundRef.current?.playPickup('buy');
    triggerHaptic(profile.haptics, [20, 25, 20]);
    showToast(`CLAIMED ${ready.length} MILESTONES (+₡ ${totalReward.toLocaleString()})!`);
  };

  const handleSelectControlScheme = (scheme: ControlScheme) => {
    engineRef.current?.setAnalogSteer(0);
    engineRef.current?.recenterGyro();
    const forceTouchPads = scheme === 'JOYSTICK' || scheme === 'SLIDE';
    commitProfile((prev) => ({
      ...prev,
      controlScheme: scheme,
      showTouchHud: forceTouchPads ? true : prev.showTouchHud,
    }));
    triggerHaptic(profile.haptics, 12);
  };

  const handleChangeSensitivity = (sens: number) => {
    const clamped = Math.max(0.5, Math.min(1.8, sens));
    commitProfile((prev) => ({ ...prev, sensitivity: clamped }));
  };

  const handleToggleHaptics = () => {
    const next = !profile.haptics;
    commitProfile((prev) => ({ ...prev, haptics: next }));
    if (next) triggerHaptic(true, 22);
    showToast(`HAPTIC FEEDBACK ${next ? 'ENABLED' : 'DISABLED'}`);
  };

  const handleToggleNitroMode = () => {
    const next = !profile.nitroToggleMode;
    engineRef.current?.setNitroLatched(false);
    engineRef.current?.setKey('nitro', false);
    commitProfile((prev) => ({ ...prev, nitroToggleMode: next }));
  };

  const handleToggleTouchHud = () => {
    const next = !profile.showTouchHud;
    commitProfile((prev) => ({ ...prev, showTouchHud: next }));
    showToast(`TOUCH BUTTONS ${next ? 'VISIBLE' : 'HIDDEN'}`);
  };

  const handleRequestGyroPermission = async () => {
    try {
      const doe = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<string>;
      };
      if (typeof doe?.requestPermission === 'function') {
        const res = await doe.requestPermission();
        if (res === 'granted') {
          engineRef.current?.recenterGyro();
          showToast('GYRO SENSOR AUTHORIZED');
        } else {
          showToast('MOTION PERMISSION DENIED');
        }
      } else {
        engineRef.current?.recenterGyro();
        showToast('GYRO SENSOR ACTIVE');
      }
    } catch {
      showToast('MOTION PERMISSION DENIED');
    }
  };

  return (
    <div
      onPointerDownCapture={() => {
        soundRef.current?.init();
        requestMobileLandscape();
      }}
      className={
        isLandscapeRotated
          ? 'landscape-rotated-stage bg-[#0b1120]'
          : 'relative w-full h-full overflow-hidden bg-[#0b1120]'
      }
    >
      {/* Isolated 3D WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas"
        onPointerDown={handleCanvasPointerDown}
        className="fixed inset-0 w-full h-full z-[1]"
      />

      {contextLost && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/90 p-6 text-center">
          <div className="hud-glass max-w-md rounded-2xl p-6 border border-amber-400/50 space-y-2">
            <h2 className="font-orbitron text-lg font-black text-amber-300">
              WEBGL RENDERER SUSPENDED
            </h2>
            <p className="text-sm text-slate-300">
              Graphics context was paused by the browser. Restoring 3D viewport automatically...
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      <div
        className={`fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[60] pointer-events-none transition-all duration-300 max-w-[92vw] ${
          toastMsg ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
        }`}
      >
        <div className="hud-glass px-4 py-2 rounded-full border border-amber-400/60 text-amber-300 font-orbitron text-[11px] font-bold tracking-wider flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toastMsg || ''}</span>
        </div>
      </div>

      {/* In-Game Solar Flight HUD */}
      <HudOverlay
        visible={
          telemetry.mode === 'PLAYING' ||
          telemetry.mode === 'PAUSED' ||
          telemetry.mode === 'GAMEOVER'
        }
        compactLandscape={compactLandscape}
        isLandscapeRotated={isLandscapeRotated}
        telemetry={telemetry}
        profile={profile}
        muted={muted}
        callouts={callouts}
        onCycleCamera={() => handleCycleCamera(1)}
        onRecenterGyro={() => {
          engineRef.current?.recenterGyro();
          showToast('GYRO HORIZON RE-CENTERED');
        }}
        onToggleMute={handleToggleMute}
        onPause={() => engineRef.current?.pauseGame()}
        onSkipTutorial={() => engineRef.current?.skipTutorial()}
        onTriggerPortal={() => engineRef.current?.triggerEmergencyPortal()}
        onAnalogSteer={(val) => engineRef.current?.setAnalogSteer(val)}
        onHoldSteerKey={(dir, active) => engineRef.current?.setKey(dir, active)}
        onNitroHold={(active) => engineRef.current?.setKey('nitro', active)}
        onNitroToggle={() => engineRef.current?.toggleNitroLatch()}
      />

      {/* Animated Starting Splash + Privacy Gate + Starter Challenge Banner */}
      {telemetry.mode === 'MENU' && introPhase !== 'DONE' && (
        <SplashIntroOverlay
          phase={introPhase}
          totalRuns={profile.totalRuns || 0}
          compactLandscape={compactLandscape}
          onDismissSplash={handleDismissSplash}
          onAcceptPrivacy={handleAcceptPrivacy}
          onDismissStarterPopup={handleDismissStarterPopup}
        />
      )}

      {/* RTS:CE Moving Corridor Hangar Lobby & Ships / Customize Views */}
      {telemetry.mode === 'MENU' && introPhase !== 'SPLASH' && introPhase !== 'PRIVACY' && (
        <MobileLobbyShell
          lobbyTab={lobbyTab}
          profile={profile}
          previewShipId={previewShipId}
          quality={telemetry.quality}
          gameMode={telemetry.gameMode}
          muted={muted}
          lastMysteryResult={lastMysteryResult}
          compactLandscape={compactLandscape}
          initialCustomizeCategory={initialCustomizeCategory}
          onClearInitialCustomizeCategory={() => setInitialCustomizeCategory(null)}
          onSelectTab={handleSelectLobbyTab}
          onCycleQuality={() => handleCycleQuality(1)}
          onSelectGameMode={handleSelectGameMode}
          onToggleFullscreen={handleToggleFullscreen}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenStore={handleOpenStore}
          onOpenPremium={() => setPremiumOpen(true)}
          onOpenStarterPack={() => setStarterPackOpen(true)}
          onOpenPlayStore={() => setPlayStoreOpen(true)}
          onLaunchGame={handleLaunchGame}
          onCycleHangarCamera={() => engineRef.current?.cycleHangarCameraPreset()}
          onBuyGem={handleBuyReviveGem}
          onDismissPromo={(id) =>
            commitProfile((prev) => ({
              ...prev,
              dismissedPromos: [...(prev.dismissedPromos || []), id],
            }))
          }
          onPreviewShip={handlePreviewShip}
          onResetPreviewToSelected={handleResetPreviewToSelected}
          onPreviewTrail={handlePreviewTrail}
          onPreviewCrashFx={handlePreviewCrashFx}
          onClearCrashFxPreview={() => engineRef.current?.clearHangarParticles()}
          onSelectOrBuyShip={handleSelectOrBuyShip}
          onUpgradeShipStat={handleUpgradeShipStat}
          onSelectOrBuyTrail={handleSelectOrBuyTrail}
          onSelectOrBuyDecal={handleSelectOrBuyDecal}
          onSelectOrBuyCrashFx={handleSelectOrBuyCrashFx}
          onSelectOrBuyHomeTheme={handleSelectOrBuyHomeTheme}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectOrBuyMap={handleSelectOrBuyMap}
          onSelectOrBuyLivery={handleSelectOrBuyLivery}
          onSelectOrBuyAbility={handleSelectOrBuyAbility}
          onClaimInstantGrant={handleClaimInstantGrant}
          onClaimDailyCrate={handleClaimDailyCrate}
          onOpenMysteryPod={handleOpenMysteryPod}
          onClaimTrophy={handleClaimTrophy}
          onClaimAllTrophies={handleClaimAllTrophies}
          onEnterCustomizeMode={(active) =>
            engineRef.current?.setMenuView(active ? 'CUSTOMIZE' : 'MARKETPLACE')
          }
        />
      )}

      {/* Pause Bottom-Sheet */}
      <PauseModal
        visible={telemetry.mode === 'PAUSED'}
        profile={profile}
        quality={telemetry.quality}
        onSelectControlScheme={handleSelectControlScheme}
        onChangeSensitivity={handleChangeSensitivity}
        onSelectQuality={handleSelectQuality}
        onResume={() => engineRef.current?.resumeGame()}
        onOpenSettings={() => setSettingsOpen(true)}
        onRestart={handleLaunchGame}
        onReturnMainMenu={handleReturnToLobby}
      />

      {/* Revive? Popup Prompt on Crash / Sunset */}
      <ReviveModal
        visible={telemetry.mode === 'REVIVE_PROMPT'}
        profile={profile}
        compactLandscape={compactLandscape}
        onReviveWithAd={handleReviveWithAd}
        onReviveWithGem={handleReviveWithGem}
        onBuyGem={handleBuyReviveGem}
        onSkip={() => engineRef.current?.skipRevive()}
      />

      {/* Game Over Summary Bottom-Sheet */}
      <GameOverModal
        visible={telemetry.mode === 'GAMEOVER'}
        telemetry={telemetry}
        profile={profile}
        onRestart={handleLaunchGame}
        onOpenGarage={handleOpenGarageFromGameOver}
        onReturnLobby={handleReturnToLobby}
      />

      {/* Options Modal (Matched to Race The Sun video) */}
      <SettingsModal
        open={settingsOpen}
        profile={profile}
        quality={telemetry.quality}
        cameraMode={telemetry.cameraMode}
        onClose={() => setSettingsOpen(false)}
        onChangeMusicVolume={handleChangeMusicVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        onCycleCamera={handleCycleCamera}
        onCycleQuality={handleCycleQuality}
        onToggleBloom={() => commitProfile((prev) => ({ ...prev, bloomEnabled: !prev.bloomEnabled }))}
        onCycleRenderScale={handleCycleRenderScale}
        onCycleFpsLimit={handleCycleFpsLimit}
        onToggleShadows={() =>
          commitProfile((prev) => ({ ...prev, shadowsEnabled: !prev.shadowsEnabled }))
        }
        onTogglePortalPreview={() =>
          commitProfile((prev) => ({ ...prev, portalPreview: !prev.portalPreview }))
        }
        onToggleShowFps={() => commitProfile((prev) => ({ ...prev, showFps: !prev.showFps }))}
        onResetAdvancedSettings={handleResetAdvancedSettings}
        onResetProgress={handleResetProgress}
        onSelectControlScheme={handleSelectControlScheme}
        onChangeSensitivity={handleChangeSensitivity}
        onToggleHaptics={handleToggleHaptics}
        onToggleTouchHud={handleToggleTouchHud}
        onRequestGyroPermission={handleRequestGyroPermission}
      />

      {/* Store Modal (Special, Tris, Quads) */}
      <StoreModal
        open={storeOpen}
        neededTris={storeNeededTris}
        profile={profile}
        compactLandscape={compactLandscape}
        onClose={() => {
          setStoreOpen(false);
          setStoreNeededTris(null);
        }}
        onOpenStarterPack={() => setStarterPackOpen(true)}
        onOpenPremium={() => setPremiumOpen(true)}
        onBuySpikeTrailOffer={handleBuySpikeTrailOffer}
        onUnlockDoubleTris={handleUnlockDoubleTris}
        onTradeQuadsForTris={handleTradeQuadsForTris}
        onGrantTrisPack={handleGrantTrisPack}
        onWatchAdForQuad={handleWatchAdForQuad}
        onGrantQuadsPack={handleGrantQuadsPack}
      />

      {/* Starter Pack! Popup */}
      <StarterPackModal
        open={starterPackOpen}
        owned={profile.starterPackClaimed}
        onClose={() => setStarterPackOpen(false)}
        onClaim={handleClaimStarterPack}
      />

      {/* Go Premium! Popup */}
      <PremiumModal
        open={premiumOpen}
        owned={profile.isPremium}
        onClose={() => setPremiumOpen(false)}
        onClaim={handleClaimPremium}
      />

      {/* Android APK / iOS Build Kit */}
      <PlayStoreModal
        open={playStoreOpen}
        onClose={() => setPlayStoreOpen(false)}
        onCopySuccess={() => showToast('CAPACITOR BUILD COMMANDS COPIED!')}
      />

      {/* Full-Screen Pre-Flight Launch Loading Screen (Lobby -> Active Run / Retry) */}
      {launchLoading && (() => {
        const activeShip =
          SHIPS_CATALOG.find((s) => s.id === profile.selectedShip) || SHIPS_CATALOG[0];
        const activeMap =
          MAPS_CATALOG.find((m) => m.id === profile.selectedMap) || MAPS_CATALOG[0];
        const activeShipLvl = computeShipLevel(getShipUpgradeRecord(profile, activeShip.id));
        const modeLabel =
          launchLoading.gameMode === 'ENDLESS' ? 'HYPERDRIVE' : launchLoading.gameMode;
        return (
          <LoadingScreen
            variant="LAUNCH"
            progress={launchLoading.progress}
            fadingOut={launchLoading.fadingOut}
            compactLandscape={compactLandscape}
            shipName={activeShip.name}
            shipTagline={activeShip.tagline}
            shipLevel={activeShipLvl}
            creditMult={activeShip.creditMult}
            gameModeLabel={modeLabel}
            mapName={activeMap.name}
            dailySeedKey={
              launchLoading.gameMode === 'DAILY' ? telemetry.dailySeedKey : undefined
            }
          />
        );
      })()}
    </div>
  );
}
