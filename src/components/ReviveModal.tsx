import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { GEM_CREDIT_COST } from '../game/rules';
import type { PlayerProfile } from '../types/game';

interface ReviveModalProps {
  visible: boolean;
  profile: PlayerProfile;
  compactLandscape?: boolean;
  onReviveWithAd: () => void;
  onReviveWithGem: () => void;
  onBuyGem: () => void;
  onSkip: () => void;
}

export const ReviveModal: React.FC<ReviveModalProps> = ({
  visible,
  profile,
  compactLandscape = false,
  onReviveWithAd,
  onReviveWithGem,
  onBuyGem,
  onSkip,
}) => {
  const [adRestoring, setAdRestoring] = useState(false);

  useEffect(() => {
    if (!visible) {
      setAdRestoring(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || !adRestoring) return;
    const t = window.setTimeout(() => {
      onReviveWithAd();
    }, 1350);
    return () => window.clearTimeout(t);
  }, [adRestoring, onReviveWithAd, visible]);

  if (!visible) return null;

  const activeContract = profile.contracts[0];
  const challengeDone = activeContract ? activeContract.progress >= activeContract.target : false;
  const hasGem = profile.reviveGems >= 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Revive Solar Craft"
      onClick={() => {
        if (!adRestoring) onSkip();
      }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/60 p-3 select-none cursor-pointer"
    >
      {/* Top-Right Ruby Gem Counter + Green Plus Button */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] flex items-center cursor-default"
      >
        <div className="flex items-center gap-2 bg-[#172042]/95 border border-[#4c5f94] rounded-full pl-3 pr-7 py-1.5 shadow-lg">
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <polygon
              points="12,2 20,8 18,19 12,22 6,19 4,8"
              fill="#dc2626"
              stroke="#fca5a5"
              strokeWidth="1.2"
            />
            <polygon points="12,2 16,9 12,22 8,9" fill="#ef4444" opacity="0.85" />
          </svg>
          <span className="font-orbitron text-sm font-black text-white tabular-nums">
            {profile.reviveGems}
          </span>
        </div>
        <button
          type="button"
          onClick={onBuyGem}
          title={`Get +1 Revive Gem (₡ ${GEM_CREDIT_COST})`}
          aria-label={`Buy 1 Revive Gem for ${GEM_CREDIT_COST} Credits`}
          className="-ml-5 w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 border-2 border-white/80 text-white shadow-lg flex items-center justify-center active:scale-95 transition cursor-pointer"
        >
          <Plus className="w-5 h-5 stroke-[3]" />
        </button>
      </div>

      {/* Main Centered Stack */}
      <div
        className={`w-full max-w-[330px] flex flex-col items-center ${
          compactLandscape ? 'gap-2.5' : 'gap-4'
        }`}
      >
        {/* Top Challenge Banner */}
        {activeContract && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full bg-[#1f294d]/95 border border-[#52659b] rounded-xl text-center shadow-lg cursor-default ${
              compactLandscape ? 'px-3 py-1.5' : 'px-4 py-2.5'
            }`}
          >
            <div className="text-[11px] font-bold text-sky-300 leading-tight">
              Active Challenge:
            </div>
            <div
              className={`font-orbitron text-xs sm:text-sm font-black text-white mt-0.5 leading-tight ${
                challengeDone ? 'line-through opacity-80' : ''
              }`}
            >
              {activeContract.title} (
              {Math.min(activeContract.target, Math.floor(activeContract.progress))}/
              {activeContract.target})
            </div>
          </div>
        )}

        {/* Light-Silver REVIVE? Card */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full bg-[#d3d6dc] rounded-[26px] border border-white/70 shadow-2xl text-center cursor-default sheet-enter ${
            compactLandscape ? 'px-5 py-3.5 space-y-2.5' : 'px-6 py-5 space-y-4'
          }`}
        >
          <h2
            className={`font-orbitron font-black tracking-wide text-[#2a3352] leading-none ${
              compactLandscape ? 'text-2xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            REVIVE?
          </h2>

          {/* Smooth Compositor-Driven Countdown Track */}
          <div className="w-full h-4 bg-[#202a49] rounded-full p-0.5 border border-[#141b31] overflow-hidden shadow-inner">
            <div
              onAnimationEnd={() => {
                if (!adRestoring) onSkip();
              }}
              className={`w-full h-full rounded-full bg-gradient-to-r from-[#22d3ee] via-[#38bdf8] to-[#6366f1] revive-bar-fill ${
                adRestoring ? 'revive-bar-paused' : ''
              }`}
            />
          </div>

          {adRestoring ? (
            <div className="min-h-[54px] flex flex-col items-center justify-center">
              <div className="font-orbitron text-xs font-black text-[#2a3352] tracking-wider uppercase">
                RESTORING SOLAR CRAFT...
              </div>
              <div className="text-[11px] font-bold text-[#4a5578] mt-0.5">
                Deploying safety pulse
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 pt-0.5">
              {/* Watch Ad Free Revive Button */}
              <button
                type="button"
                onClick={() => setAdRestoring(true)}
                aria-label="Watch Ad to Revive"
                className="min-h-[52px] rounded-full bg-gradient-to-b from-[#697bc8] to-[#414f8f] hover:from-[#798bd6] hover:to-[#4c5b9e] border-2 border-[#a8b6ee] text-white shadow-md flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
              >
                <div className="relative flex items-center justify-center">
                  <svg viewBox="0 0 36 26" className="w-8 h-6" aria-hidden="true">
                    <rect x="2" y="3" width="32" height="20" rx="3" fill="#ffffff" />
                    <rect x="4.5" y="5.5" width="3" height="2.5" fill="#414f8f" />
                    <rect x="4.5" y="11.5" width="3" height="2.5" fill="#414f8f" />
                    <rect x="4.5" y="17.5" width="3" height="2.5" fill="#414f8f" />
                    <rect x="28.5" y="5.5" width="3" height="2.5" fill="#414f8f" />
                    <rect x="28.5" y="11.5" width="3" height="2.5" fill="#414f8f" />
                    <rect x="28.5" y="17.5" width="3" height="2.5" fill="#414f8f" />
                    <polygon points="14,8.5 24,13 14,17.5" fill="#414f8f" />
                  </svg>
                  <span className="absolute -top-1 -right-2 bg-[#232d4c] text-white font-orbitron text-[8px] font-black px-1 rounded leading-tight">
                    Ad
                  </span>
                </div>
              </button>

              {/* Ruby Gem Instant Revive Button */}
              <button
                type="button"
                onClick={onReviveWithGem}
                aria-label="Use 1 Gem to Revive"
                className={`min-h-[52px] rounded-full border-2 shadow-md flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer ${
                  hasGem
                    ? 'bg-gradient-to-b from-[#697bc8] to-[#414f8f] hover:from-[#798bd6] hover:to-[#4c5b9e] border-[#a8b6ee] text-white'
                    : 'bg-slate-400/80 border-slate-500 text-slate-700'
                }`}
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                  <polygon
                    points="12,2 20,8 18,19 12,22 6,19 4,8"
                    fill="#dc2626"
                    stroke="#fecaca"
                    strokeWidth="1.2"
                  />
                  <polygon points="12,2 16,9 12,22 8,9" fill="#ef4444" opacity="0.85" />
                </svg>
                <span className="font-orbitron text-lg font-black tabular-nums">1</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Skip Label */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!adRestoring) onSkip();
          }}
          className="text-slate-100 hover:text-white font-bold text-sm sm:text-base tracking-wide drop-shadow cursor-pointer"
        >
          Tap anywhere to skip
        </button>
      </div>
    </div>
  );
};
