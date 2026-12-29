import React, { useRef, useState } from 'react';
import {
  Compass,
  MoveHorizontal,
  Orbit,
  Pause,
  Smartphone,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeProportionalSteerFromNormX,
  getStarterChallengeSummary,
  getTutorialPromptText,
  mapLocalOffsetForRotation,
} from '../game/rules';
import type { CalloutMessage, HudTelemetry, PlayerProfile } from '../types/game';

interface HudOverlayProps {
  visible: boolean;
  compactLandscape?: boolean;
  isLandscapeRotated?: boolean;
  telemetry: HudTelemetry;
  profile: PlayerProfile;
  muted: boolean;
  callouts: CalloutMessage[];
  onCycleCamera: () => void;
  onRecenterGyro: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSkipTutorial: () => void;
  onTriggerPortal?: () => void;
  onAnalogSteer: (value: number) => void;
  onHoldSteerKey: (dir: 'left' | 'right', active: boolean) => void;
  onNitroHold: (active: boolean) => void;
  onNitroToggle: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  visible,
  isLandscapeRotated = false,
  telemetry,
  profile,
  muted,
  callouts,
  onCycleCamera,
  onRecenterGyro,
  onToggleMute,
  onPause,
  onSkipTutorial,
  onTriggerPortal,
  onNitroHold,
  onNitroToggle,
  onAnalogSteer,
}) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyActiveRef = useRef(false);
  const joyCenterRef = useRef({ x: 0, y: 0 });
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });

  const slideRef = useRef<HTMLDivElement | null>(null);
  const slideActiveRef = useRef(false);
  const slideStartYRef = useRef(0);
  const [slidePercent, setSlidePercent] = useState(50);

  const steerZoneRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);

  const gyroPct = Math.max(10, Math.min(90, 50 + (telemetry.gyroAngle / 25) * 40));

  const isIntroTitle = telemetry.runIntroPhase === 'TITLE_SHOT';
  const isIntroSweep = telemetry.runIntroPhase === 'SWEEP_IN';
  const inIntro = isIntroTitle || isIntroSweep;
  const inTutorial =
    telemetry.tutorialPhase !== 'DONE' && telemetry.tutorialPhase !== 'NONE' && !inIntro;
  const tutorialPrompt = inTutorial
    ? getTutorialPromptText(telemetry.tutorialPhase, telemetry.tutorialTrisLeft)
    : '';
  const objective = profile.contracts[0];
  const challenge = profile.totalRuns && objective
    ? { title: objective.title, rewardText: objective.reward + ' Credits + ' + objective.xpReward + ' XP' }
    : getStarterChallengeSummary(0);

  const applySteerFromPointer = (clientX: number, clientY: number) => {
    const el = steerZoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const normX = isLandscapeRotated
      ? (clientY - rect.top) / Math.max(1, rect.height)
      : (clientX - rect.left) / Math.max(1, rect.width);
    const val = computeProportionalSteerFromNormX(normX);
    onAnalogSteer(val * profile.sensitivity);
  };

  const handleZonePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    steerPointerIdRef.current = e.pointerId;
    applySteerFromPointer(e.clientX, e.clientY);
  };

  const handleZonePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== e.pointerId) return;
    applySteerFromPointer(e.clientX, e.clientY);
  };

  const handleZonePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== e.pointerId) return;
    steerPointerIdRef.current = null;
    onAnalogSteer(0);
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyRef.current) return;
    e.stopPropagation();
    joyActiveRef.current = true;
    const rect = joyRef.current.getBoundingClientRect();
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    joyRef.current.setPointerCapture(e.pointerId);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyActiveRef.current) return;
    const local = mapLocalOffsetForRotation(
      e.clientX,
      e.clientY,
      joyCenterRef.current.x,
      joyCenterRef.current.y,
      isLandscapeRotated,
    );
    const maxR = 42;
    const clampedX = Math.max(-maxR, Math.min(maxR, local.x));
    const clampedY = Math.max(-maxR, Math.min(maxR, local.y));
    setJoyOffset({ x: clampedX, y: clampedY });
    onAnalogSteer((clampedX / maxR) * profile.sensitivity);
  };

  const resetJoy = () => {
    joyActiveRef.current = false;
    setJoyOffset({ x: 0, y: 0 });
    onAnalogSteer(0);
  };

  const handleSlidePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!slideRef.current) return;
    e.stopPropagation();
    slideActiveRef.current = true;
    slideStartYRef.current = isLandscapeRotated ? e.clientX : e.clientY;
    slideRef.current.setPointerCapture(e.pointerId);
  };

  const handleSlidePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!slideActiveRef.current || !slideRef.current) return;
    const rect = slideRef.current.getBoundingClientRect();
    const norm = isLandscapeRotated
      ? ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
      : ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const clampedNorm = Math.max(-1, Math.min(1, norm));
    onAnalogSteer(clampedNorm * profile.sensitivity);
    setSlidePercent(Math.max(10, Math.min(90, (clampedNorm * 0.5 + 0.5) * 100)));
  };

  const resetSlide = () => {
    slideActiveRef.current = false;
    setSlidePercent(50);
    onAnalogSteer(0);
  };

  if (!visible) return null;

  return (
    <>
      {/* Full-Screen White Flash Reveal (00:03 video transition from LOADING -> Title Shot) */}
      {telemetry.introFlashOpacity > 0.01 && (
        <div
          className="fixed inset-0 bg-white pointer-events-none z-[45]"
          style={{ opacity: Math.max(0, Math.min(1, telemetry.introFlashOpacity)) }}
        />
      )}

      {/* Cinematic Tilted Title Shot Overlay (00:04-00:05 matching video) */}
      {isIntroTitle && (
        <div className="fixed inset-0 pointer-events-none z-[15] overflow-hidden">
          {/* Subtle diagonal circular sun lens flare ghosts */}
          <div
            className="absolute rounded-full border border-white/25 bg-white/10"
            style={{ width: 34, height: 34, left: '54%', top: '52%' }}
          />
          <div
            className="absolute rounded-full bg-white/15"
            style={{ width: 62, height: 62, left: '61%', top: '76%' }}
          />
          <div
            className="absolute rounded-full bg-white/10"
            style={{ width: 22, height: 22, left: '58%', top: '65%' }}
          />

          {/* Slanted White Title Floating Beside House */}
          <div
            className="absolute left-[46%] top-[22%] sm:left-[47%] sm:top-[20%] -rotate-[8deg] origin-left"
          >
            <h1 className="font-condensed font-black text-4xl sm:text-6xl md:text-7xl tracking-[0.04em] text-white intro-title-shadow select-none whitespace-nowrap">
              HYPERDRIVE
            </h1>
          </div>
        </div>
      )}

      {/* Center Minimalist Hint during camera sweep into glider */}
      {isIntroSweep && (
        <div className="fixed inset-x-0 top-[14%] sm:top-[16%] flex justify-center pointer-events-none z-[15] px-4">
          <div className="font-condensed text-base sm:text-xl font-bold tracking-wide text-white hud-text-clean-shadow text-center">
            Touch the sides of the screen to steer
          </div>
        </div>
      )}

      {/* Shadow drain subtle peripheral vignette */}
      <div
        className={`fixed inset-0 pointer-events-none z-[6] transition-opacity duration-200 ${
          !inIntro && telemetry.inShadow ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: 'radial-gradient(circle, transparent 58%, rgba(15, 23, 42, 0.48) 100%)',
        }}
      />

      {!inIntro && !inTutorial && telemetry.mode === 'PLAYING' && (
        <div className="flight-readout">
          <div>{Math.round(telemetry.speedKmh)} KM/H · {Math.floor(telemetry.distance)} M</div>
          <div className="energy"><i style={{width: telemetry.solarBattery+'%',background:telemetry.inShadow?'#ffae50':'#54eaff'}}/></div>
          <span>{telemetry.inShadow ? 'SHADOW' : 'SOLAR'} {Math.round(telemetry.solarBattery)}% · {telemetry.shieldCharges} SHIELD</span>
        </div>
      )}
      {!inIntro && !inTutorial && telemetry.mode === 'PLAYING' && (
        <div className="route-gauge">
          <div>
            R{telemetry.regionIndex} · {telemetry.activeBiomeName}
          </div>
          <div className="mt-1 h-[2px] bg-white/25">
            <div
              className="h-full bg-cyan-200"
              style={{ width: 100 * telemetry.regionProgress + '%' }}
            />
          </div>
        </div>
      )}
      {/* Boost speed peripheral glow */}
      <div
        className={`fixed inset-0 pointer-events-none z-[6] transition-opacity duration-200 ${
          !inIntro && telemetry.isBoosting ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: 'radial-gradient(circle, transparent 60%, rgba(255, 255, 255, 0.22) 100%)',
        }}
      />

      {/* Floating Callouts (suppressed during intro/tutorial to keep screen razor-clean) */}
      {!inIntro && !inTutorial && (
        <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
          {callouts.map((c) => (
            <div
              key={c.id}
              className={`callout-item font-condensed font-black text-base sm:text-xl tracking-wider uppercase ${c.colorClass}`}
            >
              {c.text}
            </div>
          ))}
        </div>
      )}

      {/* Invisible Full-Height Proportional Touch Steering Zone (closer to center = gentle turn!) */}
      {!inIntro && telemetry.mode === 'PLAYING' && profile.controlScheme === 'TOUCH_HALVES' && (
        <div
          ref={steerZoneRef}
          aria-label="Touch Steering Zone"
          onPointerDown={handleZonePointerDown}
          onPointerMove={handleZonePointerMove}
          onPointerUp={handleZonePointerUp}
          onPointerCancel={handleZonePointerUp}
          className="fixed inset-0 z-[8] touch-none pointer-events-auto"
        />
      )}

      {/* Subtle Left / Right Tutorial Touch Dots (only during STEER step, matching video 00:08-00:10) */}
      {inTutorial && telemetry.tutorialPhase === 'STEER' && (
        <div className="fixed inset-0 pointer-events-none z-[9] flex items-center justify-between px-[12%] sm:px-[16%] pt-[18%]">
          <div
            className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full transition-all duration-150 ${
              telemetry.tutorialSteerActive === 'LEFT'
                ? 'bg-white/65 ring-4 ring-white/50 scale-110'
                : 'bg-slate-800/70 tutorial-dot-pulse'
            }`}
          />
          <div
            className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full transition-all duration-150 ${
              telemetry.tutorialSteerActive === 'RIGHT'
                ? 'bg-white/65 ring-4 ring-white/50 scale-110'
                : 'bg-slate-800/70 tutorial-dot-pulse'
            }`}
          />
        </div>
      )}

      {/* Incoming Void Portal Preview Beacon (controlled by Settings -> Portal Preview) */}
      {!inIntro &&
        telemetry.mode === 'PLAYING' &&
        profile.portalPreview &&
        telemetry.portalAhead?.active && (
          <div
            aria-label="Incoming Portal Preview"
            className="fixed top-[12%] z-[9] pointer-events-none -translate-x-1/2 flex flex-col items-center gap-0.5 transition-[left] duration-75"
            style={{ left: `${Math.round(telemetry.portalAhead.normX * 100)}%` }}
          >
            <div className="w-3.5 h-3.5 rotate-45 border-2 border-purple-200 bg-purple-500/75 shadow-[0_0_12px_rgba(192,132,252,0.95)]" />
            <span className="font-condensed text-[9px] font-black tracking-wider text-purple-100 uppercase hud-text-clean-shadow">
              Portal
            </span>
          </div>
        )}

      {/* Minimalist World-Matched Perimeter HUD (hidden during cinematic intro) */}
      {!inIntro && (
        <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between safe-pad">
          {/* Top Perimeter Bar */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-Left: Clean Crisp White Score + Compact Challenge Label */}
            <div className="flex flex-col items-start pl-1 pt-0.5">
              <div className="font-condensed text-4xl sm:text-5xl font-black text-white leading-none tabular-nums hud-text-clean-shadow">
                {telemetry.score.toLocaleString()}
              </div>
              <div className="mt-1.5 font-condensed text-[11px] sm:text-xs font-bold text-white/95 leading-tight hud-text-clean-shadow">
                <div>{challenge.title}</div>
                <div className="flex items-center gap-1 text-white/90">
                  <span>Reward:</span>
                  <span className="text-cyan-200">{challenge.rewardText}</span>
                </div>
              </div>
              {telemetry.multiplier > 1 && !inTutorial && (
                <div className="mt-1 font-condensed text-sm font-black text-cyan-200 hud-text-clean-shadow tabular-nums">
                  x{telemetry.multiplier}
                </div>
              )}
            </div>

            {/* Top-Center: Bare White Tutorial Prompt (zero background pill!) */}
            {tutorialPrompt && (
              <div className="absolute left-1/2 -translate-x-1/2 top-[13%] sm:top-[15%] pointer-events-none px-4 text-center max-w-[85%]">
                <div className="font-condensed text-base sm:text-2xl font-bold tracking-wide text-white hud-text-clean-shadow">
                  {tutorialPrompt}
                </div>
              </div>
            )}

            {/* Top-Right: Clean Crisp White Pause Icon + SKIP TUTORIAL */}
            <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0 pr-1 pt-0.5">
              <div className="flex items-center gap-2">
                {profile.showFps && (
                  <span className="font-condensed text-xs font-black text-white/90 tabular-nums hud-text-clean-shadow">
                    {Math.round(telemetry.fps || 60)} FPS
                  </span>
                )}

                {profile.controlScheme === 'GYRO' && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onRecenterGyro();
                    }}
                    aria-label="Recenter Gyro"
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white active:scale-95 transition cursor-pointer hud-text-clean-shadow"
                  >
                    <Compass className="w-5 h-5" />
                  </button>
                )}

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleCamera();
                  }}
                  aria-label="Switch Camera"
                  className="hidden sm:flex w-9 h-9 rounded-lg items-center justify-center text-white/85 hover:text-white active:scale-95 transition cursor-pointer hud-text-clean-shadow"
                >
                  <Video className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  aria-label="Toggle Sound"
                  className="hidden sm:flex w-9 h-9 rounded-lg items-center justify-center text-white/85 hover:text-white active:scale-95 transition cursor-pointer hud-text-clean-shadow"
                >
                  {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onPause();
                  }}
                  aria-label="Pause Game"
                  className="w-10 h-10 flex items-center justify-center text-white hover:opacity-80 active:scale-95 transition cursor-pointer hud-text-clean-shadow"
                >
                  <Pause className="w-7 h-7 fill-white stroke-white" />
                </button>
              </div>

              {inTutorial && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSkipTutorial();
                  }}
                  className="font-condensed text-sm sm:text-base font-black tracking-[0.06em] text-white uppercase hud-text-clean-shadow hover:opacity-80 active:scale-95 transition cursor-pointer px-1"
                >
                  SKIP TUTORIAL
                </button>
              )}
            </div>
          </div>

          {!inTutorial && profile.showTouchHud && telemetry.mode === 'PLAYING' && (
            <button type="button" aria-label="Solar boost" aria-pressed={telemetry.isBoosting}
              className="solar-boost"
              onPointerDown={e=>{
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                if (profile.nitroToggleMode) onNitroToggle();
                else onNitroHold(true);
              }}
              onLostPointerCapture={()=>onNitroHold(false)}
              onPointerCancel={()=>onNitroHold(false)}
              onPointerUp={()=>onNitroHold(false)}
              onClick={e=>{if(e.detail===0) onNitroToggle();}}>
              {telemetry.solarBattery < 15 && !telemetry.isBoosting ? 'CHARGE' : 'BOOST'}
            </button>
          )}
          {/* Bottom Perimeter Controls (only alternate steering pads / optional portal) */}
          {profile.showTouchHud &&
            (profile.controlScheme !== 'TOUCH_HALVES' ||
              (telemetry.portalCharges > 0 && !telemetry.inVoid && onTriggerPortal)) && (
              <div className="flex items-end justify-between px-1 pb-0.5 select-none pointer-events-none [&>*]:pointer-events-auto">
                <div className="flex items-center">
                  {profile.controlScheme === 'JOYSTICK' && (
                    <div
                      ref={joyRef}
                      onPointerDown={handleJoyPointerDown}
                      onPointerMove={handleJoyPointerMove}
                      onPointerUp={resetJoy}
                      onPointerCancel={resetJoy}
                      className="relative w-32 h-32 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
                    >
                      <div className="joystick-base w-28 h-28 rounded-full flex items-center justify-center relative">
                        <div
                          className="joystick-nub w-11 h-11 rounded-full pointer-events-none"
                          style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
                        />
                      </div>
                    </div>
                  )}

                  {profile.controlScheme === 'SLIDE' && (
                    <div
                      ref={slideRef}
                      onPointerDown={handleSlidePointerDown}
                      onPointerMove={handleSlidePointerMove}
                      onPointerUp={resetSlide}
                      onPointerCancel={resetSlide}
                      className="w-40 h-20 rounded-2xl hud-glass border border-sky-400/45 flex flex-col items-center justify-center relative touch-none cursor-ew-resize px-3"
                    >
                      <div className="text-[9px] font-orbitron text-sky-300 uppercase flex items-center gap-1 pointer-events-none">
                        <MoveHorizontal className="w-3.5 h-3.5" /> SLIDE STEER
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden relative pointer-events-none">
                        <div
                          className="w-6 h-full bg-sky-400 rounded-full absolute -translate-x-1/2"
                          style={{ left: `${slidePercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {profile.controlScheme === 'GYRO' && (
                    <div className="w-40 h-20 rounded-2xl hud-glass border border-amber-400/45 flex flex-col items-center justify-center px-3 touch-none">
                      <div className="flex items-center justify-between w-full text-[9px] font-orbitron text-amber-300 uppercase">
                        <span className="flex items-center gap-1">
                          <Smartphone className="w-3 h-3" /> GYRO
                        </span>
                        <span className="tabular-nums">{Math.round(telemetry.gyroAngle)}°</span>
                      </div>
                      <div className="w-full h-2 bg-slate-800 rounded-full my-1.5 relative overflow-hidden">
                        <div
                          className="w-8 h-full bg-amber-400 rounded-full absolute -translate-x-1/2"
                          style={{ left: `${gyroPct}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={onRecenterGyro}
                        className="text-[9px] font-orbitron text-sky-300 underline uppercase cursor-pointer"
                      >
                        Recenter
                      </button>
                    </div>
                  )}
                </div>

                {telemetry.portalCharges > 0 && !telemetry.inVoid && onTriggerPortal && (
                  <button
                    type="button"
                    tabIndex={-1}
                    title="Emergency Void Portal [Q]"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onTriggerPortal();
                    }}
                    className="arcade-touch-btn w-14 h-14 rounded-full border-2 border-purple-400/80 flex flex-col items-center justify-center text-purple-200 cursor-pointer"
                  >
                    <Orbit className="w-4 h-4 text-purple-300" />
                    <span className="font-orbitron text-[8px] font-black mt-0.5">
                      PORTAL ({telemetry.portalCharges})
                    </span>
                  </button>
                )}
              </div>
            )}
        </div>
      )}
    </>
  );
};
