import React, { useState } from 'react';
import {
  ArrowUp,
  Camera,
  Check,
  Lock,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computeShipPowerScore,
  CRASH_FX_CATALOG,
  DECALS_CATALOG,
  getActiveShipStats,
  getShipUpgradeRecord,
  HOME_THEMES_CATALOG,
  LIVERIES_CATALOG,
  MAPS_CATALOG,
  SHIP_STAT_UPGRADES_CATALOG,
  SHIPS_CATALOG,
  TRAILS_CATALOG,
  UPGRADES_CATALOG,
} from '../data/catalogs';
import { computePilotLevel, computeShipLevel, GEM_CREDIT_COST } from '../game/rules';
import type {
  AbilityId,
  CrashFxId,
  CustomizeCategory,
  DecalId,
  HomeThemeId,
  LiveryId,
  MapId,
  PlayerProfile,
  ShipId,
  ShipUpgradeStatId,
  TrailId,
  UpgradeId,
} from '../types/game';

interface ShipsCustomizeViewProps {
  profile: PlayerProfile;
  previewShipId: ShipId;
  subMode: 'SHIPS' | 'CUSTOMIZE';
  initialCategory?: CustomizeCategory | null;
  compactLandscape?: boolean;
  onSetSubMode: (mode: 'SHIPS' | 'CUSTOMIZE') => void;
  onCloseToLobby: () => void;
  onCycleCameraPreset: () => void;
  onOpenStore?: (neededTris?: number | null) => void;
  onOpenStarterPack?: () => void;
  onBuyGem: () => void;
  onPreviewShip: (shipId: ShipId) => void;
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
}

const CUSTOMIZE_MENU_TABS: Array<{ id: CustomizeCategory; label: string }> = [
  { id: 'TRAIL', label: 'TRAIL' },
  { id: 'DECAL_ONE', label: 'DECAL ONE' },
  { id: 'DECAL_TWO', label: 'DECAL TWO' },
  { id: 'ATTACHMENT', label: 'ATTACHMENT' },
  { id: 'CRASH_FX', label: 'CRASH FX' },
  { id: 'HOME_THEME', label: 'HOME THEME' },
];

export const ShipsCustomizeView: React.FC<ShipsCustomizeViewProps> = ({
  profile,
  previewShipId,
  subMode,
  initialCategory = null,
  compactLandscape = false,
  onSetSubMode,
  onCloseToLobby,
  onCycleCameraPreset,
  onOpenStore,
  onOpenStarterPack,
  onBuyGem,
  onPreviewShip,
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
}) => {
  const [activeCategory, setActiveCategory] = useState<CustomizeCategory | null>(initialCategory);
  const [selectedTrailPreview, setSelectedTrailPreview] = useState<TrailId>(
    initialCategory === 'TRAIL' ? 'SPIKE' : profile.selectedTrail,
  );
  const [selectedFxPreview, setSelectedFxPreview] = useState<CrashFxId>(profile.selectedCrashFx);
  const [camLabelIdx, setCamLabelIdx] = useState(0);
  const CAM_LABELS = ['CHASE', 'TOP', 'ORBIT'] as const;

  const handleCycleCam = () => {
    setCamLabelIdx((i) => (i + 1) % CAM_LABELS.length);
    onCycleCameraPreset();
  };

  const previewShip = SHIPS_CATALOG.find((s) => s.id === previewShipId) || SHIPS_CATALOG[0];
  const previewStats = getActiveShipStats(profile, previewShipId);
  const ownedShip = profile.unlockedShips.includes(previewShipId);
  const equippedShip = profile.selectedShip === previewShipId;
  const shipUpgrades = getShipUpgradeRecord(profile, previewShipId);
  const shipLevel = computeShipLevel(shipUpgrades);
  const shipRuns = profile.shipRuns?.[previewShipId] || 0;
  const pilot = computePilotLevel(profile.pilotXp);
  const liveCreditMultLabel = `${previewStats.creditMultiplier.toFixed(2).replace(/\.?0+$/, '')}x ₡`;

  const renderCurrencyStrip = () => (
    <div className="flex items-center gap-1.5 pointer-events-auto">
      <div className="flex items-center gap-2.5 bg-[#1a223e]/95 border border-[#4c5f94] rounded-full pl-3 pr-7 py-1 shadow-lg">
        <span className="flex items-center gap-1 font-condensed text-sm font-bold text-white tabular-nums">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
            <polygon points="12,2 20,8 18,19 12,22 6,19 4,8" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.2" />
          </svg>
          {profile.reviveGems}
        </span>
        <span className="flex items-center gap-1 font-condensed text-sm font-bold text-sky-300 tabular-nums">
          <svg viewBox="0 0 20 20" className="w-3.5 h-3.5" aria-hidden="true">
            <polygon points="10,2 18,17 2,17" fill="#38bdf8" />
          </svg>
          {profile.totalTris}
        </span>
        <span className="font-condensed text-sm font-bold text-amber-300 tabular-nums">
          ₡ {Math.floor(profile.credits).toLocaleString()}
        </span>
      </div>
      <button
        type="button"
        onClick={() => (onOpenStore ? onOpenStore(null) : onBuyGem())}
        title={`Open Store (or exchange ₡${GEM_CREDIT_COST} for +1 Quad)`}
        aria-label="Open Store"
        className="-ml-5 w-8 h-8 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 hover:from-emerald-300 hover:to-emerald-500 border-2 border-white text-white flex items-center justify-center active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-4 h-4 stroke-[3]" />
      </button>
    </div>
  );

  // ==================== 1. SHIPS & SHIP LEVEL VIEW ====================
  if (subMode === 'SHIPS') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-between p-2.5 sm:p-4 pointer-events-none select-none">
        {/* Top Row: Close X & Currency */}
        <div className="flex items-center justify-between">
          <div className="w-8" />
          {renderCurrencyStrip()}
        </div>

        {/* Main 3-Column Hangar Stage */}
        <div
          className={`flex-1 grid gap-2.5 sm:gap-3 items-center min-h-0 my-1 ${
            compactLandscape
              ? 'grid-cols-[200px_1fr_215px]'
              : 'grid-cols-1 md:grid-cols-[240px_1fr_255px] lg:grid-cols-[270px_1fr_285px]'
          }`}
        >
          {/* LEFT PANEL: SHIPS 2-COL GRID */}
          <div className="relative pointer-events-auto bg-[#18213d]/88 border-2 border-[#475b91] rounded-2xl p-2 sm:p-2.5 flex flex-col max-h-[68cqh] shadow-2xl">
            <button
              type="button"
              onClick={onCloseToLobby}
              aria-label="Close Ships"
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-gradient-to-b from-[#6ea2dc] to-[#3c6299] border-2 border-white text-white flex items-center justify-center shadow-lg active:scale-95 cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[3]" />
            </button>

            <div className="bg-[#111830] border border-[#3e5288] rounded-xl py-1 px-3 text-center mb-2">
              <h2 className="font-condensed text-base sm:text-lg font-extrabold tracking-widest text-white uppercase">
                SHIPS
              </h2>
            </div>

            <div
              className={`grid gap-1.5 overflow-y-auto custom-scroll pr-0.5 ${
                compactLandscape ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-2'
              }`}
            >
              {SHIPS_CATALOG.map((ship) => {
                const owned = profile.unlockedShips.includes(ship.id);
                const equipped = profile.selectedShip === ship.id;
                const selected = previewShipId === ship.id;
                return (
                  <button
                    key={ship.id}
                    type="button"
                    onClick={() => onPreviewShip(ship.id)}
                    className={`relative rounded-xl p-1.5 sm:p-2 border-2 text-left flex flex-col justify-between min-h-[58px] sm:min-h-[68px] transition cursor-pointer ${
                      selected
                        ? 'border-white bg-[#2c3f73]/95 shadow-lg'
                        : 'border-[#3e5185] bg-[#141c36]/90 hover:border-[#6881c4]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="font-condensed text-[11px] font-extrabold text-white leading-tight uppercase line-clamp-1">
                        {ship.name}
                      </span>
                      {equipped ? (
                        <span className="w-4 h-4 rounded bg-white text-[#141c36] flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      ) : !owned ? (
                        <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      ) : null}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] font-condensed font-bold">
                      <span className="text-sky-300 tracking-wide">LV.{ship.tier}</span>
                      <div className="flex items-center gap-1">
                        {owned ? (
                          <span className="text-emerald-300">OWNED</span>
                        ) : (
                          <span className="text-amber-300 tabular-nums">
                            ₡{ship.cost.toLocaleString()}
                          </span>
                        )}
                        {ship.id === 'SPHERE' && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                        )}
                        {ship.id === 'RAINBOW' && (
                          <span className="w-2 h-2 rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-cyan-400 inline-block" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER STAGE: UNOBSTRUCTED 3D SHIP SHOWCASE + CONTROLS */}
          <div className="flex flex-col items-center justify-between h-full py-1 pointer-events-none">
            <div className="text-center pointer-events-auto">
              <div className="inline-flex items-center gap-2 px-3 py-0.5 mb-0.5 rounded-full bg-[#111830]/85 border border-sky-400/50 text-[10px] font-condensed font-extrabold tracking-widest uppercase">
                <span className="text-amber-300">TIER {previewShip.tier}</span>
                <span className="text-slate-500">•</span>
                <span className="text-sky-300 tabular-nums">
                  PWR {computeShipPowerScore(previewShip)}
                </span>
              </div>
              <h1 className="font-condensed text-3xl sm:text-5xl font-extrabold text-white tracking-wider uppercase text-stroke-dark">
                {previewShip.name}
              </h1>
              <p className="text-xs sm:text-sm font-bold text-slate-200 text-stroke-dark">
                {previewShip.tagline} · Runs: {shipRuns}
              </p>

              {/* Compact Power Bars (Live upgraded stats) */}
              <div className="mt-1.5 mx-auto max-w-[360px] grid grid-cols-4 gap-2 px-3 py-1.5 rounded-xl bg-[#111830]/80 border border-[#3e5288]/80 backdrop-blur-xs">
                {[
                  {
                    label: 'SPD',
                    val: Math.round(previewStats.maxSpeed),
                    pct: Math.round((previewStats.maxSpeed / 184) * 100),
                    bar: 'bg-sky-400',
                  },
                  {
                    label: 'CTRL',
                    val: Math.round(previewStats.handling),
                    pct: Math.round((previewStats.handling / 68) * 100),
                    bar: 'bg-emerald-400',
                  },
                  {
                    label: 'SOLAR',
                    val: `${previewShip.solarCap}%`,
                    pct: Math.round((previewShip.solarCap / 165) * 100),
                    bar: 'bg-amber-400',
                  },
                  {
                    label: 'SHLD',
                    val: `×${previewStats.maxShields}`,
                    pct: Math.round((previewStats.maxShields / 4) * 100),
                    bar: 'bg-purple-400',
                  },
                ].map((stat) => (
                  <div key={stat.label} className="text-left">
                    <div className="flex items-center justify-between text-[9px] font-condensed font-extrabold">
                      <span className="text-slate-300">{stat.label}</span>
                      <span className="text-white tabular-nums">{stat.val}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#1f2a4d] overflow-hidden mt-0.5">
                      <div
                        className={`h-full ${stat.bar} transition-all duration-300`}
                        style={{ width: `${Math.min(100, stat.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pointer-events-auto">
              {ownedShip ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onSetSubMode('CUSTOMIZE');
                      setActiveCategory(null);
                    }}
                    className="min-h-[42px] px-5 rounded-full bg-gradient-to-b from-[#a855f7] to-[#6d28d9] hover:from-[#c084fc] hover:to-[#7c3aed] border-2 border-[#e9d5ff] text-white font-condensed text-base font-extrabold tracking-widest uppercase shadow-xl active:scale-95 transition cursor-pointer"
                  >
                    CUSTOMIZE
                  </button>

                  <button
                    type="button"
                    disabled={equippedShip}
                    onClick={() => onSelectOrBuyShip(previewShipId)}
                    className={`min-h-[42px] px-6 rounded-full border-2 font-condensed text-base font-extrabold tracking-widest uppercase shadow-xl transition ${
                      equippedShip
                        ? 'bg-[#2c3f6e]/90 border-emerald-400/70 text-emerald-300 cursor-default'
                        : 'bg-gradient-to-b from-[#38bdf8] to-[#0284c7] hover:from-[#7dd3fc] hover:to-[#0369a1] border-white text-white active:scale-95 cursor-pointer'
                    }`}
                  >
                    {equippedShip ? 'SELECTED' : 'SELECT'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectOrBuyShip(previewShipId, false)}
                    className="min-h-[42px] px-5 rounded-full bg-gradient-to-b from-[#fbbf24] to-[#d97706] border-2 border-[#fef3c7] text-slate-950 font-condensed text-base font-extrabold tracking-wider uppercase shadow-xl active:scale-95 cursor-pointer"
                  >
                    UNLOCK ₡ {previewShip.cost.toLocaleString()}
                  </button>
                  {previewShip.gemCost && (
                    <button
                      type="button"
                      onClick={() => onSelectOrBuyShip(previewShipId, true)}
                      className="min-h-[42px] px-5 rounded-full bg-gradient-to-b from-[#697bc8] to-[#414f8f] border-2 border-[#a8b6ee] text-white font-condensed text-base font-extrabold tracking-wider uppercase shadow-xl flex items-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      UNLOCK GEM {previewShip.gemCost}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: PER-SHIP LEVEL UPGRADES */}
          <div
            className={`pointer-events-auto bg-[#18213d]/88 border-2 border-[#475b91] rounded-2xl p-2 sm:p-2.5 flex flex-col shadow-2xl ${
              compactLandscape ? 'max-h-[60cqh]' : 'max-h-[68cqh]'
            }`}
          >
            <div className="bg-[#111830] border border-[#3e5288] rounded-xl py-1 px-3 text-center mb-1.5 sm:mb-2 flex items-center justify-between">
              <span className="font-condensed text-sm sm:text-base font-extrabold tracking-widest text-white uppercase">
                SHIP LEVEL: {shipLevel}
              </span>
              <span className="text-[10px] font-bold text-sky-300 tabular-nums">
                {liveCreditMultLabel}
              </span>
            </div>

            <div className="space-y-1.5 overflow-y-auto custom-scroll pr-0.5">
              {SHIP_STAT_UPGRADES_CATALOG.map((stat) => {
                const levelVal = shipUpgrades[stat.id] || 0;
                const locked =
                  stat.requiresShipLevel !== undefined && shipLevel < stat.requiresShipLevel;
                const maxed = levelVal >= 5;
                const upgradeCost = stat.cost + levelVal * 250;

                return (
                  <div
                    key={stat.id}
                    className="bg-[#121932]/95 border border-[#3a4d82] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-condensed text-xs font-extrabold tracking-wider text-white uppercase truncate flex items-center gap-1.5">
                        {stat.name}
                        {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
                      </div>
                      <div className="grid grid-cols-5 gap-1 mt-1 max-w-[115px]">
                        {[1, 2, 3, 4, 5].map((pip) => (
                          <div
                            key={pip}
                            className={`h-1.5 rounded-sm ${
                              pip <= levelVal ? 'bg-sky-400' : 'bg-[#2a365c]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={locked || maxed}
                      onClick={() => onUpgradeShipStat(previewShipId, stat.id)}
                      className={`min-h-[32px] sm:min-h-[34px] px-2.5 rounded-lg font-condensed text-xs font-extrabold flex items-center gap-1 transition shrink-0 ${
                        locked
                          ? 'bg-[#1c2647] text-slate-400 border border-[#334475] cursor-not-allowed'
                          : maxed
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 cursor-default'
                            : 'bg-gradient-to-b from-[#4e72b8] to-[#324e8a] hover:from-[#5d84d1] hover:to-[#3e60a8] border border-[#84a9f0] text-white active:scale-95 cursor-pointer'
                      }`}
                    >
                      {locked ? (
                        `LV.${stat.requiresShipLevel}`
                      ) : maxed ? (
                        'MAX'
                      ) : (
                        <>
                          <span>{upgradeCost}</span>
                          <ArrowUp className="w-3.5 h-3.5 stroke-[3]" />
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom-Right Camera Switcher */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleCycleCam}
            aria-label="Toggle Hangar Camera Angle"
            className={`pointer-events-auto px-3 rounded-xl bg-[#18213d]/90 border-2 border-[#475b91] text-white flex items-center gap-1.5 font-condensed text-xs font-bold uppercase tracking-wider active:scale-95 transition cursor-pointer ${
              compactLandscape ? 'h-8' : 'h-10'
            }`}
          >
            <Camera className="w-4 h-4 text-sky-300" /> CAM: {CAM_LABELS[camLabelIdx]}
          </button>
        </div>
      </div>
    );
  }

  // ==================== 2. 6-TAB SHIP CUSTOMIZATION VIEW ====================
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-2.5 sm:p-4 pointer-events-none select-none">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="pointer-events-auto font-condensed text-sm font-bold text-slate-200 bg-[#18213d]/85 border border-[#475b91] rounded-lg px-3 py-1">
          {previewShip.name} · CUSTOMIZE
        </div>
        {renderCurrencyStrip()}
      </div>

      {/* Main Layout: Left Customize Tabs/Grid + Right 3D Ship Showcase */}
      <div
        className={`flex-1 grid gap-3 items-center min-h-0 my-1 ${
          compactLandscape ? 'grid-cols-[225px_1fr]' : 'grid-cols-1 md:grid-cols-[270px_1fr]'
        }`}
      >
        {/* LEFT PANEL: EITHER 6 CATEGORY MENU OR SELECTED CATEGORY GRID */}
        <div className="relative pointer-events-auto bg-[#18213d]/90 border-2 border-[#475b91] rounded-2xl p-2.5 sm:p-3 flex flex-col max-h-[70cqh] shadow-2xl">
          <button
            type="button"
            onClick={() => {
              if (activeCategory === 'TRAIL') {
                onPreviewTrail?.(profile.selectedTrail);
              }
              if (activeCategory === 'CRASH_FX') {
                onClearCrashFxPreview?.();
              }
              if (activeCategory) setActiveCategory(null);
              else {
                onPreviewTrail?.(profile.selectedTrail);
                onClearCrashFxPreview?.();
                onSetSubMode('SHIPS');
              }
            }}
            aria-label={activeCategory ? 'Back to Customize Categories' : 'Back to Ships'}
            className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-gradient-to-b from-[#6ea2dc] to-[#3c6299] border-2 border-white text-white flex items-center justify-center shadow-lg active:scale-95 cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>

          <div className="bg-[#111830] border border-[#3e5288] rounded-xl py-1 px-3 text-center mb-2.5">
            <h2 className="font-condensed text-lg font-extrabold tracking-widest text-white uppercase">
              {activeCategory ? activeCategory.replace('_', ' ') : 'CUSTOMIZE'}
            </h2>
          </div>

          {!activeCategory ? (
            <div className="space-y-2 overflow-y-auto custom-scroll">
              {CUSTOMIZE_MENU_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (cat.id === 'TRAIL') {
                      setSelectedTrailPreview(profile.selectedTrail);
                      onPreviewTrail?.(profile.selectedTrail);
                    }
                    if (cat.id === 'CRASH_FX') {
                      setSelectedFxPreview(profile.selectedCrashFx);
                    }
                    setActiveCategory(cat.id);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-gradient-to-b from-[#3b4f82] to-[#27355c] hover:from-[#4b64a3] hover:to-[#324373] border border-[#6e87c7] text-white font-condensed text-base font-extrabold tracking-widest uppercase shadow flex items-center justify-between px-4 active:scale-[0.98] transition cursor-pointer"
                >
                  <span>{cat.label}</span>
                  <Sparkles className="w-4 h-4 text-sky-300" />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto custom-scroll space-y-2 pr-0.5">
              {/* TRAIL GRID (includes DEFAULT Solar Blue so players can always switch back) */}
              {activeCategory === 'TRAIL' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {TRAILS_CATALOG.map((tr) => {
                    const owned = profile.unlockedTrails.includes(tr.id);
                    const equipped = profile.selectedTrail === tr.id;
                    const focused = selectedTrailPreview === tr.id;
                    const priceVal = tr.trisCost ?? tr.cost;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => {
                          setSelectedTrailPreview(tr.id);
                          onPreviewTrail?.(tr.id);
                        }}
                        aria-label={`Preview ${tr.name}`}
                        className={`relative aspect-square rounded-lg p-1 border-2 flex flex-col justify-between overflow-hidden transition cursor-pointer ${
                          equipped || focused
                            ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                            : 'border-[#5a6c94] hover:border-sky-300'
                        }`}
                        style={{
                          background:
                            tr.id === 'RAINBOW'
                              ? 'linear-gradient(135deg, #ef4444, #f59e0b, #10b981, #38bdf8, #a855f7)'
                              : `linear-gradient(135deg, #${tr.colorHex.toString(16).padStart(6, '0')}, #${tr.secondaryHex.toString(16).padStart(6, '0')})`,
                        }}
                      >
                        <div className="flex justify-end w-full">
                          <span className="px-1 py-0.5 rounded bg-[#141a2b]/88 text-[9px] font-extrabold text-white leading-none tabular-nums">
                            {owned
                              ? equipped
                                ? 'ON'
                                : 'USE'
                              : tr.bundleOnly
                                ? 'Bundle'
                                : priceVal.toLocaleString()}
                          </span>
                        </div>
                        {tr.discountBadge && !owned && (
                          <span className="self-start bg-rose-600 text-white text-[9px] font-black px-1 rounded leading-tight">
                            {tr.discountBadge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* DECAL ONE / DECAL TWO GRID */}
              {(activeCategory === 'DECAL_ONE' || activeCategory === 'DECAL_TWO') && (
                <div className="grid grid-cols-2 gap-1.5">
                  {DECALS_CATALOG.map((dec) => {
                    const slotNum = activeCategory === 'DECAL_ONE' ? 1 : 2;
                    const activeVal = slotNum === 1 ? profile.selectedDecalOne : profile.selectedDecalTwo;
                    const equipped = activeVal === dec.id;
                    const unlocked =
                      profile.unlockedDecals.includes(dec.id) || pilot.level >= dec.unlockLevel;
                    return (
                      <button
                        key={dec.id}
                        type="button"
                        onClick={() => onSelectOrBuyDecal(slotNum, dec.id, !unlocked)}
                        className={`rounded-xl p-2 border-2 text-left transition cursor-pointer ${
                          equipped
                            ? 'border-white bg-[#2c3f73]'
                            : 'border-[#3d5084] bg-[#141d38]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className="w-5 h-5 rounded-full border border-white/40 inline-block"
                            style={{ backgroundColor: dec.accentHex }}
                          />
                          {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-300" />}
                          {equipped && <Check className="w-3.5 h-3.5 text-emerald-300" />}
                        </div>
                        <div className="font-condensed text-xs font-extrabold text-white truncate">
                          {dec.name}
                        </div>
                        <div className="text-[10px] text-slate-300">
                          {equipped
                            ? 'ACTIVE'
                            : unlocked
                              ? 'EQUIP'
                              : `LV.${dec.unlockLevel} · 💎${dec.gemCost}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ATTACHMENTS + UPGRADES + PAINT */}
              {activeCategory === 'ATTACHMENT' && (
                <div className="space-y-2">
                  <div className="text-[11px] font-condensed font-bold text-amber-300 uppercase">
                    Global Solar Upgrades
                  </div>
                  {UPGRADES_CATALOG.filter((u) => u.id !== 'jump').map((u) => {
                    const tier = profile.upgrades[u.id] || 1;
                    const maxed = tier >= 5;
                    const cost = u.baseCost * tier;
                    return (
                      <div
                        key={u.id}
                        className="bg-[#121932] border border-[#3a4d82] rounded-xl p-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-condensed text-xs font-extrabold text-white truncate">
                            {u.name} (LV.{tier}/5)
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{u.desc}</div>
                        </div>
                        <button
                          type="button"
                          disabled={maxed}
                          onClick={() => onBuyUpgrade(u.id)}
                          className={`px-2.5 py-1 rounded-lg font-condensed text-xs font-bold shrink-0 cursor-pointer ${
                            maxed
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {maxed ? 'MAX' : `₡${cost}`}
                        </button>
                      </div>
                    );
                  })}

                  <div className="text-[11px] font-condensed font-bold text-sky-300 uppercase pt-1">
                    Paint Liveries
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {LIVERIES_CATALOG.map((l) => {
                      const owned = profile.unlockedLiveries.includes(l.id);
                      const equipped = profile.selectedLivery === l.id;
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => onSelectOrBuyLivery(l.id)}
                          className={`p-1.5 rounded-lg border text-left text-[10px] font-condensed font-bold cursor-pointer ${
                            equipped ? 'border-white bg-[#2c3f73]' : 'border-[#3a4d82] bg-[#121932]'
                          }`}
                        >
                          <div className="text-white truncate">{l.name}</div>
                          <div className="text-amber-300">
                            {equipped ? 'PAINTED' : owned ? 'APPLY' : `₡${l.cost}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* CRASH FX LIST WITH NON-DESTRUCTIVE LIVE BLAST PREVIEW */}
              {activeCategory === 'CRASH_FX' && (
                <div className="space-y-1.5">
                  {CRASH_FX_CATALOG.map((fx) => {
                    const owned = profile.unlockedCrashFx.includes(fx.id);
                    const equipped = profile.selectedCrashFx === fx.id;
                    const focused = selectedFxPreview === fx.id;
                    return (
                      <div
                        key={fx.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setSelectedFxPreview(fx.id);
                          onPreviewCrashFx?.(fx.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedFxPreview(fx.id);
                            onPreviewCrashFx?.(fx.id);
                          }
                        }}
                        className={`w-full rounded-xl px-3 py-2 border-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                          equipped || focused
                            ? 'border-white bg-[#2c3f73]'
                            : 'border-[#3d5084] bg-[#141d38] hover:border-sky-300'
                        }`}
                      >
                        <div className="text-left min-w-0">
                          <div className="font-condensed text-sm font-extrabold text-white tracking-wider uppercase truncate">
                            {fx.name}
                          </div>
                          <div className="text-[10px] text-slate-300 truncate">{fx.desc}</div>
                        </div>
                        <button
                          type="button"
                          disabled={equipped}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFxPreview(fx.id);
                            onSelectOrBuyCrashFx(fx.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg font-condensed text-[11px] font-extrabold shrink-0 transition ${
                            equipped
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 cursor-default'
                              : owned
                                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                          }`}
                        >
                          {equipped ? 'ACTIVE' : owned ? 'EQUIP' : `₡${fx.cost}`}
                        </button>
                      </div>
                    );
                  })}
                  <div className="text-[10px] text-center text-sky-300 pt-1">
                    Tap any card to preview blast · Tap button to buy/equip
                  </div>
                </div>
              )}

              {/* HOME THEME (TUNNEL COLORS + WORLD REGIONS) */}
              {activeCategory === 'HOME_THEME' && (
                <div className="space-y-2">
                  <div className="text-[11px] font-condensed font-bold text-sky-300 uppercase">
                    Lobby Tunnel Theme
                  </div>
                  {HOME_THEMES_CATALOG.map((th) => {
                    const owned = profile.unlockedHomeThemes.includes(th.id);
                    const equipped = profile.selectedHomeTheme === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => onSelectOrBuyHomeTheme(th.id)}
                        className={`w-full rounded-xl p-2 border-2 flex items-center justify-between gap-2 cursor-pointer ${
                          equipped ? 'border-white bg-[#2c3f73]' : 'border-[#3d5084] bg-[#141d38]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 text-left">
                          <span
                            className="w-6 h-6 rounded-lg border border-white/40 shrink-0"
                            style={{
                              background: `linear-gradient(135deg, #${th.wallHex.toString(16).padStart(6, '0')}, #${th.portalHex.toString(16).padStart(6, '0')})`,
                            }}
                          />
                          <div className="min-w-0">
                            <div className="font-condensed text-xs font-extrabold text-white truncate">
                              {th.name}
                            </div>
                            <div className="text-[10px] text-slate-300 truncate">{th.desc}</div>
                          </div>
                        </div>
                        <span className="font-condensed text-xs font-extrabold text-amber-300 shrink-0">
                          {equipped ? 'ACTIVE' : owned ? 'SELECT' : `₡${th.cost}`}
                        </span>
                      </button>
                    );
                  })}

                  <div className="text-[11px] font-condensed font-bold text-emerald-300 uppercase pt-1">
                    Flight World Regions
                  </div>
                  {MAPS_CATALOG.map((m) => {
                    const owned = profile.unlockedMaps.includes(m.id);
                    const equipped = profile.selectedMap === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectOrBuyMap(m.id)}
                        className={`w-full rounded-xl p-2 border flex items-center justify-between gap-2 cursor-pointer ${
                          equipped ? 'border-emerald-400 bg-emerald-500/20' : 'border-[#3d5084] bg-[#141d38]'
                        }`}
                      >
                        <span className="font-condensed text-xs font-bold text-white truncate">
                          {m.name}
                        </span>
                        <span className="font-condensed text-xs font-bold text-amber-300 shrink-0">
                          {equipped ? 'ACTIVE' : owned ? 'SELECT' : `₡${m.cost}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT STAGE FOOTER: Selected Trail Detail Card (Video 00:21-00:33) + CAMERA Button */}
        <div className="flex flex-col justify-between h-full py-1">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCycleCam}
              aria-label="Toggle Hangar Camera Angle"
              className="pointer-events-auto h-9 px-3 rounded-lg bg-[#18213d]/90 border-2 border-[#6e82ab] text-white flex items-center gap-1.5 font-condensed text-xs font-bold uppercase tracking-wider active:scale-95 transition cursor-pointer"
            >
              <Camera className="w-4 h-4 text-sky-300" /> CAM: {CAM_LABELS[camLabelIdx]}
            </button>
          </div>

          {activeCategory === 'TRAIL' && (() => {
            const focusedSpec =
              TRAILS_CATALOG.find((t) => t.id === selectedTrailPreview) || TRAILS_CATALOG[0];
            const owned = profile.unlockedTrails.includes(focusedSpec.id);
            const equipped = profile.selectedTrail === focusedSpec.id;
            const trisCost = focusedSpec.trisCost ?? focusedSpec.cost;
            return (
              <div className="pointer-events-auto self-end w-full max-w-md bg-[#1d253b]/92 border-2 border-[#7b8eb8] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-2xl">
                <div className="min-w-0">
                  <div className="font-condensed text-base sm:text-lg font-extrabold text-white uppercase tracking-wide truncate">
                    {focusedSpec.name}
                  </div>
                  <div className="text-[11px] text-slate-300 leading-tight line-clamp-2">
                    {focusedSpec.desc}
                  </div>
                </div>

                {owned ? (
                  <button
                    type="button"
                    disabled={equipped}
                    onClick={() => onSelectOrBuyTrail(focusedSpec.id)}
                    className={`min-h-[38px] px-4 rounded-full border-2 font-condensed text-sm font-extrabold uppercase shrink-0 transition ${
                      equipped
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 cursor-default'
                        : 'bg-gradient-to-b from-[#6ea2dc] to-[#3c6299] border-white text-white active:scale-95 cursor-pointer'
                    }`}
                  >
                    {equipped ? 'EQUIPPED' : 'EQUIP'}
                  </button>
                ) : focusedSpec.bundleOnly ? (
                  <button
                    type="button"
                    onClick={() => onOpenStarterPack?.()}
                    className="min-h-[38px] px-4 rounded-full bg-gradient-to-b from-[#7a99bd] to-[#46648a] hover:from-[#8eb0d6] hover:to-[#5678a3] border-2 border-white text-white font-condensed text-sm font-extrabold uppercase shrink-0 active:scale-95 cursor-pointer"
                  >
                    VIEW BUNDLE
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (profile.totalTris < trisCost && onOpenStore) {
                        onOpenStore(trisCost);
                      } else {
                        onSelectOrBuyTrail(focusedSpec.id);
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-full bg-gradient-to-b from-[#7a99bd] to-[#46648a] hover:from-[#8eb0d6] hover:to-[#5678a3] border-2 border-white text-white font-condensed text-sm font-extrabold flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer tabular-nums"
                  >
                    <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                      <polygon points="10,2 18,17 2,17" fill="#38bdf8" />
                    </svg>
                    {focusedSpec.originalTrisCost && (
                      <span className="line-through text-slate-300 text-xs">
                        {focusedSpec.originalTrisCost}
                      </span>
                    )}
                    <span>{trisCost.toLocaleString()}</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Bottom Status Strip */}
      {activeCategory !== 'TRAIL' && (
        <div className="flex justify-center">
          <div className="pointer-events-auto bg-[#141c36]/88 border border-[#475b91] rounded-full px-5 py-1.5 text-center text-xs font-bold text-slate-200">
            Drag anywhere on stage to spin craft 360° · Tap X to return
          </div>
        </div>
      )}
    </div>
  );
};
