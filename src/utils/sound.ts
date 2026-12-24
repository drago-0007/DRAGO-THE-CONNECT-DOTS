import type { UserSettings } from '../../shared/types.ts';

export type SoundCue =
  | 'ui_click'
  | 'card_select'
  | 'game_open'
  | 'back_nav'
  | 'tab_switch'
  | 'menu_open'
  | 'menu_close'
  | 'option_select'
  | 'toggle_on'
  | 'toggle_off'
  | 'notification'
  | 'confirm'
  | 'tap'
  | 'digit_click'
  | 'pencil_stroke'
  | 'box_claim'
  | 'card_flip'
  | 'match_pop'
  | 'bubble_pop'
  | 'tile_slide'
  | 'high_tile'
  | 'swoosh'
  | 'success'
  | 'soft_fail'
  | 'draw'
  | 'round_complete'
  | 'bingo_ball'
  | 'line_complete'
  | 'victory'
  | 'dot_select'
  | 'line_energy'
  | 'x_draw'
  | 'o_draw'
  | 'dragon_wing'
  | 'dragon_breath'
  | 'portal_open'
  | 'magic_spell'
  | 'lightning'
  | 'crystal_activate'
  | 'treasure_unlock'
  | 'loading_done'
  | 'achievement'
  | 'fire_whoosh'
  | 'founder_entrance'
  | 'founder_reveal'
  | 'crown_activate'
  | 'founder_victory'
  | 'founder_celebration'
  | 'founder_profile'
  | 'vip_entrance'
  | 'vip_victory'
  | 'player_entrance'
  | 'player_victory'
  | 'intro_wind'
  | 'intro_dragon_arrive'
  | 'intro_awaken'
  | 'intro_dot_pulse'
  | 'intro_logo_reveal'
  | 'crystal_tinkle'
  | 'glass_crack'
  | 'player_connect'
  | 'room_join'
  | 'turn_change'
  | 'lose';

const CUE_COOLDOWN_MS: Record<SoundCue, number> = {
  ui_click: 35,
  card_select: 45,
  game_open: 180,
  back_nav: 75,
  tab_switch: 45,
  menu_open: 90,
  menu_close: 90,
  option_select: 35,
  toggle_on: 50,
  toggle_off: 50,
  notification: 220,
  confirm: 70,
  tap: 35,
  digit_click: 28,
  pencil_stroke: 55,
  box_claim: 65,
  card_flip: 45,
  match_pop: 65,
  bubble_pop: 50,
  tile_slide: 45,
  high_tile: 260,
  swoosh: 90,
  success: 160,
  soft_fail: 140,
  draw: 220,
  round_complete: 200,
  bingo_ball: 90,
  line_complete: 240,
  victory: 420,
  dot_select: 40,
  line_energy: 80,
  x_draw: 60,
  o_draw: 60,
  dragon_wing: 260,
  dragon_breath: 360,
  portal_open: 300,
  magic_spell: 180,
  lightning: 320,
  crystal_activate: 160,
  treasure_unlock: 300,
  loading_done: 260,
  achievement: 360,
  fire_whoosh: 220,
  founder_entrance: 600,
  founder_reveal: 500,
  crown_activate: 300,
  founder_victory: 700,
  founder_celebration: 500,
  founder_profile: 240,
  vip_entrance: 500,
  vip_victory: 600,
  player_entrance: 400,
  player_victory: 500,
  intro_wind: 1200,
  intro_dragon_arrive: 800,
  intro_awaken: 900,
  intro_dot_pulse: 160,
  intro_logo_reveal: 1200,
  crystal_tinkle: 280,
  glass_crack: 120,
  player_connect: 800,
  room_join: 260,
  turn_change: 140,
  lose: 420,
};

const MAX_ACTIVE_VOICES = 12;

export const DEFAULT_SOUND_SETTINGS: UserSettings = {
  soundEnabled: true,
  soundVolume: 0.65,
  sfxVolume: 0.85,
  soundBoost: 1.0,
  musicEnabled: false,
  musicVolume: 0.35,
  ambienceEnabled: false,
  animationsEnabled: true,
  pencilSoundEnabled: true,
  dotsPaperTheme: 'cream',
  graphicsQuality: 'medium',
  skyTheme: 'auto',
};

export interface SoundTimingEntry {
  cue: SoundCue;
  scheduleLatencyMs: number;
  atMs: number;
}

type AudioContextConstructor = new () => AudioContext;

export interface SoundEngineDeps {
  createContext?: () => AudioContext | null;
  nowMs?: () => number;
  isHidden?: () => boolean;
}

function clamp01(val: number | undefined, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

/** Deterministic PRNG for repeatable, organic pre-baked fracture buffers */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private boostGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private outputNode: AudioNode | null = null;
  private pencilBuffer: AudioBuffer | null = null;
  private swooshBuffer: AudioBuffer | null = null;
  private glassCrackBuffer: AudioBuffer | null = null;
  private clickBuffer: AudioBuffer | null = null;
  private ambienceTimer: number | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private settings: UserSettings = { ...DEFAULT_SOUND_SETTINGS };
  private unlocked = false;
  private gestureHooked = false;
  private visibilityHooked = false;
  private visibilityHandler: (() => void) | null = null;
  private activeVoices = 0;
  private lastPlayedAt = new Map<SoundCue, number>();
  private timingHistory: SoundTimingEntry[] = [];
  private deps: SoundEngineDeps;

  constructor(deps: SoundEngineDeps = {}) {
    this.deps = deps;
  }

  public getRegisteredCues(): SoundCue[] {
    return Object.keys(CUE_COOLDOWN_MS) as SoundCue[];
  }

  public getEffectiveSfxGain(): number {
    if (!this.settings.soundEnabled) return 0;
    const master = clamp01(this.settings.soundVolume, 0.65);
    const sfx = clamp01(this.settings.sfxVolume, 0.85);
    return master * sfx;
  }

  public getEffectiveBoost(): number {
    return 1.0;
  }

  public getEffectiveMusicGain(): number {
    if (!this.settings.soundEnabled || !this.settings.musicEnabled) return 0;
    const master = clamp01(this.settings.soundVolume, 0.65);
    const music = clamp01(this.settings.musicVolume, 0.35);
    return master * music;
  }

  public getPrewarmedBufferCount(): number {
    let count = 0;
    if (this.pencilBuffer) count += 1;
    if (this.swooshBuffer) count += 1;
    if (this.glassCrackBuffer) count += 1;
    if (this.clickBuffer) count += 1;
    return count;
  }

  public getTimingStats(): {
    count: number;
    avgMs: number;
    maxMs: number;
    last: SoundTimingEntry | null;
    entries: SoundTimingEntry[];
  } {
    const entries = [...this.timingHistory];
    if (entries.length === 0) {
      return { count: 0, avgMs: 0, maxMs: 0, last: null, entries: [] };
    }
    let sum = 0;
    let maxMs = 0;
    for (const e of entries) {
      sum += e.scheduleLatencyMs;
      if (e.scheduleLatencyMs > maxMs) maxMs = e.scheduleLatencyMs;
    }
    return {
      count: entries.length,
      avgMs: Number((sum / entries.length).toFixed(3)),
      maxMs: Number(maxMs.toFixed(3)),
      last: entries[entries.length - 1],
      entries,
    };
  }

  public clearTimingStats(): void {
    this.timingHistory = [];
  }

  public isMusicPlaying(): boolean {
    return this.musicTimer !== null;
  }

  public isAmbiencePlaying(): boolean {
    return this.ambienceTimer !== null;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public updateSettings(next: UserSettings): void {
    this.settings = {
      ...DEFAULT_SOUND_SETTINGS,
      ...next,
      soundVolume: clamp01(next.soundVolume, DEFAULT_SOUND_SETTINGS.soundVolume),
      sfxVolume: clamp01(next.sfxVolume, DEFAULT_SOUND_SETTINGS.sfxVolume ?? 0.85),
      soundBoost: 1.0,
      musicVolume: clamp01(next.musicVolume, DEFAULT_SOUND_SETTINGS.musicVolume ?? 0.35),
    };
    this.syncBusGains();
    this.syncAmbientLoops();
  }

  public attachGestureListeners(): () => void {
    if (typeof window === 'undefined' || this.gestureHooked) {
      return () => {};
    }
    this.gestureHooked = true;

    const handleGesture = () => {
      this.unlock();
      window.removeEventListener('pointerdown', handleGesture, true);
      window.removeEventListener('keydown', handleGesture, true);
      window.removeEventListener('touchstart', handleGesture, true);
      this.gestureHooked = false;
    };

    window.addEventListener('pointerdown', handleGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleGesture, { capture: true, passive: true });

    if (typeof document !== 'undefined' && !this.visibilityHooked) {
      this.visibilityHooked = true;
      this.visibilityHandler = () => {
        if (document.hidden) {
          this.stopMusicLoop();
          this.stopAmbienceLoop();
          if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
            void Promise.resolve(this.ctx.suspend()).catch(() => {});
          }
        } else {
          if (
            this.unlocked &&
            this.settings.soundEnabled &&
            this.ctx &&
            this.ctx.state === 'suspended' &&
            typeof this.ctx.resume === 'function'
          ) {
            void Promise.resolve(this.ctx.resume()).catch(() => {});
          }
          this.syncAmbientLoops();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    return () => {
      window.removeEventListener('pointerdown', handleGesture, true);
      window.removeEventListener('keydown', handleGesture, true);
      window.removeEventListener('touchstart', handleGesture, true);
      this.gestureHooked = false;
    };
  }

  public detachVisibilityListener(): void {
    if (typeof document !== 'undefined' && this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    this.visibilityHandler = null;
    this.visibilityHooked = false;
  }

  public unlock(): boolean {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void Promise.resolve(ctx.resume()).catch(() => {});
    }
    this.syncAmbientLoops();
    return true;
  }

  public canPlay(cue: SoundCue): boolean {
    if (!this.settings.soundEnabled) return false;
    if (cue === 'pencil_stroke' && !this.settings.pencilSoundEnabled) return false;
    if (this.getEffectiveSfxGain() <= 0.001) return false;
    if (!this.unlocked) return false;
    const hidden = this.deps.isHidden
      ? this.deps.isHidden()
      : typeof document !== 'undefined' && document.hidden;
    if (hidden) return false;
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return false;

    const now = this.deps.nowMs ? this.deps.nowMs() : Date.now();
    const cooldown = CUE_COOLDOWN_MS[cue] ?? 40;
    const prev = this.lastPlayedAt.get(cue) ?? -Infinity;
    if (now - prev < cooldown) return false;

    return true;
  }

  private markPlayed(cue: SoundCue): void {
    const now = this.deps.nowMs ? this.deps.nowMs() : Date.now();
    this.lastPlayedAt.set(cue, now);
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain) return;
    const master = this.settings.soundEnabled ? clamp01(this.settings.soundVolume, 0.65) : 0;
    const sfx = clamp01(this.settings.sfxVolume, 0.85);
    const music = this.settings.musicEnabled ? clamp01(this.settings.musicVolume, 0.35) * 0.65 : 0;
    try {
      this.masterGain.gain.setValueAtTime(master, this.ctx.currentTime);
      this.sfxGain.gain.setValueAtTime(sfx, this.ctx.currentTime);
      this.boostGain?.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.musicGain?.gain.setValueAtTime(music, this.ctx.currentTime);
    } catch {
      this.masterGain.gain.value = master;
      this.sfxGain.gain.value = sfx;
      if (this.boostGain) this.boostGain.gain.value = 1.0;
      if (this.musicGain) this.musicGain.gain.value = music;
    }
  }

  private ensureMusicBus(ctx: AudioContext): AudioNode | null {
    if (!this.masterGain) return null;
    if (!this.musicGain) {
      const bus = ctx.createGain();
      bus.connect(this.masterGain);
      this.musicGain = bus;
      this.syncBusGains();
    }
    return this.musicGain;
  }

  private isDocumentHidden(): boolean {
    return this.deps.isHidden
      ? this.deps.isHidden()
      : typeof document !== 'undefined' && document.hidden;
  }

  public syncAmbientLoops(): void {
    const canRun =
      this.unlocked &&
      this.settings.soundEnabled &&
      !this.isDocumentHidden() &&
      typeof window !== 'undefined';

    if (canRun && this.settings.musicEnabled && (this.settings.musicVolume ?? 0.35) > 0.01) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }

    if (canRun && this.settings.ambienceEnabled && (this.settings.soundVolume ?? 0.6) > 0.01) {
      this.startAmbienceLoop();
    } else {
      this.stopAmbienceLoop();
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    // Peaceful original fantasy pentatonic harp/chime melody (D minor / F major ambient)
    const melody = [293.66, 349.23, 440, 523.25, 440, 392, 349.23, 329.63, 293.66, 440, 587.33, 523.25];
    const playStep = () => {
      if (!this.unlocked || !this.settings.soundEnabled || !this.settings.musicEnabled || this.isDocumentHidden()) {
        this.stopMusicLoop();
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx) return;
      const bus = this.ensureMusicBus(ctx);
      if (!bus) return;
      const note = melody[this.musicStep % melody.length];
      this.playTone(ctx, bus, {
        type: 'sine',
        freqStart: note,
        duration: 1.45,
        peak: 0.14,
        attack: 0.08,
      });
      if (this.musicStep % 4 === 0) {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freqStart: note / 2,
          duration: 3.1,
          peak: 0.08,
          attack: 0.35,
        });
      }
      this.musicStep += 1;
    };
    playStep();
    this.musicTimer = window.setInterval(playStep, 1650);
  }

  public stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
    }
    this.musicTimer = null;
  }

  private startAmbienceLoop(): void {
    if (this.ambienceTimer !== null || typeof window === 'undefined') return;
    const playGust = () => {
      if (!this.unlocked || !this.settings.soundEnabled || !this.settings.ambienceEnabled || this.isDocumentHidden()) {
        this.stopAmbienceLoop();
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx) return;
      const bus = this.ensureMusicBus(ctx);
      if (!bus) return;
      // Soft distant wind & night castle shimmer chime
      this.playFilteredNoise(ctx, bus, this.swooshBuffer, {
        freqStart: 280,
        freqEnd: 560,
        q: 0.6,
        duration: 2.2,
        peak: 0.045,
      });
      if (Math.random() > 0.55) {
        const chimes = [783.99, 880, 1046.5, 1174.66];
        const freq = chimes[Math.floor(Math.random() * chimes.length)];
        this.playTone(ctx, bus, {
          type: 'sine',
          freqStart: freq,
          duration: 1.1,
          peak: 0.032,
          attack: 0.12,
        });
      }
    };
    playGust();
    this.ambienceTimer = window.setInterval(playGust, 4200);
  }

  public stopAmbienceLoop(): void {
    if (this.ambienceTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.ambienceTimer);
    }
    this.ambienceTimer = null;
  }

  private ensureContext(): AudioContext | null {
    if (!this.unlocked) return null;
    try {
      if (!this.ctx) {
        if (this.deps.createContext) {
          this.ctx = this.deps.createContext();
        } else if (typeof window !== 'undefined') {
          const AudioCtx = (window.AudioContext ||
            (window as unknown as { webkitAudioContext?: AudioContextConstructor })
              .webkitAudioContext) as AudioContextConstructor | undefined;
          if (!AudioCtx) return null;
          // Request interactive low-latency playback hint on supported Android/WebKit browsers
          try {
            this.ctx = new (AudioCtx as unknown as new (opts?: AudioContextOptions) => AudioContext)({
              latencyHint: 'interactive',
            });
          } catch {
            this.ctx = new AudioCtx();
          }
        }
        if (!this.ctx) return null;
        this.buildAudioGraph(this.ctx);
        this.prewarmBuffers(this.ctx);
      }

      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void Promise.resolve(this.ctx.resume()).catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildAudioGraph(ctx: AudioContext): void {
    const sfx = ctx.createGain();
    const master = ctx.createGain();
    const boost = ctx.createGain();

    let destinationNode: AudioNode = ctx.destination;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      try {
        const comp = ctx.createDynamicsCompressor();
        // Clean transparent safety peak limiter (zero saturation or harsh pumping)
        comp.threshold.setValueAtTime(-3, ctx.currentTime);
        comp.knee.setValueAtTime(10, ctx.currentTime);
        comp.ratio.setValueAtTime(14, ctx.currentTime);
        comp.attack.setValueAtTime(0.002, ctx.currentTime);
        comp.release.setValueAtTime(0.08, ctx.currentTime);
        comp.connect(ctx.destination);
        destinationNode = comp;
      } catch {
        destinationNode = ctx.destination;
      }
    }

    sfx.connect(master);
    master.connect(boost);
    boost.connect(destinationNode);

    this.sfxGain = sfx;
    this.masterGain = master;
    this.boostGain = boost;
    this.outputNode = sfx;
    this.syncBusGains();
  }

  private prewarmBuffers(ctx: AudioContext): void {
    if (typeof ctx.createBuffer !== 'function') return;
    const sampleRate = ctx.sampleRate || 44100;
    const rand = mulberry32(0xde40ca57);

    // 1. Textured paper-grain pencil stroke buffer (130ms)
    if (!this.pencilBuffer) {
      const len = Math.max(1, Math.floor(sampleRate * 0.13));
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.sin(Math.PI * t) * (0.72 + 0.28 * Math.sin(t * 42));
        const white = rand() * 2 - 1;
        lastOut = (lastOut + 0.08 * white) / 1.08;
        data[i] = (white * 0.4 + lastOut * 1.3) * env;
      }
      this.pencilBuffer = buf;
    }

    // 2. Smooth airy paper-swoosh buffer (140ms) for flips, slides, and reveals
    if (!this.swooshBuffer) {
      const len = Math.max(1, Math.floor(sampleRate * 0.14));
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      let smooth = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(Math.sin(Math.PI * t), 1.35);
        const white = rand() * 2 - 1;
        smooth = smooth * 0.72 + white * 0.28;
        data[i] = smooth * env;
      }
      this.swooshBuffer = buf;
    }

    // 3. Subtle, dry natural hairline glass micro-crack buffer (75ms)
    // Immediate gentle onset tick + 2 tiny stress snaps — zero shatter tail, zero boom, zero ringing.
    if (!this.glassCrackBuffer) {
      const len = Math.max(1, Math.floor(sampleRate * 0.075));
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      const snaps = [0.0, 0.006, 0.019];
      let prevNoise = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const sec = i / sampleRate;
        const white = rand() * 2 - 1;
        // Mild bandpass texture: crisp material edge without harsh metallic hiss
        const hp = white - prevNoise * 0.65;
        prevNoise = white;
        lp = lp * 0.38 + hp * 0.62;

        let snapEnv = 0;
        for (let s = 0; s < snaps.length; s++) {
          const dt = sec - snaps[s];
          if (dt >= 0) {
            const amp = s === 0 ? 0.95 : s === 1 ? 0.48 : 0.24;
            const decay = s === 0 ? 0.0038 : 0.0052;
            const attack = dt < 0.0007 ? dt / 0.0007 : 1;
            snapEnv += amp * attack * Math.exp(-dt / decay);
          }
        }
        // Smooth tail taper down to 0 so playback never clicks on stop
        const tailFade = sec > 0.055 ? Math.max(0, (0.075 - sec) / 0.02) : 1;
        data[i] = Math.max(-0.92, Math.min(0.92, lp * snapEnv * tailFade));
      }
      this.glassCrackBuffer = buf;
    }

    // 4. Ultra-crisp tactile tap micro-transient (12ms) for instant button/dot clicks
    if (!this.clickBuffer) {
      const len = Math.max(1, Math.floor(sampleRate * 0.012));
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.exp(-t * 9.5);
        data[i] = (rand() * 2 - 1) * 0.45 * env + Math.sin(2 * Math.PI * 1400 * (i / sampleRate)) * 0.55 * env;
      }
      this.clickBuffer = buf;
    }
  }

  private getOutputContext(cue: SoundCue): { ctx: AudioContext; out: AudioNode; startPerf: number } | null {
    const startPerf = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
    if (!this.canPlay(cue)) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.outputNode) return null;
    this.markPlayed(cue);
    return { ctx, out: this.outputNode, startPerf };
  }

  private recordScheduleLatency(cue: SoundCue, startPerf: number): void {
    const endPerf = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
    const latency = Math.max(0, endPerf - startPerf);
    this.timingHistory.push({
      cue,
      scheduleLatencyMs: Number(latency.toFixed(3)),
      atMs: Date.now(),
    });
    if (this.timingHistory.length > 48) {
      this.timingHistory.shift();
    }
  }

  private playBufferDirect(
    ctx: AudioContext,
    out: AudioNode,
    buffer: AudioBuffer | null,
    opts: { peak?: number; delay?: number; rate?: number; duration?: number }
  ): void {
    if (!buffer) return;
    try {
      const now = ctx.currentTime + (opts.delay ?? 0);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      if (opts.rate && opts.rate !== 1 && src.playbackRate) {
        src.playbackRate.setValueAtTime(opts.rate, now);
      }
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.01, opts.peak ?? 0.5), now);
      src.connect(gain);
      gain.connect(out);
      this.trackVoice(src);
      src.start(now);
      if (opts.duration) {
        src.stop(now + opts.duration);
      }
    } catch {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }
  }

  private trackVoice(node: AudioScheduledSourceNode): void {
    this.activeVoices += 1;
    node.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  private playTone(
    ctx: AudioContext,
    out: AudioNode,
    opts: {
      type?: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      delay?: number;
      duration: number;
      peak?: number;
      attack?: number;
    }
  ): void {
    try {
      const now = ctx.currentTime + (opts.delay ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const attack = Math.min(opts.attack ?? 0.008, opts.duration * 0.4);
      const peak = Math.max(0.005, opts.peak ?? 0.14);

      osc.type = opts.type ?? 'sine';
      osc.frequency.setValueAtTime(opts.freqStart, now);
      if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

      osc.connect(gain);
      gain.connect(out);
      this.trackVoice(osc);
      osc.start(now);
      osc.stop(now + opts.duration + 0.015);
    } catch {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }
  }

  private playFilteredNoise(
    ctx: AudioContext,
    out: AudioNode,
    buffer: AudioBuffer | null,
    opts: {
      freqStart: number;
      freqEnd?: number;
      q?: number;
      duration: number;
      peak?: number;
      delay?: number;
    }
  ): void {
    if (!buffer) return;
    try {
      const now = ctx.currentTime + (opts.delay ?? 0);
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(opts.freqStart, now);
      if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(120, opts.freqEnd), now + opts.duration);
      }
      filter.Q.setValueAtTime(opts.q ?? 1.4, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(opts.peak ?? 0.14, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      this.trackVoice(src);
      src.start(now);
      src.stop(now + opts.duration + 0.01);
    } catch {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }
  }

  // ==================== Common UI Sounds ====================

  public playUiClick(): void {
    const audio = this.getOutputContext('ui_click');
    if (!audio) return;
    // Ultra-low-latency crisp glass tap
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 960,
      freqEnd: 620,
      duration: 0.044,
      peak: 0.42,
      attack: 0.002,
    });
    this.recordScheduleLatency('ui_click', audio.startPerf);
  }

  public playOptionSelect(): void {
    const audio = this.getOutputContext('option_select');
    if (!audio) return;
    // Clean tactile digital click
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 700,
      freqEnd: 980,
      duration: 0.048,
      peak: 0.38,
      attack: 0.002,
    });
    this.recordScheduleLatency('option_select', audio.startPerf);
  }

  public playCardSelect(): void {
    const audio = this.getOutputContext('card_select');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 640,
      freqEnd: 980,
      duration: 0.062,
      peak: 0.4,
      attack: 0.003,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 1280,
      freqEnd: 1320,
      delay: 0.025,
      duration: 0.055,
      peak: 0.22,
      attack: 0.003,
    });
    this.recordScheduleLatency('card_select', audio.startPerf);
  }

  public playGameOpen(): void {
    const audio = this.getOutputContext('game_open');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 650,
      freqEnd: 1800,
      q: 1.2,
      duration: 0.12,
      peak: 0.34,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 440,
      freqEnd: 659.25,
      duration: 0.14,
      peak: 0.46,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 659.25,
      freqEnd: 880,
      delay: 0.06,
      duration: 0.15,
      peak: 0.4,
    });
    this.recordScheduleLatency('game_open', audio.startPerf);
  }

  public playBackNav(): void {
    const audio = this.getOutputContext('back_nav');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 560,
      freqEnd: 370,
      duration: 0.08,
      peak: 0.38,
      attack: 0.003,
    });
    this.recordScheduleLatency('back_nav', audio.startPerf);
  }

  public playTabSwitch(): void {
    const audio = this.getOutputContext('tab_switch');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 540,
      freqEnd: 740,
      duration: 0.052,
      peak: 0.36,
      attack: 0.003,
    });
    this.recordScheduleLatency('tab_switch', audio.startPerf);
  }

  public playMenuOpen(): void {
    const audio = this.getOutputContext('menu_open');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 800,
      freqEnd: 1600,
      q: 1.3,
      duration: 0.09,
      peak: 0.28,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 520,
      freqEnd: 780,
      duration: 0.082,
      peak: 0.38,
    });
    this.recordScheduleLatency('menu_open', audio.startPerf);
  }

  public playMenuClose(): void {
    const audio = this.getOutputContext('menu_close');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 640,
      freqEnd: 430,
      duration: 0.075,
      peak: 0.34,
    });
    this.recordScheduleLatency('menu_close', audio.startPerf);
  }

  public playToggle(enabled: boolean): void {
    const cue: SoundCue = enabled ? 'toggle_on' : 'toggle_off';
    if (enabled) this.unlocked = true;
    const audio = this.getOutputContext(cue);
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: enabled ? 520 : 660,
      freqEnd: enabled ? 860 : 440,
      duration: 0.068,
      peak: 0.4,
    });
    this.recordScheduleLatency(cue, audio.startPerf);
  }

  public playNotification(): void {
    const audio = this.getOutputContext('notification');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 659.25,
      duration: 0.12,
      peak: 0.44,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 987.77,
      delay: 0.07,
      duration: 0.17,
      peak: 0.44,
    });
    this.recordScheduleLatency('notification', audio.startPerf);
  }

  public playConfirm(): void {
    const audio = this.getOutputContext('confirm');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 587.33,
      freqEnd: 880,
      duration: 0.092,
      peak: 0.44,
    });
    this.recordScheduleLatency('confirm', audio.startPerf);
  }

  public playPlayerConnect(): void {
    const audio = this.getOutputContext('player_connect');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 523.25,
      duration: 0.095,
      peak: 0.4,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 783.99,
      delay: 0.055,
      duration: 0.16,
      peak: 0.42,
    });
    this.recordScheduleLatency('player_connect', audio.startPerf);
  }

  public playRoomJoin(): void {
    const audio = this.getOutputContext('room_join');
    if (!audio) return;
    [493.88, 659.25, 987.77].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.05,
        duration: 0.16,
        peak: 0.42,
      });
    });
    this.recordScheduleLatency('room_join', audio.startPerf);
  }

  public playTurnChange(): void {
    const audio = this.getOutputContext('turn_change');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 620,
      freqEnd: 860,
      duration: 0.08,
      peak: 0.36,
      attack: 0.003,
    });
    this.recordScheduleLatency('turn_change', audio.startPerf);
  }

  public playLose(): void {
    const audio = this.getOutputContext('lose');
    if (!audio) return;
    [392, 349.23, 293.66].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq * 0.96,
        delay: idx * 0.09,
        duration: 0.24,
        peak: 0.42,
        attack: 0.006,
      });
    });
    this.recordScheduleLatency('lose', audio.startPerf);
  }

  // ==================== Individual Game & Tabletop Sounds ====================

  public playTap(): void {
    const audio = this.getOutputContext('tap');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 780,
      freqEnd: 520,
      duration: 0.054,
      peak: 0.44,
      attack: 0.002,
    });
    this.recordScheduleLatency('tap', audio.startPerf);
  }

  public playDigitClick(): void {
    const audio = this.getOutputContext('digit_click');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 1040,
      freqEnd: 840,
      duration: 0.034,
      peak: 0.34,
      attack: 0.002,
    });
    this.recordScheduleLatency('digit_click', audio.startPerf);
  }

  public playPencilStroke(): void {
    const audio = this.getOutputContext('pencil_stroke');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.pencilBuffer, {
      freqStart: 1850,
      freqEnd: 2250,
      q: 1.6,
      duration: 0.13,
      peak: 0.56,
    });
    this.recordScheduleLatency('pencil_stroke', audio.startPerf);
  }

  public playPencilDraw(intensity = 0.7): void {
    const audio = this.getOutputContext('pencil_stroke');
    if (!audio) return;
    const clamped = Math.max(0.25, Math.min(1, intensity));
    this.playFilteredNoise(audio.ctx, audio.out, this.pencilBuffer, {
      freqStart: 1450 + clamped * 450,
      freqEnd: 2100 + clamped * 550,
      q: 1.35,
      duration: 0.13 + clamped * 0.14,
      peak: 0.44 * clamped,
    });
    this.playFilteredNoise(audio.ctx, audio.out, this.pencilBuffer, {
      freqStart: 1650 + clamped * 320,
      freqEnd: 2350,
      q: 1.6,
      delay: 0.11,
      duration: 0.14,
      peak: 0.34 * clamped,
    });
    this.recordScheduleLatency('pencil_stroke', audio.startPerf);
  }

  public playBoxClaim(): void {
    const audio = this.getOutputContext('box_claim');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 587.33,
      freqEnd: 620,
      duration: 0.11,
      peak: 0.48,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 880,
      freqEnd: 920,
      delay: 0.05,
      duration: 0.16,
      peak: 0.48,
    });
    this.recordScheduleLatency('box_claim', audio.startPerf);
  }

  public playCardFlip(): void {
    const audio = this.getOutputContext('card_flip');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 1100,
      freqEnd: 2400,
      q: 1.1,
      duration: 0.085,
      peak: 0.36,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 600,
      freqEnd: 780,
      delay: 0.015,
      duration: 0.052,
      peak: 0.32,
    });
    this.recordScheduleLatency('card_flip', audio.startPerf);
  }

  public playMatchPop(): void {
    const audio = this.getOutputContext('match_pop');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 460,
      freqEnd: 920,
      duration: 0.082,
      peak: 0.46,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 920,
      freqEnd: 1174.66,
      delay: 0.045,
      duration: 0.11,
      peak: 0.42,
    });
    this.recordScheduleLatency('match_pop', audio.startPerf);
  }

  public playBubblePop(): void {
    const audio = this.getOutputContext('bubble_pop');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 380,
      freqEnd: 760,
      duration: 0.068,
      peak: 0.42,
      attack: 0.003,
    });
    this.recordScheduleLatency('bubble_pop', audio.startPerf);
  }

  public playTileSlide(): void {
    const audio = this.getOutputContext('tile_slide');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 700,
      freqEnd: 1450,
      q: 1.5,
      duration: 0.078,
      peak: 0.34,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 340,
      freqEnd: 480,
      duration: 0.056,
      peak: 0.3,
    });
    this.recordScheduleLatency('tile_slide', audio.startPerf);
  }

  public playHighTile(): void {
    const audio = this.getOutputContext('high_tile');
    if (!audio) return;
    const notes = [523.25, 659.25, 987.77];
    notes.forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.055,
        duration: 0.18,
        peak: 0.46,
      });
    });
    this.recordScheduleLatency('high_tile', audio.startPerf);
  }

  public playSwoosh(): void {
    const audio = this.getOutputContext('swoosh');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 500,
      freqEnd: 2100,
      q: 1.0,
      duration: 0.13,
      peak: 0.42,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 360,
      freqEnd: 640,
      duration: 0.12,
      peak: 0.36,
    });
    this.recordScheduleLatency('swoosh', audio.startPerf);
  }

  public playSuccess(): void {
    const audio = this.getOutputContext('success');
    if (!audio) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.055,
        duration: 0.19,
        peak: 0.46,
      });
    });
    this.recordScheduleLatency('success', audio.startPerf);
  }

  public playSoftFail(): void {
    const audio = this.getOutputContext('soft_fail');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 330,
      freqEnd: 245,
      duration: 0.12,
      peak: 0.42,
      attack: 0.006,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 245,
      freqEnd: 210,
      delay: 0.06,
      duration: 0.14,
      peak: 0.38,
      attack: 0.006,
    });
    this.recordScheduleLatency('soft_fail', audio.startPerf);
  }

  public playDraw(): void {
    const audio = this.getOutputContext('draw');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 440,
      duration: 0.12,
      peak: 0.42,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 523.25,
      delay: 0.08,
      duration: 0.16,
      peak: 0.4,
    });
    this.recordScheduleLatency('draw', audio.startPerf);
  }

  public playRoundComplete(): void {
    const audio = this.getOutputContext('round_complete');
    if (!audio) return;
    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.06,
        duration: 0.2,
        peak: 0.44,
      });
    });
    this.recordScheduleLatency('round_complete', audio.startPerf);
  }

  public playBingoBall(): void {
    const audio = this.getOutputContext('bingo_ball');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 720,
      freqEnd: 460,
      duration: 0.075,
      peak: 0.44,
      attack: 0.003,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 960,
      delay: 0.025,
      duration: 0.06,
      peak: 0.28,
      attack: 0.003,
    });
    this.recordScheduleLatency('bingo_ball', audio.startPerf);
  }

  public playLineComplete(): void {
    const audio = this.getOutputContext('line_complete');
    if (!audio) return;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.045,
        duration: 0.18,
        peak: 0.44,
      });
    });
    this.recordScheduleLatency('line_complete', audio.startPerf);
  }

  public playVictory(): void {
    const audio = this.getOutputContext('victory');
    if (!audio) return;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: i * 0.065,
        duration: 0.32,
        peak: 0.48,
      });
    });
    this.recordScheduleLatency('victory', audio.startPerf);
  }

  // ==================== Fantasy World & Enhanced Gameplay Cues ====================

  public playDotSelect(): void {
    const audio = this.getOutputContext('dot_select');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 880,
      freqEnd: 1174.66,
      duration: 0.055,
      peak: 0.28,
      attack: 0.003,
    });
    this.recordScheduleLatency('dot_select', audio.startPerf);
  }

  public playLineEnergy(): void {
    const audio = this.getOutputContext('line_energy');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 520,
      freqEnd: 1046.5,
      duration: 0.14,
      peak: 0.095,
    });
  }

  public playXDraw(): void {
    const audio = this.getOutputContext('x_draw');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 420,
      freqEnd: 290,
      duration: 0.08,
      peak: 0.12,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 620,
      freqEnd: 460,
      delay: 0.045,
      duration: 0.075,
      peak: 0.08,
    });
  }

  public playODraw(): void {
    const audio = this.getOutputContext('o_draw');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 540,
      freqEnd: 780,
      duration: 0.11,
      peak: 0.11,
    });
  }

  public playDragonWing(): void {
    const audio = this.getOutputContext('dragon_wing');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 220,
      freqEnd: 640,
      q: 0.9,
      duration: 0.22,
      peak: 0.16,
    });
  }

  public playDragonBreath(): void {
    const audio = this.getOutputContext('dragon_breath');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 420,
      freqEnd: 1500,
      q: 0.85,
      duration: 0.28,
      peak: 0.16,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 165,
      freqEnd: 110,
      duration: 0.26,
      peak: 0.08,
    });
  }

  public playPortalOpen(): void {
    const audio = this.getOutputContext('portal_open');
    if (!audio) return;
    [329.63, 493.88, 659.25, 987.77].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sine',
        freqStart: freq * 0.94,
        freqEnd: freq,
        delay: idx * 0.045,
        duration: 0.22,
        peak: 0.09,
      });
    });
  }

  public playMagicSpell(): void {
    const audio = this.getOutputContext('magic_spell');
    if (!audio) return;
    [659.25, 880, 1318.5].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.04,
        duration: 0.16,
        peak: 0.095,
      });
    });
  }

  public playLightning(): void {
    const audio = this.getOutputContext('lightning');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 2200,
      freqEnd: 460,
      q: 0.9,
      duration: 0.18,
      peak: 0.16,
    });
  }

  public playCrystalActivate(): void {
    const audio = this.getOutputContext('crystal_activate');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 1046.5,
      freqEnd: 1396.91,
      duration: 0.2,
      peak: 0.1,
    });
  }

  public playCrystalTinkle(): void {
    const audio = this.getOutputContext('crystal_tinkle');
    if (!audio) return;
    // Delicate, airy two-partial glass tinkle (never harsh or shattering)
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 2349.32,
      freqEnd: 2489.02,
      duration: 0.17,
      peak: 0.1,
      attack: 0.004,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 3520,
      freqEnd: 3322.44,
      delay: 0.024,
      duration: 0.14,
      peak: 0.065,
      attack: 0.005,
    });
  }

  public playGlassCrack(): void {
    const audio = this.getOutputContext('glass_crack');
    if (!audio) return;
    // Single prewarmed dry micro-crack buffer: immediate onset, subtle natural texture,
    // no shatter debris, no ringing bells, no explosion or reverb.
    this.playBufferDirect(audio.ctx, audio.out, this.glassCrackBuffer, {
      peak: 0.34,
      rate: 0.97 + Math.random() * 0.08,
      duration: 0.075,
    });
    this.recordScheduleLatency('glass_crack', audio.startPerf);
  }

  public playTreasureUnlock(): void {
    const audio = this.getOutputContext('treasure_unlock');
    if (!audio) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.05,
        duration: 0.22,
        peak: 0.11,
      });
    });
  }

  public playLoadingDone(): void {
    const audio = this.getOutputContext('loading_done');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 587.33,
      duration: 0.12,
      peak: 0.09,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 880,
      delay: 0.07,
      duration: 0.18,
      peak: 0.1,
    });
  }

  public playAchievement(): void {
    const audio = this.getOutputContext('achievement');
    if (!audio) return;
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.055,
        duration: 0.24,
        peak: 0.12,
      });
    });
  }

  public playFireWhoosh(): void {
    const audio = this.getOutputContext('fire_whoosh');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 600,
      freqEnd: 240,
      q: 0.9,
      duration: 0.2,
      peak: 0.15,
    });
  }

  // ==================== Three-Tier Exclusive Audio Suites ====================

  public playFounderEntrance(): void {
    const audio = this.getOutputContext('founder_entrance');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 180,
      freqEnd: 820,
      q: 0.8,
      duration: 0.36,
      peak: 0.18,
    });
    [110, 164.81, 220, 329.63].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sawtooth',
        freqStart: freq,
        freqEnd: freq * 1.02,
        delay: idx * 0.08,
        duration: 0.42,
        peak: 0.075,
        attack: 0.02,
      });
    });
  }

  public playFounderReveal(): void {
    const audio = this.getOutputContext('founder_reveal');
    if (!audio) return;
    [146.83, 220, 293.66, 440, 587.33].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.06,
        duration: 0.38,
        peak: 0.11,
      });
    });
  }

  public playCrownActivate(): void {
    const audio = this.getOutputContext('crown_activate');
    if (!audio) return;
    [587.33, 880, 1174.66, 1760].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.045,
        duration: 0.24,
        peak: 0.1,
      });
    });
  }

  public playFounderVictory(): void {
    const audio = this.getOutputContext('founder_victory');
    if (!audio) return;
    const anthem = [146.83, 220, 293.66, 369.99, 440, 587.33, 880];
    anthem.forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: idx < 3 ? 'sawtooth' : 'triangle',
        freqStart: freq,
        delay: idx * 0.07,
        duration: 0.46,
        peak: idx < 3 ? 0.065 : 0.11,
        attack: 0.015,
      });
    });
  }

  public playFounderCelebration(): void {
    const audio = this.getOutputContext('founder_celebration');
    if (!audio) return;
    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.055,
        duration: 0.28,
        peak: 0.11,
      });
    });
  }

  public playFounderProfile(): void {
    const audio = this.getOutputContext('founder_profile');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 220,
      freqEnd: 440,
      duration: 0.22,
      peak: 0.1,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 659.25,
      delay: 0.08,
      duration: 0.24,
      peak: 0.09,
    });
  }

  public playVipEntrance(): void {
    const audio = this.getOutputContext('vip_entrance');
    if (!audio) return;
    [392, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.065,
        duration: 0.3,
        peak: 0.11,
      });
    });
  }

  public playVipVictory(): void {
    const audio = this.getOutputContext('vip_victory');
    if (!audio) return;
    [392, 493.88, 587.33, 783.99, 987.77].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.06,
        duration: 0.34,
        peak: 0.12,
      });
    });
  }

  public playPlayerEntrance(): void {
    const audio = this.getOutputContext('player_entrance');
    if (!audio) return;
    [329.63, 440, 587.33].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'sine',
        freqStart: freq,
        delay: idx * 0.06,
        duration: 0.22,
        peak: 0.09,
      });
    });
  }

  public playPlayerVictory(): void {
    const audio = this.getOutputContext('player_victory');
    if (!audio) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: 'triangle',
        freqStart: freq,
        delay: idx * 0.055,
        duration: 0.26,
        peak: 0.11,
      });
    });
  }

  public playTierEvent(
    tier: 'founder' | 'vip' | 'player',
    event: 'entrance' | 'victory' | 'profile' | 'reveal' | 'crown'
  ): void {
    if (event === 'crown') {
      if (tier === 'founder') this.playCrownActivate();
      else if (tier === 'vip') this.playMagicSpell();
      else this.playCrystalActivate();
      return;
    }
    if (event === 'reveal') {
      if (tier === 'founder') this.playFounderReveal();
      else if (tier === 'vip') this.playVipEntrance();
      else this.playPortalOpen();
      return;
    }
    if (event === 'profile') {
      if (tier === 'founder') this.playFounderProfile();
      else if (tier === 'vip') this.playMagicSpell();
      else this.playOptionSelect();
      return;
    }
    if (event === 'victory') {
      if (tier === 'founder') this.playFounderVictory();
      else if (tier === 'vip') this.playVipVictory();
      else this.playPlayerVictory();
      return;
    }
    // entrance
    if (tier === 'founder') this.playFounderEntrance();
    else if (tier === 'vip') this.playVipEntrance();
    else this.playPlayerEntrance();
  }

  // ==================== Cinematic Intro Audio Suite ====================

  public playIntroWind(): void {
    const audio = this.getOutputContext('intro_wind');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 240,
      freqEnd: 520,
      q: 0.7,
      duration: 1.4,
      peak: 0.085,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: 110,
      freqEnd: 98,
      duration: 1.8,
      peak: 0.055,
      attack: 0.35,
    });
  }

  public playIntroDragonArrive(): void {
    const audio = this.getOutputContext('intro_dragon_arrive');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 160,
      freqEnd: 740,
      q: 0.85,
      duration: 0.42,
      peak: 0.16,
    });
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 200,
      freqEnd: 620,
      q: 0.9,
      delay: 0.48,
      duration: 0.36,
      peak: 0.12,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 92,
      freqEnd: 73.42,
      duration: 0.7,
      peak: 0.11,
      attack: 0.06,
    });
  }

  public playIntroAwaken(): void {
    const audio = this.getOutputContext('intro_awaken');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'sawtooth',
      freqStart: 73.42,
      freqEnd: 146.83,
      duration: 0.85,
      peak: 0.06,
      attack: 0.12,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 220,
      freqEnd: 293.66,
      delay: 0.18,
      duration: 0.65,
      peak: 0.095,
      attack: 0.05,
    });
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 380,
      freqEnd: 1680,
      q: 0.9,
      delay: 0.25,
      duration: 0.55,
      peak: 0.14,
    });
  }

  public playIntroDotPulse(step = 0): void {
    const audio = this.getOutputContext('intro_dot_pulse');
    if (!audio) return;
    const scale = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const freq = scale[Math.abs(step) % scale.length];
    this.playTone(audio.ctx, audio.out, {
      type: 'sine',
      freqStart: freq,
      freqEnd: freq * 1.015,
      duration: 0.24,
      peak: 0.09,
      attack: 0.01,
    });
  }

  public playIntroLogoReveal(): void {
    const audio = this.getOutputContext('intro_logo_reveal');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 280,
      freqEnd: 1920,
      q: 0.75,
      duration: 0.55,
      peak: 0.15,
    });
    const chord = [146.83, 220, 293.66, 369.99, 440, 587.33];
    chord.forEach((freq, idx) => {
      this.playTone(audio.ctx, audio.out, {
        type: idx < 2 ? 'sawtooth' : 'triangle',
        freqStart: freq,
        delay: idx * 0.045,
        duration: 0.9,
        peak: idx < 2 ? 0.055 : 0.1,
        attack: 0.04,
      });
    });
  }

  public playDragonHeavyBreath(): void {
    const audio = this.getOutputContext('dragon_breath');
    if (!audio) return;
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 180,
      freqEnd: 460,
      q: 0.7,
      duration: 1.05,
      peak: 0.16,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 82,
      freqEnd: 61,
      duration: 0.95,
      peak: 0.09,
      attack: 0.18,
    });
  }

  public playDragonRoar(): void {
    const audio = this.getOutputContext('intro_awaken');
    if (!audio) return;
    // Layered chest rumble + guttural sawtooth growl + roaring wind rush
    this.playTone(audio.ctx, audio.out, {
      type: 'sawtooth',
      freqStart: 118,
      freqEnd: 58,
      duration: 1.45,
      peak: 0.095,
      attack: 0.08,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'sawtooth',
      freqStart: 174,
      freqEnd: 88,
      delay: 0.04,
      duration: 1.3,
      peak: 0.075,
      attack: 0.1,
    });
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 64,
      freqEnd: 42,
      duration: 1.6,
      peak: 0.14,
      attack: 0.06,
    });
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 420,
      freqEnd: 1380,
      q: 0.65,
      duration: 0.65,
      peak: 0.22,
    });
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 1150,
      freqEnd: 290,
      q: 0.85,
      delay: 0.48,
      duration: 1.15,
      peak: 0.18,
    });
  }

  public playCastleImpact(): void {
    const audio = this.getOutputContext('intro_dot_pulse');
    if (!audio) return;
    this.playTone(audio.ctx, audio.out, {
      type: 'triangle',
      freqStart: 96,
      freqEnd: 38,
      duration: 0.85,
      peak: 0.18,
      attack: 0.015,
    });
    this.playFilteredNoise(audio.ctx, audio.out, this.swooshBuffer, {
      freqStart: 320,
      freqEnd: 120,
      q: 0.65,
      duration: 0.72,
      peak: 0.12,
    });
  }

  // ==================== Legacy Aliases ====================

  public playMovePop(): void {
    this.playBubblePop();
  }

  public playReveal(): void {
    this.playSwoosh();
  }

  public playError(): void {
    this.playSoftFail();
  }
}

export const soundEngine = new SoundEngine();
