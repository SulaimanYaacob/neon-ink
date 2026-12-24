/**
 * Zero-asset audio: all SFX and music loops are synthesized at runtime with the Web Audio API.
 * Audio is created lazily after a user gesture; every method is safe when audio is unavailable.
 */
export type MusicMode = 'off' | 'stage' | 'boss';

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private unlocked = false;
  private pendingMusic: MusicMode = 'off';
  private musicMode: MusicMode = 'off';
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private vols = { master: 0.8, music: 0.65, sfx: 0.85 };

  constructor() {
    // no-op until unlock()
  }

  setVolumes(volumes: { master: number; music: number; sfx: number }): void {
    this.vols = { ...volumes };
    this.applyGains();
  }

  private applyGains(): void {
    if (!this.ctx || !this.master || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(Math.max(0.0001, this.vols.master), t, 0.03);
    this.sfxBus.gain.setTargetAtTime(Math.max(0.0001, this.vols.sfx), t, 0.03);
    this.musicBus.gain.setTargetAtTime(Math.max(0.0001, this.vols.music * 0.55), t, 0.05);
  }

  /** Call from a real user gesture (click / keydown). */
  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const Ctor: typeof AudioContext | undefined =
        (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.master.connect(ctx.destination);

      // 1 second of white noise
      const len = Math.floor(ctx.sampleRate * 1.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      this.unlocked = true;
      this.applyGains();
      ctx.resume().catch(() => undefined);
      if (this.pendingMusic !== 'off') {
        const m = this.pendingMusic;
        this.pendingMusic = 'off';
        this.setMusic(m);
      }
    } catch {
      this.unlocked = false;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  // ── low-level synth helpers ──────────────────────────────────────────────

  private tone(opts: {
    type?: OscillatorType; f0: number; f1?: number; dur: number; gain: number; delay?: number;
    attack?: number; bus?: GainNode | null; pan?: number; curve?: 'exp' | 'lin';
  }): void {
    const ctx = this.ctx;
    const bus = opts.bus ?? this.sfxBus;
    if (!ctx || !bus) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(Math.max(1, opts.f0), t0);
    const f1 = Math.max(1, opts.f1 ?? opts.f0);
    if (opts.curve === 'lin') osc.frequency.linearRampToValueAtTime(f1, t0 + opts.dur);
    else osc.frequency.exponentialRampToValueAtTime(f1, t0 + opts.dur);
    const attack = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(g).connect(bus);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.04);
  }

  private noise(opts: {
    dur: number; gain: number; filter?: BiquadFilterType; f0?: number; f1?: number; q?: number;
    delay?: number; attack?: number; bus?: GainNode | null;
  }): void {
    const ctx = this.ctx;
    const bus = opts.bus ?? this.sfxBus;
    if (!ctx || !bus || !this.noiseBuf) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filter ?? 'bandpass';
    filter.frequency.setValueAtTime(Math.max(20, opts.f0 ?? 1200), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1 ?? opts.f0 ?? 1200), t0 + opts.dur);
    filter.Q.setValueAtTime(opts.q ?? 0.8, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(filter).connect(g).connect(bus);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.03);
  }

  // ── SFX ──────────────────────────────────────────────────────────────────

  play(name: string): void {
    if (!this.unlocked || !this.ctx) return;
    try {
      this.sfx(name);
    } catch {
      // audio failures must never break gameplay
    }
  }

  private sfx(name: string): void {
    const T = (o: Parameters<SoundManager['tone']>[0]) => this.tone(o);
    const N = (o: Parameters<SoundManager['noise']>[0]) => this.noise(o);
    switch (name) {
      case 'swing':
        N({ dur: 0.075, gain: 0.08, filter: 'bandpass', f0: 1000, f1: 2600, q: 1.2 });
        break;
      case 'swing_heavy':
        N({ dur: 0.15, gain: 0.13, filter: 'bandpass', f0: 420, f1: 2100, q: 1 });
        T({ type: 'triangle', f0: 160, f1: 80, dur: 0.14, gain: 0.08 });
        break;
      case 'hit_light':
        T({ type: 'sine', f0: 200, f1: 72, dur: 0.09, gain: 0.34 });
        N({ dur: 0.05, gain: 0.16, filter: 'highpass', f0: 1100, f1: 1100 });
        break;
      case 'hit_heavy':
        T({ type: 'sine', f0: 150, f1: 46, dur: 0.17, gain: 0.5 });
        T({ type: 'square', f0: 96, f1: 50, dur: 0.06, gain: 0.07 });
        N({ dur: 0.09, gain: 0.24, filter: 'bandpass', f0: 900, f1: 500, q: 0.7 });
        break;
      case 'hit_finisher':
        T({ type: 'sine', f0: 112, f1: 36, dur: 0.26, gain: 0.62 });
        T({ type: 'triangle', f0: 330, f1: 110, dur: 0.13, gain: 0.12 });
        N({ dur: 0.15, gain: 0.28, filter: 'lowpass', f0: 2600, f1: 600 });
        break;
      case 'enemy_hit':
        T({ type: 'square', f0: 150, f1: 60, dur: 0.12, gain: 0.13 });
        N({ dur: 0.1, gain: 0.2, filter: 'lowpass', f0: 1600, f1: 400 });
        break;
      case 'ko':
        T({ type: 'sawtooth', f0: 280, f1: 55, dur: 0.3, gain: 0.2 });
        T({ type: 'sine', f0: 86, f1: 38, dur: 0.32, gain: 0.4 });
        N({ dur: 0.22, gain: 0.24, filter: 'lowpass', f0: 1600, f1: 240 });
        break;
      case 'dash':
        N({ dur: 0.15, gain: 0.14, filter: 'bandpass', f0: 650, f1: 2000, q: 1.4 });
        T({ type: 'sine', f0: 300, f1: 560, dur: 0.12, gain: 0.05 });
        break;
      case 'jump':
        T({ type: 'triangle', f0: 210, f1: 460, dur: 0.14, gain: 0.1 });
        break;
      case 'land':
        T({ type: 'sine', f0: 105, f1: 50, dur: 0.09, gain: 0.2 });
        N({ dur: 0.05, gain: 0.07, filter: 'lowpass', f0: 500, f1: 220 });
        break;
      case 'burst_start':
        T({ type: 'sawtooth', f0: 170, f1: 540, dur: 0.22, gain: 0.11 });
        N({ dur: 0.22, gain: 0.13, filter: 'bandpass', f0: 380, f1: 3200, q: 1.1 });
        break;
      case 'burst':
        T({ type: 'sine', f0: 124, f1: 34, dur: 0.52, gain: 0.68 });
        T({ type: 'sawtooth', f0: 520, f1: 110, dur: 0.3, gain: 0.1 });
        N({ dur: 0.38, gain: 0.32, filter: 'lowpass', f0: 5200, f1: 280 });
        break;
      case 'shockwave':
        T({ type: 'sine', f0: 92, f1: 30, dur: 0.32, gain: 0.46 });
        N({ dur: 0.22, gain: 0.24, filter: 'lowpass', f0: 800, f1: 140 });
        break;
      case 'puddle':
        T({ type: 'sine', f0: 280, f1: 720, dur: 0.12, gain: 0.08 });
        break;
      case 'puddleBurst':
        T({ type: 'sine', f0: 120, f1: 48, dur: 0.22, gain: 0.36 });
        N({ dur: 0.16, gain: 0.2, filter: 'bandpass', f0: 1200, f1: 420, q: 1.1 });
        break;
      case 'wave':
        N({ dur: 0.18, gain: 0.1, filter: 'bandpass', f0: 1300, f1: 3000, q: 1.4 });
        T({ type: 'triangle', f0: 520, f1: 250, dur: 0.16, gain: 0.07 });
        break;
      case 'bolt':
        T({ type: 'square', f0: 880, f1: 420, dur: 0.08, gain: 0.045 });
        break;
      case 'shoot':
        T({ type: 'triangle', f0: 430, f1: 170, dur: 0.16, gain: 0.12 });
        N({ dur: 0.1, gain: 0.08, filter: 'bandpass', f0: 700, f1: 1600 });
        break;
      case 'blast':
        T({ type: 'sine', f0: 115, f1: 40, dur: 0.26, gain: 0.48 });
        N({ dur: 0.2, gain: 0.22, filter: 'lowpass', f0: 1700, f1: 240 });
        break;
      case 'boss_slam':
        T({ type: 'sine', f0: 72, f1: 27, dur: 0.58, gain: 0.8 });
        T({ type: 'sawtooth', f0: 130, f1: 38, dur: 0.44, gain: 0.14 });
        N({ dur: 0.42, gain: 0.46, filter: 'lowpass', f0: 520, f1: 90 });
        break;
      case 'boss_sweep':
        N({ dur: 0.28, gain: 0.17, filter: 'bandpass', f0: 280, f1: 1700, q: 1.1 });
        T({ type: 'sawtooth', f0: 150, f1: 58, dur: 0.3, gain: 0.13 });
        break;
      case 'boss_windup':
        T({ type: 'sawtooth', f0: 70, f1: 140, dur: 0.35, gain: 0.09 });
        break;
      case 'boss_charge':
        T({ type: 'sawtooth', f0: 58, f1: 190, dur: 0.42, gain: 0.16 });
        N({ dur: 0.36, gain: 0.15, filter: 'bandpass', f0: 240, f1: 900, q: 1 });
        break;
      case 'boss_rain':
        T({ type: 'triangle', f0: 720, f1: 180, dur: 0.42, gain: 0.1 });
        N({ dur: 0.3, gain: 0.08, filter: 'highpass', f0: 1100, f1: 1800 });
        break;
      case 'boss_phase':
        T({ type: 'sawtooth', f0: 78, f1: 520, dur: 0.9, gain: 0.2 });
        T({ type: 'sine', f0: 55, f1: 40, dur: 0.95, gain: 0.5 });
        N({ dur: 0.85, gain: 0.22, filter: 'lowpass', f0: 260, f1: 3600 });
        break;
      case 'boss_down':
        T({ type: 'sine', f0: 92, f1: 24, dur: 1.15, gain: 0.8 });
        T({ type: 'sawtooth', f0: 220, f1: 55, dur: 0.85, gain: 0.14 });
        N({ dur: 0.85, gain: 0.4, filter: 'lowpass', f0: 2400, f1: 120 });
        break;
      case 'boss_wall':
        T({ type: 'sine', f0: 76, f1: 28, dur: 0.36, gain: 0.6 });
        N({ dur: 0.26, gain: 0.3, filter: 'lowpass', f0: 700, f1: 120 });
        break;
      case 'player_hit':
        T({ type: 'square', f0: 185, f1: 68, dur: 0.14, gain: 0.15 });
        T({ type: 'sine', f0: 92, f1: 44, dur: 0.2, gain: 0.34 });
        N({ dur: 0.11, gain: 0.2, filter: 'lowpass', f0: 1400, f1: 240 });
        break;
      case 'player_down':
        T({ type: 'sawtooth', f0: 300, f1: 38, dur: 0.75, gain: 0.24 });
        N({ dur: 0.5, gain: 0.28, filter: 'lowpass', f0: 900, f1: 140 });
        break;
      case 'second_wind':
        T({ type: 'triangle', f0: 440, dur: 0.22, gain: 0.11 });
        T({ type: 'triangle', f0: 660, dur: 0.22, gain: 0.1, delay: 0.08 });
        T({ type: 'triangle', f0: 880, dur: 0.4, gain: 0.11, delay: 0.16 });
        N({ dur: 0.4, gain: 0.08, filter: 'highpass', f0: 3200, f1: 5200 });
        break;
      case 'mark':
        T({ type: 'sine', f0: 900, f1: 1300, dur: 0.1, gain: 0.07 });
        break;
      case 'heal':
        T({ type: 'sine', f0: 520, f1: 780, dur: 0.18, gain: 0.09 });
        T({ type: 'sine', f0: 780, f1: 1040, dur: 0.2, gain: 0.07, delay: 0.09 });
        break;
      case 'shield':
        T({ type: 'sine', f0: 380, f1: 760, dur: 0.16, gain: 0.09 });
        break;
      case 'block':
        T({ type: 'square', f0: 150, f1: 90, dur: 0.06, gain: 0.08 });
        N({ dur: 0.05, gain: 0.12, filter: 'highpass', f0: 2400, f1: 3200 });
        break;
      case 'pickup':
        T({ type: 'square', f0: 660, dur: 0.06, gain: 0.06 });
        T({ type: 'square', f0: 880, dur: 0.06, gain: 0.06, delay: 0.06 });
        T({ type: 'triangle', f0: 1320, dur: 0.16, gain: 0.08, delay: 0.12 });
        break;
      case 'telegraph':
        T({ type: 'triangle', f0: 190, f1: 120, dur: 0.07, gain: 0.035 });
        break;
      case 'ui_hover':
        T({ type: 'triangle', f0: 720, f1: 760, dur: 0.035, gain: 0.035 });
        break;
      case 'ui_click':
        T({ type: 'triangle', f0: 660, f1: 520, dur: 0.055, gain: 0.075 });
        break;
      case 'ui_back':
        T({ type: 'triangle', f0: 430, f1: 300, dur: 0.07, gain: 0.07 });
        break;
      case 'select':
        T({ type: 'triangle', f0: 520, f1: 780, dur: 0.1, gain: 0.1 });
        T({ type: 'triangle', f0: 780, f1: 1040, dur: 0.14, gain: 0.09, delay: 0.07 });
        break;
      case 'buy':
        T({ type: 'square', f0: 660, dur: 0.05, gain: 0.05 });
        T({ type: 'square', f0: 990, dur: 0.09, gain: 0.055, delay: 0.07 });
        N({ dur: 0.1, gain: 0.04, filter: 'highpass', f0: 3400, f1: 4200, delay: 0.07 });
        break;
      case 'error':
        T({ type: 'square', f0: 170, f1: 135, dur: 0.15, gain: 0.07 });
        break;
      case 'reroll':
        N({ dur: 0.16, gain: 0.07, filter: 'bandpass', f0: 1300, f1: 2600 });
        T({ type: 'triangle', f0: 500, f1: 900, dur: 0.12, gain: 0.07 });
        break;
      case 'unlock':
        T({ type: 'triangle', f0: 523, dur: 0.2, gain: 0.1 });
        T({ type: 'triangle', f0: 659, dur: 0.2, gain: 0.1, delay: 0.1 });
        T({ type: 'triangle', f0: 784, dur: 0.3, gain: 0.11, delay: 0.2 });
        T({ type: 'triangle', f0: 1046, dur: 0.45, gain: 0.11, delay: 0.3 });
        break;
      case 'wave_clear':
        T({ type: 'triangle', f0: 440, dur: 0.16, gain: 0.08 });
        T({ type: 'triangle', f0: 660, dur: 0.16, gain: 0.08, delay: 0.08 });
        T({ type: 'triangle', f0: 880, dur: 0.28, gain: 0.09, delay: 0.16 });
        break;
      case 'room_clear':
        T({ type: 'triangle', f0: 523, dur: 0.22, gain: 0.1 });
        T({ type: 'triangle', f0: 659, dur: 0.22, gain: 0.1, delay: 0.09 });
        T({ type: 'triangle', f0: 784, dur: 0.22, gain: 0.1, delay: 0.18 });
        T({ type: 'triangle', f0: 1046, dur: 0.6, gain: 0.12, delay: 0.27 });
        T({ type: 'sine', f0: 1318, dur: 0.6, gain: 0.06, delay: 0.27 });
        break;
      case 'stain_tick':
        T({ type: 'sine', f0: 320, f1: 240, dur: 0.05, gain: 0.035 });
        break;
      case 'roar':
        T({ type: 'sawtooth', f0: 90, f1: 50, dur: 0.6, gain: 0.2 });
        N({ dur: 0.5, gain: 0.2, filter: 'lowpass', f0: 500, f1: 180 });
        break;
      case 'parry':
        // bright metallic "ting" + airy shing
        T({ type: 'triangle', f0: 1568, dur: 0.12, gain: 0.14 });
        T({ type: 'sine', f0: 2349, dur: 0.22, gain: 0.09, delay: 0.01 });
        T({ type: 'square', f0: 784, dur: 0.05, gain: 0.05 });
        N({ dur: 0.12, gain: 0.1, filter: 'highpass', f0: 3600, f1: 5200 });
        break;
      case 'crit':
        // layered impact with a rising gold chime
        T({ type: 'sine', f0: 132, f1: 38, dur: 0.34, gain: 0.6 });
        T({ type: 'triangle', f0: 880, dur: 0.16, gain: 0.12, delay: 0.02 });
        T({ type: 'triangle', f0: 1174, dur: 0.24, gain: 0.12, delay: 0.08 });
        T({ type: 'triangle', f0: 1760, dur: 0.34, gain: 0.1, delay: 0.14 });
        N({ dur: 0.22, gain: 0.28, filter: 'bandpass', f0: 3200, f1: 700, q: 0.8 });
        break;
      case 'guard_break':
        // cracking plastic/metal and a descending "whoop" as the guard drops
        N({ dur: 0.2, gain: 0.28, filter: 'bandpass', f0: 2400, f1: 600, q: 0.9 });
        T({ type: 'square', f0: 320, f1: 90, dur: 0.3, gain: 0.14 });
        T({ type: 'sine', f0: 210, f1: 62, dur: 0.36, gain: 0.32 });
        break;
      case 'poise_break':
        // heavy armour crack + deep thunk
        N({ dur: 0.16, gain: 0.26, filter: 'bandpass', f0: 1700, f1: 420, q: 0.8 });
        T({ type: 'sine', f0: 118, f1: 44, dur: 0.3, gain: 0.48 });
        T({ type: 'sawtooth', f0: 340, f1: 110, dur: 0.16, gain: 0.08 });
        break;
      case 'exit_open':
        // rising two-note chime with a shutter rattle
        N({ dur: 0.22, gain: 0.14, filter: 'lowpass', f0: 420, f1: 1100 });
        T({ type: 'triangle', f0: 523, dur: 0.2, gain: 0.12, delay: 0.14 });
        T({ type: 'triangle', f0: 784, dur: 0.34, gain: 0.13, delay: 0.24 });
        break;
      default:
        break;
    }
  }

  // ── music sequencer ──────────────────────────────────────────────────────

  setMusic(mode: MusicMode, restart = false): void {
    if (!restart && mode === this.musicMode && (mode === 'off' || this.musicTimer)) return;
    this.musicMode = mode;
    if (!this.unlocked || !this.ctx) {
      this.pendingMusic = mode;
      return;
    }
    this.stopScheduler();
    if (mode === 'off') return;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.stepIndex = 0;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 40);
  }

  private stopScheduler(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || this.musicMode === 'off') return;
    const boss = this.musicMode === 'boss';
    const bpm = boss ? 132 : 108;
    const stepDur = 60 / bpm / 4;
    if (this.nextStepTime < ctx.currentTime - 0.2) this.nextStepTime = ctx.currentTime + 0.06;
    let guard = 0;
    while (this.nextStepTime < ctx.currentTime + 0.2 && guard++ < 16) {
      try {
        this.scheduleStep(this.stepIndex, this.nextStepTime, stepDur, boss);
      } catch {
        // ignore scheduling errors
      }
      this.stepIndex = (this.stepIndex + 1) % 64;
      this.nextStepTime += stepDur;
    }
  }

  private scheduleStep(step: number, t: number, stepDur: number, boss: boolean): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const delay = Math.max(0, t - ctx.currentTime);

    // Harmony: stage Am-F-C-G; boss Dm-Bb-F-C
    const roots = boss ? [38, 46, 41, 48] : [45, 41, 48, 43];
    const chords = boss
      ? [[62, 65, 69, 74], [58, 62, 65, 70], [60, 65, 69, 72], [60, 64, 67, 72]]
      : [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]];
    const root = roots[bar]!;
    const chord = chords[bar]!;

    // Drums
    const kickSteps = boss ? [0, 4, 8, 12] : [0, 4, 8, 12, 14];
    if (kickSteps.includes(s)) {
      this.musicTone(t, 'sine', 150, 44, 0.15, boss ? 0.62 : 0.52, bus, 0.002);
      this.musicNoise(t, 0.025, 0.08, 'lowpass', 380, 180, bus);
    }
    if (s === 4 || s === 12) {
      this.musicNoise(t, 0.13, boss ? 0.23 : 0.18, 'bandpass', 1900, 1300, bus, 0.4);
      this.musicTone(t, 'triangle', 190, 140, 0.07, 0.06, bus);
      if (boss && s === 12) this.musicNoise(t + stepDur * 0.5, 0.08, 0.12, 'bandpass', 1700, 1200, bus, 0.4);
    }
    if (boss ? true : s % 2 === 0) {
      this.musicNoise(t, s % 4 === 2 ? 0.085 : 0.04, s % 4 === 2 ? 0.065 : 0.045, 'highpass', 7200, 8200, bus, 0.5);
    }

    // Bass
    const bassStage = [0, null, 0, 12, null, 0, 7, 0, 0, null, 0, 12, null, 7, 10, 12];
    const bassBoss = [0, 0, 12, 0, 0, 7, 12, 0, 0, 0, 12, 0, 7, 12, 10, 12];
    const pat = boss ? bassBoss : bassStage;
    const semis = pat[s];
    if (semis !== null && semis !== undefined) {
      const midi = root + semis;
      this.musicBass(t, midiToFreq(midi), stepDur * (s % 4 === 2 ? 1.6 : 0.92), bus, boss ? 0.2 : 0.19);
    }

    // Arp / pluck
    const arpOrder = boss ? [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 3, 2] : [0, null, 2, 1, 3, null, 2, 1, 0, null, 2, 1, 3, 2, null, 1];
    const arpPick = arpOrder[s];
    if (arpPick !== null && arpPick !== undefined) {
      const midi = chord[arpPick]! + 12;
      this.musicArp(t, midiToFreq(midi), boss ? 0.05 : 0.045, bus, boss ? 'square' : 'triangle');
    }

    // Pad at bar start
    if (s === 0) {
      for (const m of chord.slice(0, 3)) {
        this.musicPad(t, midiToFreq(m - 12), stepDur * 16 * 1.02, bus);
      }
    }

    // Stage lead: sparse, wistful motif every other bar
    if (!boss) {
      const leadPatterns: Record<number, Array<[number, number, number]>> = {
        0: [[0, 76, 3], [4, 72, 3], [8, 69, 4], [12, 72, 3]],
        2: [[0, 79, 4], [6, 76, 3], [10, 72, 4], [14, 74, 2]],
      };
      const motif = leadPatterns[bar];
      if (motif) {
        for (const [start, midi, len] of motif) {
          if (s === start) this.musicLead(t, midiToFreq(midi), stepDur * len * 0.95, bus);
        }
      }
    } else {
      // Boss brass stabs
      if (s === 0 || s === 6 || s === 10) {
        this.musicBrass(t, midiToFreq(chord[0]! - 12), stepDur * 2.4, bus);
      }
    }
  }

  private musicTone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, bus: GainNode, attack = 0.004): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(Math.max(1, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private musicNoise(t: number, dur: number, gain: number, filterType: BiquadFilterType, f0: number, f1: number, bus: GainNode, q = 0.8): void {
    const ctx = this.ctx!;
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.setValueAtTime(q, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private musicBass(t: number, freq: number, dur: number, bus: GainNode, gain: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq / 2, t);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(480, t);
    filt.frequency.exponentialRampToValueAtTime(190, t + dur);
    filt.Q.setValueAtTime(2.2, t);
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.exponentialRampToValueAtTime(gain * 0.65, t + 0.015);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filt).connect(g).connect(bus);
    sub.connect(sg).connect(bus);
    osc.start(t); osc.stop(t + dur + 0.03);
    sub.start(t); sub.stop(t + dur + 0.03);
  }

  private musicArp(t: number, freq: number, gain: number, bus: GainNode, type: OscillatorType): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2600, t);
    filt.frequency.exponentialRampToValueAtTime(1200, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(filt).connect(g).connect(bus);
    osc.start(t); osc.stop(t + 0.23);
  }

  private musicPad(t: number, freq: number, dur: number, bus: GainNode): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(760, t);
    filt.Q.setValueAtTime(0.7, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.036, t + dur * 0.26);
    g.gain.setValueAtTime(0.036, t + dur * 0.62);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(filt).connect(g).connect(bus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  private musicLead(t: number, freq: number, dur: number, bus: GainNode): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.2, t);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(2.4, t);
    vib.connect(vibGain).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(bus);
    osc.start(t); osc.stop(t + dur + 0.04);
    vib.start(t); vib.stop(t + dur + 0.04);
  }

  private musicBrass(t: number, freq: number, dur: number, bus: GainNode): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(520, t);
    filt.frequency.exponentialRampToValueAtTime(1400, t + 0.07);
    filt.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filt).connect(g).connect(bus);
    osc.start(t); osc.stop(t + dur + 0.04);
  }
}
