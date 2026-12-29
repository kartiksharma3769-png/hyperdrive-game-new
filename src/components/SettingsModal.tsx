import { advancedLabels, type Effect } from '../game/graphics';
import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gamepad2,
  Hand,
  ShieldCheck,
  Smartphone,
  Touchpad,
  X,
} from 'lucide-react';
import { formatQualityLabel } from '../game/rules';
import type { CameraMode, ControlScheme, PlayerProfile, QualityPreset } from '../types/game';

interface SettingsModalProps {
  open: boolean;
  profile: PlayerProfile;
  quality: QualityPreset;
  cameraMode: CameraMode;
  onClose: () => void;
  onChangeMusicVolume: (vol: number) => void;
  onChangeSfxVolume: (vol: number) => void;
  onCycleCamera: (dir: -1 | 1) => void;
  onCycleQuality: (dir: -1 | 1) => void;
  onEffect: (key: Effect) => void;
  onToggleBloom: () => void;
  onCycleRenderScale: (dir: -1 | 1) => void;
  onCycleFpsLimit: (dir: -1 | 1) => void;
  onToggleShadows: () => void;
  onTogglePortalPreview: () => void;
  onToggleShowFps: () => void;
  onResetAdvancedSettings: () => void;
  onResetProgress: () => void;
  onSelectControlScheme: (scheme: ControlScheme) => void;
  onChangeSensitivity: (sens: number) => void;
  onToggleHaptics: () => void;
  onToggleTouchHud: () => void;
  onRequestGyroPermission: () => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  CHASE: 'Default',
  CLOSE: 'Close',
  COCKPIT: 'Cockpit',
};

const SelectorRow: React.FC<{
  label: string;
  value: string;
  onPrev: () => void;
  onNext: () => void;
}> = ({ label, value, onPrev, onNext }) => (
  <div className="flex items-center justify-between gap-2 sm:gap-4">
    <span className="font-condensed text-sm sm:text-base font-bold text-slate-200 w-28 sm:w-32 shrink-0 text-right pr-1">
      {label}
    </span>
    <div className="flex-1 flex items-center bg-[#28334a] border border-[#4a5c7e] rounded-md overflow-hidden min-h-[34px]">
      <button
        type="button"
        onClick={onPrev}
        aria-label={`Previous ${label}`}
        className="w-9 h-[34px] flex items-center justify-center text-white bg-[#394868] hover:bg-[#495c85] active:scale-95 transition cursor-pointer shrink-0"
      >
        <ChevronLeft className="w-4 h-4 stroke-[3]" />
      </button>
      <div className="flex-1 text-center font-condensed text-sm sm:text-base font-extrabold text-white px-2 truncate">
        {value}
      </div>
      <button
        type="button"
        onClick={onNext}
        aria-label={`Next ${label}`}
        className="w-9 h-[34px] flex items-center justify-center text-white bg-[#394868] hover:bg-[#495c85] active:scale-95 transition cursor-pointer shrink-0"
      >
        <ChevronRight className="w-4 h-4 stroke-[3]" />
      </button>
    </div>
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  profile,
  quality,
  cameraMode,
  onClose,
  onChangeMusicVolume,
  onChangeSfxVolume,
  onCycleCamera,
  onCycleQuality,
  onEffect,
  onToggleBloom,
  onCycleRenderScale,
  onCycleFpsLimit,
  onToggleShadows,
  onTogglePortalPreview,
  onToggleShowFps,
  onResetAdvancedSettings,
  onResetProgress,
  onSelectControlScheme,
  onChangeSensitivity,
  onToggleHaptics,
  onToggleTouchHud,
  onRequestGyroPermission,
}) => {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const sensPct = Math.round(profile.sensitivity * 100);
  const musicPct = Math.round((profile.musicVolume ?? 0.7) * 100);
  const sfxPct = Math.round((profile.sfxVolume ?? 0.85) * 100);
  const needsIosGyroPrompt =
    typeof window !== 'undefined' &&
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
      .requestPermission === 'function';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Options"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d1b]/72 p-2.5 sm:p-4 pointer-events-auto select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md max-h-[90%] flex flex-col bg-[#1b2232]/96 border-2 border-[#465370] rounded-xl shadow-[0_24px_80px_rgba(4,8,20,0.85)]"
      >
        {/* Top-Right Round Glossy Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Options"
          className="fixed-close-btn absolute -top-3.5 -right-3.5 w-9 h-9 rounded-full bg-gradient-to-b from-[#8bb5ee] to-[#4c6da8] border-2 border-white text-white flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer z-20"
        >
          <X className="w-5 h-5 stroke-[3]" />
        </button>

        {/* Bold OPTIONS Header */}
        <div className="shrink-0 py-2.5 px-4 text-center border-b border-white/10 bg-[#151b28]/80 rounded-t-xl">
          <h2 className="font-condensed text-2xl sm:text-3xl font-extrabold tracking-widest text-white uppercase">
            OPTIONS
          </h2>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto custom-scroll px-4 sm:px-5 py-4 space-y-3">
          {/* Music Slider */}
          <div className="flex items-center gap-3">
            <label
              htmlFor="opt-music-slider"
              className="font-condensed text-sm sm:text-base font-bold text-slate-200 w-24 sm:w-28 shrink-0 text-right"
            >
              Music
            </label>
            <input
              id="opt-music-slider"
              type="range"
              min={0}
              max={100}
              value={musicPct}
              onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
              className="rts-slider flex-1 cursor-pointer"
            />
            <span className="font-condensed text-xs sm:text-sm font-bold text-slate-300 w-10 text-right tabular-nums shrink-0">
              {musicPct}%
            </span>
          </div>

          {/* Sound FX Slider */}
          <div className="flex items-center gap-3">
            <label
              htmlFor="opt-sfx-slider"
              className="font-condensed text-sm sm:text-base font-bold text-slate-200 w-24 sm:w-28 shrink-0 text-right"
            >
              Sound FX
            </label>
            <input
              id="opt-sfx-slider"
              type="range"
              min={0}
              max={100}
              value={sfxPct}
              onChange={(e) => onChangeSfxVolume(Number(e.target.value) / 100)}
              className="rts-slider flex-1 cursor-pointer"
            />
            <span className="font-condensed text-xs sm:text-sm font-bold text-slate-300 w-10 text-right tabular-nums shrink-0">
              {sfxPct}%
            </span>
          </div>

          {/* Camera Selector */}
          <SelectorRow
            label="Camera"
            value={CAMERA_LABELS[cameraMode]}
            onPrev={() => onCycleCamera(-1)}
            onNext={() => onCycleCamera(1)}
          />

          {/* Quality Selector */}
          <SelectorRow
            label="Quality"
            value={formatQualityLabel(quality)}
            onPrev={() => onCycleQuality(-1)}
            onNext={() => onCycleQuality(1)}
          />

          {/* Expandable Advanced Section */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              aria-expanded={advancedOpen}
              className="w-full min-h-[34px] rounded-md bg-[#2f3b52] hover:bg-[#3b4a66] border border-[#4c5e82] font-condensed text-sm sm:text-base font-bold text-white flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <span>Advanced</span>
              {advancedOpen ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>

            {advancedOpen && (
              <div className="mt-2.5 bg-[#141a27] border border-[#3a4763] rounded-lg p-3 space-y-2.5">
                <SelectorRow
                  label="Bloom"
                  value={profile.bloomEnabled ? 'On' : 'Off'}
                  onPrev={onToggleBloom}
                  onNext={onToggleBloom}
                />
                <div className="text-xs text-sky-200">
                  High / Ultra effects · render scale adjusts to frame time
                </div>
                {(Object.keys(advancedLabels) as Effect[]).map((key) => {
                  const allowed =
                    (quality === 'HIGH' || quality === 'ULTRA') &&
                    (key !== 'cascades' || profile.shadowsEnabled);
                  return (
                    <button
                      type="button"
                      key={key}
                      disabled={!allowed}
                      aria-pressed={allowed && profile.effects?.[key] !== false}
                      onClick={() => onEffect(key)}
                      className="w-full flex items-center justify-between min-h-9 text-sm text-white disabled:text-slate-400"
                    >
                      {advancedLabels[key]}
                      <span className="text-cyan-200">
                        {!allowed ? 'Inactive' : profile.effects?.[key] === false ? 'Off' : 'On'}
                      </span>
                    </button>
                  );
                })}
                <SelectorRow
                  label="Render Scale"
                  value={`${profile.renderScale}%`}
                  onPrev={() => onCycleRenderScale(-1)}
                  onNext={() => onCycleRenderScale(1)}
                />
                <SelectorRow
                  label="FPS Limit"
                  value={profile.fpsLimit === 0 ? 'Unlimited' : String(profile.fpsLimit)}
                  onPrev={() => onCycleFpsLimit(-1)}
                  onNext={() => onCycleFpsLimit(1)}
                />
                <SelectorRow
                  label="Shadows"
                  value={profile.shadowsEnabled ? 'On' : 'Off'}
                  onPrev={onToggleShadows}
                  onNext={onToggleShadows}
                />
                <SelectorRow
                  label="Portal Preview"
                  value={profile.portalPreview ? 'On' : 'Off'}
                  onPrev={onTogglePortalPreview}
                  onNext={onTogglePortalPreview}
                />
                <SelectorRow
                  label="Show FPS"
                  value={profile.showFps ? 'On' : 'Off'}
                  onPrev={onToggleShowFps}
                  onNext={onToggleShowFps}
                />

                <button
                  type="button"
                  onClick={onResetAdvancedSettings}
                  className="w-full min-h-[34px] rounded-md bg-[#2f3b52] hover:bg-[#3d4d6b] border border-[#4c5e82] font-condensed text-xs sm:text-sm font-bold text-slate-100 cursor-pointer"
                >
                  Reset Advanced Settings
                </button>

                {/* Controls & Input Modes Sub-Accordion */}
                <div className="pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setControlsOpen((prev) => !prev)}
                    className="w-full py-1 flex items-center justify-between text-xs font-condensed font-bold text-sky-300 uppercase cursor-pointer"
                  >
                    <span>Steering Controls &amp; Haptics</span>
                    {controlsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {controlsOpen && (
                    <div className="pt-2 space-y-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'TOUCH_HALVES', label: 'Hidden Halves', icon: Touchpad },
                            { id: 'JOYSTICK', label: 'Joystick', icon: Gamepad2 },
                            { id: 'SLIDE', label: 'Slide Pad', icon: Hand },
                            { id: 'GYRO', label: 'Tilt Gyro', icon: Compass },
                          ] as const
                        ).map((item) => {
                          const Icon = item.icon;
                          const active = profile.controlScheme === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onSelectControlScheme(item.id)}
                              className={`p-2 rounded-lg border text-left flex items-center gap-2 text-xs font-bold cursor-pointer ${
                                active
                                  ? 'border-sky-400 bg-sky-500/20 text-white'
                                  : 'border-[#3e4f70] bg-[#1e2638] text-slate-300'
                              }`}
                            >
                              <Icon className="w-4 h-4 shrink-0" />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {profile.controlScheme === 'GYRO' && needsIosGyroPrompt && (
                        <button
                          type="button"
                          onClick={onRequestGyroPermission}
                          className="w-full min-h-[34px] rounded-md bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Smartphone className="w-3.5 h-3.5" /> Enable Motion Sensor
                        </button>
                      )}

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold text-slate-300">
                          <label htmlFor="settings-sens-slider">Steering Sensitivity</label>
                          <span className="text-amber-300 tabular-nums">{sensPct}%</span>
                        </div>
                        <input
                          id="settings-sens-slider"
                          type="range"
                          min={50}
                          max={180}
                          value={sensPct}
                          onChange={(e) => onChangeSensitivity(Number(e.target.value) / 100)}
                          className="rts-slider w-full cursor-pointer"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={onToggleHaptics}
                          className="p-2 rounded-md bg-[#1e2638] border border-[#3e4f70] text-[11px] font-bold text-white flex items-center justify-between cursor-pointer"
                        >
                          <span>Haptics</span>
                          <span className={profile.haptics ? 'text-emerald-300' : 'text-slate-400'}>
                            {profile.haptics ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={onToggleTouchHud}
                          className="p-2 rounded-md bg-[#1e2638] border border-[#3e4f70] text-[11px] font-bold text-white flex items-center justify-between cursor-pointer"
                        >
                          <span>Touch Pads</span>
                          <span
                            className={profile.showTouchHud ? 'text-emerald-300' : 'text-slate-400'}
                          >
                            {profile.showTouchHud ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Privacy Policy */}
                <div className="pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setPrivacyOpen((p) => !p)}
                    className="w-full py-1 flex items-center justify-between text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-300" /> Privacy Policy
                    </span>
                    <span>{privacyOpen ? 'HIDE' : 'VIEW'}</span>
                  </button>
                  {privacyOpen && (
                    <p className="text-[11px] text-slate-400 leading-relaxed mt-1">
                      Ships, unlocks, scores, and settings are stored by default in local storage.
                      Optional Pilot Vault snapshots are uploaded on request and can be deleted with
                      the backup key. Local resets do not delete server copies.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Reset Progress (with safe inline two-step confirmation) */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full min-h-[34px] rounded-md bg-[#2a3448] hover:bg-[#3a4257] border border-[#465370] font-condensed text-sm sm:text-base font-bold text-slate-200 transition cursor-pointer"
            >
              Reset Progress
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetProgress();
                }}
                className="min-h-[34px] rounded-md bg-rose-600 hover:bg-rose-500 border border-rose-300 font-condensed text-sm font-extrabold text-white cursor-pointer"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[34px] rounded-md bg-[#2a3448] border border-[#465370] font-condensed text-sm font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
