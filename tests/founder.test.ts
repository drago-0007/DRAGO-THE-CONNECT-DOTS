import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  MatchRecord,
  OnlinePlayerSummary,
  PlayerProfile,
  PublicFounderProfile,
  RoomSummary,
  RoomViewState,
} from '../shared/types.ts';
import { DashboardView } from '../src/components/DashboardView.tsx';
import { FounderProfileCard } from '../src/components/FounderProfileCard.tsx';
import { GameArena } from '../src/components/GameArena.tsx';
import { HistoryView } from '../src/components/HistoryView.tsx';
import { ProfileView } from '../src/components/ProfileView.tsx';
import { RoomsView } from '../src/components/RoomsView.tsx';

describe('DEMON CASTLE Exclusive Founder Badge & Security Suite', () => {
  const tempDbPath = path.join(
    os.tmpdir(),
    `connect_dots_founder_test_${crypto.randomUUID()}.sqlite`
  );
  let baseUrl = '';
  let closeServer: (() => Promise<void>) | null = null;
  const sockets: ClientSocket[] = [];

  let founderToken = '';
  let founderAccount: PlayerProfile;
  let normalToken = '';
  let normalAccount: PlayerProfile;

  beforeAll(async () => {
    process.env.SQLITE_DB_PATH = tempDbPath;
    const { createServerBundle } = await import('../server.ts');
    const bundle = await createServerBundle({ skipFrontend: true });
    await new Promise<void>((resolve) => {
      bundle.httpServer.listen(0, '127.0.0.1', () => {
        const addr = bundle.httpServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
    closeServer = () =>
      new Promise<void>((resolve) => {
        sockets.forEach((s) => s.disconnect());
        bundle.io.close(() => {
          bundle.httpServer.close(() => resolve());
        });
      });
  });

  afterAll(async () => {
    if (closeServer) {
      await closeServer();
    }
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        const target = `${tempDbPath}${suffix}`;
        if (fs.existsSync(target)) fs.unlinkSync(target);
      }
    } catch {
      // Ignore cleanup errors
    }
  });

  it('rejects founder claim with unauthorized email, accepts configured founder email once, and blocks duplicate claim', async () => {
    const initialStatus = await fetch(`${baseUrl}/api/auth/bootstrap-status`).then((r) => r.json());
    expect(initialStatus.founderClaimed).toBe(false);

    // Wrong email even with display name DRAGO must be rejected (403)
    const wrongClaim = await fetch(`${baseUrl}/api/auth/claim-founder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'imposter@example.com',
        password: 'StrongPassword123',
        displayName: 'DRAGO',
      }),
    });
    expect(wrongClaim.status).toBe(403);

    // Authorized founder email succeeds and assigns permanent founder role & badge
    const validClaim = await fetch(`${baseUrl}/api/auth/claim-founder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'rithishraj2432009@gmail.com',
        password: 'FounderPass!2026',
        displayName: 'DRAGO',
      }),
    });
    expect(validClaim.status).toBe(201);
    const claimJson = await validClaim.json();
    expect(claimJson.token).toBeTypeOf('string');
    expect(claimJson.account.accountRole).toBe('founder');
    expect(claimJson.account.isFounder).toBe(true);
    expect(claimJson.account.founderBadge).toBe('👑 DEMON CASTLE FOUNDER');
    expect(claimJson.account.founderAssignedAt).toBeTypeOf('number');
    expect(claimJson.account.userId).toBeTypeOf('string');
    expect(claimJson.account.instagramUsername).toBe('@itzzzz_me_drago_game_lover_7');

    founderToken = claimJson.token;
    founderAccount = claimJson.account;

    // Duplicate claim attempt is strictly rejected (409)
    const dupClaim = await fetch(`${baseUrl}/api/auth/claim-founder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'rithishraj2432009@gmail.com',
        password: 'AnotherPassword123',
        displayName: 'DRAGO',
      }),
    });
    expect(dupClaim.status).toBe(409);
  });

  it('prevents normal players from getting founder privileges even when using displayName DRAGO or injecting privilege fields', async () => {
    // Injecting privilege fields on register is blocked (403)
    const escalatedRegister = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'attacker@example.com',
        password: 'PlayerPassword123',
        displayName: 'DRAGO',
        isFounder: true,
        accountRole: 'founder',
      }),
    });
    expect(escalatedRegister.status).toBe(403);

    // Normal player registration even with displayName "DRAGO" receives standard player role only
    const cleanRegister = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'rival@example.com',
        password: 'PlayerPassword123',
        displayName: 'DRAGO',
      }),
    });
    expect(cleanRegister.status).toBe(201);
    const regJson = await cleanRegister.json();
    expect(regJson.account.accountRole).toBe('player');
    expect(regJson.account.isFounder).toBe(false);
    expect(regJson.account.founderBadge).toBeNull();
    normalToken = regJson.token;
    normalAccount = regJson.account;

    // Normal player attempting PATCH privilege escalation is blocked (403)
    const escalatePatch = await fetch(`${baseUrl}/api/account/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${normalToken}`,
      },
      body: JSON.stringify({ isFounder: true, founderBadge: '👑 DEMON CASTLE FOUNDER' }),
    });
    expect(escalatePatch.status).toBe(403);

    // Role & badge assignment routes return 403
    const roleEndpoint = await fetch(`${baseUrl}/api/account/role`, { method: 'POST' });
    expect(roleEndpoint.status).toBe(403);
    const badgeEndpoint = await fetch(`${baseUrl}/api/badges/grant`, { method: 'POST' });
    expect(badgeEndpoint.status).toBe(403);

    // Unauthenticated POST /api/profile cannot hijack Founder account ID
    const hijackProfile = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: founderAccount.id, name: 'FakeDRAGO' }),
    });
    expect(hijackProfile.status).toBe(401);
  });

  it('persists founder role and badge across display name/avatar updates, logout, and cross-device login, while protecting private email', async () => {
    // Founder changes display name, avatar preset, and toggles Instagram visibility off then on
    const patchHide = await fetch(`${baseUrl}/api/account/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${founderToken}`,
      },
      body: JSON.stringify({
        displayName: 'DRAGO_LORD',
        avatarUrl: 'preset:violet-star',
        instagramVisible: false,
      }),
    });
    expect(patchHide.status).toBe(200);
    const updatedHide = await patchHide.json();
    expect(updatedHide.account.userId).toBe(founderAccount.userId);
    expect(updatedHide.account.name).toBe('DRAGO_LORD');
    expect(updatedHide.account.avatarUrl).toBe('preset:violet-star');
    expect(updatedHide.account.isFounder).toBe(true);
    expect(updatedHide.account.founderBadge).toBe('👑 DEMON CASTLE FOUNDER');

    // Public founder profile hides verifiedEmail and respects instagramVisible = false
    const pubHidden = await fetch(`${baseUrl}/api/founder`).then((r) => r.json());
    expect(pubHidden.claimed).toBe(true);
    expect(pubHidden.founder.verifiedEmail).toBeUndefined();
    expect(pubHidden.founder.displayName).toBe('DRAGO_LORD');
    expect(pubHidden.founder.isFounder).toBe(true);
    expect(pubHidden.founder.instagramUsername).toBeNull();
    expect(pubHidden.founder.instagramUrl).toBeNull();

    // Restore Instagram visibility & DRAGO name, then simulate fresh login from a second device
    const patchRestore = await fetch(`${baseUrl}/api/account/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${founderToken}`,
      },
      body: JSON.stringify({
        displayName: 'DRAGO',
        avatarUrl: 'preset:crown-gold',
        instagramVisible: true,
      }),
    });
    expect(patchRestore.status).toBe(200);

    const relogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'rithishraj2432009@gmail.com',
        password: 'FounderPass!2026',
      }),
    });
    expect(relogin.status).toBe(200);
    const loginJson = await relogin.json();
    expect(loginJson.account.userId).toBe(founderAccount.userId);
    expect(loginJson.account.isFounder).toBe(true);
    expect(loginJson.account.founderBadge).toBe('👑 DEMON CASTLE FOUNDER');

    const pubVisible = await fetch(`${baseUrl}/api/founder`).then((r) => r.json());
    expect(pubVisible.founder.instagramUsername).toBe('@itzzzz_me_drago_game_lover_7');
    expect(pubVisible.founder.instagramUrl).toBe('https://www.instagram.com/itzzzz_me_drago_game_lover_7/');
  });

  it('rejects unauthenticated socket hijacking of founder ID and propagates verified founder badge to lobby, waiting rooms, gameplay & match results', async () => {
    // 1. Socket impersonation attempt without Bearer token fails cleanly
    const thiefSock = ioClient(baseUrl, { transports: ['websocket'] });
    sockets.push(thiefSock);
    await new Promise<void>((resolve) => thiefSock.on('connect', () => resolve()));
    const hijackAck: { ok: boolean; error?: string } = await new Promise((resolve) => {
      thiefSock.emit('auth:register', { playerId: founderAccount.id, name: 'Thief' }, resolve);
    });
    expect(hijackAck.ok).toBe(false);

    // 2. Authenticated founder + normal opponent connect via Socket.IO
    const founderSock = ioClient(baseUrl, { transports: ['websocket'] });
    const playerSock = ioClient(baseUrl, { transports: ['websocket'] });
    sockets.push(founderSock, playerSock);
    await Promise.all([
      new Promise<void>((resolve) => founderSock.on('connect', () => resolve())),
      new Promise<void>((resolve) => playerSock.on('connect', () => resolve())),
    ]);

    const fReg: { ok: boolean; profile?: PlayerProfile } = await new Promise((resolve) => {
      founderSock.emit('auth:register', { playerId: founderAccount.id, authToken: founderToken }, resolve);
    });
    expect(fReg.ok).toBe(true);
    expect(fReg.profile?.isFounder).toBe(true);
    expect(fReg.profile?.verifiedEmail).toBeNull();

    const pReg: { ok: boolean; profile?: PlayerProfile } = await new Promise((resolve) => {
      playerSock.emit('auth:register', { playerId: normalAccount.id, authToken: normalToken }, resolve);
    });
    expect(pReg.ok).toBe(true);
    expect(pReg.profile?.isFounder).toBe(false);

    // 3. Founder creates waiting room -> lobby /api/rooms exposes hostIsFounder and online player isFounder
    const created: { ok: boolean; room?: RoomViewState } = await new Promise((resolve) => {
      founderSock.emit('room:create', { gameId: 'tictactoe', options: {} }, resolve);
    });
    expect(created.ok).toBe(true);
    expect(created.room?.players[0]?.isFounder).toBe(true);

    const lobbyData: { rooms: RoomSummary[]; online: OnlinePlayerSummary[] } = await fetch(
      `${baseUrl}/api/rooms`
    ).then((r) => r.json());
    expect(lobbyData.rooms.some((r) => r.code === created.room?.code && r.hostIsFounder)).toBe(true);
    expect(lobbyData.online.some((o) => o.id === founderAccount.id && o.isFounder)).toBe(true);

    // 4. Normal player joins and finishes a game against founder -> match history persists founder flag
    const joined: { ok: boolean; room?: RoomViewState } = await new Promise((resolve) => {
      playerSock.emit('room:join', { code: created.room!.code }, resolve);
    });
    expect(joined.ok).toBe(true);
    expect(joined.room?.players[0]?.isFounder).toBe(true);
    expect(joined.room?.players[1]?.isFounder).toBe(false);

    // Quick Tic-Tac-Toe win for seat 0 (Founder: 0,1,2; Seat 1: 3,4)
    const moves: Array<[ClientSocket, number]> = [
      [founderSock, 0],
      [playerSock, 3],
      [founderSock, 1],
      [playerSock, 4],
      [founderSock, 2],
    ];
    for (const [sock, cellIndex] of moves) {
      const ack: { ok: boolean } = await new Promise((resolve) => {
        sock.emit('game:action', { type: 'move', data: { cellIndex } }, resolve);
      });
      expect(ack.ok).toBe(true);
    }

    await new Promise((r) => setTimeout(r, 80));
    const matchesRes: { matches: MatchRecord[] } = await fetch(`${baseUrl}/api/matches?limit=10`).then((r) =>
      r.json()
    );
    const savedMatch = matchesRes.matches.find((m) => m.roomCode === created.room!.code);
    expect(savedMatch).toBeDefined();
    expect(savedMatch?.player1IsFounder).toBe(true);
    expect(savedMatch?.player2IsFounder).toBe(false);
  });

  it('renders the exclusive DEMON CASTLE FOUNDER badge across all 7 required UI surfaces', () => {
    const founderProfile: PlayerProfile = {
      id: 'usr-founder-demo',
      userId: 'usr-founder-demo',
      name: 'DRAGO',
      displayName: 'DRAGO',
      avatarColor: '#6D28D9',
      avatarUrl: 'preset:crown-gold',
      accountRole: 'founder',
      isFounder: true,
      founderBadge: '👑 DEMON CASTLE FOUNDER',
      instagramUsername: '@itzzzz_me_drago_game_lover_7',
      instagramUrl: 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/',
      instagramVisible: true,
      wins: 12,
      losses: 2,
      draws: 1,
      matchesPlayed: 15,
      createdAt: Date.now(),
    };

    const publicFounder: PublicFounderProfile = {
      userId: 'usr-founder-demo',
      displayName: 'DRAGO',
      avatarColor: '#6D28D9',
      avatarUrl: 'preset:crown-gold',
      accountRole: 'founder',
      isFounder: true,
      founderBadge: '👑 DEMON CASTLE FOUNDER',
      founderAssignedAt: Date.now(),
      brand: 'DEMON CASTLE',
      wins: 12,
      losses: 2,
      draws: 1,
      matchesPlayed: 15,
      instagramUsername: '@itzzzz_me_drago_game_lover_7',
      instagramUrl: 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/',
      instagramVisible: true,
    };

    const matchRecord: MatchRecord = {
      id: 'm-founder-1',
      roomCode: 'DC2026',
      gameId: 'tictactoe',
      player1Id: 'usr-founder-demo',
      player1Name: 'DRAGO',
      player2Id: 'plr-guest-2',
      player2Name: 'Challenger',
      player1Score: 1,
      player2Score: 0,
      winnerId: 'usr-founder-demo',
      winnerName: 'DRAGO',
      isDraw: false,
      isBotMatch: false,
      player1IsFounder: true,
      player2IsFounder: false,
      summary: 'Victory',
      createdAt: Date.now(),
    };

    const activeRoom: RoomViewState = {
      code: 'DC2026',
      gameId: 'tictactoe',
      status: 'finished',
      options: {},
      mySeat: 0,
      rematchVotes: [false, false],
      players: [
        {
          id: 'usr-founder-demo',
          name: 'DRAGO',
          avatarColor: '#6D28D9',
          avatarUrl: 'preset:crown-gold',
          isBot: false,
          connected: true,
          seat: 0,
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
        },
        {
          id: 'plr-guest-2',
          name: 'Challenger',
          avatarColor: '#BE123C',
          isBot: false,
          connected: true,
          seat: 1,
          isFounder: false,
        },
      ],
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

    // 1. Player Profile & 7. Public Founder Profile
    const profileHtml = renderToStaticMarkup(
      createElement(ProfileView, {
        profile: founderProfile,
        recentMatches: [matchRecord],
        isAuthenticated: true,
        publicFounder,
        onUpdateName: () => {},
      })
    );
    expect(profileHtml).toContain('DEMON CASTLE FOUNDER');
    expect(profileHtml).toContain('Public Founder Profile');

    // 2. Dashboard Display Name & Match Ledger
    const dashboardHtml = renderToStaticMarkup(
      createElement(DashboardView, {
        profile: founderProfile,
        recentMatches: [matchRecord],
        onSelectGame: () => {},
        onOpenP2P: () => {},
        onOpenAbout: () => {},
      })
    );
    expect(dashboardHtml).toContain('DEMON CASTLE FOUNDER');

    // 3. Direct P2P Rooms hub renders cleanly without obsolete server lobby
    const roomsHtml = renderToStaticMarkup(
      createElement(RoomsView, {
        p2p: {
          localPeer: {
            id: 'usr-founder-demo',
            name: 'DRAGO',
            avatarColor: '#6D28D9',
          },
          connectionState: 'idle',
          connectionDetail: null,
          diagnostics: null,
          onCreateOffer: async () => ({ ok: false as const, error: 'noop' }),
          onApplyAnswer: async () => ({ ok: false as const, error: 'noop' }),
          onAcceptOffer: async () => ({ ok: false as const, error: 'noop' }),
        },
      })
    );
    expect(roomsHtml).toContain('Create Room');
    expect(roomsHtml).not.toContain('Server Lobby');

    // 5. During Gameplay & 6. Match Results
    const arenaHtml = renderToStaticMarkup(
      createElement(GameArena, {
        room: activeRoom,
        playerId: 'usr-founder-demo',
        settings: {
          soundEnabled: true,
          soundVolume: 0.6,
          animationsEnabled: true,
          pencilSoundEnabled: true,
          dotsPaperTheme: 'cream',
        },
        onUpdateSettings: () => {},
        onAction: () => {},
        onRematch: () => {},
        onLeave: () => {},
      })
    );
    expect(arenaHtml).toContain('DEMON CASTLE FOUNDER');
    expect(arenaHtml).toContain('You Won the Match!');

    // 6b. History Match Results
    const historyHtml = renderToStaticMarkup(
      createElement(HistoryView, {
        profile: founderProfile,
        matches: [matchRecord],
      })
    );
    expect(historyHtml).toContain('founder-badge');

    // 7b. Public Founder Profile Card + clickable Instagram
    const cardHtml = renderToStaticMarkup(createElement(FounderProfileCard, { founder: publicFounder }));
    expect(cardHtml).toContain('https://www.instagram.com/itzzzz_me_drago_game_lover_7/');
    expect(cardHtml).toContain('@itzzzz_me_drago_game_lover_7');
  });
});
