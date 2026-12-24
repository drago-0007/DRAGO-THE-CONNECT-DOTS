import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsView } from '../src/components/SettingsView.tsx';
import { DEFAULT_SOUND_SETTINGS, SoundEngine } from '../src/utils/sound.ts';

function createMockAudioContext() {
  let oscCount = 0;
  let bufferSourceCount = 0;
  let bufferCreateCount = 0;
  const gainNodes: Array<{ gain: { value: number; setValueAtTime: (v: number) => void } }> = [];

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });

  const compressorParams: Record<string, number> = {};
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 44100,
    destination: { connect() {} },
    resume: () => Promise.resolve(),
    createGain() {
      const node = { gain: makeParam(1), connect() {} };
      gainNodes.push(node);
      return node;
    },
    createDynamicsCompressor() {
      const makeCompParam = (key: string, initial: number) => ({
        value: initial,
        setValueAtTime(v: number) {
          this.value = v;
          compressorParams[key] = v;
        },
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
      });
      return {
        threshold: makeCompParam('threshold', -14),
        knee: makeCompParam('knee', 18),
        ratio: makeCompParam('ratio', 6),
        attack: makeCompParam('attack', 0.004),
        release: makeCompParam('release', 0.12),
        connect() {},
      };
    },
    createOscillator() {
      oscCount += 1;
      return {
        type: 'sine',
        frequency: makeParam(440),
        onended: null as (() => void) | null,
        connect() {},
        start() {},
        stop() {
          if (this.onended) this.onended();
        },
      };
    },
    createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: makeParam(1000),
        Q: makeParam(1.4),
        connect() {},
      };
    },
    createBuffer(_ch: number, len: number) {
      bufferCreateCount += 1;
      const arr = new Float32Array(len);
      return {
        getChannelData: () => arr,
      };
    },
    createBufferSource() {
      bufferSourceCount += 1;
      return {
        buffer: null,
        onended: null as (() => void) | null,
        connect() {},
        start() {},
        stop() {
          if (this.onended) this.onended();
        },
      };
    },
  };

  return {
    ctx: ctx as unknown as AudioContext,
    stats: () => ({ oscCount, bufferSourceCount, bufferCreateCount, gainNodes, compressorParams }),
  };
}

describe('Interactive Sound-Effect System', () => {
  it('blocks audio before user gesture unlock and respects hidden/muted states', () => {
    const mock = createMockAudioContext();
    let hidden = false;
    let now = 1000;

    const engine = new SoundEngine({
      createContext: () => mock.ctx,
      nowMs: () => now,
      isHidden: () => hidden,
    });

    // Before unlock, nothing should create AudioContext or play
    expect(engine.isUnlocked()).toBe(false);
    expect(engine.canPlay('ui_click')).toBe(false);
    engine.playUiClick();
    expect(mock.stats().oscCount).toBe(0);

    // Unlock via gesture
    expect(engine.unlock()).toBe(true);
    expect(engine.isUnlocked()).toBe(true);
    expect(mock.stats().bufferCreateCount).toBe(2); // Prewarmed pencil + swoosh buffers once

    engine.playUiClick();
    expect(mock.stats().oscCount).toBe(1);

    // Hidden document blocks playback
    hidden = true;
    now += 500;
    expect(engine.canPlay('tab_switch')).toBe(false);
    engine.playTabSwitch();
    expect(mock.stats().oscCount).toBe(1);

    // Master mute silences ALL cues including pencil strokes
    hidden = false;
    engine.updateSettings({ ...DEFAULT_SOUND_SETTINGS, soundEnabled: false });
    expect(engine.getEffectiveSfxGain()).toBe(0);
    expect(engine.canPlay('pencil_stroke')).toBe(false);
    expect(engine.canPlay('victory')).toBe(false);
    engine.playPencilStroke();
    engine.playVictory();
    expect(mock.stats().oscCount).toBe(1);
    expect(mock.stats().bufferSourceCount).toBe(0);

    // Pencil mute silences pencil strokes only while allowing UI/game pops
    engine.updateSettings({
      ...DEFAULT_SOUND_SETTINGS,
      soundEnabled: true,
      pencilSoundEnabled: false,
    });
    expect(engine.canPlay('pencil_stroke')).toBe(false);
    expect(engine.canPlay('match_pop')).toBe(true);
  });

  it('scales master and SFX volumes cleanly and throttles rapid duplicate triggers', () => {
    const mock = createMockAudioContext();
    let now = 2000;

    const engine = new SoundEngine({
      createContext: () => mock.ctx,
      nowMs: () => now,
      isHidden: () => false,
    });
    engine.unlock();
    engine.updateSettings({
      ...DEFAULT_SOUND_SETTINGS,
      soundEnabled: true,
      soundVolume: 0.5,
      sfxVolume: 0.8,
    });

    expect(engine.getEffectiveSfxGain()).toBeCloseTo(0.4, 5);
    const gains = mock.stats().gainNodes;
    // gains[0] = sfxGain, gains[1] = masterGain (no hidden 0.85 cap)
    expect(gains[0].gain.value).toBeCloseTo(0.8, 5);
    expect(gains[1].gain.value).toBeCloseTo(0.5, 5);
    // Compressor tuned as a safety peak limiter (does not squash normal cues)
    expect(mock.stats().compressorParams.threshold).toBe(-3);
    expect(mock.stats().compressorParams.ratio).toBe(14);

    // Rapid digit click within 28ms cooldown should play only once
    engine.playDigitClick();
    engine.playDigitClick();
    engine.playDigitClick();
    expect(mock.stats().oscCount).toBe(1);

    // After cooldown elapses, digit click plays again
    now += 40;
    engine.playDigitClick();
    expect(mock.stats().oscCount).toBe(2);
  });

  it('plays all UI and 8-game cues cleanly and degrades safely when Web Audio is unavailable', () => {
    const mock = createMockAudioContext();
    let now = 5000;
    const engine = new SoundEngine({
      createContext: () => mock.ctx,
      nowMs: () => {
        now += 1000;
        return now;
      },
      isHidden: () => false,
    });
    engine.unlock();

    // Common UI interactions
    engine.playUiClick();
    engine.playOptionSelect();
    engine.playCardSelect();
    engine.playGameOpen();
    engine.playBackNav();
    engine.playTabSwitch();
    engine.playMenuOpen();
    engine.playMenuClose();
    engine.playToggle(true);
    engine.playNotification();
    engine.playConfirm();

    // All 8 individual games cues
    engine.playTap();
    engine.playDigitClick();
    engine.playCardFlip();
    engine.playMatchPop();
    engine.playBubblePop();
    engine.playTileSlide();
    engine.playHighTile();
    engine.playSwoosh();
    engine.playPencilStroke();
    engine.playBoxClaim();
    engine.playRoundComplete();
    engine.playBingoBall();
    engine.playLineComplete();
    engine.playSuccess();
    engine.playSoftFail();
    engine.playDraw();
    engine.playVictory();

    // Buffers reused without regenerating per stroke/swoosh
    expect(mock.stats().bufferCreateCount).toBe(2);
    expect(mock.stats().oscCount).toBeGreaterThan(20);
    expect(mock.stats().bufferSourceCount).toBe(6); // game_open, menu_open, card_flip, tile_slide, swoosh, pencil_stroke

    // Missing AudioContext in headless/unsupported environment never throws
    const headlessEngine = new SoundEngine({
      createContext: () => null,
      nowMs: () => 100,
      isHidden: () => false,
    });
    expect(() => {
      headlessEngine.unlock();
      headlessEngine.playVictory();
      headlessEngine.playPencilStroke();
    }).not.toThrow();
  });

  it('renders Master Volume and Sound Effects Volume controls in SettingsView', () => {
    const html = renderToStaticMarkup(
      createElement(SettingsView, {
        settings: { ...DEFAULT_SOUND_SETTINGS, soundVolume: 0.6, sfxVolume: 0.85 },
        onChange: () => {},
      })
    );
    expect(html).toContain('Master Volume');
    expect(html).toContain('Sound Effects Volume');
    expect(html).toContain('Interactive Sound Effects');
    expect(html).toContain('Graphite Pencil Stroke Audio');
    expect(html).toContain('Test Sound');
  });

  it('plays mild short glass_crack with cooldown and new multiplayer/outcome cues', () => {
    const mock = createMockAudioContext();
    let now = 10_000;
    const engine = new SoundEngine({
      createContext: () => mock.ctx,
      nowMs: () => now,
      isHidden: () => false,
    });
    engine.unlock();

    engine.playGlassCrack();
    const afterFirstOsc = mock.stats().oscCount;
    const afterFirstBuf = mock.stats().bufferSourceCount;
    expect(afterFirstOsc).toBe(2);
    expect(afterFirstBuf).toBe(1);

    // Rapid second tap inside 120ms cooldown must be deduplicated
    now += 40;
    engine.playGlassCrack();
    expect(mock.stats().oscCount).toBe(afterFirstOsc);
    expect(mock.stats().bufferSourceCount).toBe(afterFirstBuf);

    // After cooldown expires, plays again
    now += 150;
    engine.playGlassCrack();
    expect(mock.stats().oscCount).toBe(afterFirstOsc + 2);

    // New cues
    now += 1000;
    engine.playPlayerConnect();
    now += 1000;
    engine.playRoomJoin();
    now += 1000;
    engine.playTurnChange();
    now += 1000;
    engine.playLose();
    expect(mock.stats().oscCount).toBe(afterFirstOsc + 2 + 2 + 3 + 1 + 3);
  });
});
