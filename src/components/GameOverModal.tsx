import React from 'react';
import { Home, RotateCw, Sun, Wrench } from 'lucide-react';
import { computePilotLevel } from '../game/rules';
import type { HudTelemetry, PlayerProfile } from '../types/game';

interface GameOverModalProps {
  visible: boolean;
  telemetry: HudTelemetry;
  profile: PlayerProfile;
  onRestart: () => void;
  onOpenGarage: () => void;
  onReturnLobby: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  visible,
  telemetry,
  profile,
  onRestart,
  onOpenGarage,
  onReturnLobby,
}) => {
  if (!visible) return null;

  const pilot = computePilotLevel(profile.pilotXp);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 modal-backdrop">
      <div className="hud-glass w-full max-w-lg rounded-3xl p-4 sm:p-6 pb-safe border border-amber-400/35 space-y-3 sm:space-y-4 text-center max-h-[92%] overflow-y-auto custom-scroll sheet-enter">

        <div className="flex items-center justify-center gap-2 text-amber-300 font-orbitron text-[11px] font-bold tracking-widest uppercase">
          <Sun className="w-4 h-4" />
          <span>{telemetry.endReason}</span>
        </div>

        <h2 className="font-orbitron text-2xl sm:text-3xl font-black text-white">RUN COMPLETE</h2>

        {telemetry.isNewRecord && (
          <div className="py-1.5 px-4 rounded-xl bg-amber-400/20 border border-amber-300 text-amber-200 font-orbitron text-xs font-black tracking-widest uppercase">
            New High Score Achieved
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left">
          <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
            <div className="text-[9px] text-slate-400 uppercase font-bold">Score</div>
            <div className="font-orbitron text-lg font-black text-white mt-0.5 tabular-nums">
              {telemetry.score.toLocaleString()}
            </div>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
            <div className="text-[9px] text-slate-400 uppercase font-bold">Region &amp; Dist</div>
            <div className="font-orbitron text-lg font-black text-sky-300 mt-0.5 tabular-nums">
              R{telemetry.regionIndex} · {telemetry.distance.toLocaleString()}M
            </div>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
            <div className="text-[9px] text-slate-400 uppercase font-bold">Tris &amp; Credits</div>
            <div className="font-orbitron text-lg font-black text-amber-300 mt-0.5 tabular-nums">
              {telemetry.runTris} · +₡{telemetry.runCredits}
            </div>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
            <div className="text-[9px] text-slate-400 uppercase font-bold">Best Score</div>
            <div className="font-orbitron text-lg font-black text-emerald-300 mt-0.5 tabular-nums">
              {Math.floor(profile.highScore).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="bg-slate-950/70 rounded-xl px-3.5 py-2 border border-slate-800 flex items-center justify-between text-xs font-orbitron">
          <span className="text-slate-300">Pilot Level {pilot.level}</span>
          <span className="text-amber-300 tabular-nums">{pilot.progressPct}% to Next</span>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="cyber-btn w-full min-h-[52px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-orbitron font-black text-sm tracking-widest uppercase flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCw className="w-4 h-4" /> FLY AGAIN
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenGarage}
              className="min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-orbitron font-black text-xs tracking-wider uppercase transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-amber-300" /> HANGAR
            </button>

            <button
              type="button"
              onClick={onReturnLobby}
              className="min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 font-orbitron font-bold text-xs tracking-wider uppercase transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4" /> MENU
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
