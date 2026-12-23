import React, { useEffect, useState } from 'react';
import { getFlightLoadingTip, getLoadingStageIndex } from '../game/rules';

const BOOT_STAGES = [
  'INITIALIZING SOLAR ENGINE...',
  'LOADING 3D HANGAR & CRAFT...',
  'SYNCHRONIZING DAILY SEED...',
  'READY FOR LAUNCH',
] as const;

const LAUNCH_STAGES = [
  'LOCKING SECTOR COORDINATES...',
  'CHARGING SOLAR BATTERIES...',
  'DEPLOYING INTERCEPTOR...',
  'LAUNCHING INTO HORIZON',
] as const;

export interface LoadingScreenProps {
  variant: 'BOOT' | 'LAUNCH';
  progress: number;
  fadingOut?: boolean;
  compactLandscape?: boolean;
  shipName?: string;
  shipTagline?: string;
  shipLevel?: number;
  gameModeLabel?: string;
  mapName?: string;
  dailySeedKey?: string;
  creditMult?: number;
  onContinueClick?: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  variant,
  progress,
  fadingOut = false,
  compactLandscape = false,
  shipName = 'SWALLOW MK1',
  shipTagline = 'Original solar-winged glider',
  shipLevel = 0,
  gameModeLabel = 'HYPERDRIVE',
  mapName = 'DYNAMIC WARP',
  dailySeedKey,
  creditMult = 1,
  onContinueClick,
}) => {
  const [tipSeed, setTipSeed] = useState(() =>
    variant === 'BOOT' ? 0 : Math.floor(Math.random() * 6),
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTipSeed((prev) => prev + 1);
    }, 2800);
    return () => window.clearInterval(id);
  }, []);

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const stages = variant === 'BOOT' ? BOOT_STAGES : LAUNCH_STAGES;
  const stageIdx = getLoadingStageIndex(clamped, stages.length);
  const stageText = stages[stageIdx];
  const tipText = getFlightLoadingTip(tipSeed);
  const isReady = clamped >= 100;

  // ==================== VARIANT 1: GAME OPEN / BOOT LOADING SCREEN ====================
  if (variant === 'BOOT') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading Hyperdrive"
        onClick={isReady && onContinueClick ? onContinueClick : undefined}
        onKeyDown={(e) => {
          if (isReady && onContinueClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onContinueClick();
          }
        }}
        tabIndex={isReady ? 0 : -1}
        className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden select-none transition-opacity duration-300 ${
          fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
        } ${isReady ? 'cursor-pointer' : 'cursor-wait'}`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, #241e4f 0%, #0d1129 48%, #04050e 100%)',
        }}
      >
        {/* Animated Horizon Perspective Grid & Subtle Solar Arc */}
        <div
          className="absolute inset-x-0 bottom-0 h-[44%] overflow-hidden pointer-events-none opacity-65"
          aria-hidden="true"
        >
          <div className="absolute -inset-x-[35%] top-0 h-[240%] loading-horizon-grid" />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, #0d1129 0%, rgba(13,17,41,0) 42%, rgba(4,5,14,0.88) 100%)',
            }}
          />
        </div>

        {/* Soft Rising Sun Horizon Glow */}
        <div
          className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] sm:w-[680px] sm:h-[680px] rounded-full pointer-events-none opacity-35"
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(circle, rgba(245,158,11,0.55) 0%, rgba(56,189,248,0.18) 38%, rgba(4,5,14,0) 70%)',
          }}
        />

        {/* Ambient Speed Streaks */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div className="absolute top-[24%] left-0 w-40 h-px bg-gradient-to-r from-transparent via-sky-300/70 to-transparent loading-streak" />
          <div
            className="absolute top-[66%] left-0 w-56 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent loading-streak"
            style={{ animationDelay: '0.6s' }}
          />
        </div>

        {/* Top Studio Header */}
        <div
          className={`relative z-10 flex items-center justify-between px-4 sm:px-8 ${
            compactLandscape ? 'pt-2.5' : 'pt-4 sm:pt-6'
          }`}
        >
          <div className="font-condensed text-xs sm:text-sm font-bold tracking-[0.26em] text-sky-300 uppercase">
            SOLAR FLIGHT INTERACTIVE
          </div>
          <div className="font-condensed text-xs sm:text-sm font-bold tracking-[0.2em] text-slate-300/85 uppercase tabular-nums">
            VER 2.4
          </div>
        </div>

        {/* Center Animated Emblem & Title */}
        <div className="relative z-10 flex flex-col items-center text-center px-4 my-auto">
          <div
            className={`relative flex items-center justify-center loading-crest-float ${
              compactLandscape ? 'w-16 h-16 mb-2' : 'w-24 h-24 sm:w-28 sm:h-28 mb-3'
            }`}
          >
            <svg
              viewBox="0 0 120 120"
              className="w-full h-full loading-ring-spin absolute inset-0"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
                strokeDasharray="24 14 8 14"
                opacity="0.75"
              />
            </svg>
            <svg viewBox="0 0 100 100" className="w-[74%] h-[74%]" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                opacity="0.55"
              />
              <polygon points="50,12 88,68 50,54 12,68" fill="#f8fafc" />
              <polygon points="50,26 68,62 50,55 32,62" fill="#38bdf8" />
              <polygon points="50,60 58,82 50,74 42,82" fill="#f59e0b" />
            </svg>
          </div>

          <h1
            className={`font-condensed font-black tracking-[0.22em] text-white uppercase leading-none text-stroke-dark ${
              compactLandscape ? 'text-4xl' : 'text-5xl sm:text-7xl'
            }`}
          >
            HYPERDRIVE
          </h1>
          <div
            className={`font-condensed font-bold tracking-[0.34em] text-amber-300 uppercase mt-1 ${
              compactLandscape ? 'text-xs' : 'text-sm sm:text-lg'
            }`}
          >
            INFINITE · SOLAR CHASE EDITION
          </div>
        </div>

        {/* Bottom Progress Bar & Rotating Tip */}
        <div
          className={`relative z-10 w-full max-w-lg mx-auto px-4 ${
            compactLandscape ? 'pb-3 space-y-1.5' : 'pb-5 sm:pb-8 space-y-2.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-condensed font-bold tracking-widest uppercase">
            <span className="text-slate-100 truncate">{stageText}</span>
            <span className="text-sky-300 tabular-nums shrink-0">{clamped}%</span>
          </div>

          <div className="relative w-full h-3 sm:h-3.5 rounded-full bg-[#0e1428] border border-[#5269a6] overflow-hidden p-0.5 shadow-lg">
            <div
              className="relative h-full rounded-full overflow-hidden transition-all duration-150 ease-out"
              style={{
                width: `${clamped}%`,
                background: 'linear-gradient(90deg, #38bdf8 0%, #818cf8 55%, #f59e0b 100%)',
              }}
            >
              <div className="absolute inset-y-0 w-1/3 bg-white/40 skew-x-[-20deg] loading-shimmer" />
            </div>
          </div>

          <div className="rounded-xl bg-[#111936]/92 border border-[#3a4d82] px-3 py-1.5 text-center">
            <span className="font-condensed text-[11px] font-extrabold tracking-widest text-amber-300 uppercase mr-1.5">
              TIP:
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-200">{tipText}</span>
          </div>

          {isReady && onContinueClick && (
            <div className="text-center font-condensed text-xs font-bold tracking-[0.22em] text-emerald-300 uppercase">
              TAP ANYWHERE TO ENTER
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== VARIANT 2: LOBBY -> FLIGHT LAUNCH LOADING CARD (Video-Matched) ====================
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Portal World"
      className={`fixed inset-0 z-[55] flex items-center justify-center overflow-hidden select-none px-6 transition-opacity duration-200 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
      style={{
        backgroundColor: '#192042',
      }}
    >
      <div
        className={`w-full max-w-[460px] rounded-[20px] border-2 border-[#434f78] shadow-[0_18px_48px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between text-center sheet-enter ${
          compactLandscape ? 'min-h-[210px] px-7 py-5' : 'min-h-[260px] sm:min-h-[290px] px-8 py-7'
        }`}
        style={{
          background: 'linear-gradient(180deg, #7480a4 0%, #687396 100%)',
        }}
      >
        <h2
          className={`font-condensed font-black tracking-[0.06em] text-white uppercase leading-none text-stroke-dark ${
            compactLandscape ? 'text-2xl' : 'text-3xl sm:text-4xl'
          }`}
        >
          LOADING
        </h2>

        <div className="my-auto py-4 space-y-2.5">
          <div
            className={`font-condensed font-bold tracking-wide text-white text-stroke-dark ${
              compactLandscape ? 'text-lg' : 'text-xl sm:text-2xl'
            }`}
          >
            Please wait...
          </div>
          <div
            className={`font-condensed font-semibold tracking-wide text-slate-100/95 text-stroke-dark ${
              compactLandscape ? 'text-base' : 'text-lg sm:text-xl'
            }`}
          >
            Preparing portal world...
          </div>
        </div>

        <div className="w-full max-w-[260px] h-1.5 rounded-full bg-[#192042]/45 overflow-hidden">
          <div
            className="h-full rounded-full bg-white/90 transition-all duration-100 ease-out"
            style={{ width: `${Math.max(8, clamped)}%` }}
          />
        </div>
      </div>
    </div>
  );
};
