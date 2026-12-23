export class CyberSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private engineOsc: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private subGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicVolume = 0.7;
  private sfxVolume = 0.85;

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    this.engineOsc = this.ctx.createOscillator();
    this.subOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.subGain = this.ctx.createGain();

    this.engineOsc.type = 'triangle';
    this.subOsc.type = 'sine';
    this.engineOsc.frequency.value = 92;
    this.subOsc.frequency.value = 46;

    this.engineGain.gain.value = 0.0001;
    this.subGain.gain.value = 0.0001;

    this.filterNode = this.ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = 420;

    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain.gain.value = this.muted ? 0 : this.musicVolume;
    this.sfxGain.gain.value = this.muted ? 0 : this.sfxVolume;

    this.engineOsc.connect(this.filterNode);
    this.subOsc.connect(this.filterNode);
    this.filterNode.connect(this.engineGain);
    this.filterNode.connect(this.subGain);
    this.engineGain.connect(this.musicGain);
    this.subGain.connect(this.musicGain);
    this.musicGain.connect(this.ctx.destination);
    this.sfxGain.connect(this.ctx.destination);

    this.engineOsc.start();
    this.subOsc.start();
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicVolume > 0 && this.muted) {
      this.muted = false;
    }
    if (this.musicGain && this.ctx && !this.muted) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.03);
    }
    if (this.sfxGain && this.ctx && !this.muted) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.03);
    }
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxVolume > 0 && this.muted) {
      this.muted = false;
    }
    if (this.sfxGain && this.ctx && !this.muted) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.03);
    }
    if (this.musicGain && this.ctx && !this.muted) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.03);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.muted) {
        this.musicGain?.gain.setTargetAtTime(0, now, 0.03);
        this.sfxGain?.gain.setTargetAtTime(0, now, 0.03);
        this.engineGain?.gain.setTargetAtTime(0, now, 0.03);
        this.subGain?.gain.setTargetAtTime(0, now, 0.03);
      } else {
        this.musicGain?.gain.setTargetAtTime(this.musicVolume, now, 0.03);
        this.sfxGain?.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
      }
    }
  }

  playVolumeTick(): void {
    if (!this.ctx || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const dest = this.getSfxDest();
    if (!dest) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  private getSfxDest(): AudioNode | null {
    return this.sfxGain || this.ctx?.destination || null;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setEngineTelemetry(speedNorm: number, isBoosting: boolean, active: boolean, inShadow = false): void {
    if (
      !this.ctx ||
      this.muted ||
      !this.engineGain ||
      !this.subGain ||
      !this.engineOsc ||
      !this.subOsc ||
      !this.filterNode
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.subGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const baseFreq = 78 + speedNorm * 88 + (isBoosting ? 58 : 0) - (inShadow ? 18 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.subOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    this.filterNode.frequency.setTargetAtTime(inShadow ? 220 : isBoosting ? 760 : 420, now, 0.08);
    this.engineGain.gain.setTargetAtTime(isBoosting ? 0.055 : 0.028, now, 0.08);
    this.subGain.gain.setTargetAtTime(isBoosting ? 0.065 : 0.032, now, 0.08);
  }

  playTri(stepInSet = 0): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const scale = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const freq = scale[Math.max(0, Math.min(4, stepInSet))];
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playBoost(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.28);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  playJump(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.22);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playPickup(type: 'core' | 'shield' | 'portal' | 'buy' | 'jump' = 'core'): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const f1 =
      type === 'portal'
        ? 440
        : type === 'shield'
          ? 520
          : type === 'jump'
            ? 494
            : type === 'buy'
              ? 587
              : 660;
    const f2 = f1 * 1.5;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + 0.08);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  playGlance(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playRegionClear(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.getSfxDest()!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playIntroWhoosh(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Filtered noise whoosh sweep matching the white flash reveal
    const dur = 1.4;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxDest()!);
    noise.start(now);
    noise.stop(now + dur + 0.05);

    // Subtle deep solar chord underneath
    const chord = this.ctx.createOscillator();
    const chordGain = this.ctx.createGain();
    chord.type = 'triangle';
    chord.frequency.setValueAtTime(146.83, now);
    chord.frequency.exponentialRampToValueAtTime(110, now + 1.2);
    chordGain.gain.setValueAtTime(0.001, now);
    chordGain.gain.linearRampToValueAtTime(0.11, now + 0.18);
    chordGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    chord.connect(chordGain);
    chordGain.connect(this.getSfxDest()!);
    chord.start(now);
    chord.stop(now + 1.35);
  }

  playWorldRise(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.8);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 1.2);
  }

  playAbility(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.35);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playShieldShatter(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.32);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.getSfxDest()!);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playCrash(): void {
    this.playCrashFx('DEFAULT');
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playCrashFx(fx: 'DEFAULT' | 'BLACK_HOLE' | 'BLACK_GOO' | 'NUKE' = 'DEFAULT'): void {
    if (this.muted) return;
    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const dest = this.getSfxDest();
    if (!dest) return;

    const now = this.ctx.currentTime;
    const tailDur = fx === 'NUKE' ? 1.35 : fx === 'BLACK_HOLE' ? 0.95 : 0.92;

    // 1. Sharp metallic collision crunch right on impact (bandpass noise burst)
    const crunchBuf = this.createNoiseBuffer(0.28);
    if (crunchBuf) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = crunchBuf;
      const crunchFilter = this.ctx.createBiquadFilter();
      crunchFilter.type = 'bandpass';
      crunchFilter.Q.value = fx === 'BLACK_GOO' ? 1.1 : 1.8;
      crunchFilter.frequency.setValueAtTime(fx === 'BLACK_HOLE' ? 1600 : 2400, now);
      crunchFilter.frequency.exponentialRampToValueAtTime(220, now + 0.24);
      const crunchGain = this.ctx.createGain();
      crunchGain.gain.setValueAtTime(0.001, now);
      crunchGain.gain.linearRampToValueAtTime(fx === 'NUKE' ? 0.44 : 0.36, now + 0.008);
      crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      crunch.connect(crunchFilter);
      crunchFilter.connect(crunchGain);
      crunchGain.connect(dest);
      crunch.start(now);
      crunch.stop(now + 0.28);
    }

    // 2. Deep low-end sub boom punch (impact body)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = fx === 'BLACK_HOLE' ? 'sine' : 'triangle';
    if (fx === 'BLACK_HOLE') {
      subOsc.frequency.setValueAtTime(280, now);
      subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.8);
      subGain.gain.setValueAtTime(0.38, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.84);
    } else if (fx === 'NUKE') {
      subOsc.frequency.setValueAtTime(118, now);
      subOsc.frequency.exponentialRampToValueAtTime(20, now + 1.12);
      subGain.gain.setValueAtTime(0.48, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.18);
    } else {
      subOsc.frequency.setValueAtTime(132, now);
      subOsc.frequency.exponentialRampToValueAtTime(26, now + 0.62);
      subGain.gain.setValueAtTime(0.4, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
    }
    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(now);
    subOsc.stop(now + (fx === 'NUKE' ? 1.2 : 0.86));

    // 3. Hull shatter crack transient (short grit sawtooth drop)
    const gritOsc = this.ctx.createOscillator();
    const gritFilter = this.ctx.createBiquadFilter();
    const gritGain = this.ctx.createGain();
    gritOsc.type = 'sawtooth';
    gritFilter.type = 'lowpass';
    gritFilter.frequency.setValueAtTime(fx === 'BLACK_GOO' ? 540 : 1200, now);
    gritFilter.frequency.exponentialRampToValueAtTime(120, now + 0.42);
    gritOsc.frequency.setValueAtTime(fx === 'NUKE' ? 98 : 165, now);
    gritOsc.frequency.exponentialRampToValueAtTime(32, now + 0.46);
    gritGain.gain.setValueAtTime(0.24, now);
    gritGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    gritOsc.connect(gritFilter);
    gritFilter.connect(gritGain);
    gritGain.connect(dest);
    gritOsc.start(now);
    gritOsc.stop(now + 0.5);

    // 4. Rolling explosion rumble / debris tail (lowpass noise sweep)
    const boomBuf = this.createNoiseBuffer(tailDur);
    if (boomBuf) {
      const boom = this.ctx.createBufferSource();
      boom.buffer = boomBuf;
      const boomFilter = this.ctx.createBiquadFilter();
      boomFilter.type = 'lowpass';
      boomFilter.Q.value = fx === 'BLACK_HOLE' ? 2.4 : 0.9;
      boomFilter.frequency.setValueAtTime(fx === 'NUKE' ? 1400 : 980, now);
      boomFilter.frequency.exponentialRampToValueAtTime(95, now + tailDur * 0.92);
      const boomGain = this.ctx.createGain();
      boomGain.gain.setValueAtTime(0.001, now);
      boomGain.gain.linearRampToValueAtTime(fx === 'NUKE' ? 0.42 : 0.34, now + 0.02);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + tailDur);
      boom.connect(boomFilter);
      boomFilter.connect(boomGain);
      boomGain.connect(dest);
      boom.start(now);
      boom.stop(now + tailDur + 0.02);
    }

    // 5. High metallic glass/hull scatter ping
    const ping = this.ctx.createOscillator();
    const pingGain = this.ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(fx === 'BLACK_HOLE' ? 620 : 880, now + 0.015);
    ping.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    pingGain.gain.setValueAtTime(0.11, now + 0.015);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    ping.connect(pingGain);
    pingGain.connect(dest);
    ping.start(now + 0.015);
    ping.stop(now + 0.26);
  }

  dispose(): void {
    try {
      this.engineOsc?.stop();
      this.subOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}
