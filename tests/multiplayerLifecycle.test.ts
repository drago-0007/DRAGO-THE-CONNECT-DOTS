import http from 'node:http';
import { Server } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  canTransitionLifecycle,
  isEventForActiveSession,
  transitionLifecycle,
  type RoomHostLeftPayload,
  type RoomPlayerLeftPayload,
} from '../shared/multiplayerLifecycle.ts';
import type { RoomViewState } from '../shared/types.ts';
import { RoomManager } from '../server/roomManager.ts';
import {
  callNextBingoNumber,
  createBingoState,
  generateBingoCard,
  validateBingoClaim,
} from '../server/games/bingo.ts';
import { applyDotsMove, createDotsAndBoxesState } from '../server/games/dotsandboxes.ts';
import { apply2048Move, createBattle2048State } from '../server/games/game2048.ts';
import { createMemoryState, flipMemoryCard } from '../server/games/memory.ts';
import { createMovieBattleState, submitMovieGuess } from '../server/games/movies.ts';
import { createRpsState, projectRpsView, submitRpsChoice } from '../server/games/rps.ts';
import {
  createSixDigitState,
  projectSixDigitView,
  setSixDigitSecret,
  submitSixDigitGuess,
} from '../server/games/sixdigit.ts';
import { applyTicTacToeMove, createTicTacToeState } from '../server/games/tictactoe.ts';

describe('Centralized Multiplayer Lifecycle State Machine', () => {
  it('enforces allowed transitions and rejects illegal state jumps', () => {
    expect(canTransitionLifecycle('IDLE', 'CREATING_ROOM')).toBe(true);
    expect(canTransitionLifecycle('CREATING_ROOM', 'WAITING_FOR_PLAYERS')).toBe(true);
    expect(canTransitionLifecycle('WAITING_FOR_PLAYERS', 'IN_GAME')).toBe(true);
    expect(canTransitionLifecycle('IN_GAME', 'HOST_LEFT')).toBe(true);
    expect(canTransitionLifecycle('IN_GAME', 'ROOM_CLOSED')).toBe(true);
    expect(canTransitionLifecycle('IN_GAME', 'RECONNECTING')).toBe(true);
    expect(canTransitionLifecycle('RECONNECTING', 'IN_GAME')).toBe(true);
    expect(canTransitionLifecycle('HOST_LEFT', 'IN_GAME')).toBe(false);
    expect(canTransitionLifecycle('ROOM_CLOSED', 'IN_GAME')).toBe(false);
    expect(canTransitionLifecycle('SESSION_EXPIRED', 'IN_GAME')).toBe(false);
    expect(transitionLifecycle('HOST_LEFT', 'IN_GAME')).toBe('HOST_LEFT');
    expect(transitionLifecycle('HOST_LEFT', 'CONNECTED')).toBe('CONNECTED');
  });

  it('scopes events strictly to the active sessionId', () => {
    expect(isEventForActiveSession('sess-2', 'sess-2')).toBe(true);
    expect(isEventForActiveSession('sess-2', 'sess-1')).toBe(false);
    expect(isEventForActiveSession(null, 'sess-1')).toBe(false);
  });
});

describe('Multiplayer Lifecycle Tests A–O (Real Socket.IO + RoomManager)', () => {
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

  function connectClient(
    playerId: string,
    name: string
  ): Promise<{ socket: ClientSocket; activeRoom: RoomViewState | null }> {
    return new Promise((resolve) => {
      const sock = ioClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        forceNew: true,
      });
      clients.push(sock);
      sock.on('connect', () => {
        sock.emit(
          'auth:register',
          { playerId, name },
          (res: { ok: boolean; activeRoom?: RoomViewState | null }) =>
            resolve({ socket: sock, activeRoom: res?.activeRoom ?? null })
        );
      });
    });
  }

  function emitAck<T = Record<string, unknown>>(
    sock: ClientSocket,
    event: string,
    payload?: unknown
  ): Promise<{ ok: boolean; error?: string; code?: string; room?: RoomViewState; ignored?: boolean } & T> {
    return new Promise((resolve) => {
      if (payload !== undefined) {
        sock.emit(event, payload, resolve);
      } else {
        sock.emit(event, resolve);
      }
    });
  }

  // TEST A & B & C: 4-player creation, 3 guests join, host leaves active match -> all guests notified with "The host has left the game." & session cleaned up
  it('Tests A, B, C: 4P Dots & Boxes create/join, then host leaves active match and terminates cleanly for all 3 guests', async () => {
    const h = await connectClient('lc_host_abc', 'HostABC');
    const g1 = await connectClient('lc_g1_abc', 'Guest1');
    const g2 = await connectClient('lc_g2_abc', 'Guest2');
    const g3 = await connectClient('lc_g3_abc', 'Guest3');

    // Test A: create 4P room
    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 4, dotsSize: 50 },
    });
    expect(created.ok).toBe(true);
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;
    expect(sessionId).toBeTruthy();
    expect(created.room?.maxPlayers).toBe(4);
    expect(created.room?.status).toBe('waiting');

    // Test B: 3 guests join -> match starts
    await emitAck(g1.socket, 'room:join', { code });
    await emitAck(g2.socket, 'room:join', { code });
    const j3 = await emitAck(g3.socket, 'room:join', { code });
    expect(j3.ok).toBe(true);
    expect(j3.room?.status).toBe('playing');
    expect(j3.room?.players).toHaveLength(4);

    // Prepare listeners for host_left on all 3 guests
    const waitHostLeft = (sock: ClientSocket) =>
      new Promise<RoomHostLeftPayload>((resolve) => sock.once('room:host_left', resolve));

    const p1 = waitHostLeft(g1.socket);
    const p2 = waitHostLeft(g2.socket);
    const p3 = waitHostLeft(g3.socket);

    // Test C: Host intentionally leaves active 4P match
    const leaveRes = await emitAck(h.socket, 'room:leave', { code, sessionId });
    expect(leaveRes.ok).toBe(true);

    const [ev1, ev2, ev3] = await Promise.all([p1, p2, p3]);
    for (const ev of [ev1, ev2, ev3]) {
      expect(ev.code).toBe(code);
      expect(ev.sessionId).toBe(sessionId);
      expect(ev.reason).toBe('host_left');
      expect(ev.message).toBe('The host has left the game.');
    }

    // Room must be removed and recorded as host_left
    expect(manager.getRoomSnapshot(code)).toBeNull();
    expect(manager.getClosedRoomInfo(code)?.reason).toBe('host_left');

    // Gameplay actions after host leaves must be rejected
    const lateAct = await emitAck(g1.socket, 'game:action', {
      type: 'drawEdge',
      data: { edgeType: 'h', index: 0 },
      sessionId,
    });
    expect(lateAct.ok).toBe(false);
  });

  // TEST D: Guest leaves active 4P match -> match continues cleanly & leaver cannot restore
  it('Test D: Non-host guest leaves active 4P match, turn skips cleanly, remaining humans continue, leaver cannot restore', async () => {
    const h = await connectClient('lc_host_d', 'HostD');
    const g1 = await connectClient('lc_g1_d', 'Guest1D');
    const g2 = await connectClient('lc_g2_d', 'Guest2D');
    const g3 = await connectClient('lc_g3_d', 'Guest3D');

    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 4, dotsSize: 50 },
    });
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;

    await emitAck(g1.socket, 'room:join', { code });
    await emitAck(g2.socket, 'room:join', { code });
    await emitAck(g3.socket, 'room:join', { code });

    const leftNotice = new Promise<RoomPlayerLeftPayload>((resolve) =>
      h.socket.once('room:player_left', resolve)
    );
    await emitAck(g3.socket, 'room:leave', { code, sessionId });
    const notice = await leftNotice;
    expect(notice.wasHost).toBe(false);
    expect(notice.matchContinues).toBe(true);
    expect(manager.getRoomSnapshot(code)?.status).toBe('playing');

    // Leaver tries to rejoin active match they abandoned -> rejected
    const rejoin = await emitAck(g3.socket, 'room:join', { code });
    expect(rejoin.ok).toBe(false);
    expect(rejoin.code).toBe('ALREADY_LEFT');

    // Host cleans up
    await emitAck(h.socket, 'room:leave', { code, sessionId });
  });

  // TEST E & F: Temporary network disconnect preserves room; reconnect restores valid session
  it('Tests E & F: Temporary disconnect keeps match alive and reconnect restores valid activeRoom', async () => {
    const h = await connectClient('lc_host_ef', 'HostEF');
    const g = await connectClient('lc_guest_ef', 'GuestEF');

    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 2 },
    });
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;
    await emitAck(g.socket, 'room:join', { code });

    // Host temporarily drops connection (NOT intentional leave)
    h.socket.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    expect(manager.getRoomSnapshot(code)?.status).toBe('playing');

    // Guest temporarily drops and reconnects
    g.socket.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    const gReconn = await connectClient('lc_guest_ef', 'GuestEF');
    expect(gReconn.activeRoom?.code).toBe(code);
    expect(gReconn.activeRoom?.sessionId).toBe(sessionId);

    // Host reconnects cleanly
    const hReconn = await connectClient('lc_host_ef', 'HostEF');
    expect(hReconn.activeRoom?.code).toBe(code);
    expect(hReconn.activeRoom?.sessionId).toBe(sessionId);

    await emitAck(hReconn.socket, 'room:leave', { code, sessionId });
  });

  // TEST G: Host leaves intentionally and reopens app -> old session NEVER auto-restores
  it('Test G: Host leaves intentionally and reconnects -> activeRoom is null', async () => {
    const h = await connectClient('lc_host_g', 'HostG');
    const g = await connectClient('lc_guest_g', 'GuestG');

    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 2 },
    });
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;
    await emitAck(g.socket, 'room:join', { code });

    await emitAck(h.socket, 'room:leave', { code, sessionId });
    h.socket.disconnect();
    await new Promise((r) => setTimeout(r, 50));

    const reopened = await connectClient('lc_host_g', 'HostG');
    expect(reopened.activeRoom).toBeNull();
  });

  // TEST H: Repeated "Leave Game" presses are idempotent
  it('Test H: Repeated room:leave calls are strictly idempotent', async () => {
    const h = await connectClient('lc_host_h', 'HostH');
    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 2, dotsSize: 50 },
    });
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;

    const [r1, r2, r3] = await Promise.all([
      emitAck(h.socket, 'room:leave', { code, sessionId }),
      emitAck(h.socket, 'room:leave', { code, sessionId }),
      emitAck(h.socket, 'room:leave', { code, sessionId }),
    ]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(true);
    expect(manager.getRoomSnapshot(code)).toBeNull();
  });

  // TEST I: Closed room old reconnect fails cleanly with explicit code
  it('Test I: Joining a host-left/closed room fails cleanly with HOST_LEFT code', async () => {
    const h = await connectClient('lc_host_i', 'HostI');
    const g = await connectClient('lc_guest_i', 'GuestI');
    const late = await connectClient('lc_late_i', 'LateI');

    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 2 },
    });
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;
    await emitAck(g.socket, 'room:join', { code });
    await emitAck(h.socket, 'room:leave', { code, sessionId });

    const attempt = await emitAck(late.socket, 'room:join', { code });
    expect(attempt.ok).toBe(false);
    expect(attempt.code).toBe('HOST_LEFT');
  });

  // TEST J: Expired room old code rejected cleanly with SESSION_EXPIRED
  it('Test J: Expired room rejects old room code with SESSION_EXPIRED', async () => {
    const h = await connectClient('lc_host_j', 'HostJ');
    const g = await connectClient('lc_guest_j', 'GuestJ');

    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'dotsandboxes',
      options: { playerCount: 2, dotsSize: 50 },
    });
    const code = created.room!.code;
    manager.expireRoomForTest(code);
    manager.cleanupExpiredResources(Date.now() + 1000);

    const attempt = await emitAck(g.socket, 'room:join', { code });
    expect(attempt.ok).toBe(false);
    expect(attempt.code).toBe('SESSION_EXPIRED');
  });

  // TEST K & M: Two separate sessions stay isolated; stale sessionId event rejected in new session
  it('Tests K & M: Isolated sequential sessions get distinct sessionIds and reject stale session actions', async () => {
    const h = await connectClient('lc_host_km', 'HostKM');
    const g = await connectClient('lc_guest_km', 'GuestKM');

    const s1 = await emitAck(h.socket, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 2 },
    });
    const code1 = s1.room!.code;
    const sessionId1 = s1.room!.sessionId!;
    await emitAck(g.socket, 'room:join', { code: code1 });
    await emitAck(h.socket, 'room:leave', { code: code1, sessionId: sessionId1 });

    // New session 2
    const s2 = await emitAck(h.socket, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 2 },
    });
    const code2 = s2.room!.code;
    const sessionId2 = s2.room!.sessionId!;
    expect(sessionId2).not.toBe(sessionId1);
    await emitAck(g.socket, 'room:join', { code: code2 });

    // Stale action tagged with sessionId1 must be rejected!
    const staleAct = await emitAck(h.socket, 'game:action', {
      type: 'move',
      data: { cellIndex: 0 },
      sessionId: sessionId1,
    });
    expect(staleAct.ok).toBe(false);
    expect(staleAct.code).toBe('STALE_SESSION');

    // Stale leave tagged with sessionId1 must NOT terminate session 2!
    const staleLeave = await emitAck(h.socket, 'room:leave', {
      code: code1,
      sessionId: sessionId1,
    });
    expect(staleLeave.ignored).toBe(true);
    expect(manager.getRoomSnapshot(code2)?.status).toBe('playing');

    await emitAck(h.socket, 'room:leave', { code: code2, sessionId: sessionId2 });
  });

  // TEST N & O: Unauthorized invite/rematch & full room rejection
  it('Tests N & O: Rejects unauthorized invite, premature rematch, invalid code, and full-room join', async () => {
    const h = await connectClient('lc_host_no', 'HostNO');
    const g = await connectClient('lc_guest_no', 'GuestNO');
    const outsider = await connectClient('lc_out_no', 'OutsiderNO');

    const created = await emitAck(h.socket, 'room:create', {
      gameId: 'tictactoe',
      options: { playerCount: 2 },
    });
    const code = created.room!.code;
    const sessionId = created.room!.sessionId!;

    // Invalid code format
    const badCode = await emitAck(outsider.socket, 'room:join', { code: 'ABCDEF' });
    expect(badCode.ok).toBe(false);

    // Outsider cannot send invites for a room they aren't in
    const badInvite = await emitAck(outsider.socket, 'room:invite', {
      targetPlayerId: 'lc_guest_no',
      roomCode: code,
    });
    expect(badInvite.ok).toBe(false);

    await emitAck(g.socket, 'room:join', { code });

    // Full room rejects 3rd player
    const fullJoin = await emitAck(outsider.socket, 'room:join', { code });
    expect(fullJoin.ok).toBe(false);
    expect(fullJoin.code).toBe('MATCH_STARTED');

    // Premature rematch during active play is rejected
    const earlyRematch = await emitAck(h.socket, 'game:rematch');
    expect(earlyRematch.ok).toBe(false);

    await emitAck(h.socket, 'room:leave', { code, sessionId });
  });
});

describe('All 8 Game Engines Rule Sanity Checks', () => {
  it('verifies core invariants across Dots & Boxes, TicTacToe, SixDigit, Memory, 2048, RPS, Movies, Bingo', () => {
    // 1. Dots and Boxes 4P
    const dab = createDotsAndBoxesState(50, undefined, 4);
    expect(dab.scores).toHaveLength(4);
    const dabMove = applyDotsMove(dab, 0, 'h', 0);
    expect(dabMove.ok).toBe(true);
    if (dabMove.ok) expect(dabMove.state.turnSeat).toBe(1);

    // 2. Tic-Tac-Toe
    const ttt = createTicTacToeState(0);
    const m1 = applyTicTacToeMove(ttt, 0, 0);
    expect(m1.ok).toBe(true);
    if (m1.ok) {
      expect(applyTicTacToeMove(m1.state, 1, 0).ok).toBe(false);
    }

    // 3. Six-Digit zero-leak secret privacy
    let sd = createSixDigitState();
    const s0 = setSixDigitSecret(sd, 0, '123456');
    expect(s0.ok).toBe(true);
    if (s0.ok) sd = s0.state;
    const s1 = setSixDigitSecret(sd, 1, '654321');
    expect(s1.ok).toBe(true);
    if (s1.ok) sd = s1.state;
    const view0 = projectSixDigitView(sd, 0);
    expect(view0.mySecret).toBe('123456');
    expect(view0.revealedSecrets).toEqual([null, null]);
    const g0 = submitSixDigitGuess(sd, 0, '654321');
    expect(g0.ok && g0.finished).toBe(true);

    // 4. Memory
    const mem = createMemoryState(16);
    const f1 = flipMemoryCard(mem, 0, 0);
    expect(f1.ok).toBe(true);

    // 5. 2048 identical starting grids
    const b2048 = createBattle2048State();
    expect(b2048.players[0].grid).toEqual(b2048.players[1].grid);
    expect(apply2048Move(b2048, 0, 'left').ok).toBe(true);

    // 6. RPS zero-leak hidden choice
    let rps = createRpsState(3);
    const rc = submitRpsChoice(rps, 0, 'rock');
    expect(rc.ok).toBe(true);
    if (rc.ok) rps = rc.state;
    expect(projectRpsView(rps, 1).myChoice).toBeNull();
    expect(projectRpsView(rps, 1).opponentLocked).toBe(true);

    // 7. Movie Battle
    const mv = createMovieBattleState(5);
    const targetTitle = mv.rounds[0].title;
    const mr = submitMovieGuess(mv, 0, targetTitle);
    expect(mr.ok && mr.roundResolved).toBe(true);

    // 8. Bingo 75th-number claim window fix
    let bingo = createBingoState();
    bingo = { ...bingo, cards: [generateBingoCard(), generateBingoCard()] };
    // Draw down to 1 remaining number
    while (bingo.drawDeck.length > 1) {
      const step = callNextBingoNumber(bingo);
      bingo = step.state;
    }
    const lastDraw = callNextBingoNumber(bingo);
    expect(lastDraw.number).not.toBeNull();
    // 75th draw MUST still give players one claim window (exhausted === false)
    expect(lastDraw.exhausted).toBe(false);
    const afterWindow = callNextBingoNumber(lastDraw.state);
    expect(afterWindow.exhausted).toBe(true);
    expect(validateBingoClaim(bingo, 0).ok).toBe(true);
  });
});
