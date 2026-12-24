import http from 'node:http';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Server } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAME_CATALOG, type RoomViewState } from '../shared/types.ts';
import { RoomManager } from '../server/roomManager.ts';
import {
  CreatorIntro,
  INTRO_INSTAGRAM_HANDLE,
  INTRO_INSTAGRAM_URL,
  INTRO_TOTAL_DURATION_MS,
} from '../src/components/CreatorIntro.tsx';
import { ArticulatedDragon } from '../src/components/DragonSystem.tsx';
import { TicTacToeGame } from '../src/components/games/TicTacToeGame.tsx';
import { extractRoomCodeFromScan } from '../src/utils/socketClient.ts';
import {
  DEFAULT_PUBLIC_SERVER_URL,
  isDisallowedAndroidServerUrl,
} from '../src/utils/networkConfig.ts';
import {
  GUEST_PLAYER_NAME_KEY,
  LEGACY_PLAYER_NAME_KEY,
  clearLegacyPlayerName,
  getOrCreateGuestName,
  resolveEffectiveAvatarUrl,
  saveGuestName,
} from '../src/utils/guestIsolation.ts';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => Array.from(map.keys())[index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, String(value));
    },
  };
}

describe('Master Upgrade: 4P Socket.IO Multiplayer & Cleanup', () => {
  let httpServer: http.Server;
  let io: Server;
  let manager: RoomManager;
  let port = 0;
  const clients: ClientSocket[] = [];

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        httpServer = http.createServer();
        io = new Server(httpServer);
        manager = new RoomManager(io);
        io.on('connection', (socket) => manager.registerSocket(socket));
        httpServer.listen(0, '127.0.0.1', () => {
          const addr = httpServer.address();
          port = typeof addr === 'object' && addr ? addr.port : 0;
          resolve();
        });
      })
  );

  afterAll(
    () =>
      new Promise<void>((resolve) => {
        clients.forEach((c) => c.disconnect());
        manager.dispose();
        io.close();
        httpServer.close(() => resolve());
      })
  );

  function connectClient(playerId: string, name: string): Promise<ClientSocket> {
    return new Promise((resolve) => {
      const sock = ioClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
      clients.push(sock);
      sock.on('connect', () => {
        sock.emit('auth:register', { playerId, name }, () => resolve(sock));
      });
    });
  }

  function emitAck<T = Record<string, unknown>>(
    sock: ClientSocket,
    event: string,
    payload?: unknown
  ): Promise<{ ok: boolean; error?: string; code?: string; room?: RoomViewState } & T> {
    return new Promise((resolve) => {
      if (payload !== undefined) {
        sock.emit(event, payload, resolve);
      } else {
        sock.emit(event, resolve);
      }
    });
  }

  it('honestly marks only Dots and Boxes as 4-player in GAME_CATALOG', () => {
    const fourPlayerGames = GAME_CATALOG.filter((g) => g.maxPlayers === 4).map((g) => g.id);
    const twoPlayerGames = GAME_CATALOG.filter((g) => g.maxPlayers === 2).map((g) => g.id);
    expect(fourPlayerGames).toEqual(['dotsandboxes']);
    expect(twoPlayerGames).toHaveLength(7);
  });

  it('supports 4-player human Dots and Boxes room, rejects 5th player, deduplicates actionId, and continues after 1 leaves', async () => {
    const p1 = await connectClient('u_4p_1', 'Aria');
    const p2 = await connectClient('u_4p_2', 'Bram');
    const p3 = await connectClient('u_4p_3', 'Cora');
    const p4 = await connectClient('u_4p_4', 'Dax');
    const p5 = await connectClient('u_4p_5', 'Extra');

    const created = await emitAck(p1, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 4, dotsSize: 50 },
    });
    expect(created.ok).toBe(true);
    const code = created.room!.code;
    expect(created.room?.maxPlayers).toBe(4);
    expect(created.room?.status).toBe('waiting');

    const j2 = await emitAck(p2, 'room:join', { code });
    expect(j2.ok).toBe(true);
    expect(j2.room?.status).toBe('waiting');

    const j3 = await emitAck(p3, 'room:join', { code });
    expect(j3.ok).toBe(true);
    expect(j3.room?.status).toBe('waiting');

    const j4 = await emitAck(p4, 'room:join', { code });
    expect(j4.ok).toBe(true);
    expect(j4.room?.status).toBe('playing');
    expect(j4.room?.players).toHaveLength(4);

    // 5th player rejected
    const j5 = await emitAck(p5, 'room:join', { code });
    expect(j5.ok).toBe(false);

    // Deduplicate identical actionId
    const act1 = await emitAck(p1, 'game:action', {
      type: 'drawEdge',
      data: { edgeType: 'h', index: 0 },
      actionId: 'dup-check-1',
    });
    expect(act1.ok).toBe(true);

    const actDup = await emitAck(p1, 'game:action', {
      type: 'drawEdge',
      data: { edgeType: 'h', index: 0 },
      actionId: 'dup-check-1',
    });
    expect(actDup.ok).toBe(true);

    // 1 player leaves -> 3 humans remain, match stays alive!
    await emitAck(p4, 'room:leave');
    const snap = manager.getRoomSnapshot(code);
    expect(snap).not.toBeNull();
    expect(snap?.status).toBe('playing');

    // Clean up remaining seats
    await emitAck(p1, 'room:leave');
    await emitAck(p2, 'room:leave');
    await emitAck(p3, 'room:leave');
  });

  it('allows host to start a 3-player Dots and Boxes lobby early and rejects non-host start', async () => {
    const host = await connectClient('u_host_start', 'Host');
    const g2 = await connectClient('u_guest_2', 'Guest2');
    const g3 = await connectClient('u_guest_3', 'Guest3');

    const created = await emitAck(host, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 4, dotsSize: 50 },
    });
    const code = created.room!.code;

    await emitAck(g2, 'room:join', { code });
    await emitAck(g3, 'room:join', { code });

    const nonHostStart = await emitAck(g2, 'room:start');
    expect(nonHostStart.ok).toBe(false);

    const hostStart = await emitAck(host, 'room:start');
    expect(hostStart.ok).toBe(true);

    const snap = manager.getRoomSnapshot(code);
    expect(snap?.status).toBe('playing');
    expect(snap?.playerCount).toBe(3);

    await emitAck(host, 'room:leave');
    await emitAck(g2, 'room:leave');
    await emitAck(g3, 'room:leave');
  });

  it('enforces 2-player cap for non-4P games even when playerCount 4 is requested', async () => {
    const p1 = await connectClient('u_cap_1', 'One');
    const p2 = await connectClient('u_cap_2', 'Two');
    const p3 = await connectClient('u_cap_3', 'Three');

    const created = await emitAck(p1, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 4 },
    });
    expect(created.ok).toBe(true);
    expect(created.room?.maxPlayers).toBe(2);

    const code = created.room!.code;
    const j2 = await emitAck(p2, 'room:join', { code });
    expect(j2.ok).toBe(true);
    expect(j2.room?.status).toBe('playing');

    const j3 = await emitAck(p3, 'room:join', { code });
    expect(j3.ok).toBe(false);

    await emitAck(p1, 'room:leave');
    await emitAck(p2, 'room:leave');
  });

  it('expires idle temporary rooms and emits room:expired during TTL cleanup', async () => {
    const p1 = await connectClient('u_ttl_1', 'Sleeper');
    const created = await emitAck(p1, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 4, dotsSize: 50 },
    });
    const code = created.room!.code;

    const expiredPromise = new Promise<{ code: string }>((resolve) => {
      p1.once('room:expired', resolve);
    });

    manager.expireRoomForTest(code);
    const removed = manager.cleanupExpiredResources(Date.now() + 1000);
    expect(removed.removedRooms).toBeGreaterThanOrEqual(1);

    const evt = await expiredPromise;
    expect(evt.code).toBe(code);
    expect(manager.getRoomSnapshot(code)).toBeNull();
  });

  it('syncs lobby ready status across host and joiner, exposes health counts, and returns activeRoom on reconnect', async () => {
    const host = await connectClient('u_ready_host', 'HostReady');
    const joiner = await connectClient('u_ready_joiner', 'JoinReady');

    const created = await emitAck(host, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 4, dotsSize: 50 },
    });
    expect(created.ok).toBe(true);
    const code = created.room!.code;
    expect(created.room?.players[0]?.ready).toBe(true);
    expect(manager.getActiveRoomCount()).toBeGreaterThanOrEqual(1);
    expect(manager.getOnlineCount()).toBeGreaterThanOrEqual(2);

    const joined = await emitAck(joiner, 'room:join', { code });
    expect(joined.ok).toBe(true);
    expect(joined.room?.players.find((p) => p.id === 'u_ready_joiner')?.ready).toBe(false);

    const readyRes = await emitAck<{ ready?: boolean }>(joiner, 'room:ready', { ready: true });
    expect(readyRes.ok).toBe(true);
    expect(readyRes.ready).toBe(true);
    expect(readyRes.room?.players.find((p) => p.id === 'u_ready_joiner')?.ready).toBe(true);

    // Simulate temporary disconnect and reconnect with auth:register -> activeRoom returned
    joiner.disconnect();
    await new Promise((r) => setTimeout(r, 80));

    const reconnectedSock = ioClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
    clients.push(reconnectedSock);
    const regAck = await new Promise<{ ok: boolean; activeRoom?: RoomViewState | null }>((resolve) => {
      reconnectedSock.on('connect', () => {
        reconnectedSock.emit(
          'auth:register',
          { playerId: 'u_ready_joiner', name: 'JoinReady' },
          resolve
        );
      });
    });
    expect(regAck.ok).toBe(true);
    expect(regAck.activeRoom?.code).toBe(code);

    await emitAck(host, 'room:leave');
    await emitAck(reconnectedSock, 'room:leave');
  });
});

describe('Android Public Server URL Guard', () => {
  it('uses HTTPS Render backend fallback and blocks localhost/preview/http URLs on Android', () => {
    expect(DEFAULT_PUBLIC_SERVER_URL).toMatch(/^https:\/\//);
    expect(isDisallowedAndroidServerUrl(DEFAULT_PUBLIC_SERVER_URL)).toBe(false);
    expect(isDisallowedAndroidServerUrl('http://drago-the-connect-dots-1.onrender.com')).toBe(true);
    expect(isDisallowedAndroidServerUrl('http://localhost:3000')).toBe(true);
    expect(isDisallowedAndroidServerUrl('https://127.0.0.1:3000')).toBe(true);
    expect(isDisallowedAndroidServerUrl('https://ais-dev-example.run.app')).toBe(true);
    expect(isDisallowedAndroidServerUrl('https://ais-pre-example.run.app')).toBe(true);
  });
});

describe('QR Room Code Extraction', () => {
  it('extracts valid 6-digit codes from raw, prefixed, and URL QR strings and rejects junk', () => {
    expect(extractRoomCodeFromScan('482910')).toBe('482910');
    expect(extractRoomCodeFromScan('DRAGO-ROOM:739201')).toBe('739201');
    expect(extractRoomCodeFromScan('https://example.com/?room=112233')).toBe('112233');
    expect(extractRoomCodeFromScan('not-a-room-code')).toBeNull();
    expect(extractRoomCodeFromScan('1234')).toBeNull();
    expect(extractRoomCodeFromScan('DCO1:abc 123456 def')).toBeNull();
    expect(extractRoomCodeFromScan('DCA1:xyz 654321 uvw')).toBeNull();
  });
});

describe('Minimal Static App-Opening DRAGO Intro', () => {
  it('renders centered DRAGO title, static dragon tattoo outline beside it, Founder details, and zero extra controls', () => {
    expect(INTRO_TOTAL_DURATION_MS).toBe(4_800);

    const html = renderToStaticMarkup(
      createElement(CreatorIntro, {
        animationsEnabled: true,
        introEnabled: true,
        quality: 'medium',
        soundEnabled: true,
        soundVolume: 0.6,
        onFinish: () => {},
      })
    );

    expect(html).toContain('data-drago-title="true"');
    expect(html).toContain('DRAGO');
    expect(html).toContain('data-drago-tattoo="static"');
    expect(html).toContain('mix-blend-multiply');
    expect(html).toContain('<img');
    expect(html).toContain('Founder of the Demon Castle');
    expect(html).toContain('Instagram:');
    expect(html).toContain(INTRO_INSTAGRAM_HANDLE);
    expect(html).toContain(INTRO_INSTAGRAM_URL);

    // Strictly forbids animated canvas, menus, buttons, sliders, skip bars, or extra scenes
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('Skip Intro');
    expect(html).not.toContain('Replay');
    expect(html).not.toContain('Act 1/6');
    expect(html).not.toContain('Tap dragon');
    expect(html).not.toContain('fantasy-title-glow');

    const dragonHtml = renderToStaticMarkup(
      createElement(ArticulatedDragon, {
        wingAngle: 12,
        wingSpread: 1,
        tailPhase: 0.5,
        headAngle: -8,
        neckAngle: 5,
        jawOpen: 0.6,
        breathIntensity: 0.8,
        eyeGlow: 1,
        quality: 'high',
      })
    );
    expect(dragonHtml).toContain('<svg');
  });
});

describe('Founder-Only Personal Device Visuals', () => {
  const baseRoom: RoomViewState = {
    code: '445566',
    gameId: 'tictactoe',
    status: 'playing',
    options: {},
    players: [
      {
        id: 'founder-1',
        name: 'DRAGO',
        avatarColor: '#6D28D9',
        isBot: false,
        connected: true,
        seat: 0,
        isFounder: true,
        founderEffectsEnabled: true,
      },
      {
        id: 'player-2',
        name: 'Rival',
        avatarColor: '#1D63B8',
        isBot: false,
        connected: true,
        seat: 1,
        isFounder: false,
      },
    ],
    mySeat: 0,
    rematchVotes: [false, false],
    game: {
      gameId: 'tictactoe',
      data: {
        board: ['X', 'O', null, null, null, null, null, null, null],
        turnSeat: 0,
        winnerSeat: null,
        winningLine: null,
        isDraw: false,
      },
    },
  };

  it('shows sharp black-fire obsidian and crimson Founder ink on the Founder device (mySeat: 0)', () => {
    const html = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room: { ...baseRoom, mySeat: 0 },
        state: baseRoom.game!.gameId === 'tictactoe' ? baseRoom.game!.data : ({} as never),
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    expect(html).toContain('founder-symbol-glow');
    expect(html).toContain('data-founder-ink="true"');
    expect(html).toContain('#0B0608');
    expect(html).toContain('#DC2626');
  });

  it('shows the verified Founder black-fire ink to the opponent device (mySeat: 1) and never to non-Founder seats', () => {
    const html = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room: { ...baseRoom, mySeat: 1 },
        state: baseRoom.game!.gameId === 'tictactoe' ? baseRoom.game!.data : ({} as never),
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    expect(html).toContain('founder-symbol-glow');
    expect(html).toContain('data-founder-ink="true"');
    expect(html).toContain('#0B0608');
    expect(html).toContain('#DC2626');

    const nonFounderRoom: RoomViewState = {
      ...baseRoom,
      players: baseRoom.players.map((p) => ({ ...p, isFounder: false, founderBadge: null })),
      mySeat: 1,
    };
    const plainHtml = renderToStaticMarkup(
      createElement(TicTacToeGame, {
        room: nonFounderRoom,
        state: nonFounderRoom.game!.gameId === 'tictactoe' ? nonFounderRoom.game!.data : ({} as never),
        founderEffectsEnabled: true,
        onAction: () => {},
      })
    );
    expect(plainHtml).not.toContain('founder-symbol-glow');
    expect(plainHtml).not.toContain('data-founder-ink="true"');
  });
});

describe('Guest Identity Isolation', () => {
  it('never migrates a leaked DRAGO legacy name as a guest default and isolates auth vs guest names', () => {
    const storage = createMemoryStorage();
    storage.setItem(LEGACY_PLAYER_NAME_KEY, 'DRAGO');

    const guestName = getOrCreateGuestName(storage);
    expect(guestName.toUpperCase()).not.toBe('DRAGO');
    expect(storage.getItem(GUEST_PLAYER_NAME_KEY)).toBe(guestName);

    saveGuestName('Traveler', storage);
    expect(getOrCreateGuestName(storage)).toBe('Traveler');

    clearLegacyPlayerName(storage);
    expect(storage.getItem(LEGACY_PLAYER_NAME_KEY)).toBeNull();

    expect(
      resolveEffectiveAvatarUrl({
        isAuthenticated: false,
        accountAvatarUrl: 'https://example.com/founder.png',
        guestAvatarUrl: null,
      })
    ).toBeNull();
    expect(
      resolveEffectiveAvatarUrl({
        isAuthenticated: true,
        accountAvatarUrl: 'https://example.com/founder.png',
        guestAvatarUrl: 'preset:cat',
      })
    ).toBe('https://example.com/founder.png');
  });
});
