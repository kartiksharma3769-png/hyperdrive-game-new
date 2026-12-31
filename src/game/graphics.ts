import type { PlayerProfile, QualityPreset } from '../types/game';

export const advancedLabels = {
  cascades: 'Cascaded shadows',
  relief: 'Parallax relief',
  reflections: 'Live hull reflections',
  iceMirror: 'Ice reflections',
  speedBlur: 'Speed blur',
  smoke: 'Volumetric smoke',
} as const;
export type Effect = keyof typeof advancedLabels;
export const effectsDefaults: Record<Effect, boolean> = {
  cascades: true,
  relief: true,
  reflections: true,
  iceMirror: true,
  speedBlur: true,
  smoke: true,
};

export function graphicsBudget(tier: QualityPreset, p: Pick<PlayerProfile,'effects'|'shadowsEnabled'|'bloomEnabled'>, limited = false) {
  const ultra = tier === 'ULTRA';
  const rich = ultra || tier === 'HIGH';
  const enabled = (k: Effect) => rich && p.effects?.[k] !== false;
  return {
    rich,
    ultra,
    cascades: !p.shadowsEnabled || tier === 'LOW' ? 0 : enabled('cascades') ? (ultra ? 3 : 2) : 1,
    shadowSize: limited ? 384 : ultra ? 1024 : rich ? 768 : 512,
    relief: enabled('relief') ? (ultra ? 12 : 7) : 0,
    reflections: enabled('reflections'),
    iceMirror: enabled('iceMirror'),
    smoke: enabled('smoke'),
    speedBlur: enabled('speedBlur'),
    bloom: p.bloomEnabled && rich,
    captureInterval: limited ? 36 : ultra ? 12 : 24,
    mirrorInterval: limited ? 6 : ultra ? 2 : 4,
    rays: ultra ? 10 : rich ? 6 : 0,
  };
}
export type GraphicsBudget = ReturnType<typeof graphicsBudget>;

// Work in frame intervals to avoid assuming that every display runs at 60 Hz.
export class FrameBudget {
  scale = 1;
  private count = 0;
  private total = 0;
  step(ms: number, fps: number) {
    if (ms <= 0 || ms > 250) return false;
    this.total += ms;
    if (++this.count < 90) return false;
    const ratio = this.total / this.count / (1000 / (fps === 30 ? 30 : 60));
    this.total = this.count = 0;
    const before = this.scale;
    if (ratio > 1.18) this.scale = Math.max(0.6, this.scale - 0.1);
    else if (ratio < 1.035) this.scale = Math.min(1, this.scale + 0.05);
    return Math.abs(before - this.scale) > 0.001;
  }
}
