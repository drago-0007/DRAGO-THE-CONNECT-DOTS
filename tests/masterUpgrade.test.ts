import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_GAME_COLORS,
  GAME_COLORS_STORAGE_KEY,
  GAME_COLOR_PRESETS,
  hexToRgba,
  isDarkColor,
  loadGameColors,
  normalizeHex,
  resetGameColors,
  sanitizeGameColors,
  saveGameColors,
} from '../src/utils/gameColors.ts';
import {
  LOCAL_ACCOUNTS_STORAGE_KEY,
  isLocalAccountId,
  loginLocalAccount,
  registerLocalAccount,
  updateLocalAccountProfile,
} from '../src/utils/localAuth.ts';
import {
  FLOATING_INSTAGRAM_URL,
  FLOATING_INSTAGRAM_USERNAME,
  FloatingInstagramBadge,
} from '../src/components/LivingNotebookBackground.tsx';
import { CreatorIntro } from '../src/components/CreatorIntro.tsx';
import { FounderVipView } from '../src/components/FounderVipView.tsx';
import {
  P2PConnectPanel,
  formatP2PConnectionLabel,
} from '../src/components/P2PConnectPanel.tsx';
import { TicTacToeGame } from '../src/components/games/TicTacToeGame.tsx';
import { P2PHostEngine } from '../src/utils/p2pHostEngine.ts';
import { generateP2PRoomCode, isValidSixDigitRoomCode } from '../src/utils/p2pSignal.ts';
import {
  PROFILE_ACCENT_SWATCHES,
  loadProfileMedia,
  saveProfileMedia,
} from '../src/utils/profileMedia.ts';
import {
  VIP_STORE_STORAGE_KEY,
  clearActiveVipSession,
  loadActiveVipSession,
  registerLocalVipPass,
  validateVipId,
  validateVipPassword,
  verifyLocalVipClaim,
} from '../src/utils/vipAuth.ts';
import { FOUNDER_BADGE_LABEL, VIP_BADGE_LABEL, type RoomViewState } from '../shared/types.ts';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Game-Specific Colour Customization', () => {
  beforeEach(() => {
    const store = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: store },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: store,
      configurable: true,
      writable: true,
    });
  });

  it('defines all 13 requested colour fields and 6 presets with valid HEX values', () => {
    const requiredKeys = [
      'xColor',
      'oColor',
      'xGlowColor',
      'oGlowColor',
      'normalLineColor',
      'selectedLineColor',
      'completedBoxOutlineColor',
      'player1LineColor',
      'player2LineColor',
      'dotColor',
      'boardBackgroundColor',
      'boardBorderColor',
      'winningColor',
    ] as const;

    for (const key of requiredKeys) {
      expect(DEFAULT_GAME_COLORS[key]).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(GAME_COLOR_PRESETS.length).toBeGreaterThanOrEqual(6);
    for (const preset of GAME_COLOR_PRESETS) {
      for (const key of requiredKeys) {
        expect(preset.colors[key]).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });

  it('persists, reloads, sanitizes, and resets game colours in localStorage', () => {
    expect(normalizeHex('abc', '#000000')).toBe('#AABBCC');
    expect(normalizeHex('not-a-hex', '#123456')).toBe('#123456');
    expect(hexToRgba('#1D63B8', 0.5)).toBe('rgba(29, 99, 184, 0.5)');
    expect(isDarkColor('#111827')).toBe(true);
    expect(isDarkColor('#F7F0DF')).toBe(false);

    const custom = sanitizeGameColors({
      xColor: '#00FFAA',
      oColor: '#FF2288',
      player1LineColor: '#00FFAA',
      player2LineColor: '#FF2288',
      selectedLineColor: '#FDE047',
      boardBackgroundColor: '#121826',
    });
    saveGameColors(custom);
    expect(globalThis.localStorage.getItem(GAME_COLORS_STORAGE_KEY)).toBeTruthy();

    const loaded = loadGameColors();
    expect(loaded.xColor).toBe('#00FFAA');
    expect(loaded.oColor).toBe('#FF2288');
    expect(loaded.selectedLineColor).toBe('#FDE047');
    expect(loaded.boardBackgroundColor).toBe('#121826');

    const reset = resetGameColors();
    expect(reset).toEqual(DEFAULT_GAME_COLORS);
    expect(loadGameColors()).toEqual(DEFAULT_GAME_COLORS);
  });

  it('applies custom X/O, glow, background, border, and winning colours in TicTacToeGame', () => {
    const room: RoomViewState = {
      code: 'LOCAL',
      gameId: 'tictactoe',
      status: 'finished',
      options: {},
      players: [
        { id: 'p1', name: 'P1', avatarColor: '#1D63B8', isBot: false, connected: true, seat: 0 },
        { id: 'p2', name: 'P2', avatarColor: '#BE123C', isBot: false, connected: true, seat: 1 },
      ],
      mySeat: 0,
      rematchVotes: [false, false],
      game: {
        gameId: 'tictactoe',
        data: {
          board: ['X', 'X', 'X', 'O', 'O', null, null, null, null],
          turnSeat: 0,
          winnerSeat: 0,
          winningLine: [0, 1, 2],
          isDraw: false,
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room,
        state: room.game!.data as never,
        gameColors: {
          ...DEFAULT_GAME_COLORS,
          xColor: '#11EECC',
          oColor: '#FF44AA',
          xGlowColor: '#22D3EE',
          oGlowColor: '#F472B6',
          boardBackgroundColor: '#1A1E2A',
          boardBorderColor: '#8B5CF6',
          winningColor: '#FACC15',
        },
        onAction: () => {},
      })
    );
    expect(html).toContain('#11EECC');
    expect(html).toContain('#FF44AA');
    expect(html).toContain('#22D3EE');
    expect(html).toContain('#F472B6');
    expect(html).toContain('#1A1E2A');
    expect(html).toContain('#8B5CF6');
    expect(html).toContain('#FACC15');
  });
});

describe('Local-Only PBKDF2-SHA256 Email/Password Auth', () => {
  beforeEach(() => {
    const store = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: store },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: store,
      configurable: true,
      writable: true,
    });
  });

  it('hashes passwords with random salt, never stores plaintext, and never grants Founder role', async () => {
    const secretPassword = 'CorrectHorseBattery99!';
    const reg = await registerLocalAccount({
      email: 'player@example.com',
      password: secretPassword,
      displayName: 'TestKnight',
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    expect(reg.isLocalOnly).toBe(true);
    expect(isLocalAccountId(reg.account.id)).toBe(true);
    expect(reg.account.isFounder).toBe(false);
    expect(reg.account.accountRole).toBe('player');

    const rawStored = globalThis.localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY) || '';
    expect(rawStored).not.toContain(secretPassword);
    expect(rawStored).toContain('saltHex');
    expect(rawStored).toContain('hashHex');

    // Duplicate email rejected
    const dup = await registerLocalAccount({
      email: 'PLAYER@example.com',
      password: secretPassword,
    });
    expect(dup.ok).toBe(false);

    // Wrong password rejected
    const wrong = await loginLocalAccount({
      email: 'player@example.com',
      password: 'WrongPassword123!',
    });
    expect(wrong.ok).toBe(false);

    // Valid password succeeds
    const good = await loginLocalAccount({
      email: 'player@example.com',
      password: secretPassword,
    });
    expect(good.ok).toBe(true);

    // Profile update persists without escalating role
    const updated = updateLocalAccountProfile(reg.account.id, { displayName: 'RenamedHero' });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.account.name).toBe('RenamedHero');
      expect(updated.account.isFounder).toBe(false);
    }
  });
});

describe('Serverless WebRTC P2P Panel & Disclosures', () => {
  it('surfaces all connection state labels accurately', () => {
    expect(formatP2PConnectionLabel('gathering')).toBe('Creating Room');
    expect(formatP2PConnectionLabel('waiting-answer')).toBe('Waiting for Player');
    expect(formatP2PConnectionLabel('connecting')).toBe('Connecting');
    expect(formatP2PConnectionLabel('connected')).toBe('Connected');
    expect(formatP2PConnectionLabel('reconnecting')).toBe('Reconnecting');
    expect(formatP2PConnectionLabel('failed')).toBe('Connection Failed');
    expect(formatP2PConnectionLabel('disconnected')).toBe('Connection Failed');
  });

  it('removes 6-digit internet room buttons and shows honest STUN, LAN, and signalling disclosures', () => {
    const html = renderToStaticMarkup(
      createElement(P2PConnectPanel, {
        localPeer: { id: 'p1', name: 'DRAGO', avatarColor: '#1D63B8' },
        connectionState: 'idle',
        connectionDetail: null,
        diagnostics: null,
        onCreateOffer: async () => ({ ok: false as const, error: 'noop' }),
        onApplyAnswer: async () => ({ ok: false as const, error: 'noop' }),
        onAcceptOffer: async () => ({ ok: false as const, error: 'noop' }),
      })
    );
    expect(html).not.toContain('Create 6-Digit Room');
    expect(html).not.toContain('Join with 6-Digit Room Code');
    expect(html).toContain('Why no 6-digit internet room code?');
    expect(html).toContain('stun.l.google.com');
    expect(html).toContain('stun.cloudflare.com');
    expect(html).toContain('zero TURN relays');
    expect(html).toContain('Wi-Fi LAN / Hotspot');
  });
});

describe('Preserved Fantasy Features & Android Workflow', () => {
  it('renders FloatingInstagramBadge visibly on mobile and desktop with exact link', () => {
    const html = renderToStaticMarkup(
      createElement(FloatingInstagramBadge, { animationsEnabled: true, paused: false })
    );
    expect(html).toContain(FLOATING_INSTAGRAM_URL);
    expect(html).toContain(`@${FLOATING_INSTAGRAM_USERNAME}`);
    expect(html).not.toMatch(/class="[^"]*\bhidden md:inline-flex\b/);
    expect(html).toContain('inline-flex fixed');
  });

  it('renders minimal static CreatorIntro with DRAGO title, static dragon outline, Founder details, and Instagram link', () => {
    const html = renderToStaticMarkup(
      createElement(CreatorIntro, { animationsEnabled: false, onFinish: () => {} })
    );
    expect(html).toContain('DRAGO');
    expect(html).toContain('data-drago-tattoo="static"');
    expect(html).toContain('Founder of the Demon Castle');
    expect(html).toContain('Instagram:');
    expect(html).toContain('https://www.instagram.com/itzzzz_me_drago_game_lover_7/');
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('Skip Intro');
    expect(html).not.toContain('fantasy-title-glow');
  });

  it('keeps Founder & VIP vault locked when unverified', () => {
    const html = renderToStaticMarkup(
      createElement(FounderVipView, {
        authToken: null,
        profile: null,
        publicFounder: null,
        onGoToProfile: () => {},
      })
    );
    expect(html).toContain('Founder Chamber Locked');
    expect(html).toContain('Sign in with a verified Founder account to unlock this chamber.');
    expect(html).toContain('VIP Claim');
    expect(html).not.toContain('Server-Verified Founder');
  });

  it('keeps GitHub Actions Android build workflow aligned with Node 22 and Capacitor 7 JDK 21', () => {
    const yml = readFileSync(resolve(process.cwd(), '.github/workflows/android-build.yml'), 'utf8');
    expect(yml).toContain('runs-on: ubuntu-latest');
    expect(yml).toContain('node-version: "22.18.0"');
    expect(yml).toContain('distribution: temurin');
    expect(yml).toContain('java-version: "21"');
    expect(yml).toContain('npm ci');
    expect(yml).toContain('npm run lint');
    expect(yml).toContain('npm test');
    expect(yml).toContain('npm run build');
    expect(yml).toContain('npx cap sync android');
    expect(yml).toContain('./gradlew assembleDebug --no-daemon');
    expect(yml).toContain('name: DRAGO-THE-CONNECT-DOTS-APK');
    expect(yml).toContain('path: android/app/build/outputs/apk/debug/app-debug.apk');
  });
});

describe('VIP Claim, Profile Media, 6-Digit Room Codes & Founder Effects', () => {
  beforeEach(() => {
    const store = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: store },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: store,
      configurable: true,
      writable: true,
    });
  });

  it('generates 6-digit room codes strictly between 100000 and 999999', () => {
    for (let i = 0; i < 40; i++) {
      const code = generateP2PRoomCode();
      expect(isValidSixDigitRoomCode(code)).toBe(true);
      const n = Number(code);
      expect(n).toBeGreaterThanOrEqual(100000);
      expect(n).toBeLessThanOrEqual(999999);
    }
  });

  it('syncs safe public avatar/accent/VIP fields in P2PHostEngine and blocks remote Founder spoofing', () => {
    const tinyDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
    const engine = new P2PHostEngine({
      gameId: 'tictactoe',
      roomCode: '482910',
      reconnectKey: 'sessionKey123',
      hostPlayer: {
        id: 'host-1',
        name: 'DRAGO',
        avatarColor: '#6D28D9',
        avatarUrl: tinyDataUrl,
        profileAccentColor: '#D97706',
        isFounder: true,
        founderBadge: FOUNDER_BADGE_LABEL,
        founderEffectsEnabled: true,
        isVip: true,
        vipBadge: VIP_BADGE_LABEL,
      },
      guestPlayer: {
        id: 'guest-1',
        name: 'DRAGO', // attempting name spoof
        avatarColor: '#1D63B8',
        isFounder: true, // attempting role spoof
        founderBadge: FOUNDER_BADGE_LABEL,
        isVip: true,
        vipBadge: VIP_BADGE_LABEL,
        profileAccentColor: '#059669',
      },
    });
    engine.start();
    const guestView = engine.buildViewForSeat(1);
    expect(guestView.players[0].isFounder).toBe(true);
    expect(guestView.players[0].avatarUrl).toBe(tinyDataUrl);
    expect(guestView.players[0].profileAccentColor).toBe('#D97706');
    expect(guestView.players[0].founderEffectsEnabled).toBe(true);
    expect(guestView.players[1].isFounder).toBe(false);
    expect(guestView.players[1].founderBadge).toBeNull();
    expect(guestView.players[1].isVip).toBe(true);
    expect(guestView.players[1].profileAccentColor).toBe('#059669');
    engine.dispose();
  });

  it('validates VIP ID (1-9 digits) & Password (1-8 digits), hashes credentials, and never auto-unlocks', async () => {
    expect(validateVipId('123456789').ok).toBe(true);
    expect(validateVipId('1234567890').ok).toBe(false);
    expect(validateVipId('abc').ok).toBe(false);
    expect(validateVipPassword('12345678').ok).toBe(true);
    expect(validateVipPassword('123456789').ok).toBe(false);
    expect(validateVipPassword('pass').ok).toBe(false);

    // Fails honestly when no VIP credentials are configured
    const unconf = await verifyLocalVipClaim({ vipId: '777', vipPassword: '1234' });
    expect(unconf.ok).toBe(false);
    expect(loadActiveVipSession()).toBeNull();

    // Register salted hash (no plaintext stored)
    const reg = await registerLocalVipPass({ vipId: '777', vipPassword: '4321', label: 'Royal Guest' });
    expect(reg.ok).toBe(true);
    const raw = globalThis.localStorage.getItem(VIP_STORE_STORAGE_KEY) || '';
    expect(raw).not.toContain('4321');
    expect(raw).toContain('saltHex');
    expect(raw).toContain('hashHex');

    const bad = await verifyLocalVipClaim({ vipId: '777', vipPassword: '9999' });
    expect(bad.ok).toBe(false);

    const good = await verifyLocalVipClaim({ vipId: '777', vipPassword: '4321' });
    expect(good.ok).toBe(true);
    expect(loadActiveVipSession()?.vipId).toBe('777');
    clearActiveVipSession();
    expect(loadActiveVipSession()).toBeNull();
  });

  it('persists profile accent colours and safe gallery avatar URLs', () => {
    expect(PROFILE_ACCENT_SWATCHES.length).toBeGreaterThanOrEqual(12);
    const sample = 'data:image/png;base64,iVBORw0KGgo=';
    saveProfileMedia({ avatarUrl: sample, profileAccentColor: '#9333ea' });
    const loaded = loadProfileMedia();
    expect(loaded.avatarUrl).toBe(sample);
    expect(loaded.profileAccentColor).toBe('#9333EA');
  });

  it('renders Founder aura ONLY when Founder is playing and effects are enabled', () => {
    const baseRoom: RoomViewState = {
      code: 'LOCAL',
      gameId: 'tictactoe',
      status: 'playing',
      options: {},
      players: [
        {
          id: 'p1',
          name: 'DRAGO',
          avatarColor: '#6D28D9',
          isBot: false,
          connected: true,
          seat: 0,
          isFounder: true,
          founderBadge: FOUNDER_BADGE_LABEL,
          founderEffectsEnabled: true,
        },
        { id: 'p2', name: 'Guest', avatarColor: '#BE123C', isBot: false, connected: true, seat: 1 },
      ],
      mySeat: 0,
      rematchVotes: [false, false],
      game: {
        gameId: 'tictactoe',
        data: {
          board: ['X', null, null, null, 'O', null, null, null, null],
          turnSeat: 0,
          winnerSeat: null,
          winningLine: null,
          isDraw: false,
        },
      },
    };
    const onHtml = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room: baseRoom,
        state: baseRoom.game!.data as never,
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    expect(onHtml).toContain('founder-aura-frame');
    expect(onHtml).toContain('founder-symbol-glow');

    const offHtml = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room: baseRoom,
        state: baseRoom.game!.data as never,
        founderEffectsEnabled: false,
        onAction: () => {},
      })
    );
    expect(offHtml).not.toContain('founder-aura-frame');
    expect(offHtml).not.toContain('founder-symbol-glow');
    // Badge remains visible even when special effects are toggled OFF
    expect(offHtml).toContain('FOUNDER');

    const spoofRoom: RoomViewState = {
      ...baseRoom,
      players: [
        { id: 'p1', name: 'DRAGO', avatarColor: '#1D63B8', isBot: false, connected: true, seat: 0, isFounder: false },
        baseRoom.players[1],
      ],
    };
    const spoofHtml = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room: spoofRoom,
        state: spoofRoom.game!.data as never,
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    expect(spoofHtml).not.toContain('founder-aura-frame');
    expect(spoofHtml).not.toContain('founder-symbol-glow');
  });
});
