import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANIMATION_CATEGORIES,
  getAnimationLibrarySummary,
  getAnimationPreset,
  getAnimationsByCategory,
  getQualityBudget,
  pickContextualAnimation,
  presetToStyle,
} from '../src/utils/animationLibrary.ts';
import { DragoTitleEmblem } from '../src/components/DragoTitleEmblem.tsx';
import { DragonSprite, type DragonVariant } from '../src/components/DragonSystem.tsx';
import { FantasyCharacter, type FantasyCharacterType } from '../src/components/FantasyCharacters.tsx';
import { FantasyFxOverlay, type FantasyEffectKind } from '../src/components/FantasyFxOverlay.tsx';
import { LivingNotebookBackground } from '../src/components/LivingNotebookBackground.tsx';
import { DEFAULT_SOUND_SETTINGS, SoundEngine } from '../src/utils/sound.ts';

function createMockAudioContext() {
  let oscCount = 0;
  let bufferSourceCount = 0;
  let bufferCreateCount = 0;

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });

  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 44100,
    destination: { connect() {} },
    resume: () => Promise.resolve(),
    createGain: () => ({ gain: makeParam(1), connect() {} }),
    createDynamicsCompressor: () => ({
      threshold: makeParam(-14),
      knee: makeParam(18),
      ratio: makeParam(6),
      attack: makeParam(0.004),
      release: makeParam(0.12),
      connect() {},
    }),
    createOscillator: () => {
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
    createBiquadFilter: () => ({
      type: 'bandpass',
      frequency: makeParam(1000),
      Q: makeParam(1.4),
      connect() {},
    }),
    createBuffer: (_ch: number, len: number) => {
      bufferCreateCount += 1;
      const arr = new Float32Array(len);
      return { getChannelData: () => arr };
    },
    createBufferSource: () => {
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
    stats: () => ({ oscCount, bufferSourceCount, bufferCreateCount }),
  };
}

describe('Fantasy World, Animation Library, Sound & Placeholder Upgrade', () => {
  it('provides 1,000+ unique lazy animation presets across all 10 categories with quality budgets', () => {
    const summary = getAnimationLibrarySummary();
    expect(ANIMATION_CATEGORIES).toHaveLength(10);
    expect(summary.totalVariations).toBeGreaterThanOrEqual(1000);
    expect(summary.totalVariations).toBe(1200);

    const seenIds = new Set<string>();
    for (const cat of ANIMATION_CATEGORIES) {
      const list = getAnimationsByCategory(cat);
      expect(list.length).toBe(120);
      for (const preset of list) {
        expect(seenIds.has(preset.id)).toBe(false);
        seenIds.add(preset.id);
      }
    }
    expect(seenIds.size).toBe(1200);

    const dragonPreset = getAnimationPreset('dragon-042');
    expect(dragonPreset).not.toBeNull();
    expect(dragonPreset?.category).toBe('dragon');
    expect(getAnimationPreset('invalid-999')).toBeNull();

    const style = presetToStyle(dragonPreset!);
    expect(style.animationDuration).toMatch(/s$/);

    const contextual = pickContextualAnimation('magical', 15, 'low');
    expect(contextual.intensity).not.toBe('dramatic');

    const low = getQualityBudget('low');
    const med = getQualityBudget('medium');
    const high = getQualityBudget('high');
    expect(low.maxEmbers).toBeLessThan(med.maxEmbers);
    expect(med.maxEmbers).toBeLessThan(high.maxEmbers);
    expect(low.fxBurstParticles).toBeLessThan(med.fxBurstParticles);
    expect(med.fxBurstParticles).toBeLessThan(high.fxBurstParticles);
    expect(low.enableVictoryDragon).toBe(false);
    expect(high.enableVictoryDragon).toBe(true);
  });

  it('registers all 14 new fantasy sound cues, keeps gesture lock, and pauses loops when hidden/muted', () => {
    const mock = createMockAudioContext();
    let hidden = false;
    let now = 5000;

    const engine = new SoundEngine({
      createContext: () => mock.ctx,
      nowMs: () => now,
      isHidden: () => hidden,
    });

    // Gesture lock before unlock
    expect(engine.isUnlocked()).toBe(false);
    engine.playDragonWing();
    engine.playMagicSpell();
    expect(mock.stats().oscCount).toBe(0);
    expect(mock.stats().bufferCreateCount).toBe(0);

    // Unlock keeps exactly 4 prewarmed buffers (pencil, swoosh, glassCrack, click)
    expect(engine.unlock()).toBe(true);
    expect(mock.stats().bufferCreateCount).toBe(4);

    const newCueCalls = [
      () => engine.playDotSelect(),
      () => engine.playLineEnergy(),
      () => engine.playXDraw(),
      () => engine.playODraw(),
      () => engine.playDragonWing(),
      () => engine.playDragonBreath(),
      () => engine.playPortalOpen(),
      () => engine.playMagicSpell(),
      () => engine.playLightning(),
      () => engine.playCrystalActivate(),
      () => engine.playTreasureUnlock(),
      () => engine.playLoadingDone(),
      () => engine.playAchievement(),
      () => engine.playFireWhoosh(),
    ];

    for (const invoke of newCueCalls) {
      now += 400;
      invoke();
    }
    expect(mock.stats().oscCount).toBeGreaterThan(0);

    // Music gain respects mute and master volume
    engine.updateSettings({
      ...DEFAULT_SOUND_SETTINGS,
      soundEnabled: true,
      soundVolume: 0.5,
      musicEnabled: true,
      musicVolume: 0.6,
      ambienceEnabled: true,
    });
    expect(engine.getEffectiveMusicGain()).toBeCloseTo(0.3, 2);

    hidden = true;
    engine.syncAmbientLoops();
    expect(engine.isMusicPlaying()).toBe(false);
    expect(engine.isAmbiencePlaying()).toBe(false);

    hidden = false;
    engine.updateSettings({
      ...DEFAULT_SOUND_SETTINGS,
      soundEnabled: false,
      musicEnabled: true,
      ambienceEnabled: true,
    });
    expect(engine.getEffectiveMusicGain()).toBe(0);
    engine.syncAmbientLoops();
    expect(engine.isMusicPlaying()).toBe(false);
    expect(engine.isAmbiencePlaying()).toBe(false);
  });

  it('renders DRAGO emblem, all dragon variants, all 6 characters, VFX overlays, and quality-tiered background', () => {
    const emblemHtml = renderToStaticMarkup(
      createElement(DragoTitleEmblem, {
        subtitle: 'DEMON CASTLE',
        animationsEnabled: true,
        quality: 'high',
      })
    );
    expect(emblemHtml).toContain('DRAGO');
    expect(emblemHtml).toContain('drago-title-entrance');
    expect(emblemHtml).toContain('drago-eye-blink');
    expect(emblemHtml).toContain('dragon-wing-unfold');

    const dragonVariants: DragonVariant[] = [
      'distant-soar',
      'cloud-peek',
      'landing',
      'breathing',
      'victory-entrance',
    ];
    for (const variant of dragonVariants) {
      const html = renderToStaticMarkup(
        createElement(DragonSprite, { variant, animationsEnabled: true })
      );
      expect(html).toContain('<svg');
    }

    const characters: FantasyCharacterType[] = [
      'knight',
      'princess-mage',
      'forest-spirit',
      'baby-dragon',
      'sketch-owl',
      'pencil-sprite',
    ];
    for (const character of characters) {
      const html = renderToStaticMarkup(
        createElement(FantasyCharacter, { character, mood: 'happy', animationsEnabled: true })
      );
      expect(html).toContain('<svg');
    }

    const effects: FantasyEffectKind[] = [
      'victory-shower',
      'draw-shimmer',
      'magic-circle',
      'portal',
      'lightning',
      'crystal-pulse',
    ];
    for (const effect of effects) {
      const active = renderToStaticMarkup(
        createElement(FantasyFxOverlay, { effect, animationsEnabled: true, quality: 'medium' })
      );
      expect(active.length).toBeGreaterThan(0);

      const off = renderToStaticMarkup(
        createElement(FantasyFxOverlay, { effect, animationsEnabled: false, quality: 'medium' })
      );
      expect(off).toBe('');
    }

    const lowBg = renderToStaticMarkup(
      createElement(LivingNotebookBackground, {
        animationsEnabled: true,
        paused: false,
        quality: 'low',
        skyTheme: 'sunset',
      })
    );
    const highBg = renderToStaticMarkup(
      createElement(LivingNotebookBackground, {
        animationsEnabled: true,
        paused: false,
        quality: 'high',
        skyTheme: 'moonlight',
      })
    );
    expect(lowBg.length).toBeLessThan(highBg.length);
  });

  it('uses clearly fictional demo placeholders in ProfileView and FounderVipView', () => {
    const profileSrc = readFileSync('src/components/ProfileView.tsx', 'utf8');
    expect(profileSrc).toContain('DEMO-7XQ9-KP42@example.invalid');
    expect(profileSrc).toContain('EXAMPLE-NOT-A-REAL-PASSWORD');
    expect(profileSrc).not.toContain('placeholder="you@example.com"');

    const vipSrc = readFileSync('src/components/FounderVipView.tsx', 'utf8');
    expect(vipSrc).toContain('DEMO-ID (1–9 digits)');
    expect(vipSrc).toContain('DEMO-PIN (1–8 digits)');
    expect(vipSrc).not.toContain('placeholder="e.g. 12345"');
  });
});
