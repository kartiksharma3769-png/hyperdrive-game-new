import React from 'react';
import { Crown, Gift, PlaySquare, Sparkles, X } from 'lucide-react';
import { getDailyFreeQuadsRemaining, getOfferCountdownLabel } from '../game/rules';
import { getDailySeedKey } from '../game/rules';
import type { PlayerProfile } from '../types/game';

interface StoreModalProps {
  open: boolean;
  neededTris?: number | null;
  profile: PlayerProfile;
  compactLandscape?: boolean;
  onClose: () => void;
  onOpenStarterPack: () => void;
  onOpenPremium: () => void;
  onBuySpikeTrailOffer: () => void;
  onUnlockDoubleTris: () => void;
  onTradeQuadsForTris: (quadCost: number, trisGain: number) => void;
  onGrantTrisPack: (trisAmount: number, label: string) => void;
  onWatchAdForQuad: () => void;
  onGrantQuadsPack: (quadAmount: number, label: string) => void;
}

const QuadIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <polygon
      points="12,2 20,8 18,19 12,22 6,19 4,8"
      fill="#dc2626"
      stroke="#fca5a5"
      strokeWidth="1.2"
    />
  </svg>
);

const TriIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
    <polygon points="10,2 18,17 2,17" fill="#38bdf8" stroke="#bae6fd" strokeWidth="0.9" />
  </svg>
);

const TRIS_PACKS = [
  { amount: 2000, price: '100.00', popular: false, stacks: 2 },
  { amount: 5500, price: '200.00', popular: false, stacks: 3 },
  { amount: 12000, price: '400.00', popular: true, stacks: 4 },
  { amount: 30000, price: '800.00', popular: false, stacks: 5 },
];

const QUADS_PACKS = [
  { amount: 10, price: '99.00', popular: false },
  { amount: 25, price: '200.00', popular: false },
  { amount: 55, price: '400.00', popular: false },
  { amount: 125, price: '800.00', popular: true },
  { amount: 350, price: '2,000.00', popular: false },
  { amount: 800, price: '4,000.00', popular: false },
];

export const StoreModal: React.FC<StoreModalProps> = ({
  open,
  neededTris,
  profile,
  compactLandscape = false,
  onClose,
  onOpenStarterPack,
  onOpenPremium,
  onBuySpikeTrailOffer,
  onUnlockDoubleTris,
  onTradeQuadsForTris,
  onGrantTrisPack,
  onWatchAdForQuad,
  onGrantQuadsPack,
}) => {
  if (!open) return null;

  const today = getDailySeedKey();
  const freeQuadsLeft = getDailyFreeQuadsRemaining(
    profile.freeAdQuadsDate,
    profile.freeAdQuadsRemaining,
    today,
  );
  const spikeOwned = profile.unlockedTrails.includes('SPIKE');
  const countdown = getOfferCountdownLabel(Date.now());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Store"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0a1f]/75 p-2 sm:p-4 pointer-events-auto select-none"
      onClick={onClose}
    >
      {/* Floating Outside Top-Right Currency Badge */}
      <div className="absolute top-2 right-3 sm:top-3 sm:right-5 flex items-center gap-2.5 bg-[#1a1833]/92 border border-white/25 rounded-full px-3 py-0.5 shadow-xl z-[55]">
        <span className="flex items-center gap-1 font-condensed text-xs sm:text-sm font-extrabold text-white tabular-nums">
          <QuadIcon className="w-3.5 h-3.5" />
          {profile.reviveGems}
        </span>
        <span className="flex items-center gap-1 font-condensed text-xs sm:text-sm font-extrabold text-sky-300 tabular-nums">
          <TriIcon className="w-3.5 h-3.5" />
          {profile.totalTris.toLocaleString()}
        </span>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full flex flex-col rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#2f2356]/95 via-[#251c48]/96 to-[#1d173a]/98 border-2 border-[#7b6da8] shadow-[0_24px_80px_rgba(12,8,34,0.85)] ${
          compactLandscape ? 'max-w-[92%] max-h-[88%] mt-3' : 'max-w-3xl max-h-[90%]'
        }`}
      >
        {/* Top-Right Round Glossy Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Store"
          className="absolute -top-3 -right-3 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#8bb5ee] to-[#4c6da8] border-2 border-white text-white flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer z-20"
        >
          <X className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3]" />
        </button>

        {/* Store Header */}
        <div
          className={`shrink-0 text-center px-4 border-b border-white/15 bg-gradient-to-b from-[#49387d]/80 to-transparent rounded-t-2xl sm:rounded-t-3xl ${
            compactLandscape ? 'py-1.5' : 'py-2.5'
          }`}
        >
          <h2
            className={`font-condensed font-extrabold tracking-widest text-white uppercase drop-shadow flex items-center justify-center gap-2 ${
              compactLandscape ? 'text-xl' : 'text-2xl sm:text-3xl'
            }`}
          >
            {neededTris && neededTris > 0 ? (
              <>
                <span>You need {neededTris.toLocaleString()}</span>
                <TriIcon className={compactLandscape ? 'w-4 h-4' : 'w-6 h-6'} />
              </>
            ) : (
              'STORE'
            )}
          </h2>
        </div>

        {/* Scrollable Store Catalog */}
        <div
          className={`flex-1 overflow-y-auto custom-scroll ${
            compactLandscape ? 'p-2.5 space-y-2.5' : 'p-3 sm:p-4 space-y-4'
          }`}
        >
          {/* SECTION 1: SPECIAL */}
          <section className={compactLandscape ? 'space-y-1.5' : 'space-y-2'}>
            <h3 className="text-center font-condensed text-xs sm:text-base font-extrabold tracking-[0.2em] text-sky-200/90 uppercase">
              SPECIAL
            </h3>
            <div
              className={`grid gap-2 ${
                compactLandscape ? 'grid-cols-4' : 'grid-cols-2 md:grid-cols-4 gap-2.5'
              }`}
            >
              {/* 30% OFF Spike Trails */}
              <div className="rounded-2xl bg-gradient-to-b from-[#5d2d6b] to-[#3a1d4f] border-2 border-[#a875bf]/75 p-2.5 flex flex-col justify-between items-center text-center shadow-lg">
                <div>
                  <div className="font-condensed text-[11px] font-extrabold text-amber-300 uppercase leading-none">
                    30% OFF
                  </div>
                  <div className="font-condensed text-sm font-extrabold text-white uppercase leading-tight mt-0.5">
                    SPIKE TRAILS
                  </div>
                </div>
                <div className="my-2 w-14 h-12 rounded-xl bg-gradient-to-r from-slate-200 via-white to-slate-400 shadow-inner border border-white/40 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-slate-700" />
                </div>
                <div className="text-[10px] text-rose-200 font-bold mb-1.5 leading-tight">
                  {spikeOwned ? 'UNLOCKED' : countdown}
                </div>
                <button
                  type="button"
                  disabled={spikeOwned}
                  onClick={onBuySpikeTrailOffer}
                  className={`w-full min-h-[34px] rounded-full border font-condensed text-sm font-extrabold flex items-center justify-center gap-1.5 shadow transition ${
                    spikeOwned
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 cursor-default'
                      : 'bg-gradient-to-b from-[#7b90d1] to-[#4e619e] hover:from-[#8da1e0] hover:to-[#5b71b5] border-white/70 text-white active:scale-95 cursor-pointer'
                  }`}
                >
                  {spikeOwned ? (
                    'OWNED'
                  ) : (
                    <>
                      <TriIcon className="w-3.5 h-3.5" />
                      <span className="line-through text-slate-300 text-xs">500</span>
                      <span>350</span>
                    </>
                  )}
                </button>
              </div>

              {/* Starter Pack */}
              <div className="rounded-2xl bg-gradient-to-b from-[#7d2c62] to-[#4c1c45] border-2 border-[#d47ab5]/75 p-2.5 flex flex-col justify-between items-center text-center shadow-lg">
                <div>
                  <div className="font-condensed text-sm font-extrabold text-white leading-tight">
                    Starter Pack
                  </div>
                  <div className="text-[9px] font-bold text-amber-200 leading-tight mt-0.5">
                    5000 Tris + 15 Quads
                    <br />+ Exclusive Trail
                  </div>
                </div>
                <div className="my-2 flex items-center justify-center gap-1.5">
                  <TriIcon className="w-7 h-7" />
                  <QuadIcon className="w-7 h-7" />
                </div>
                <button
                  type="button"
                  onClick={onOpenStarterPack}
                  className={`w-full min-h-[34px] rounded-full border font-condensed text-sm font-extrabold shadow transition active:scale-95 cursor-pointer ${
                    profile.starterPackClaimed
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border-white/70 text-white'
                  }`}
                >
                  {profile.starterPackClaimed ? 'OWNED' : '110.00'}
                </button>
              </div>

              {/* Premium VIP */}
              <div className="rounded-2xl bg-gradient-to-b from-[#5d2d6b] to-[#3a1d4f] border-2 border-[#e0b84c]/80 p-2.5 flex flex-col justify-between items-center text-center shadow-lg">
                <div>
                  <div className="font-condensed text-sm font-extrabold text-white uppercase leading-tight">
                    PREMIUM
                  </div>
                  <div className="text-[9px] font-bold text-amber-200 leading-tight mt-0.5">
                    No ads + all modes
                  </div>
                </div>
                <div className="my-2 w-14 h-12 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-amber-100 flex flex-col items-center justify-center shadow">
                  <Crown className="w-5 h-5 text-slate-950" />
                  <span className="font-condensed text-xs font-black text-slate-950 leading-none">
                    VIP
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className={`w-full min-h-[34px] rounded-full border font-condensed text-sm font-extrabold shadow transition active:scale-95 cursor-pointer ${
                    profile.isPremium
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border-white/70 text-white'
                  }`}
                >
                  {profile.isPremium ? 'VIP ACTIVE' : '199.00'}
                </button>
              </div>

              {/* Double All Tris Collected */}
              <div className="rounded-2xl bg-gradient-to-b from-[#5d2d6b] to-[#3a1d4f] border-2 border-[#82b8d9]/75 p-2.5 flex flex-col justify-between items-center text-center shadow-lg">
                <div className="font-condensed text-xs font-extrabold text-white uppercase leading-tight flex items-center gap-1 justify-center">
                  DOUBLE ALL <TriIcon className="w-3 h-3" />
                  <br />
                  COLLECTED
                </div>
                <div className="my-2 font-condensed text-4xl font-black text-sky-300 drop-shadow-[0_0_12px_rgba(56,189,248,0.6)]">
                  X2
                </div>
                <button
                  type="button"
                  disabled={profile.doubleTris}
                  onClick={onUnlockDoubleTris}
                  className={`w-full min-h-[34px] rounded-full border font-condensed text-sm font-extrabold shadow transition ${
                    profile.doubleTris
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 cursor-default'
                      : 'bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border-white/70 text-white active:scale-95 cursor-pointer'
                  }`}
                >
                  {profile.doubleTris ? 'ACTIVE' : '200.00'}
                </button>
              </div>
            </div>
          </section>

          {/* SECTION 2: TRIS */}
          <section className="space-y-2">
            <h3 className="text-center font-condensed text-sm sm:text-base font-extrabold tracking-[0.2em] text-sky-200/90 uppercase">
              TRIS
            </h3>
            <div
              className={`grid gap-2 ${
                compactLandscape ? 'grid-cols-5' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5'
              }`}
            >
              {/* Trade 5 Quads for 750 Tris */}
              <div className="rounded-2xl bg-gradient-to-b from-[#692f6d] to-[#3f1e4c] border-2 border-[#a875bf]/70 p-2.5 flex flex-col justify-between items-center text-center shadow-lg">
                <div>
                  <div className="text-[10px] font-bold text-rose-200">Trade Quads</div>
                  <div className="font-condensed text-lg font-extrabold text-white leading-tight">
                    750
                  </div>
                </div>
                <div className="my-2 flex items-center justify-center">
                  <TriIcon className="w-9 h-9" />
                </div>
                <button
                  type="button"
                  onClick={() => onTradeQuadsForTris(5, 750)}
                  className="w-full min-h-[34px] rounded-full bg-gradient-to-b from-[#896cc4] to-[#56408c] hover:from-[#9c80d6] hover:to-[#664da1] border border-white/70 text-white font-condensed text-sm font-extrabold flex items-center justify-center gap-1.5 shadow active:scale-95 cursor-pointer"
                >
                  <QuadIcon className="w-3.5 h-3.5" /> 5
                </button>
              </div>

              {TRIS_PACKS.map((pack) => (
                <div
                  key={pack.amount}
                  className="relative rounded-2xl bg-gradient-to-b from-[#692f6d] to-[#3f1e4c] border-2 border-[#a875bf]/70 p-2.5 flex flex-col justify-between items-center text-center shadow-lg"
                >
                  {pack.popular && (
                    <span className="absolute -top-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#5851a8] to-[#8a5bc4] border border-white/70 text-[9px] font-extrabold text-white uppercase tracking-wider">
                      Popular Item!
                    </span>
                  )}
                  <div className="font-condensed text-lg font-extrabold text-white mt-0.5 tabular-nums">
                    {pack.amount}
                  </div>
                  <div className="my-2 flex items-end justify-center gap-0.5 h-10">
                    {Array.from({ length: Math.min(pack.stacks, 3) }).map((_, i) => (
                      <TriIcon
                        key={i}
                        className={i === 1 ? 'w-8 h-8 -mx-1' : 'w-6 h-6 opacity-90'}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onGrantTrisPack(pack.amount, `${pack.amount} Tris`)}
                    className="w-full min-h-[34px] rounded-full bg-gradient-to-b from-[#896cc4] to-[#56408c] hover:from-[#9c80d6] hover:to-[#664da1] border border-white/70 text-white font-condensed text-sm font-extrabold shadow active:scale-95 cursor-pointer"
                  >
                    {pack.price}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* SECTION 3: QUADS */}
          <section className="space-y-2 pb-1">
            <h3 className="text-center font-condensed text-sm sm:text-base font-extrabold tracking-[0.2em] text-rose-200/90 uppercase">
              QUADS
            </h3>
            <div
              className={`grid gap-2 ${
                compactLandscape ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-4 gap-2.5'
              }`}
            >
              {/* Free Daily Watch Ad for 1 Quad */}
              <div className="relative rounded-2xl bg-gradient-to-b from-[#8a2e52] to-[#521b36] border-2 border-rose-400/70 p-2.5 flex flex-col justify-between items-center text-center shadow-lg">
                <span className="absolute -top-2.5 px-2.5 py-0.5 rounded-full bg-rose-600 border border-white/70 text-[9px] font-extrabold text-white uppercase">
                  {freeQuadsLeft} left today
                </span>
                <div className="font-condensed text-lg font-extrabold text-white mt-0.5">1</div>
                <div className="my-2">
                  <QuadIcon className="w-9 h-9" />
                </div>
                <button
                  type="button"
                  disabled={freeQuadsLeft <= 0}
                  onClick={onWatchAdForQuad}
                  className={`w-full min-h-[34px] rounded-full border font-condensed text-xs font-extrabold flex items-center justify-center gap-1 shadow transition ${
                    freeQuadsLeft <= 0
                      ? 'bg-slate-800/70 border-slate-600 text-slate-400 cursor-not-allowed'
                      : 'bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border-white/70 text-white active:scale-95 cursor-pointer'
                  }`}
                >
                  <span>WATCH AD</span>
                  <PlaySquare className="w-3.5 h-3.5" />
                </button>
              </div>

              {QUADS_PACKS.map((pack) => (
                <div
                  key={pack.amount}
                  className="relative rounded-2xl bg-gradient-to-b from-[#8a2e52] to-[#521b36] border-2 border-rose-400/65 p-2.5 flex flex-col justify-between items-center text-center shadow-lg"
                >
                  {pack.popular && (
                    <span className="absolute -top-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#5851a8] to-[#8a5bc4] border border-white/70 text-[9px] font-extrabold text-white uppercase tracking-wider">
                      Popular Item!
                    </span>
                  )}
                  <div className="font-condensed text-lg font-extrabold text-white mt-0.5 tabular-nums">
                    {pack.amount}
                  </div>
                  <div className="my-2 flex items-center justify-center">
                    <QuadIcon className="w-9 h-9" />
                    {pack.amount >= 55 && <Gift className="w-4 h-4 text-amber-300 -ml-2 mt-4" />}
                  </div>
                  <button
                    type="button"
                    onClick={() => onGrantQuadsPack(pack.amount, `${pack.amount} Quads`)}
                    className="w-full min-h-[34px] rounded-full bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border border-white/70 text-white font-condensed text-sm font-extrabold shadow active:scale-95 cursor-pointer"
                  >
                    {pack.price}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <p className="text-center text-[10px] text-slate-300/75 pb-1">
            Local demo store — all unlocks apply instantly on-device with no real-money charge.
          </p>
        </div>
      </div>
    </div>
  );
};
