import React, { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Info,
  Plane,
  Play,
  Plus,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENTS_CATALOG,
  MAPS_CATALOG,
} from '../data/catalogs';
import {
  computePilotLevel,
  getDailyResetCountdown,
  getDailySeedKey,
  getOfferCountdownLabel,
  getStarterChallengeSummary,
  toRomanNumeral,
} from '../game/rules';
import type {
  AbilityId,
  CrashFxId,
  DecalId,
  GameMode,
  HomeThemeId,
  LiveryId,
  LobbyTab,
  MapId,
  PlayerProfile,
  QualityPreset,
  ShipId,
  ShipUpgradeStatId,
  TrailId,
  UpgradeId,
} from '../types/game';
import { MobileMissionsView } from './MobileMissionsView';
import { MobileSupplyView } from './MobileSupplyView';
import { ShipsCustomizeView } from './ShipsCustomizeView';

interface MobileLobbyShellProps {
  lobbyTab: LobbyTab;
  profile: PlayerProfile;
  previewShipId: ShipId;
  quality: QualityPreset;
  gameMode: GameMode;
  muted: boolean;
  lastMysteryResult: string | null;
  compactLandscape?: boolean;
  initialCustomizeCategory?: 'TRAIL' | null;
  onClearInitialCustomizeCategory?: () => void;
  onSelectTab: (tab: LobbyTab) => void;
  onCycleQuality: () => void;
  onSelectGameMode: (gm: GameMode) => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenStore: (neededTris?: number | null) => void;
  onOpenPremium: () => void;
  onOpenStarterPack: () => void;
  onOpenPlayStore: () => void;
  onLaunchGame: () => void;
  onCycleHangarCamera: () => void;
  onBuyGem: () => void;
  onDismissPromo: (promoId: string) => void;
  onPreviewShip: (shipId: ShipId) => void;
  onResetPreviewToSelected?: () => void;
  onPreviewTrail?: (trailId: TrailId) => void;
  onPreviewCrashFx?: (fxId: CrashFxId) => void;
  onClearCrashFxPreview?: () => void;
  onSelectOrBuyShip: (shipId: ShipId, useGems?: boolean) => void;
  onUpgradeShipStat: (shipId: ShipId, statId: ShipUpgradeStatId) => void;
  onSelectOrBuyTrail: (trailId: TrailId) => void;
  onSelectOrBuyDecal: (slot: 1 | 2, decalId: DecalId, unlockWithGem?: boolean) => void;
  onSelectOrBuyCrashFx: (fxId: CrashFxId) => void;
  onSelectOrBuyHomeTheme: (themeId: HomeThemeId) => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onSelectOrBuyMap: (mapId: MapId) => void;
  onSelectOrBuyLivery: (liveryId: LiveryId) => void;
  onSelectOrBuyAbility: (abilityId: AbilityId) => void;
  onClaimInstantGrant: () => void;
  onClaimDailyCrate: () => void;
  onOpenMysteryPod: () => void;
  onClaimTrophy: (achId: string) => void;
  onClaimAllTrophies: () => void;
  onEnterCustomizeMode: (active: boolean) => void;
}

const MODE_ORDER: Array<{ id: GameMode; label: string }> = [
  { id: 'ENDLESS', label: 'HYPERDRIVE' },
  { id: 'SUNRISE', label: 'SUNRISE' },
  { id: 'DAILY', label: 'DAILY' },
  { id: 'APOCALYPSE', label: 'APOCALYPSE' },
];

export const MobileLobbyShell: React.FC<MobileLobbyShellProps> = ({
  lobbyTab,
  profile,
  previewShipId,
  gameMode,
  lastMysteryResult,
  compactLandscape = false,
  initialCustomizeCategory = null,
  onClearInitialCustomizeCategory,
  onSelectTab,
  onSelectGameMode,
  onOpenSettings,
  onOpenStore,
  onOpenPremium,
  onOpenStarterPack,
  onOpenPlayStore,
  onLaunchGame,
  onCycleHangarCamera,
  onBuyGem,
  onDismissPromo,
  onPreviewShip,
  onResetPreviewToSelected,
  onPreviewTrail,
  onPreviewCrashFx,
  onClearCrashFxPreview,
  onSelectOrBuyShip,
  onUpgradeShipStat,
  onSelectOrBuyTrail,
  onSelectOrBuyDecal,
  onSelectOrBuyCrashFx,
  onSelectOrBuyHomeTheme,
  onBuyUpgrade,
  onSelectOrBuyMap,
  onSelectOrBuyLivery,
  onSelectOrBuyAbility,
  onClaimInstantGrant,
  onClaimDailyCrate,
  onOpenMysteryPod,
  onClaimTrophy,
  onClaimAllTrophies,
  onEnterCustomizeMode,
}) => {
  const [garageSubMode, setGarageSubMode] = useState<'SHIPS' | 'CUSTOMIZE'>('SHIPS');
  const [moreOpen, setMoreOpen] = useState(false);

  const pilot = computePilotLevel(profile.pilotXp);
  const dailyCountdown = getDailyResetCountdown();
  const dailyDate = getDailySeedKey();
  const offerCountdown = getOfferCountdownLabel(Date.now());
  const mapObj = MAPS_CATALOG.find((m) => m.id === profile.selectedMap) || MAPS_CATALOG[0];

  const activeContract = profile.contracts[0];
  const starterChallenge = getStarterChallengeSummary(profile.totalRuns || 0);
  const claimableTrophies = ACHIEVEMENTS_CATALOG.filter(
    (a) => a.check(profile) && !profile.claimedAchievements.includes(a.id),
  ).length;

  const modeIdx = Math.max(0, MODE_ORDER.findIndex((m) => m.id === gameMode));
  const prevMode = MODE_ORDER[(modeIdx - 1 + MODE_ORDER.length) % MODE_ORDER.length];
  const currentMode = MODE_ORDER[modeIdx];
  const nextMode = MODE_ORDER[(modeIdx + 1) % MODE_ORDER.length];

  const hidePremiumPromo =
    profile.isPremium || profile.dismissedPromos?.includes('premium_banner');
  const hideSpikePromo =
    profile.unlockedTrails.includes('SPIKE') || profile.dismissedPromos?.includes('spike_trails');

  const showTrailDirectly = initialCustomizeCategory === 'TRAIL';

  // If inside GARAGE (SHIPS or CUSTOMIZE), render the dedicated RTS:CE Hangar View
  if (lobbyTab === 'GARAGE') {
    return (
      <ShipsCustomizeView
        profile={profile}
        previewShipId={previewShipId}
        subMode={showTrailDirectly ? 'CUSTOMIZE' : garageSubMode}
        initialCategory={initialCustomizeCategory}
        compactLandscape={compactLandscape}
        onSetSubMode={(m) => {
          onClearInitialCustomizeCategory?.();
          setGarageSubMode(m);
          onEnterCustomizeMode(m === 'CUSTOMIZE');
        }}
        onCloseToLobby={() => {
          onClearInitialCustomizeCategory?.();
          onResetPreviewToSelected?.();
          setGarageSubMode('SHIPS');
          onEnterCustomizeMode(false);
          onSelectTab('LOBBY');
        }}
        onCycleCameraPreset={onCycleHangarCamera}
        onOpenStore={onOpenStore}
        onOpenStarterPack={onOpenStarterPack}
        onBuyGem={onBuyGem}
        onPreviewShip={onPreviewShip}
        onPreviewTrail={onPreviewTrail}
        onPreviewCrashFx={onPreviewCrashFx}
        onClearCrashFxPreview={onClearCrashFxPreview}
        onSelectOrBuyShip={onSelectOrBuyShip}
        onUpgradeShipStat={onUpgradeShipStat}
        onSelectOrBuyTrail={onSelectOrBuyTrail}
        onSelectOrBuyDecal={onSelectOrBuyDecal}
        onSelectOrBuyCrashFx={onSelectOrBuyCrashFx}
        onSelectOrBuyHomeTheme={onSelectOrBuyHomeTheme}
        onBuyUpgrade={onBuyUpgrade}
        onSelectOrBuyMap={onSelectOrBuyMap}
        onSelectOrBuyLivery={onSelectOrBuyLivery}
        onSelectOrBuyAbility={onSelectOrBuyAbility}
      />
    );
  }

  // If MISSIONS or SUPPLY overlay is active
  if (lobbyTab === 'MISSIONS') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-center bg-[#090d1e]/60 p-2 sm:p-4 pointer-events-auto">
        <MobileMissionsView
          profile={profile}
          onClaimTrophy={onClaimTrophy}
          onClaimAllTrophies={onClaimAllTrophies}
          onClose={() => onSelectTab('LOBBY')}
        />
      </div>
    );
  }

  if (lobbyTab === 'SUPPLY') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-center bg-[#090d1e]/60 p-2 sm:p-4 pointer-events-auto">
        <MobileSupplyView
          profile={profile}
          lastMysteryResult={lastMysteryResult}
          onClaimInstantGrant={onClaimInstantGrant}
          onClaimDailyCrate={onClaimDailyCrate}
          onOpenMysteryPod={onOpenMysteryPod}
          onOpenPlayStore={() => onOpenStore(null)}
          onClose={() => onSelectTab('LOBBY')}
        />
      </div>
    );
  }

  // ==================== MAIN 3D MOVING CORRIDOR LOBBY (MATCHING VIDEO) ====================
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none select-none">
      {/* 1. HEADER: Level Progress Pill + Streak | Trapezoid Mode Bar | Quads + Tris + Green '+' Store Button */}
      <header className="w-full pointer-events-auto">
        <div
          className={`relative w-full flex items-center justify-between gap-2 px-2.5 sm:px-5 ${
            compactLandscape ? 'pt-1.5 pb-1' : 'pt-2 sm:pt-2.5 pb-1.5'
          }`}
        >
          {/* Top-Left: Roman Numeral Level Progress Pill + Flame Streak */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#6e7fa3] to-[#3f4d6d] border-2 border-[#a9b9de] flex items-center justify-center font-condensed text-sm sm:text-base font-extrabold text-white shadow-md z-10">
                {toRomanNumeral(pilot.level)}
              </div>
              <div
                className={`-ml-2.5 h-5 sm:h-6 bg-[#1b2238]/92 border-2 border-[#6b7ca1] rounded-r-full overflow-hidden p-0.5 shadow ${
                  compactLandscape ? 'w-14' : 'w-14 sm:w-28'
                }`}
              >
                <div
                  className="h-full bg-gradient-to-r from-[#38bdf8] to-[#818cf8] rounded-r-full transition-all"
                  style={{ width: `${Math.max(10, pilot.progressPct)}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1 bg-[#1b2238]/88 border border-[#5d6d91] rounded-full px-2 py-0.5 text-white font-condensed text-xs sm:text-sm font-extrabold tabular-nums shadow">
              <Flame className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {profile.streakCount || 0}
            </div>
          </div>

          {/* Top-Center: Angled Trapezoid Mode Bar */}
          <div className="flex items-center justify-center min-w-0">
            <div
              className={`flex items-center bg-gradient-to-b from-[#909ab2]/92 to-[#69748f]/92 border border-white/40 shadow-xl px-2 sm:px-5 ${
                compactLandscape ? 'h-8 gap-2' : 'h-9 sm:h-10 gap-2 sm:gap-5'
              }`}
              style={{ clipPath: 'polygon(0 0, 100% 0, 96% 100%, 4% 100%)' }}
            >
              <button
                type="button"
                onClick={() => onSelectGameMode(prevMode.id)}
                aria-label={`Switch to ${prevMode.label}`}
                className="flex items-center gap-0.5 font-condensed text-[11px] sm:text-xs font-extrabold text-[#1f2940]/85 hover:text-white tracking-wider uppercase cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{prevMode.label}</span>
              </button>

              <span
                className={`font-condensed font-extrabold tracking-widest text-white uppercase drop-shadow whitespace-nowrap px-1 sm:px-3 border-x border-white/30 ${
                  compactLandscape ? 'text-base' : 'text-base sm:text-xl'
                }`}
              >
                {currentMode.label}
              </span>

              <button
                type="button"
                onClick={() => onSelectGameMode(nextMode.id)}
                aria-label={`Switch to ${nextMode.label}`}
                className="flex items-center gap-0.5 font-condensed text-[11px] sm:text-xs font-extrabold text-[#1f2940]/85 hover:text-white tracking-wider uppercase cursor-pointer whitespace-nowrap"
              >
                <span className="hidden sm:inline">{nextMode.label}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Top-Right: Red Quads + Cyan Tris + Glossy Green '+' Store Button */}
          <div className="flex items-center shrink-0">
            <div
              className={`flex items-center bg-[#1c233c]/92 border border-[#5c6c91] rounded-full py-1 shadow ${
                compactLandscape ? 'gap-2 pl-2.5 pr-4' : 'gap-2.5 sm:gap-3 pl-2.5 pr-5 sm:pr-6'
              }`}
            >
              <span className="flex items-center gap-1 font-condensed text-xs sm:text-sm font-extrabold text-white tabular-nums whitespace-nowrap">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                  <polygon
                    points="12,2 20,8 18,19 12,22 6,19 4,8"
                    fill="#dc2626"
                    stroke="#fca5a5"
                    strokeWidth="1.2"
                  />
                </svg>
                {profile.reviveGems}
              </span>
              <span className="flex items-center gap-1 font-condensed text-xs sm:text-sm font-extrabold text-sky-300 tabular-nums whitespace-nowrap">
                <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                  <polygon points="10,2 18,17 2,17" fill="#38bdf8" />
                </svg>
                {profile.totalTris.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenStore(null)}
              aria-label="Open Store"
              title="Open Store"
              className="-ml-3 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 hover:from-emerald-300 hover:to-emerald-500 border-2 border-white text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer shrink-0 z-10"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Daily Seed Subtitle only when in DAILY mode */}
        {gameMode === 'DAILY' && (
          <div className="text-center text-[10px] font-orbitron text-amber-200 text-stroke-dark">
            Daily {dailyDate} · Resets in {dailyCountdown}
          </div>
        )}
      </header>

      {/* 2. MIDDLE OPEN 3D CORRIDOR STAGE + Left Challenge Card + Right Promo Cards */}
      <div className="flex-1 flex items-center justify-between px-2.5 sm:px-5 min-h-0">
        {/* Left Floating Challenge Card */}
        <div className="pointer-events-auto self-start mt-4 sm:mt-8">
          <button
            type="button"
            onClick={() => onSelectTab('MISSIONS')}
            className="flex items-center gap-2 bg-[#161c33]/88 hover:bg-[#1f2847] border border-[#526594] rounded-lg px-2.5 sm:px-3 py-1.5 text-left shadow-lg active:scale-[0.98] transition cursor-pointer max-w-[165px] sm:max-w-[215px]"
          >
            <div className="min-w-0">
              <div className="text-[9px] sm:text-[10px] font-bold text-sky-300 leading-tight truncate">
                {profile.totalRuns < 1 ? 'Starter Challenge 1:' : 'Active Goal:'}
              </div>
              <div className="text-[11px] sm:text-xs font-extrabold text-white leading-tight truncate">
                {profile.totalRuns < 1
                  ? starterChallenge.title.replace(/^Starter Challenge 1:\s*/i, '')
                  : activeContract
                    ? `${activeContract.title} (${Math.floor(activeContract.progress)}/${activeContract.target})`
                    : `${mapObj.name}`}
              </div>
            </div>
            <Info className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        </div>

        {/* Center Unobstructed 3D Moving Corridor + Ship */}
        <div className="flex-1" />

        {/* Right Floating Promo Cards (Get Premium Version + 30% OFF Spike Trails) */}
        <div className="flex flex-col gap-2.5 pointer-events-auto items-end self-start mt-2 sm:mt-6">
          {!hidePremiumPromo && (
            <div className="relative w-32 sm:w-40 rounded-lg bg-gradient-to-br from-[#3b2c68]/92 via-[#2b3463]/92 to-[#6b3c75]/92 border-2 border-[#a88ed9] shadow-xl overflow-visible">
              <button
                type="button"
                onClick={() => onDismissPromo('premium_banner')}
                aria-label="Dismiss Premium promo"
                className="absolute -top-2 -right-2 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-b from-[#8bb5ee] to-[#4c6da8] border border-white text-white flex items-center justify-center cursor-pointer z-10"
              >
                <X className="w-3 h-3 stroke-[3]" />
              </button>
              <button
                type="button"
                onClick={onOpenPremium}
                className="w-full px-2.5 py-2 text-center cursor-pointer"
              >
                <div className="font-condensed text-[11px] sm:text-xs font-extrabold text-white leading-tight tracking-wide">
                  Get Premium Version
                </div>
              </button>
            </div>
          )}

          {!hideSpikePromo && (
            <div className="relative w-32 sm:w-40 rounded-lg bg-gradient-to-b from-[#1f2947]/92 to-[#161c33]/94 border-2 border-[#6e7fa8] shadow-xl overflow-visible">
              <button
                type="button"
                onClick={() => onDismissPromo('spike_trails')}
                aria-label="Dismiss Spike Trails promo"
                className="absolute -top-2 -right-2 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-b from-[#8bb5ee] to-[#4c6da8] border border-white text-white flex items-center justify-center cursor-pointer z-10"
              >
                <X className="w-3 h-3 stroke-[3]" />
              </button>
              <button
                type="button"
                onClick={() => onOpenStore(null)}
                className="w-full p-2 flex items-center gap-2 text-left cursor-pointer"
              >
                <div className="w-8 h-9 rounded bg-gradient-to-b from-slate-200 to-slate-500 border border-white/50 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-slate-800" />
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="font-condensed text-xs sm:text-sm font-extrabold text-amber-300 uppercase">
                    30% OFF
                  </div>
                  <div className="font-condensed text-[10px] sm:text-[11px] font-extrabold text-white uppercase truncate">
                    SPIKE TRAILS
                  </div>
                  <div className="text-[8px] sm:text-[9px] text-slate-300 truncate">
                    {offerCountdown}
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. FOOTER: Version (left) | 3 Chunky Bevel Buttons: SHIPS / PLAY / CHECK (center) | MORE + Gear (right) */}
      <footer className="w-full flex items-end justify-between px-2.5 sm:px-5 pb-[max(0.5rem,env(safe-area-inset-bottom))] gap-2">
        {/* Bottom-Left: Version tag */}
        <div className="hidden sm:block text-[10px] font-bold text-slate-200/80 whitespace-nowrap shrink-0 pb-1">
          Version: 1.38.1 (build 183600185)
        </div>

        {/* Bottom-Center: Exact 3-button Cluster */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-4 mx-auto sm:mx-0 pointer-events-auto">
          {/* SHIPS / Hangar Pill */}
          <button
            type="button"
            onClick={() => {
              setGarageSubMode('SHIPS');
              onEnterCustomizeMode(false);
              onSelectTab('GARAGE');
            }}
            aria-label="Open Ships Hangar"
            className={`group rounded-xl bg-gradient-to-b from-[#6a88a8] to-[#3f5978] hover:from-[#7c9bbd] hover:to-[#4e6d91] border-2 border-[#c2d8f0] shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center active:scale-95 transition cursor-pointer ${
              compactLandscape ? 'w-16 h-11' : 'w-20 sm:w-24 h-12 sm:h-14'
            }`}
          >
            <Plane className="w-6 h-6 sm:w-7 sm:h-7 text-white fill-white -rotate-12 group-hover:scale-105 transition" />
          </button>

          {/* PLAY Big Circular Button */}
          <button
            type="button"
            data-start="true"
            onClick={onLaunchGame}
            aria-label="Start Solar Run"
            className={`group rounded-full bg-gradient-to-b from-[#7a99bd] to-[#46648a] hover:from-[#8eb0d6] hover:to-[#5678a3] border-2 border-white shadow-[0_8px_24px_rgba(0,0,0,0.5)] flex items-center justify-center active:scale-95 transition cursor-pointer ${
              compactLandscape ? 'w-14 h-14' : 'w-16 h-16 sm:w-[70px] sm:h-[70px]'
            }`}
          >
            <Play className="w-7 h-7 sm:w-8 sm:h-8 text-white fill-white ml-1 group-hover:scale-110 transition" />
          </button>

          {/* CHECKMARK / Challenges Pill */}
          <button
            type="button"
            onClick={() => onSelectTab('MISSIONS')}
            aria-label="Open Challenges"
            className={`relative group rounded-xl bg-gradient-to-b from-[#6a88a8] to-[#3f5978] hover:from-[#7c9bbd] hover:to-[#4e6d91] border-2 border-[#c2d8f0] shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center active:scale-95 transition cursor-pointer ${
              compactLandscape ? 'w-16 h-11' : 'w-20 sm:w-24 h-12 sm:h-14'
            }`}
          >
            <div className="w-7 h-7 rounded-md bg-white text-[#283a61] flex items-center justify-center shadow">
              <Check className="w-5 h-5 stroke-[3.5]" />
            </div>
            {claimableTrophies > 0 && (
              <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-orbitron text-[9px] font-black shadow">
                {claimableTrophies}
              </span>
            )}
          </button>
        </div>

        {/* Bottom-Right: MORE + Settings Gear */}
        <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto shrink-0 pb-1">
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="font-condensed text-lg sm:text-xl font-extrabold tracking-widest text-white hover:text-sky-300 uppercase drop-shadow cursor-pointer"
          >
            MORE
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Options"
            className="w-9 h-9 rounded-full bg-gradient-to-b from-[#9aa6be]/90 to-[#606b85]/90 border-2 border-white/80 flex items-center justify-center text-white hover:brightness-110 active:scale-95 transition shadow-lg cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </footer>

      {/* MORE Extras Modal */}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More Options"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 pointer-events-auto"
          onClick={() => setMoreOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#18213d] border-2 border-[#4e649c] rounded-2xl p-4 space-y-3 shadow-2xl sheet-enter"
          >
            <div className="flex items-center justify-between border-b border-[#344473] pb-2">
              <h3 className="font-condensed text-xl font-extrabold text-white tracking-wider uppercase">
                MORE &amp; EXTRAS
              </h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close More"
                className="w-8 h-8 rounded-full bg-[#2c3b68] border border-white/50 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenStore(null);
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#4c3478] hover:bg-[#5e4194] border border-[#a88ed9] text-white font-condensed text-base font-bold tracking-wider uppercase cursor-pointer"
              >
                STORE &amp; SPECIAL PACKS
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onSelectTab('SUPPLY');
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#26345e] hover:bg-[#314378] border border-[#5a73b8] text-white font-condensed text-base font-bold tracking-wider uppercase cursor-pointer"
              >
                DAILY CRATE &amp; MYSTERY POD
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenPlayStore();
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#26345e] hover:bg-[#314378] border border-[#5a73b8] text-sky-300 font-condensed text-base font-bold tracking-wider uppercase cursor-pointer"
              >
                ANDROID APK / MOBILE BUILD KIT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
