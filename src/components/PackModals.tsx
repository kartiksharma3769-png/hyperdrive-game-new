import React from 'react';
import { Ban, Flame, Gift, Skull, Sun, X } from 'lucide-react';

const QuadIcon: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <polygon
      points="12,2 20,8 18,19 12,22 6,19 4,8"
      fill="#dc2626"
      stroke="#fca5a5"
      strokeWidth="1.2"
    />
  </svg>
);

const TriIcon: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
    <polygon points="10,2 18,17 2,17" fill="#38bdf8" stroke="#bae6fd" strokeWidth="0.9" />
  </svg>
);

interface StarterPackModalProps {
  open: boolean;
  owned: boolean;
  onClose: () => void;
  onClaim: () => void;
}

export const StarterPackModal: React.FC<StarterPackModalProps> = ({
  open,
  owned,
  onClose,
  onClaim,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Starter Pack"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0d0a1f]/78 p-3 pointer-events-auto select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#3f2c68] via-[#2e2152] to-[#231942] border-2 border-[#a88ed9] shadow-[0_24px_80px_rgba(12,8,34,0.9)] p-4 sm:p-5 text-center"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Starter Pack"
          className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-gradient-to-b from-[#8bb5ee] to-[#4c6da8] border-2 border-white text-white flex items-center justify-center shadow-xl active:scale-95 cursor-pointer"
        >
          <X className="w-5 h-5 stroke-[3]" />
        </button>

        <h2 className="font-condensed text-2xl sm:text-3xl font-extrabold tracking-widest text-white uppercase pb-3 border-b border-white/15">
          STARTER PACK!
        </h2>

        <div className="grid grid-cols-3 gap-2.5 my-4">
          <div className="rounded-2xl bg-[#1f173b]/90 border border-white/15 p-3 flex flex-col items-center justify-between gap-2">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500 via-amber-400 to-rose-600 flex items-center justify-center border border-white/30 shadow">
              <Flame className="w-7 h-7 text-white" />
            </div>
            <span className="font-condensed text-[11px] font-extrabold text-amber-200 uppercase leading-tight">
              PLASMA TRAILS
            </span>
          </div>

          <div className="rounded-2xl bg-[#1f173b]/90 border border-white/15 p-3 flex flex-col items-center justify-between gap-2">
            <TriIcon className="w-12 h-12" />
            <span className="font-condensed text-sm font-extrabold text-sky-300 tabular-nums">
              5,000
            </span>
          </div>

          <div className="rounded-2xl bg-[#1f173b]/90 border border-white/15 p-3 flex flex-col items-center justify-between gap-2">
            <QuadIcon className="w-12 h-12" />
            <span className="font-condensed text-sm font-extrabold text-rose-300 tabular-nums">
              15
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={owned}
          onClick={onClaim}
          className={`w-full min-h-[46px] rounded-full border-2 font-condensed text-xl font-extrabold tracking-wider uppercase shadow-xl transition ${
            owned
              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 cursor-default'
              : 'bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border-white/80 text-white active:scale-95 cursor-pointer'
          }`}
        >
          {owned ? 'PACK UNLOCKED' : '110.00'}
        </button>
      </div>
    </div>
  );
};

interface PremiumModalProps {
  open: boolean;
  owned: boolean;
  onClose: () => void;
  onClaim: () => void;
}

export const PremiumModal: React.FC<PremiumModalProps> = ({
  open,
  owned,
  onClose,
  onClaim,
}) => {
  if (!open) return null;

  const features = [
    {
      label: 'ZEN MODE SUNRISE',
      badge: null,
      icon: <Sun className="w-8 h-8 text-amber-300" />,
      bg: 'from-violet-600/70 to-indigo-800/90',
    },
    {
      label: 'HARD MODE APOCALYPSE',
      badge: null,
      icon: <Skull className="w-8 h-8 text-rose-300" />,
      bg: 'from-rose-700/70 to-purple-900/90',
    },
    {
      label: 'NO POPUP ADS',
      badge: null,
      icon: <Ban className="w-8 h-8 text-rose-400" />,
      bg: 'from-slate-600/70 to-slate-900/90',
    },
    {
      label: 'BONUS 1000 TRIS',
      badge: null,
      icon: <TriIcon className="w-9 h-9" />,
      bg: 'from-sky-600/70 to-indigo-900/90',
    },
    {
      label: 'BONUS 20 QUADS',
      badge: 'NEW!',
      icon: <QuadIcon className="w-9 h-9" />,
      bg: 'from-rose-700/70 to-indigo-950/90',
    },
    {
      label: 'MYSTERY BOX AD FREE',
      badge: 'NEW!',
      icon: <Gift className="w-8 h-8 text-cyan-300" />,
      bg: 'from-cyan-700/70 to-slate-900/90',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Go Premium"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0d0a1f]/78 p-3 pointer-events-auto select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-3xl bg-gradient-to-b from-[#3f2c68] via-[#2e2152] to-[#231942] border-2 border-[#a88ed9] shadow-[0_24px_80px_rgba(12,8,34,0.9)] p-4 sm:p-5 text-center"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Go Premium"
          className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-gradient-to-b from-[#8bb5ee] to-[#4c6da8] border-2 border-white text-white flex items-center justify-center shadow-xl active:scale-95 cursor-pointer"
        >
          <X className="w-5 h-5 stroke-[3]" />
        </button>

        <h2 className="font-condensed text-2xl sm:text-3xl font-extrabold tracking-widest text-white uppercase pb-3 border-b border-white/15">
          GO PREMIUM!
        </h2>

        <div className="grid grid-cols-3 gap-2 sm:gap-2.5 my-4">
          {features.map((f) => (
            <div
              key={f.label}
              className={`relative rounded-2xl bg-gradient-to-b ${f.bg} border border-white/25 p-2.5 flex flex-col items-center justify-between gap-1.5 min-h-[96px]`}
            >
              {f.badge && (
                <span className="absolute -top-2 -left-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 border border-white/70 text-[9px] font-black text-white uppercase">
                  {f.badge}
                </span>
              )}
              <div className="flex-1 flex items-center justify-center">{f.icon}</div>
              <span className="font-condensed text-[10px] sm:text-[11px] font-extrabold text-white uppercase leading-tight">
                {f.label}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={owned}
          onClick={onClaim}
          className={`w-full min-h-[46px] rounded-full border-2 font-condensed text-xl font-extrabold tracking-wider uppercase shadow-xl transition ${
            owned
              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 cursor-default'
              : 'bg-gradient-to-b from-[#9c7dd1] to-[#684b9e] hover:from-[#ad8ee3] hover:to-[#7857b5] border-white/80 text-white active:scale-95 cursor-pointer'
          }`}
        >
          {owned ? 'PREMIUM ACTIVE' : '199.00'}
        </button>
      </div>
    </div>
  );
};
