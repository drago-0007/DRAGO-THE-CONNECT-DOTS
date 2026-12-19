import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type {
  DotBotDifficulty,
  GameId,
  GameViewState,
  OnlinePlayerSummary,
  PlayerProfile,
  RoomInvitePayload,
  RoomOptions,
  RoomPlayer,
  RoomSummary,
  RoomViewState,
} from '../shared/types.ts';
import { GAME_CATALOG } from '../shared/types.ts';
import { sanitizePublicProfile, verifySessionToken } from './auth.ts';
import { getOrCreatePlayer, recordCompletedMatch } from './db.ts';
import {
  callNextBingoNumber,
  createBingoState,
  findWinningBingoLine,
  projectBingoView,
  validateBingoClaim,
  type BingoServerState,
} from './games/bingo.ts';
import { pickDotBotMove } from './games/dotbot.ts';
import {
  applyDotsMove,
  createDotsAndBoxesState,
  sanitizeDotsSize,
  type DotsAndBoxesState,
} from './games/dotsandboxes.ts';
import {
  apply2048Move,
  createBattle2048State,
  finish2048Player,
  type Battle2048State,
  type Direction2048,
} from './games/game2048.ts';
import {
  createMemoryState,
  flipMemoryCard,
  pickMemoryBotFlip,
  projectMemoryView,
  resolveMemoryMismatch,
  type MemoryServerState,
} from './games/memory.ts';
import {
  advanceMovieRound,
  createMovieBattleState,
  projectMovieBattleView,
  submitMovieGuess,
  voteSkipMovieRound,
  type MovieBattleServerState,
} from './games/movies.ts';
import {
  createRpsState,
  pickRpsBotChoice,
  projectRpsView,
  submitRpsChoice,
  type RpsServerState,
} from './games/rps.ts';
import {
  createSixDigitState,
  generateRandomSixDigitSecret,
  pickSixDigitBotGuess,
  projectSixDigitView,
  setSixDigitSecret,
  submitSixDigitGuess,
  type SixDigitServerState,
} from './games/sixdigit.ts';
import {
  applyTicTacToeMove,
  createTicTacToeState,
  pickTicTacToeBotMove,
  type TicTacToeState,
} from './games/tictactoe.ts';

type InternalGameState =
  | { gameId: 'tictactoe'; data: TicTacToeState }
  | { gameId: 'sixdigit'; data: SixDigitServerState }
  | { gameId: 'memory'; data: MemoryServerState }
  | { gameId: '2048'; data: Battle2048State }
  | { gameId: 'rps'; data: RpsServerState }
  | { gameId: 'dotsandboxes'; data: DotsAndBoxesState }
  | { gameId: 'movies'; data: MovieBattleServerState }
  | { gameId: 'bingo'; data: BingoServerState };

interface InternalRoom {
  code: string;
  gameId: GameId;
  status: 'waiting' | 'playing' | 'finished';
  options: RoomOptions;
  players: RoomPlayer[];
  rematchVotes: [boolean, boolean];
  game: InternalGameState | null;
  recordedMatch: boolean;
  createdAt: number;
  timers: {
    bot?: ReturnType<typeof setTimeout>;
    memory?: ReturnType<typeof setTimeout>;
    movie?: ReturnType<typeof setTimeout>;
    bingo?: ReturnType<typeof setInterval>;
  };
}

interface OnlineSession {
  player: PlayerProfile;
  socketIds: Set<string>;
  roomCode: string | null;
}

const SIX_DIGIT_CODE_RE = /^\d{6}$/;

export function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!existing.has(code)) return code;
  }
  return String(100000 + ((Date.now() + crypto.randomInt(0, 9999)) % 900000));
}

function isValidGameId(value: unknown): value is GameId {
  return GAME_CATALOG.some((g) => g.id === value);
}

export class RoomManager {
  private io: Server;
  private rooms = new Map<string, InternalRoom>();
  private online = new Map<string, OnlineSession>();
  private socketToPlayer = new Map<string, string>();
  private queue: Array<{ playerId: string; gameId: GameId | 'any'; joinedAt: number }> = [];
  private actionTimestamps = new Map<string, number[]>();

  constructor(io: Server) {
    this.io = io;
  }

  private checkRateLimit(playerId: string): boolean {
    const now = Date.now();
    const history = (this.actionTimestamps.get(playerId) ?? []).filter((t) => now - t < 1000);
    if (history.length >= 25) {
      return false;
    }
    history.push(now);
    this.actionTimestamps.set(playerId, history);
    return true;
  }

  private clearRoomTimers(room: InternalRoom): void {
    if (room.timers.bot) clearTimeout(room.timers.bot);
    if (room.timers.memory) clearTimeout(room.timers.memory);
    if (room.timers.movie) clearTimeout(room.timers.movie);
    if (room.timers.bingo) clearInterval(room.timers.bingo);
    room.timers = {};
  }

  private initGameState(gameId: GameId, options: RoomOptions): InternalGameState {
    switch (gameId) {
      case 'tictactoe':
        return { gameId, data: createTicTacToeState(0) };
      case 'sixdigit': {
        let state = createSixDigitState();
        if (options.vsBot) {
          const res = setSixDigitSecret(state, 1, generateRandomSixDigitSecret());
          if (res.ok) state = res.state;
        }
        return { gameId, data: state };
      }
      case 'memory':
        return { gameId, data: createMemoryState(options.memorySize === 24 ? 24 : 16) };
      case '2048':
        return { gameId, data: createBattle2048State() };
      case 'rps':
        return { gameId, data: createRpsState(3) };
      case 'dotsandboxes': {
        const dotSize = sanitizeDotsSize(options.dotsSize, 50);
        const diff: DotBotDifficulty | undefined = options.vsBot
          ? options.botDifficulty ?? 'normal'
          : undefined;
        return { gameId, data: createDotsAndBoxesState(dotSize, diff, 2) };
      }
      case 'movies':
        return { gameId, data: createMovieBattleState(5) };
      case 'bingo':
        return { gameId, data: createBingoState() };
    }
  }

  private projectGameView(game: InternalGameState | null, viewerSeat: 0 | 1 | null): GameViewState | null {
    if (!game) return null;
    switch (game.gameId) {
      case 'tictactoe':
        return { gameId: 'tictactoe', data: game.data };
      case 'sixdigit':
        return { gameId: 'sixdigit', data: projectSixDigitView(game.data, viewerSeat) };
      case 'memory':
        return { gameId: 'memory', data: projectMemoryView(game.data) };
      case '2048':
        return { gameId: '2048', data: game.data };
      case 'rps':
        return { gameId: 'rps', data: projectRpsView(game.data, viewerSeat) };
      case 'dotsandboxes':
        return { gameId: 'dotsandboxes', data: game.data };
      case 'movies':
        return { gameId: 'movies', data: projectMovieBattleView(game.data) };
      case 'bingo':
        return { gameId: 'bingo', data: projectBingoView(game.data, viewerSeat) };
    }
  }

  private buildRoomView(room: InternalRoom, viewerPlayerId: string): RoomViewState {
    const player = room.players.find((p) => p.id === viewerPlayerId);
    const mySeat = player ? (player.seat as 0 | 1) : null;
    return {
      code: room.code,
      gameId: room.gameId,
      status: room.status,
      options: room.options,
      players: room.players,
      mySeat,
      rematchVotes: room.rematchVotes,
      game: this.projectGameView(room.game, mySeat),
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    for (const p of room.players) {
      if (p.isBot) continue;
      const session = this.online.get(p.id);
      if (!session) continue;
      const view = this.buildRoomView(room, p.id);
      for (const sid of session.socketIds) {
        this.io.to(sid).emit('room:state', view);
      }
    }
  }

  private emitLobbyState(): void {
    this.io.emit('lobby:rooms', this.getOpenRooms());
    this.io.emit('lobby:online', this.getOnlinePlayers());
  }

  public getOpenRooms(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.status === 'waiting' && room.players.length < 2) {
        const host = room.players[0];
        list.push({
          code: room.code,
          gameId: room.gameId,
          hostName: host?.name ?? 'Host',
          hostIsFounder: Boolean(host?.isFounder),
          hostFounderBadge: host?.isFounder ? host.founderBadge ?? null : null,
          playerCount: room.players.length,
          status: room.status,
          options: room.options,
          createdAt: room.createdAt,
        });
      }
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  public getOnlinePlayers(): OnlinePlayerSummary[] {
    const list: OnlinePlayerSummary[] = [];
    for (const session of this.online.values()) {
      if (session.socketIds.size > 0) {
        list.push({
          id: session.player.id,
          name: session.player.name,
          avatarColor: session.player.avatarColor,
          avatarUrl: session.player.avatarUrl ?? null,
          inRoomCode: session.roomCode,
          isFounder: Boolean(session.player.isFounder),
          founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
        });
      }
    }
    return list;
  }

  public syncAuthenticatedPlayer(profile: PlayerProfile): void {
    const session = this.online.get(profile.id);
    if (!session) return;
    session.player = profile;
    if (session.roomCode) {
      const room = this.rooms.get(session.roomCode);
      if (room) {
        const rp = room.players.find((p) => p.id === profile.id);
        if (rp) {
          rp.name = profile.name;
          rp.avatarColor = profile.avatarColor;
          rp.avatarUrl = profile.avatarUrl ?? null;
          rp.isFounder = Boolean(profile.isFounder);
          rp.founderBadge = profile.isFounder ? profile.founderBadge ?? null : null;
          this.broadcastRoomState(room);
        }
      }
    }
    this.emitLobbyState();
  }

  private startRoomTimers(room: InternalRoom): void {
    this.clearRoomTimers(room);
    if (room.status !== 'playing' || !room.game) return;

    if (room.game.gameId === 'bingo') {
      room.timers.bingo = setInterval(() => {
        if (room.status !== 'playing' || !room.game || room.game.gameId !== 'bingo') {
          this.clearRoomTimers(room);
          return;
        }
        const next = callNextBingoNumber(room.game.data);
        room.game.data = next.state;

        // If playing vs DotBot, check if DotBot completed a Bingo line
        const botPlayer = room.players.find((p) => p.isBot);
        if (botPlayer && next.state.winnerSeat === null) {
          const botSeat = botPlayer.seat as 0 | 1;
          const botLine = findWinningBingoLine(
            next.state.cards[botSeat],
            next.state.calledNumbers
          );
          if (botLine) {
            const claim = validateBingoClaim(next.state, botSeat);
            if (claim.ok && claim.valid) {
              room.game.data = claim.state;
              this.finalizeMatch(room, botSeat, false, [0, 1], 'DotBot called Bingo!');
            }
          }
        }

        if (next.exhausted && room.game.data.winnerSeat === null) {
          this.finalizeMatch(room, null, true, [0, 0], 'All 75 numbers drawn in a draw.');
        }

        this.broadcastRoomState(room);
      }, 2600);
    }

    this.scheduleBotTurnIfNeeded(room);
  }

  private scheduleBotTurnIfNeeded(room: InternalRoom): void {
    if (room.status !== 'playing' || !room.game) return;
    const bot = room.players.find((p) => p.isBot);
    if (!bot) return;

    const botSeat = bot.seat as 0 | 1;
    const g = room.game;
    const shouldAct =
      (g.gameId === 'tictactoe' && g.data.turnSeat === botSeat && g.data.winnerSeat === null && !g.data.isDraw) ||
      (g.gameId === 'dotsandboxes' && g.data.turnSeat === botSeat && g.data.winnerSeat === null && !g.data.isDraw) ||
      (g.gameId === 'sixdigit' && g.data.phase === 'playing' && g.data.turnSeat === botSeat && g.data.winnerSeat === null) ||
      (g.gameId === 'memory' && g.data.turnSeat === botSeat && !g.data.locked && g.data.winnerSeat === null && !g.data.isDraw) ||
      (g.gameId === 'rps' && g.data.pendingChoices[botSeat] === null && g.data.winnerSeat === null);

    if (!shouldAct) return;

    if (room.timers.bot) clearTimeout(room.timers.bot);
    const delay = g.gameId === 'dotsandboxes' ? 520 : 580;

    room.timers.bot = setTimeout(() => {
      this.executeBotTurn(room);
    }, delay);
  }

  private executeBotTurn(room: InternalRoom): void {
    if (room.status !== 'playing' || !room.game) return;
    const bot = room.players.find((p) => p.isBot);
    if (!bot) return;

    const botSeat = bot.seat as 0 | 1;
    const g = room.game;
    if (g.gameId === 'tictactoe') {
      const idx = pickTicTacToeBotMove(g.data, botSeat);
      if (idx >= 0) {
        const res = applyTicTacToeMove(g.data, botSeat, idx);
        if (res.ok) {
          g.data = res.state;
          if (res.finished) {
            this.finalizeMatch(
              room,
              res.state.winnerSeat,
              res.state.isDraw,
              [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
              res.state.isDraw ? 'Tic-Tac-Toe ended in a draw.' : 'Tic-Tac-Toe victory.'
            );
          }
          this.broadcastRoomState(room);
        }
      }
      return;
    }

    if (g.gameId === 'dotsandboxes') {
      const diff = room.options.botDifficulty ?? 'normal';
      const move = pickDotBotMove(g.data, diff);
      if (move) {
        const res = applyDotsMove(g.data, botSeat, move.edge.type, move.edge.index, {
          mood: move.mood,
          message: move.message,
        });
        if (res.ok) {
          g.data = res.state;
          if (res.finished) {
            this.finalizeMatch(
              room,
              res.state.winnerSeat as 0 | 1 | null,
              res.state.isDraw,
              [res.state.scores[0] ?? 0, res.state.scores[1] ?? 0],
              `Dots and Boxes (${res.state.dotCount} dots): ${res.state.scores[0]}–${res.state.scores[1]}`
            );
          } else {
            this.scheduleBotTurnIfNeeded(room);
          }
          this.broadcastRoomState(room);
        }
      }
      return;
    }

    if (g.gameId === 'sixdigit') {
      const guess = pickSixDigitBotGuess(g.data, botSeat);
      const res = submitSixDigitGuess(g.data, botSeat, guess);
      if (res.ok) {
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            false,
            [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
            `Cracked in ${res.state.guesses.length} total guesses.`
          );
        }
        this.broadcastRoomState(room);
      }
      return;
    }

    if (g.gameId === 'memory') {
      const idx = pickMemoryBotFlip(g.data);
      if (idx >= 0) {
        const res = flipMemoryCard(g.data, botSeat, idx);
        if (res.ok) {
          g.data = res.state;
          if (res.finished) {
            this.finalizeMatch(
              room,
              res.state.winnerSeat,
              res.state.isDraw,
              res.state.scores,
              `Memory pairs: ${res.state.scores[0]}–${res.state.scores[1]}`
            );
          } else if (res.needsResolve) {
            room.timers.memory = setTimeout(() => {
              if (room.game?.gameId === 'memory') {
                room.game.data = resolveMemoryMismatch(room.game.data);
                this.broadcastRoomState(room);
              }
            }, 900);
          } else {
            // Bot flipped 1st card or matched pair — keep going!
            this.scheduleBotTurnIfNeeded(room);
          }
          this.broadcastRoomState(room);
        }
      }
      return;
    }

    if (g.gameId === 'rps') {
      const choice = pickRpsBotChoice();
      const res = submitRpsChoice(g.data, botSeat, choice);
      if (res.ok) {
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            false,
            res.state.scores,
            `Rock Paper Scissors: ${res.state.scores[0]}–${res.state.scores[1]}`
          );
        }
        this.broadcastRoomState(room);
      }
    }
  }

  private finalizeMatch(
    room: InternalRoom,
    winnerSeat: 0 | 1 | null,
    isDraw: boolean,
    scores: [number, number],
    summary: string
  ): void {
    room.status = 'finished';
    this.clearRoomTimers(room);

    if (room.recordedMatch || room.players.length < 2) return;
    room.recordedMatch = true;

    const p1 = room.players[0];
    const p2 = room.players[1];
    const winner = winnerSeat !== null ? room.players[winnerSeat] : null;

    void recordCompletedMatch({
      id: crypto.randomUUID(),
      roomCode: room.code,
      gameId: room.gameId,
      player1Id: p1.id,
      player1Name: p1.name,
      player2Id: p2.id,
      player2Name: p2.name,
      player1Score: scores[0],
      player2Score: scores[1],
      winnerId: winner ? winner.id : null,
      winnerName: winner ? winner.name : null,
      isDraw,
      isBotMatch: Boolean(room.options.vsBot || p2.isBot),
      player1IsFounder: Boolean(p1.isFounder),
      player2IsFounder: Boolean(p2.isFounder),
      summary,
    }).catch((err) => {
      console.error('Failed to persist completed match:', err);
    });
  }

  public registerSocket(socket: Socket): void {
    socket.on(
      'auth:register',
      async (
        payload: { playerId?: string; name?: string; avatarColor?: string; authToken?: string },
        cb?: Function
      ) => {
        const rawToken =
          typeof payload?.authToken === 'string'
            ? payload.authToken
            : typeof socket.handshake.auth?.token === 'string'
              ? socket.handshake.auth.token
              : undefined;
        const verifiedToken = verifySessionToken(rawToken);

        let profile: PlayerProfile;
        try {
          if (verifiedToken) {
            profile = await getOrCreatePlayer(verifiedToken.sub, undefined, undefined, {
              allowAuthenticated: true,
            });
          } else {
            const playerId =
              typeof payload?.playerId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(payload.playerId)
                ? payload.playerId
                : `plr-${crypto.randomUUID()}`;
            profile = await getOrCreatePlayer(playerId, payload?.name, payload?.avatarColor);
          }
        } catch (err) {
          if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
            cb?.({ ok: false, error: 'Sign in required to access this registered account.' });
            return;
          }
          console.error('Failed to register player in database:', err);
          cb?.({ ok: false, error: 'Database unavailable while registering player.' });
          return;
        }

        if (!socket.connected) {
          return;
        }

        this.socketToPlayer.set(socket.id, profile.id);

        let session = this.online.get(profile.id);
        if (!session) {
          session = { player: profile, socketIds: new Set([socket.id]), roomCode: null };
          this.online.set(profile.id, session);
        } else {
          session.player = profile;
          session.socketIds.add(socket.id);
        }

        // Restore room connection if player was in an active room
        let activeRoomView: RoomViewState | null = null;
        if (session.roomCode) {
          const room = this.rooms.get(session.roomCode);
          if (room) {
            const rp = room.players.find((p) => p.id === profile.id);
            if (rp) {
              rp.connected = true;
              rp.name = profile.name;
              rp.avatarColor = profile.avatarColor;
              rp.avatarUrl = profile.avatarUrl ?? null;
              rp.isFounder = Boolean(profile.isFounder);
              rp.founderBadge = profile.isFounder ? profile.founderBadge ?? null : null;
              activeRoomView = this.buildRoomView(room, profile.id);
              this.broadcastRoomState(room);
            } else {
              session.roomCode = null;
            }
          } else {
            session.roomCode = null;
          }
        }

        this.emitLobbyState();
        cb?.({ ok: true, profile: sanitizePublicProfile(profile), activeRoom: activeRoomView });
      }
    );

    socket.on('room:create', (payload: { gameId: GameId; options?: RoomOptions }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
      if (!isValidGameId(payload?.gameId)) return cb?.({ ok: false, error: 'Invalid game selected.' });

      const session = this.online.get(playerId);
      if (!session) return cb?.({ ok: false, error: 'Session not found.' });

      if (session.roomCode) {
        this.handleLeaveRoom(playerId, session.roomCode);
      }
      this.removeFromQueue(playerId);

      const existingCodes = new Set(this.rooms.keys());
      const code = generateRoomCode(existingCodes);
      const catalog = GAME_CATALOG.find((g) => g.id === payload.gameId)!;
      const options: RoomOptions = {
        dotsSize: payload.options?.dotsSize,
        botDifficulty: payload.options?.botDifficulty ?? 'normal',
        vsBot: Boolean(payload.options?.vsBot && catalog.supportsBot),
        memorySize: payload.options?.memorySize === 24 ? 24 : 16,
      };

      const players: RoomPlayer[] = [
        {
          id: session.player.id,
          name: session.player.name,
          avatarColor: session.player.avatarColor,
          avatarUrl: session.player.avatarUrl ?? null,
          isBot: false,
          connected: true,
          seat: 0,
          isFounder: Boolean(session.player.isFounder),
          founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
        },
      ];

      if (options.vsBot) {
        players.push({
          id: `bot-dotbot-${options.botDifficulty}`,
          name: `DotBot (${(options.botDifficulty ?? 'normal').replace(/^\w/, (c) => c.toUpperCase())})`,
          avatarColor: '#8B5CF6',
          isBot: true,
          connected: true,
          seat: 1,
          isFounder: false,
          founderBadge: null,
        });
      }

      const room: InternalRoom = {
        code,
        gameId: payload.gameId,
        status: options.vsBot ? 'playing' : 'waiting',
        options,
        players,
        rematchVotes: [false, false],
        game: options.vsBot ? this.initGameState(payload.gameId, options) : null,
        recordedMatch: false,
        createdAt: Date.now(),
        timers: {},
      };

      this.rooms.set(code, room);
      session.roomCode = code;

      if (room.status === 'playing') {
        this.startRoomTimers(room);
      }

      this.broadcastRoomState(room);
      this.emitLobbyState();
      cb?.({ ok: true, room: this.buildRoomView(room, playerId) });
    });

    socket.on('room:join', (payload: { code: string }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });

      const session = this.online.get(playerId);
      if (!session) return cb?.({ ok: false, error: 'Session not found.' });

      const code = String(payload?.code || '').trim();
      if (!SIX_DIGIT_CODE_RE.test(code)) {
        return cb?.({ ok: false, error: 'Room code must be exactly 6 numeric digits (000000–999999).' });
      }
      const room = this.rooms.get(code);
      if (!room) return cb?.({ ok: false, error: `Room "${code}" was not found or has expired.` });

      const existingPlayer = room.players.find((p) => p.id === playerId);
      if (existingPlayer) {
        existingPlayer.connected = true;
        session.roomCode = code;
        this.broadcastRoomState(room);
        this.emitLobbyState();
        return cb?.({ ok: true, room: this.buildRoomView(room, playerId) });
      }

      if (room.players.length >= 2) {
        return cb?.({ ok: false, error: 'Room is already full.' });
      }

      if (session.roomCode && session.roomCode !== code) {
        this.handleLeaveRoom(playerId, session.roomCode);
      }
      this.removeFromQueue(playerId);

      room.players.push({
        id: session.player.id,
        name: session.player.name,
        avatarColor: session.player.avatarColor,
        avatarUrl: session.player.avatarUrl ?? null,
        isBot: false,
        connected: true,
        seat: 1,
        isFounder: Boolean(session.player.isFounder),
        founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
      });

      room.status = 'playing';
      room.game = this.initGameState(room.gameId, room.options);
      room.recordedMatch = false;
      room.rematchVotes = [false, false];
      session.roomCode = code;

      this.startRoomTimers(room);
      this.broadcastRoomState(room);
      this.emitLobbyState();
      cb?.({ ok: true, room: this.buildRoomView(room, playerId) });
    });

    socket.on('room:leave', (_payload: unknown, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: true });
      const session = this.online.get(playerId);
      if (session?.roomCode) {
        this.handleLeaveRoom(playerId, session.roomCode);
      }
      cb?.({ ok: true });
    });

    socket.on('room:invite', (payload: { targetPlayerId: string; roomCode: string }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Not registered.' });
      const sender = this.online.get(playerId);
      const target = this.online.get(payload?.targetPlayerId);
      const room = this.rooms.get(String(payload?.roomCode || '').toUpperCase());

      if (!sender || !target || !room) {
        return cb?.({ ok: false, error: 'Player or room unavailable.' });
      }

      const invite: RoomInvitePayload = {
        roomCode: room.code,
        gameId: room.gameId,
        fromPlayerId: sender.player.id,
        fromPlayerName: sender.player.name,
      };
      for (const sid of target.socketIds) {
        this.io.to(sid).emit('room:invite', invite);
      }
      cb?.({ ok: true });
    });

    socket.on(
      'p2p:signal',
      (payload: { roomCode?: string; kind?: string; data?: unknown }, cb?: Function) => {
        const playerId = this.socketToPlayer.get(socket.id);
        if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
        if (!this.checkRateLimit(playerId)) {
          return cb?.({ ok: false, error: 'Signaling rate limit exceeded. Wait a moment.' });
        }
        const roomCode = String(payload?.roomCode || '').trim();
        if (!SIX_DIGIT_CODE_RE.test(roomCode)) {
          return cb?.({ ok: false, error: 'Invalid 6-digit room code.' });
        }
        const kind = payload?.kind;
        if (kind !== 'offer' && kind !== 'answer' && kind !== 'ice') {
          return cb?.({ ok: false, error: 'Invalid signaling message kind.' });
        }
        let serializedLength = 0;
        try {
          serializedLength = JSON.stringify(payload?.data ?? null).length;
        } catch {
          return cb?.({ ok: false, error: 'Malformed signaling payload.' });
        }
        if (serializedLength > 24_000) {
          return cb?.({ ok: false, error: 'Signaling payload exceeds size limit.' });
        }

        const room = this.rooms.get(roomCode);
        if (!room) {
          return cb?.({ ok: false, error: `Room "${roomCode}" was not found.` });
        }
        const senderInRoom = room.players.some((p) => p.id === playerId && !p.isBot);
        if (!senderInRoom) {
          return cb?.({ ok: false, error: 'You are not seated in this room.' });
        }

        const peers = room.players.filter((p) => p.id !== playerId && !p.isBot);
        if (peers.length === 0) {
          return cb?.({ ok: false, error: 'Waiting for opponent to join room.' });
        }
        for (const peer of peers) {
          const peerSession = this.online.get(peer.id);
          if (!peerSession) continue;
          for (const sid of peerSession.socketIds) {
            this.io.to(sid).emit('p2p:signal', {
              roomCode,
              kind,
              data: payload?.data,
              fromPlayerId: playerId,
            });
          }
        }
        cb?.({ ok: true });
      }
    );

    socket.on('matchmaking:join', (payload: { gameId?: GameId | 'any' }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
      const session = this.online.get(playerId);
      if (!session) return cb?.({ ok: false, error: 'Session missing.' });

      if (session.roomCode) {
        this.handleLeaveRoom(playerId, session.roomCode);
      }
      this.removeFromQueue(playerId);

      const requestedGame: GameId | 'any' =
        payload?.gameId && payload.gameId !== 'any' && isValidGameId(payload.gameId)
          ? payload.gameId
          : 'any';

      const matchIdx = this.queue.findIndex(
        (q) =>
          q.playerId !== playerId &&
          (q.gameId === 'any' || requestedGame === 'any' || q.gameId === requestedGame)
      );

      if (matchIdx === -1) {
        this.queue.push({ playerId, gameId: requestedGame, joinedAt: Date.now() });
        cb?.({ ok: true, status: 'queued' });
        return;
      }

      const [opponentEntry] = this.queue.splice(matchIdx, 1);
      const oppSession = this.online.get(opponentEntry.playerId);
      if (!oppSession || oppSession.socketIds.size === 0) {
        this.queue.push({ playerId, gameId: requestedGame, joinedAt: Date.now() });
        cb?.({ ok: true, status: 'queued' });
        return;
      }

      const chosenGame: GameId =
        requestedGame !== 'any'
          ? requestedGame
          : opponentEntry.gameId !== 'any'
            ? opponentEntry.gameId
            : 'dotsandboxes';

      const code = generateRoomCode(new Set(this.rooms.keys()));
      const options: RoomOptions = {
        dotsSize: chosenGame === 'dotsandboxes' ? 50 : undefined,
        memorySize: 16,
      };

      const room: InternalRoom = {
        code,
        gameId: chosenGame,
        status: 'playing',
        options,
        players: [
          {
            id: oppSession.player.id,
            name: oppSession.player.name,
            avatarColor: oppSession.player.avatarColor,
            avatarUrl: oppSession.player.avatarUrl ?? null,
            isBot: false,
            connected: true,
            seat: 0,
            isFounder: Boolean(oppSession.player.isFounder),
            founderBadge: oppSession.player.isFounder ? oppSession.player.founderBadge ?? null : null,
          },
          {
            id: session.player.id,
            name: session.player.name,
            avatarColor: session.player.avatarColor,
            avatarUrl: session.player.avatarUrl ?? null,
            isBot: false,
            connected: true,
            seat: 1,
            isFounder: Boolean(session.player.isFounder),
            founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
          },
        ],
        rematchVotes: [false, false],
        game: this.initGameState(chosenGame, options),
        recordedMatch: false,
        createdAt: Date.now(),
        timers: {},
      };

      this.rooms.set(code, room);
      oppSession.roomCode = code;
      session.roomCode = code;

      this.startRoomTimers(room);

      for (const sid of oppSession.socketIds) {
        this.io.to(sid).emit('matchmaking:matched', this.buildRoomView(room, oppSession.player.id));
      }
      for (const sid of session.socketIds) {
        this.io.to(sid).emit('matchmaking:matched', this.buildRoomView(room, session.player.id));
      }

      this.broadcastRoomState(room);
      this.emitLobbyState();
      cb?.({ ok: true, status: 'matched', room: this.buildRoomView(room, playerId) });
    });

    socket.on('matchmaking:leave', (_payload: unknown, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (playerId) this.removeFromQueue(playerId);
      cb?.({ ok: true });
    });

    socket.on('game:action', (payload: { type: string; data?: Record<string, unknown> }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Not registered.' });
      if (!this.checkRateLimit(playerId)) {
        return cb?.({ ok: false, error: 'Action rate limit exceeded. Slow down slightly.' });
      }

      const session = this.online.get(playerId);
      if (!session?.roomCode) return cb?.({ ok: false, error: 'You are not in a room.' });

      const room = this.rooms.get(session.roomCode);
      if (!room || !room.game) return cb?.({ ok: false, error: 'Game has not started.' });

      const player = room.players.find((p) => p.id === playerId);
      if (!player) return cb?.({ ok: false, error: 'Not seated in this room.' });

      const result = this.handleGameAction(room, player.seat as 0 | 1, payload?.type, payload?.data ?? {});
      if (!result.ok) {
        return cb?.({ ok: false, error: result.error });
      }

      this.broadcastRoomState(room);
      this.scheduleBotTurnIfNeeded(room);
      cb?.({ ok: true });
    });

    socket.on('game:rematch', (_payload: unknown, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Not registered.' });
      const session = this.online.get(playerId);
      if (!session?.roomCode) return cb?.({ ok: false, error: 'Not in a room.' });
      const room = this.rooms.get(session.roomCode);
      if (!room) return cb?.({ ok: false, error: 'Room missing.' });
      const player = room.players.find((p) => p.id === playerId);
      if (!player) return cb?.({ ok: false, error: 'Seat missing.' });

      room.rematchVotes[player.seat as 0 | 1] = true;
      const hasBot = room.players.some((p) => p.isBot);
      if (hasBot) room.rematchVotes[1] = true;

      if (room.rematchVotes[0] && room.rematchVotes[1] && room.players.length === 2) {
        room.status = 'playing';
        room.game = this.initGameState(room.gameId, room.options);
        room.rematchVotes = [false, false];
        room.recordedMatch = false;
        this.startRoomTimers(room);
      }

      this.broadcastRoomState(room);
      cb?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const playerId = this.socketToPlayer.get(socket.id);
      this.socketToPlayer.delete(socket.id);
      if (!playerId) return;

      const session = this.online.get(playerId);
      if (!session) return;
      session.socketIds.delete(socket.id);

      if (session.socketIds.size === 0) {
        this.removeFromQueue(playerId);
        if (session.roomCode) {
          const room = this.rooms.get(session.roomCode);
          if (room) {
            const rp = room.players.find((p) => p.id === playerId);
            if (rp) {
              rp.connected = false;
              this.broadcastRoomState(room);
            }
          }
        }
        this.emitLobbyState();
      }
    });
  }

  private removeFromQueue(playerId: string): void {
    this.queue = this.queue.filter((q) => q.playerId !== playerId);
  }

  private handleLeaveRoom(playerId: string, code: string): void {
    const session = this.online.get(playerId);
    if (session && session.roomCode === code) {
      session.roomCode = null;
    }

    const room = this.rooms.get(code);
    if (!room) return;

    const leaving = room.players.find((p) => p.id === playerId);
    if (!leaving) return;

    // If match was playing against another human, award win to remaining human
    const remainingHuman = room.players.find((p) => p.id !== playerId && !p.isBot);
    if (room.status === 'playing' && remainingHuman && !room.recordedMatch) {
      const remSeat = remainingHuman.seat as 0 | 1;
      this.finalizeMatch(
        room,
        remSeat,
        false,
        [remSeat === 0 ? 1 : 0, remSeat === 1 ? 1 : 0],
        `${leaving.name} left the match.`
      );
    }

    room.players = room.players.filter((p) => p.id !== playerId);

    if (room.players.every((p) => p.isBot)) {
      this.clearRoomTimers(room);
      this.rooms.delete(code);
    } else {
      this.clearRoomTimers(room);
      if (room.status === 'playing') {
        room.status = 'finished';
      }
      this.broadcastRoomState(room);
    }

    this.emitLobbyState();
  }

  private handleGameAction(
    room: InternalRoom,
    seat: 0 | 1,
    actionType: string,
    data: Record<string, unknown>
  ): { ok: true } | { ok: false; error: string } {
    if (!room.game || room.status !== 'playing') {
      return { ok: false, error: 'Match is not active.' };
    }

    const g = room.game;

    if (g.gameId === 'tictactoe' && actionType === 'move') {
      const res = applyTicTacToeMove(g.data, seat, Number(data.cellIndex));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          room,
          res.state.winnerSeat,
          res.state.isDraw,
          [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
          res.state.isDraw ? 'Tic-Tac-Toe ended in a draw.' : 'Tic-Tac-Toe victory.'
        );
      }
      return { ok: true };
    }

    if (g.gameId === 'sixdigit') {
      if (actionType === 'setSecret') {
        const res = setSixDigitSecret(g.data, seat, String(data.secret ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        return { ok: true };
      }
      if (actionType === 'guess') {
        const res = submitSixDigitGuess(g.data, seat, String(data.guess ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            false,
            [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
            `Six-Digit code cracked in ${res.state.guesses.length} total guesses.`
          );
        }
        return { ok: true };
      }
    }

    if (g.gameId === 'memory' && actionType === 'flip') {
      const res = flipMemoryCard(g.data, seat, Number(data.cardIndex));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          room,
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          `Memory Challenge: ${res.state.scores[0]}–${res.state.scores[1]} pairs.`
        );
      } else if (res.needsResolve) {
        room.timers.memory = setTimeout(() => {
          if (room.game?.gameId === 'memory') {
            room.game.data = resolveMemoryMismatch(room.game.data);
            this.broadcastRoomState(room);
            this.scheduleBotTurnIfNeeded(room);
          }
        }, 900);
      }
      return { ok: true };
    }

    if (g.gameId === '2048') {
      if (actionType === 'swipe') {
        const dir = String(data.direction) as Direction2048;
        const res = apply2048Move(g.data, seat, dir);
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            res.state.isDraw,
            [res.state.players[0].score, res.state.players[1].score],
            `2048 Battle: ${res.state.players[0].score} vs ${res.state.players[1].score}`
          );
        }
        return { ok: true };
      }
      if (actionType === 'finish') {
        const res = finish2048Player(g.data, seat);
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            res.state.isDraw,
            [res.state.players[0].score, res.state.players[1].score],
            `2048 Battle: ${res.state.players[0].score} vs ${res.state.players[1].score}`
          );
        }
        return { ok: true };
      }
    }

    if (g.gameId === 'rps' && actionType === 'choose') {
      const res = submitRpsChoice(g.data, seat, data.choice as 'rock' | 'paper' | 'scissors');
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          room,
          res.state.winnerSeat,
          false,
          res.state.scores,
          `Rock Paper Scissors: ${res.state.scores[0]}–${res.state.scores[1]}`
        );
      }
      return { ok: true };
    }

    if (g.gameId === 'dotsandboxes' && actionType === 'drawEdge') {
      const edgeType = data.edgeType === 'h' || data.edgeType === 'v' ? data.edgeType : null;
      if (!edgeType) return { ok: false, error: 'Invalid edge type.' };
      const res = applyDotsMove(g.data, seat, edgeType, Number(data.index));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          room,
          res.state.winnerSeat as 0 | 1 | null,
          res.state.isDraw,
          [res.state.scores[0] ?? 0, res.state.scores[1] ?? 0],
          `Dots and Boxes (${res.state.dotCount} dots): ${res.state.scores[0]}–${res.state.scores[1]}`
        );
      }
      return { ok: true };
    }

    if (g.gameId === 'movies') {
      if (actionType === 'guess') {
        const res = submitMovieGuess(g.data, seat, String(data.guess ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            res.state.isDraw,
            res.state.scores,
            `Kollywood Movie Battle: ${res.state.scores[0]}–${res.state.scores[1]}`
          );
        } else if (res.roundResolved) {
          room.timers.movie = setTimeout(() => {
            if (room.game?.gameId === 'movies') {
              room.game.data = advanceMovieRound(room.game.data);
              this.broadcastRoomState(room);
            }
          }, 1800);
        }
        return { ok: true };
      }
      if (actionType === 'skip') {
        const res = voteSkipMovieRound(g.data, seat);
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            room,
            res.state.winnerSeat,
            res.state.isDraw,
            res.state.scores,
            `Kollywood Movie Battle: ${res.state.scores[0]}–${res.state.scores[1]}`
          );
        } else if (res.skipped) {
          room.timers.movie = setTimeout(() => {
            if (room.game?.gameId === 'movies') {
              room.game.data = advanceMovieRound(room.game.data);
              this.broadcastRoomState(room);
            }
          }, 1800);
        }
        return { ok: true };
      }
    }

    if (g.gameId === 'bingo' && actionType === 'claimBingo') {
      const res = validateBingoClaim(g.data, seat);
      if (!res.ok) return res;
      g.data = res.state;
      if (res.valid) {
        this.finalizeMatch(
          room,
          seat,
          false,
          [seat === 0 ? 1 : 0, seat === 1 ? 1 : 0],
          `Bingo claimed after ${res.state.calledNumbers.length} numbers.`
        );
      }
      return { ok: true };
    }

    return { ok: false, error: 'Unsupported action for this game.' };
  }
}
