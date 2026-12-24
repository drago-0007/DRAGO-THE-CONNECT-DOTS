import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { describe, expect, it } from 'vitest';
import {
  BlackFireBorder,
  BlackFirePhotoFrame,
  FounderGameplayChip,
  resolveFounderBorderTier,
  resolvePlayerFireTier,
} from '../src/components/BlackFireBorder.tsx';
import { CounterIdCard } from '../src/components/CounterIdCard.tsx';
import { CreatorIntro, INTRO_TOTAL_DURATION_MS } from '../src/components/CreatorIntro.tsx';
import { TicTacToeGame } from '../src/components/games/TicTacToeGame.tsx';
import {
  buildOrganicGlyphFlames,
  buildOrganicWispPath,
  computeRoundedRectMetrics,
  periodicFlameNoise,
  sampleRoundedRectPerimeter,
} from '../src/utils/organicBlackFireEngine.ts';
import { RoomManager } from '../server/roomManager.ts';
import { P2PHostEngine } from '../src/utils/p2pHostEngine.ts';
import type { BlackFireFxEvent, RoomPlayer, RoomViewState } from '../shared/types.ts';

function makeRoomPlayer(overrides: Partial<RoomPlayer> = {}): RoomPlayer {
  return {
    id: 'plr-normal-1',
    name: 'Challenger',
    avatarColor: '#1D63B8',
    avatarUrl: null,
    isBot: false,
    connected: true,
    seat: 0,
    isFounder: false,
    ...overrides,
  };
}

describe('DEMON CASTLE — Ultimate Black Fire Experience', () => {
  it('resolves distinct normal vs premium black-fire tiers and blocks spoofed claims', () => {
    expect(resolveFounderBorderTier(null)).toBeNull();
    expect(
      resolveFounderBorderTier({
        isFounder: false,
        founderBadge: '👑 DEMON CASTLE FOUNDER',
        accountRole: 'player',
      })
    ).toBeNull();
    expect(
      resolveFounderBorderTier({
        isFounder: true,
        founderBadge: '👑 DEMON CASTLE FOUNDER',
        accountRole: 'player',
      })
    ).toBeNull();
    expect(
      resolveFounderBorderTier({
        isFounder: true,
        founderBadge: 'FOUNDER',
        accountRole: 'founder',
      })
    ).toBe('normal');
    expect(
      resolveFounderBorderTier({
        isFounder: true,
        founderBadge: '👑 DEMON CASTLE FOUNDER',
        accountRole: 'founder',
      })
    ).toBe('premium');
  });

  it('renders hollow perimeter black-fire SVG trails with distinct normal and premium details', () => {
    const normalHtml = renderToStaticMarkup(
      createElement(BlackFireBorder, { tier: 'normal', children: createElement('span', null, 'Normal') })
    );
    expect(normalHtml).toContain('data-black-fire-tier="normal"');
    expect(normalHtml).toContain('bf-trail-dark-normal');
    expect(normalHtml).not.toContain('bf-corner-tl');
    expect(normalHtml).not.toContain('bf-trail-spark-premium');

    const premiumHtml = renderToStaticMarkup(
      createElement(BlackFireBorder, { tier: 'premium', children: createElement('span', null, 'DRAGO') })
    );
    expect(premiumHtml).toContain('data-black-fire-tier="premium"');
    expect(premiumHtml).toContain('bf-trail-dark-premium');
    expect(premiumHtml).toContain('bf-trail-spark-premium');
    expect(premiumHtml).toContain('bf-corner-tl');
    expect(premiumHtml).toContain('bf-corner-br');

    // Non-Founder CounterIdCard receives zero black-fire border markup
    const regularCardHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: {
          id: 'plr-1',
          userId: 'usr-1',
          name: 'Regular',
          avatarUrl: null,
          avatarColor: '#1D63B8',
          profileAccentColor: null,
          wins: 3,
          losses: 1,
          draws: 0,
          matchesPlayed: 4,
          isFounder: false,
          accountRole: 'player',
        },
      })
    );
    expect(regularCardHtml).not.toContain('data-black-fire-tier=');

    const founderCardHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: {
          id: 'usr-f',
          userId: 'usr-f',
          name: 'DRAGO',
          avatarUrl: 'preset:dragon-crimson',
          avatarColor: '#7F1D1D',
          profileAccentColor: null,
          wins: 10,
          losses: 1,
          draws: 0,
          matchesPlayed: 11,
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
          accountRole: 'founder',
        },
      })
    );
    expect(founderCardHtml).toContain('data-black-fire-tier="premium"');
    expect(founderCardHtml).toContain('data-black-fire-photo-frame="premium"');
  });

  it('keeps photo frame wisps outside the image core with eager sync decode and renders compact gameplay chips', () => {
    const photoHtml = renderToStaticMarkup(
      createElement(BlackFirePhotoFrame, {
        name: 'DRAGO',
        avatarUrl: 'https://example.com/drago.webp',
        isFounder: true,
        tier: 'premium',
        size: 'lg',
      })
    );
    expect(photoHtml).toContain('bf-photo-wisp-bl');
    expect(photoHtml).toContain('bf-photo-core');
    expect(photoHtml).toContain('loading="eager"');
    expect(photoHtml).toContain('decoding="sync"');
    expect(photoHtml.indexOf('bf-photo-wisp-bl')).toBeLessThan(photoHtml.indexOf('bf-photo-core'));

    const chipHtml = renderToStaticMarkup(
      createElement(FounderGameplayChip, {
        player: makeRoomPlayer({
          id: 'usr-f',
          name: 'DRAGO',
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
        }),
        seatTag: 'P1',
        score: 7,
      })
    );
    expect(chipHtml).toContain('data-testid="founder-gameplay-chip"');
    expect(chipHtml).toContain('DRAGO');
    expect(chipHtml).toContain('P1');
  });

  it('shows verified Founder black-fire strokes to BOTH local player and non-Founder opponent in Tic-Tac-Toe', () => {
    const room: RoomViewState = {
      code: '482910',
      gameId: 'tictactoe',
      status: 'playing',
      options: { playerCount: 2 },
      players: [
        makeRoomPlayer({
          id: 'usr-founder',
          name: 'DRAGO',
          seat: 0,
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
          founderEffectsEnabled: true,
        }),
        makeRoomPlayer({
          id: 'usr-guest',
          name: 'GuestPlayer',
          seat: 1,
          isFounder: false,
        }),
      ],
      maxPlayers: 2,
      hostPlayerId: 'usr-founder',
      mySeat: 1, // Non-Founder opponent viewing the board
      rematchVotes: [false, false],
      expiresAt: Date.now() + 60_000,
      game: {
        gameId: 'tictactoe',
        data: {
          board: ['X', 'O', null, null, null, null, null, null, null],
          turnSeat: 1,
          winnerSeat: null,
          winningLine: null,
          isDraw: false,
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room,
        state: room.game!.data as Extract<NonNullable<RoomViewState['game']>, { gameId: 'tictactoe' }>['data'],
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    // Founder X mark is visible to the non-Founder opponent with sharp obsidian/crimson ink
    expect(html).toContain('data-founder-ink="true"');
    expect(html).toContain('data-founder-seat="true"');
    const boardSvgStart = html.indexOf('<svg viewBox="0 0 300 300"');
    expect(boardSvgStart).toBeGreaterThan(-1);
    const boardSvgHtml = html.slice(boardSvgStart);
    expect(boardSvgHtml).toContain('#0B0608');
    expect(boardSvgHtml).toContain('#DC2626');
    expect(boardSvgHtml).not.toContain('#F59E0B');
    expect(boardSvgHtml).not.toContain('#A855F7');
  });

  it('removes local-only Founder gating and gold/purple strokes from Dots and Boxes', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/games/DotsAndBoxesGame.tsx'),
      'utf8'
    );
    expect(src).not.toContain('isLocalPassAndPlay || seat === ownSeat');
    expect(src).not.toContain('isLocalPassAndPlay || animPlayer.seat === ownSeat');
    expect(src).not.toContain('#A855F7');
  });

  it('extends intro duration by 2 seconds (4800ms) and prevents Settings navigation from replaying intro', () => {
    expect(INTRO_TOTAL_DURATION_MS).toBe(4_800);
    const settingsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SettingsView.tsx'),
      'utf8'
    );
    expect(settingsSrc).not.toContain('<div className="space-y-6 animate-paper-settle">');
    expect(settingsSrc).toContain('4.8s');

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('introMarkedRef');
    expect(appSrc).toContain("sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, '1')");
  });

  it('prevents P2P guests from spoofing Founder status while keeping verified host identity', () => {
    const engine = new P2PHostEngine({
      roomCode: '123456',
      reconnectKey: 'test-reconnect-key',
      gameId: 'tictactoe',
      hostPlayer: {
        id: 'host-f',
        name: 'DRAGO',
        avatarColor: '#7F1D1D',
        avatarUrl: 'https://example.com/drago.webp',
        isFounder: true,
        founderBadge: '👑 DEMON CASTLE FOUNDER',
      },
      guestPlayer: {
        id: 'guest-1',
        name: 'Guest',
        avatarColor: '#1D63B8',
      },
      onStateChange: () => {},
    });
    engine.attachGuest({
      id: 'guest-1',
      name: 'SpoofedGuest',
      avatarColor: '#1D63B8',
      isFounder: true,
      founderBadge: '👑 DEMON CASTLE FOUNDER',
    } as unknown as Parameters<P2PHostEngine['attachGuest']>[0]);
    const hostView = engine.buildViewForSeat(0);
    expect(hostView.players[0].isFounder).toBe(true);
    expect(hostView.players[0].avatarUrl).toBe('https://example.com/drago.webp');
    expect(hostView.players[1].isFounder).toBe(false);
    expect(hostView.players[1].founderBadge).toBeNull();
    engine.dispose();
  });

  it('syncs server-authoritative room:fx_event between two live Socket.IO players and rejects unauthorized non-Founder FX', async () => {
    const server = http.createServer();
    const io = new SocketIOServer(server, { cors: { origin: '*' } });
    const manager = new RoomManager(io);
    io.on('connection', (socket) => manager.registerSocket(socket));

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    const url = `http://127.0.0.1:${addr.port}`;

    const clientA: ClientSocket = ioClient(url, { transports: ['websocket'] });
    const clientB: ClientSocket = ioClient(url, { transports: ['websocket'] });

    const emitAck = <T,>(sock: ClientSocket, event: string, payload?: unknown) =>
      new Promise<T>((resolve) => {
        if (payload !== undefined) {
          sock.emit(event, payload, (res: T) => resolve(res));
        } else {
          sock.emit(event, (res: T) => resolve(res));
        }
      });

    try {
      await Promise.all([
        new Promise<void>((res) => clientA.once('connect', () => res())),
        new Promise<void>((res) => clientB.once('connect', () => res())),
      ]);

      const regA = await emitAck<{ ok: boolean; profile?: { id: string } }>(clientA, 'auth:register', {
        playerId: 'plr-two-a',
        name: 'PlayerA',
        avatarColor: '#7F1D1D',
        isFounder: true, // Client attempt to spoof Founder must be ignored by server
      });
      const regB = await emitAck<{ ok: boolean; profile?: { id: string } }>(clientB, 'auth:register', {
        playerId: 'plr-two-b',
        name: 'PlayerB',
        avatarColor: '#1D63B8',
      });
      expect(regA.ok).toBe(true);
      expect(regB.ok).toBe(true);

      const createRes = await emitAck<{ ok: boolean; code: string; room?: RoomViewState }>(
        clientA,
        'room:create',
        { gameId: 'dotsandboxes', options: { playerCount: 4 } }
      );
      expect(createRes.ok).toBe(true);
      // Verify server refused client-spoofed isFounder flag
      expect(createRes.room?.players[0]?.isFounder).toBe(false);

      const joinRes = await emitAck<{ ok: boolean; room?: RoomViewState }>(clientB, 'room:join', {
        code: createRes.code,
      });
      expect(joinRes.ok).toBe(true);
      expect(joinRes.room?.players.length).toBe(2);

      // Non-Founder trying to trigger founder_interact must be rejected
      const spoofFx = await emitAck<{ ok: boolean; error?: string }>(clientB, 'fx:event', {
        kind: 'founder_interact',
      });
      expect(spoofFx.ok).toBe(false);

      // Elevate PlayerA strictly on the server internal room state to verify live broadcast
      const internalRooms = (manager as unknown as { rooms: Map<string, { players: RoomPlayer[] }> }).rooms;
      const internalRoom = internalRooms.get(createRes.code);
      expect(internalRoom).toBeTruthy();
      internalRoom!.players[0].isFounder = true;
      internalRoom!.players[0].founderBadge = '👑 DEMON CASTLE FOUNDER';

      const bFxEvents: BlackFireFxEvent[] = [];
      const bGotMatchStart = new Promise<BlackFireFxEvent>((resolve) => {
        clientB.on('room:fx_event', (evt: BlackFireFxEvent) => {
          bFxEvents.push(evt);
          if (evt.kind === 'match_start') resolve(evt);
        });
      });

      const startRes = await emitAck<{ ok: boolean }>(clientA, 'room:start');
      expect(startRes.ok).toBe(true);

      const matchStartEvt = await bGotMatchStart;
      expect(matchStartEvt.code).toBe(createRes.code);
      expect(matchStartEvt.tier).toBe('premium');
      expect(matchStartEvt.seat).toBe(0);
      expect(typeof matchStartEvt.startedAt).toBe('number');
      expect(bFxEvents.some((e) => e.kind === 'match_start')).toBe(true);

      const bGotInteract = new Promise<BlackFireFxEvent>((resolve) => {
        clientB.once('room:fx_event', (evt: BlackFireFxEvent) => resolve(evt));
      });
      const fxAck = await emitAck<{ ok: boolean; event?: BlackFireFxEvent }>(clientA, 'fx:event', {
        kind: 'founder_interact',
      });
      expect(fxAck.ok).toBe(true);
      const interactEvt = await bGotInteract;
      expect(interactEvt.kind).toBe('founder_interact');
      expect(interactEvt.tier).toBe('premium');
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      manager.dispose();
      await new Promise<void>((resolve) => io.close(() => server.close(() => resolve())));
    }
  });

  it('produces seamless periodic noise, continuous rounded-rect corner normals, and varied organic flame silhouettes', () => {
    const start = periodicFlameNoise(0, 1.35, 4.2, 16);
    const wrap = periodicFlameNoise(1, 1.35, 4.2, 16);
    expect(Math.abs(start - wrap)).toBeLessThan(1e-6);

    const rect = computeRoundedRectMetrics(36, 36, 320, 160, 20);
    let cornerSamples = 0;
    for (let i = 0; i < 120; i++) {
      const s = sampleRoundedRectPerimeter(rect, i / 120);
      const nLen = Math.hypot(s.nx, s.ny);
      expect(nLen).toBeCloseTo(1, 4);
      if (s.isCorner) cornerSamples += 1;
    }
    expect(cornerSamples).toBeGreaterThan(8);

    const wispA = buildOrganicWispPath(50, 90, 24, 42, 0.2, 2.3, 0.2);
    const wispB = buildOrganicWispPath(50, 90, 24, 42, 1.7, 2.3, 0.2);
    expect(wispA).not.toBe(wispB);
    expect(wispA.startsWith('M50.0 90.0')).toBe(true);

    const glyphA = buildOrganicGlyphFlames(50, 50, 28, 1);
    const glyphB = buildOrganicGlyphFlames(50, 50, 28, 4);
    expect(glyphA.length).toBe(7);
    expect(glyphA.join('|')).not.toBe(glyphB.join('|'));
  });

  it('renders organic black-fire canvas on Founder borders, organic SVG tongues on photos, subtle wisps in intro, and zero dashed circles in Tic-Tac-Toe', () => {
    const borderHtml = renderToStaticMarkup(
      createElement(BlackFireBorder, {
        tier: 'premium',
        children: createElement('span', null, 'DRAGO'),
      })
    );
    expect(borderHtml).toContain('data-organic-black-fire="true"');
    expect(borderHtml).toContain('data-organic-fire-canvas="premium"');
    expect(borderHtml).toContain('bf-organic-canvas');

    const photoHtml = renderToStaticMarkup(
      createElement(BlackFirePhotoFrame, {
        name: 'DRAGO',
        avatarUrl: 'https://example.com/drago.webp',
        isFounder: true,
        tier: 'premium',
      })
    );
    expect(photoHtml).toContain('bf-photo-fire-svg');
    expect(photoHtml.indexOf('bf-photo-fire-svg')).toBeLessThan(photoHtml.indexOf('bf-photo-core'));

    const introHtml = renderToStaticMarkup(
      createElement(CreatorIntro, {
        animationsEnabled: true,
        onFinish: () => {},
      })
    );
    expect(introHtml).toContain('data-intro-organic-fire="true"');
    expect(introHtml).not.toContain('<canvas');
    expect(introHtml).toContain('DRAGO');
    expect(introHtml).toContain('Founder of the Demon Castle');

    const room: RoomViewState = {
      code: '991122',
      gameId: 'tictactoe',
      status: 'playing',
      options: { playerCount: 2 },
      players: [
        makeRoomPlayer({
          id: 'usr-founder',
          name: 'DRAGO',
          seat: 0,
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
          founderEffectsEnabled: true,
        }),
        makeRoomPlayer({ id: 'usr-guest', name: 'Guest', seat: 1 }),
      ],
      maxPlayers: 2,
      hostPlayerId: 'usr-founder',
      mySeat: 0,
      rematchVotes: [false, false],
      expiresAt: Date.now() + 60_000,
      game: {
        gameId: 'tictactoe',
        data: {
          board: ['X', null, null, null, null, null, null, null, null],
          turnSeat: 1,
          winnerSeat: null,
          winningLine: null,
          isDraw: false,
        },
      },
    };
    const tttHtml = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room,
        state: room.game!.data as Extract<NonNullable<RoomViewState['game']>, { gameId: 'tictactoe' }>['data'],
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    expect(tttHtml).not.toContain('stroke-dasharray="10 6"');
    expect(tttHtml).not.toContain('stroke-dasharray="4 12"');
  });

  it('uses a true RGBA-transparent dragon PNG (no white paper sheet) and multi-tongue corner fire clusters in CreatorIntro', () => {
    const dragonPath = path.resolve(process.cwd(), 'src/assets/images/drago_dragon_transparent.png');
    expect(fs.existsSync(dragonPath)).toBe(true);
    const pngHeader = fs.readFileSync(dragonPath).subarray(0, 26);
    // PNG magic signature + colorType === 6 (RGBA truecolor with alpha channel)
    expect(pngHeader.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(pngHeader[25]).toBe(6);

    const introHtml = renderToStaticMarkup(
      createElement(CreatorIntro, {
        animationsEnabled: true,
        onFinish: () => {},
      })
    );
    expect(introHtml).toContain('data-drago-tattoo="static"');
    expect(introHtml).toContain('data-dragon-alpha="transparent"');
    expect(introHtml).toContain('data-intro-flame-layer="smoke"');
    expect(introHtml).toContain('data-intro-flame-layer="body"');
    expect(introHtml).toContain('data-intro-flame-layer="secondary"');
    expect(introHtml).not.toContain('<canvas');
  });

  it('enforces 3-tier fire hierarchy (subtle/normal/premium) and displays full long player names + permanent Founder labels without truncation', () => {
    expect(resolvePlayerFireTier({ isFounder: false, accountRole: 'player' })).toBe('subtle');
    expect(resolvePlayerFireTier({ isFounder: true, founderBadge: 'FOUNDER', accountRole: 'founder' })).toBe('normal');
    expect(resolvePlayerFireTier({ isFounder: true, founderBadge: '👑 DEMON CASTLE FOUNDER', accountRole: 'founder' })).toBe('premium');

    const longNormalName = 'Shadow Challenger Alexander VII';
    const longFounderName = 'DRAGO Shadow Sovereign of Castle';

    // Account 1: Normal player receives subtle accent fire & full name, zero Founder markup
    const normalCardHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: {
          id: 'plr-norm-77',
          userId: 'usr-norm-77',
          name: longNormalName,
          avatarUrl: null,
          avatarColor: '#1D63B8',
          profileAccentColor: null,
          wins: 2,
          losses: 1,
          draws: 0,
          matchesPlayed: 3,
          isFounder: false,
          accountRole: 'player',
        },
      })
    );
    expect(normalCardHtml).toContain(longNormalName);
    expect(normalCardHtml).toContain('data-player-fire-tier="subtle"');
    expect(normalCardHtml).toContain('data-player-photo-frame="subtle"');
    expect(normalCardHtml).not.toContain('data-black-fire-tier=');
    expect(normalCardHtml).not.toContain('truncate');

    // Account 2: Founder receives premium fire, full name, and permanent full Founder badge
    const founderChipHtml = renderToStaticMarkup(
      createElement(FounderGameplayChip, {
        player: makeRoomPlayer({
          id: 'usr-f-99',
          name: longFounderName,
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
        }),
        seatTag: 'P1',
        score: 12,
      })
    );
    expect(founderChipHtml).toContain(longFounderName);
    expect(founderChipHtml).toContain('DEMON CASTLE FOUNDER');
    expect(founderChipHtml).not.toContain('>FND<');
    expect(founderChipHtml).not.toContain('max-w-[110px]');
    expect(founderChipHtml).not.toContain('hidden min-[380px]:flex');

    const founderCardHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: {
          id: 'usr-f-99',
          userId: 'usr-f-99',
          name: longFounderName,
          avatarUrl: 'preset:dragon-crimson',
          avatarColor: '#7F1D1D',
          profileAccentColor: null,
          wins: 18,
          losses: 2,
          draws: 0,
          matchesPlayed: 20,
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
          accountRole: 'founder',
        },
      })
    );
    expect(founderCardHtml).toContain(longFounderName);
    expect(founderCardHtml).toContain('DEMON CASTLE FOUNDER');
    expect(founderCardHtml).toContain('data-black-fire-tier="premium"');
  });
});
