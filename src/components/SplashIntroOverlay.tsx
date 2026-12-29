import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import { getStarterChallengeSummary } from '../game/rules';
import type { BootPhase } from '../types/game';
import { LoadingScreen } from './LoadingScreen';

interface SplashIntroOverlayProps {
  phase: BootPhase;
  totalRuns: number;
  compactLandscape?: boolean;
  onDismissSplash: () => void;
  onAcceptPrivacy: () => void;
  onDismissStarterPopup: () => void;
}

export const SplashIntroOverlay: React.FC<SplashIntroOverlayProps> = ({
  phase,
  totalRuns,
  compactLandscape = false,
  onDismissSplash,
  onAcceptPrivacy,
  onDismissStarterPopup,
}) => {
  const [loadProgress, setLoadProgress] = useState(8);
  const [policyExpanded, setPolicyExpanded] = useState(false);

  useEffect(() => {
    if (phase !== 'SPLASH') return;
    const isPinned =
      import.meta.env.DEV && typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === 'splash';
    if (isPinned) {
      setLoadProgress(68);
      return;
    }
    setLoadProgress(8);
    const interval = window.setInterval(() => {
      setLoadProgress((prev) => {
        if (prev >= 100) return 100;
        return Math.min(100, prev + 6);
      });
    }, 105);
    return () => window.clearInterval(interval);
  }, [phase]);

  if (phase === 'DONE') return null;

  // ==================== 1. FULL-SCREEN OPENING LOADING SCREEN ====================
  if (phase === 'SPLASH') {
    return (
      <LoadingScreen
        variant="BOOT"
        progress={loadProgress}
        compactLandscape={compactLandscape}
        onContinueClick={onDismissSplash}
      />
    );
  }

  // ==================== 2. PRIVACY POLICY & TERMS GATE ====================
  if (phase === 'PRIVACY') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Privacy Policy and Terms"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#070a18]/85 p-2.5 sm:p-5 pointer-events-auto select-none"
      >
        <div
          className={`w-full bg-[#161f3b] border-2 border-[#546ca8] rounded-2xl shadow-2xl sheet-enter flex flex-col max-h-[94%] ${
            compactLandscape ? 'max-w-2xl p-3 space-y-2' : 'max-w-lg p-5 sm:p-6 space-y-3.5'
          }`}
        >
          <div className="flex items-center gap-2.5 border-b border-[#344575] pb-2 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/50 flex items-center justify-center text-sky-300 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                className={`font-condensed font-extrabold text-white tracking-wider uppercase leading-tight ${
                  compactLandscape ? 'text-lg' : 'text-xl sm:text-2xl'
                }`}
              >
                PRIVACY POLICY &amp; TERMS
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Before launching into the Hangar, please review and accept our data notice.
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scroll space-y-2 pr-0.5">
            <div
              className={`grid gap-1.5 ${
                compactLandscape ? 'grid-cols-3 text-[11px] leading-snug' : 'grid-cols-1 text-xs sm:text-sm leading-relaxed'
              } text-slate-200`}
            >
              <div className="flex items-start gap-1.5 bg-[#111830] border border-[#324373] rounded-xl p-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Your ships, upgrades &amp; high scores are saved locally on your device.
                </span>
              </div>
              <div className="flex items-start gap-1.5 bg-[#111830] border border-[#324373] rounded-xl p-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Daily World syncs by date with zero personal identity tracking.
                </span>
              </div>
              <div className="flex items-start gap-1.5 bg-[#111830] border border-[#324373] rounded-xl p-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Motion sensors, sound &amp; haptics operate strictly on-device.
                </span>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setPolicyExpanded((prev) => !prev)}
                aria-expanded={policyExpanded}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#10162b] border border-[#344575] text-xs font-condensed font-bold tracking-wider text-sky-300 uppercase cursor-pointer"
              >
                <span>Read Full Privacy Policy &amp; Terms</span>
                {policyExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {policyExpanded && (
                <div className="mt-1.5 p-2.5 rounded-xl bg-[#0e1428] border border-[#2c3b66] text-[11px] text-slate-300 space-y-1 leading-relaxed">
                  <p>
                    HYPERDRIVE: INFINITE does not sell, share, or transmit your personal contacts, location, or media files. Game settings, ship progression, and currency balances are saved locally. Optional Pilot Vault backups send your game profile to the game server. Daily score publishing is separate. Delete each backup using its private key.
                  </p>
                  <p>
                    By tapping Accept &amp; Continue, you agree to local save-state storage and standard arcade gameplay terms.
                  </p>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onAcceptPrivacy}
            className={`shrink-0 w-full rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 hover:from-emerald-300 hover:to-emerald-500 border-2 border-emerald-200 text-slate-950 font-condensed font-extrabold tracking-widest uppercase shadow-xl active:scale-95 transition cursor-pointer ${
              compactLandscape ? 'min-h-[40px] text-base' : 'min-h-[46px] text-lg'
            }`}
          >
            ACCEPT &amp; CONTINUE
          </button>
        </div>
      </div>
    );
  }

  // ==================== 3. STARTER CHALLENGE POPUP ====================
  const starter = getStarterChallengeSummary(totalRuns);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Starter Challenge"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#09081a]/70 p-4 pointer-events-auto select-none"
    >
      <div className="max-w-md w-full text-center space-y-4 sheet-enter">
        <div className="mx-auto w-20 h-20 flex items-center justify-center opacity-90">
          <svg viewBox="0 0 64 64" className="w-16 h-16" aria-hidden="true">
            <path d="M12 52 L52 12 L56 16 L16 56 Z" fill="#a5b4fc" />
            <path d="M52 52 L12 12 L8 16 L48 56 Z" fill="#c7d2fe" />
            <polygon points="32,6 40,26 32,22 24,26" fill="#e0f2fe" />
          </svg>
        </div>

        <div>
          <div className="font-condensed text-lg sm:text-xl font-bold text-sky-300 tracking-wide">
            Starter Challenge 1:
          </div>
          <h2 className="font-condensed text-3xl sm:text-4xl font-extrabold text-white tracking-wide uppercase">
            {starter.title.replace('Starter Challenge 1: ', '')}
          </h2>
          <p className="text-xs sm:text-sm text-amber-300 font-bold mt-1">
            Reward: {starter.rewardText}
          </p>
        </div>

        <button
          type="button"
          onClick={onDismissStarterPopup}
          className="min-h-[46px] px-10 rounded-full bg-gradient-to-b from-[#4f6d9a] to-[#32466e] hover:from-[#5e7fb0] hover:to-[#3c5382] border-2 border-[#8aa9db] text-white font-condensed text-lg font-extrabold tracking-widest uppercase shadow-xl active:scale-95 transition cursor-pointer"
        >
          CONTINUE
        </button>
      </div>
    </div>
  );
};
