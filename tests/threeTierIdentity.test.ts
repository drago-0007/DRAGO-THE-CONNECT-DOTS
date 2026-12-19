import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerProfile } from '../shared/types.ts';
import {
  ALLOWED_AVATAR_PRESETS,
  findForbiddenPrivilegeField,
} from '../server/auth.ts';
import {
  getDefaultAppearanceForTier,
  INTRO_ANIMATION_OPTIONS,
  isTierUnlocked,
  resolveEffectiveTier,
  sanitizeAppearanceForTier,
} from '../src/utils/tierIdentity.ts';
import { P2PHostEngine } from '../src/utils/p2pHostEngine.ts';
import { isValidP2PMessage } from '../src/utils/p2pSignal.ts';
import { TierVersusOverlay } from '../src/components/TierShowcaseOverlay.tsx';
import { EffectsAppearanceView } from '../src/components/EffectsAppearanceView.tsx';
import { SoundEngine } from '../src/utils/sound.ts';

const baseProfile: PlayerProfile = {
  id: 'usr-demo-player-1',
  name: 'Aria',
  avatarColor: '#1D63B8',
  wins: 4,
  losses: 2,
  draws: 1,
  matchesPlayed: 7,
  createdAt: 1700000000000,
  isFounder: false,
  isVip: false,
  accountRole: 'player',
};

describe('Three-Tier Visual Identity & Security System', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('provides 10 exclusive Founder intro animations plus distinct VIP and Player intros', () => {
    const founderIntros = INTRO_ANIMATION_OPTIONS.filter((o) => o.minTier === 'founder');
    const vipIntros = INTRO_ANIMATION_OPTIONS.filter((o) => o.minTier === 'vip');
    const playerIntros = INTRO_ANIMATION_OPTIONS.filter((o) => o.minTier === 'player');
    expect(founderIntros.length).toBe(10);
    expect(vipIntros.length).toBeGreaterThanOrEqual(3);
    expect(playerIntros.length).toBeGreaterThanOrEqual(2);
    expect(isTierUnlocked('founder', 'founder')).toBe(true);
    expect(isTierUnlocked('founder', 'vip')).toBe(false);
    expect(isTierUnlocked('founder', 'player')).toBe(false);
    expect(isTierUnlocked('vip', 'vip')).toBe(true);
    expect(isTierUnlocked('vip', 'player')).toBe(false);
  });

  it('strictly requires verified founder role when requireFounderRole is enabled', () => {
    expect(
      resolveEffectiveTier({ isFounder: true, accountRole: 'player', isVip: false, requireFounderRole: true })
    ).toBe('player');
    expect(
      resolveEffectiveTier({ isFounder: true, accountRole: 'player', isVip: true, requireFounderRole: true })
    ).toBe('vip');
    expect(
      resolveEffectiveTier({ isFounder: true, accountRole: 'founder', isVip: false, requireFounderRole: true })
    ).toBe('founder');
  });

  it('resists localStorage/payload tampering by sanitizing locked cosmetics back to tier defaults', () => {
    const tampered = {
      introAnimation: 'founder-red-lightning',
      nameStyle: 'founder-black-red-grad',
      nameFont: 'signature' as const,
      nameSizeScale: 9.5,
      titleLabel: 'LEGENDARY DRAGON FOUNDER',
      avatarFrame: 'founder-dragon-obsidian',
      profileBackground: 'founder-demon-throne',
      profileBorder: 'border-founder-flame',
      crownDesign: 'crown-founder-dragon',
      badgeStyle: 'badge-founder-dragon',
      dragonAvatar: 'preset:dragon-crimson',
      gameplayEffect: 'fx-founder-lightning',
      victoryEffect: 'win-founder-inferno',
      defeatEffect: 'loss-founder-ember',
      soundPack: 'founder' as const,
      bgTheme: 'bg-founder-demon',
    };

    const playerClean = sanitizeAppearanceForTier(tampered, 'player');
    const playerDefaults = getDefaultAppearanceForTier('player');
    expect(playerClean.introAnimation).toBe(playerDefaults.introAnimation);
    expect(playerClean.nameStyle).toBe(playerDefaults.nameStyle);
    expect(playerClean.nameFont).toBe(playerDefaults.nameFont);
    expect(playerClean.nameSizeScale).toBe(1.25);
    expect(playerClean.titleLabel).toBe(playerDefaults.titleLabel);
    expect(playerClean.dragonAvatar).toBe(playerDefaults.dragonAvatar);
    expect(playerClean.soundPack).toBe('player');

    const vipClean = sanitizeAppearanceForTier(tampered, 'vip');
    const vipDefaults = getDefaultAppearanceForTier('vip');
    expect(vipClean.introAnimation).toBe(vipDefaults.introAnimation);
    expect(vipClean.soundPack).toBe('vip');
    expect(vipClean.crownDesign).toBe(vipDefaults.crownDesign);

    const founderClean = sanitizeAppearanceForTier(tampered, 'founder');
    expect(founderClean.introAnimation).toBe('founder-red-lightning');
    expect(founderClean.nameFont).toBe('signature');
    expect(founderClean.soundPack).toBe('founder');
  });

  it('blocks Founder and VIP privilege spoofing fields on the server and allows dragon presets', () => {
    expect(findForbiddenPrivilegeField({ isFounder: true })).toBe('isFounder');
    expect(findForbiddenPrivilegeField({ accountRole: 'founder' })).toBe('accountRole');
    expect(findForbiddenPrivilegeField({ isVip: true })).toBe('isVip');
    expect(findForbiddenPrivilegeField({ vipId: '123456' })).toBe('vipId');
    expect(findForbiddenPrivilegeField({ vipBadge: 'FAKE VIP' })).toBe('vipBadge');
    expect(findForbiddenPrivilegeField({ is_vip: true })).toBe('is_vip');
    expect(findForbiddenPrivilegeField({ displayName: 'Hero' })).toBeNull();
    expect(ALLOWED_AVATAR_PRESETS.has('preset:dragon-crimson')).toBe(true);
    expect(ALLOWED_AVATAR_PRESETS.has('preset:dragon-gold')).toBe(true);
    expect(ALLOWED_AVATAR_PRESETS.has('preset:dragon-shadow')).toBe(true);
    expect(ALLOWED_AVATAR_PRESETS.has('preset:vip-phoenix')).toBe(true);
  });

  it('propagates verified host Founder identity to opponent while blocking guest Founder spoofing in P2P', () => {
    const founderAppearance = getDefaultAppearanceForTier('founder');
    const engine = new P2PHostEngine({
      gameId: 'tictactoe',
      roomCode: '482910',
      reconnectKey: 'recon123456',
      hostPlayer: {
        id: 'usr-founder-real-id',
        name: 'DRAGO',
        avatarColor: '#111827',
        avatarUrl: 'preset:dragon-crimson',
        isFounder: true,
        founderBadge: 'DEMON CASTLE FOUNDER',
        founderEffectsEnabled: true,
        appearance: founderAppearance,
      },
      guestPlayer: {
        id: 'usr-guest-7',
        name: 'Rival',
        avatarColor: '#1D63B8',
        isFounder: true,
        founderBadge: 'FAKE FOUNDER',
        appearance: founderAppearance,
      },
    });
    engine.start();

    const guestView = engine.buildViewForSeat(1);
    // Opponent sees real Founder identity & safe cosmetics
    expect(guestView.players[0].isFounder).toBe(true);
    expect(guestView.players[0].id).toBe('usr-founder-real-id');
    expect(guestView.players[0].founderBadge).toBe('DEMON CASTLE FOUNDER');
    expect(guestView.players[0].appearance?.introAnimation).toBe('founder-dragon-entrance');
    // Remote guest CANNOT claim Founder role or Founder cosmetics
    expect(guestView.players[1].isFounder).toBe(false);
    expect(guestView.players[1].founderBadge).toBeNull();
    expect(guestView.players[1].appearance?.introAnimation).toBe('player-fade-glow');
    engine.dispose();

    expect(
      isValidP2PMessage({
        type: 'hello',
        reconnectKey: 'recon123456',
        peer: { id: 'guest-99', name: 'Tester', avatarColor: '#1D63B8', appearance: founderAppearance },
      })
    ).toBe(true);
  });

  it('renders opponent Versus screen showing real Founder account ID, title, badge, and name without leaking private fields', () => {
    const html = renderToStaticMarkup(
      createElement(TierVersusOverlay, {
        player1: {
          id: 'usr-founder-public-9001',
          name: 'DRAGO',
          avatarUrl: 'preset:dragon-crimson',
          isFounder: true,
          founderBadge: 'DEMON CASTLE FOUNDER',
          appearance: getDefaultAppearanceForTier('founder'),
        },
        player2: {
          id: 'usr-rival-22',
          name: 'Kai',
          avatarUrl: 'preset:magic-knight',
          isFounder: false,
          isVip: false,
          appearance: getDefaultAppearanceForTier('player'),
        },
        gameTitle: 'Dots and Boxes',
        animationsEnabled: true,
        quality: 'medium',
        onDismiss: () => {},
      })
    );
    expect(html).toContain('DRAGO');
    expect(html).toContain('usr-founder-public-9001');
    expect(html).toContain('LEGENDARY DRAGON FOUNDER');
    expect(html).toContain('LEGENDARY FOUNDER HAS ENTERED THE ARENA');
    expect(html).toContain('tier-frame-founder-dragon');
    expect(html).not.toContain('@');
  });

  it('renders all 9 categories in EffectsAppearanceView and locks Founder options for Normal Players', () => {
    const playerHtml = renderToStaticMarkup(
      createElement(EffectsAppearanceView, {
        profile: baseProfile,
        effectiveTier: 'player',
        appearance: getDefaultAppearanceForTier('player'),
        onSaveAppearance: () => {},
      })
    );
    expect(playerHtml).toContain('Intro Animations');
    expect(playerHtml).toContain('Profile Animations');
    expect(playerHtml).toContain('Name Effects');
    expect(playerHtml).toContain('Avatar Effects');
    expect(playerHtml).toContain('Game Entrance');
    expect(playerHtml).toContain('Gameplay Effects');
    expect(playerHtml).toContain('Victory Animations');
    expect(playerHtml).toContain('Background Themes');
    expect(playerHtml).toContain('Sound Effects');
    expect(playerHtml).toContain('disabled=""');

    const founderHtml = renderToStaticMarkup(
      createElement(EffectsAppearanceView, {
        profile: { ...baseProfile, isFounder: true, accountRole: 'founder' },
        effectiveTier: 'founder',
        appearance: getDefaultAppearanceForTier('founder'),
        onSaveAppearance: () => {},
      })
    );
    expect(founderHtml).toContain('FOUNDER — Legendary Dragon');
    expect(founderHtml).toContain('Legendary Dragon Entrance');
    expect(founderHtml).toContain('Red Lightning Entrance');
  });

  it('keeps SoundEngine gesture-locked and keeps prewarmed buffer count at 2 while supporting tier events', () => {
    let bufferCreateCount = 0;
    const makeParam = () => ({
      value: 0,
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    });
    class MockAudioContext {
      state: AudioContextState = 'running';
      sampleRate = 44100;
      currentTime = 0;
      destination = {};
      createGain = () => ({ gain: makeParam(), connect: vi.fn() });
      createBiquadFilter = () => ({
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: vi.fn(),
      });
      createOscillator = () => ({
        type: 'sine',
        frequency: makeParam(),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createBuffer = (_ch: number, len: number) => {
        bufferCreateCount += 1;
        return { getChannelData: () => new Float32Array(len) };
      };
      createBufferSource = () => ({
        buffer: null,
        loop: false,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      });
      resume = vi.fn(async () => {});
    }
    vi.stubGlobal('window', { AudioContext: MockAudioContext });

    const engine = new SoundEngine();
    // Gesture-locked before unlock
    engine.playFounderEntrance();
    expect(bufferCreateCount).toBe(0);

    engine.unlock();
    expect(bufferCreateCount).toBe(2);

    expect(() => engine.playTierEvent('founder', 'entrance')).not.toThrow();
    expect(() => engine.playTierEvent('founder', 'victory')).not.toThrow();
    expect(() => engine.playTierEvent('founder', 'profile')).not.toThrow();
    expect(() => engine.playTierEvent('vip', 'entrance')).not.toThrow();
    expect(() => engine.playTierEvent('vip', 'victory')).not.toThrow();
    expect(() => engine.playTierEvent('player', 'entrance')).not.toThrow();
    expect(() => engine.playTierEvent('player', 'victory')).not.toThrow();
    expect(() => engine.playCrownActivate()).not.toThrow();
    expect(() => engine.playFounderReveal()).not.toThrow();
    expect(() => engine.playFounderCelebration()).not.toThrow();

    vi.unstubAllGlobals();
  });
});
