import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type {
  BlackFireFxEvent,
  BlackFireFxKind,
  DotBotDifficulty,
  DotsPlayerCount,
  DotsPlayerSeat,
  GameId,
  GameViewState,
  OnlinePlayerSummary,
  PlayerProfile,
  RoomAvatarUpdatedPayload,
  RoomInvitePayload,
  RoomOptions,
  RoomPlayer,
  RoomSummary,
  RoomViewState,
} from '../shared/types.ts';
import { GAME_CATALOG } from '../shared/types.ts';
import type {
  RoomClosedPayload,
  RoomClosedReason,
  RoomHostLeftPayload,
  RoomPlayerLeftPayload,
} from '../shared/multiplayerLifecycle.ts';
import { sanitizePublicProfile, verifySessionToken } from './auth.ts';
import { getOrCreatePlayer, recordCompletedMatch, setPlayerAvatarFromInput } from './db.ts';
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
  sanitizeDotsPlayerCount,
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
  sessionId: string;
  seq: number;
  matchEpoch: number;
  gameId: GameId;
  status: 'waiting' | 'playing' | 'finished' | 'host_left' | 'closed';
  closedReason: RoomClosedReason | null;
  options: RoomOptions;
  maxPlayers: DotsPlayerCount;
  hostPlayerId: string;
  players: RoomPlayer[];
  leftPlayerIds: Set<string>;
  rematchVotes: boolean[];
  seenActionIds: Set<string>;
  game: InternalGameState | null;
  recordedMatch: boolean;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  timers: {
    bot?: ReturnType<typeof setTimeout>;
    memory?: ReturnType<typeof setTimeout>;
    movie?: ReturnType<typeof setTimeout>;
    bingo?: ReturnType<typeof setInterval>;
  };
}

interface ClosedRoomRecord {
  reason: 'host_left' | 'room_closed' | 'expired';
  sessionId: string;
  gameId: GameId;
  closedAt: number;
}

interface OnlineSession {
  player: PlayerProfile;
  socketIds: Set<string>;
  roomCode: string | null;
  disconnectedAt: number | null;
}

const SIX_DIGIT_CODE_RE = /^\d{6}$/;
export const WAITING_ROOM_TTL_MS = 15 * 60_000;
export const FINISHED_ROOM_TTL_MS = 10 * 60_000;
export const DISCONNECT_GRACE_MS = 2 * 60_000;
export const QUEUE_TTL_MS = 2 * 60_000;
export const CLEANUP_INTERVAL_MS = 60_000;
const CLOSED_ROOM_TTL_MS = 30 * 60_000;
const MAX_SEEN_ACTIONS_PER_ROOM = 500;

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
  private closedRooms = new Map<string, ClosedRoomRecord>();
  private online = new Map<string, OnlineSession>();
  private socketToPlayer = new Map<string, string>();
  private queue: Array<{ playerId: string; gameId: GameId | 'any'; joinedAt: number }> = [];
  private actionTimestamps = new Map<string, number[]>();
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private lobbyEmitTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(io: Server) {
    this.io = io;
    this.cleanupTimer = setInterval(() => {
      this.cleanupExpiredResources(Date.now());
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref?.();
  }

  public dispose(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    if (this.lobbyEmitTimer) {
      clearTimeout(this.lobbyEmitTimer);
      this.lobbyEmitTimer = null;
    }
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.closedRooms.clear();
    this.online.clear();
    this.socketToPlayer.clear();
    this.queue = [];
    this.actionTimestamps.clear();
  }

  /**
   * Sweeps expired waiting/finished rooms, stale matchmaking entries,
   * disconnected online sessions past grace period, and rate-limit buckets.
   */
  public cleanupExpiredResources(now = Date.now()): {
    removedRooms: number;
    removedSessions: number;
    removedQueue: number;
  } {
    let removedRooms = 0;
    let removedSessions = 0;
    const prevQueueLen = this.queue.length;

    // 1. Expired rooms (waiting TTL, finished TTL, or all humans gone past grace)
    for (const [code, room] of this.rooms) {
      const hasConnectedHuman = room.players.some((p) => !p.isBot && p.connected);
      const isExpired =
        (room.status === 'waiting' && now >= room.expiresAt) ||
        (room.status === 'finished' && now - room.lastActivityAt >= FINISHED_ROOM_TTL_MS) ||
        (!hasConnectedHuman && now - room.lastActivityAt >= DISCONNECT_GRACE_MS);

      if (isExpired) {
        this.clearRoomTimers(room);
        room.matchEpoch++;
        room.status = 'closed';
        room.closedReason = 'expired';
        this.closedRooms.set(code, {
          reason: 'expired',
          sessionId: room.sessionId,
          gameId: room.gameId,
          closedAt: now,
        });
        for (const p of room.players) {
          const s = this.online.get(p.id);
          if (s && s.roomCode === code) {
            s.roomCode = null;
            const closedPayload: RoomClosedPayload = {
              code,
              sessionId: room.sessionId,
              gameId: room.gameId,
              reason: 'expired',
              message: 'Room expired due to inactivity.',
            };
            for (const sid of s.socketIds) {
              this.io.to(sid).emit('room:expired', { code, sessionId: room.sessionId, reason: 'Room expired due to inactivity.' });
              this.io.to(sid).emit('room:closed', closedPayload);
            }
          }
        }
        this.rooms.delete(code);
        removedRooms++;
      }
    }

    // 1b. Sweep old closed room tombstones
    for (const [code, record] of this.closedRooms) {
      if (now - record.closedAt >= CLOSED_ROOM_TTL_MS) {
        this.closedRooms.delete(code);
      }
    }

    // 2. Stale matchmaking queue entries
    this.queue = this.queue.filter((q) => {
      if (now - q.joinedAt >= QUEUE_TTL_MS) return false;
      const s = this.online.get(q.playerId);
      return Boolean(s && s.socketIds.size > 0);
    });
    const removedQueue = prevQueueLen - this.queue.length;

    // 3. Stale offline sessions
    for (const [playerId, session] of this.online) {
      if (session.socketIds.size === 0 && !session.roomCode) {
        if (session.disconnectedAt !== null && now - session.disconnectedAt >= DISCONNECT_GRACE_MS) {
          this.online.delete(playerId);
          removedSessions++;
        }
      }
    }

    // 4. Prune old action rate-limit timestamps
    for (const [playerId, hits] of this.actionTimestamps) {
      const fresh = hits.filter((t) => now - t < 2000);
      if (fresh.length === 0) this.actionTimestamps.delete(playerId);
      else this.actionTimestamps.set(playerId, fresh);
    }

    if (removedRooms > 0 || removedSessions > 0) {
      this.emitLobbyState();
    }

    return { removedRooms, removedSessions, removedQueue };
  }

  public getRoomSnapshot(code: string): RoomSummary | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    const host = room.players.find((p) => p.id === room.hostPlayerId) ?? room.players[0];
    return {
      code: room.code,
      gameId: room.gameId,
      hostName: host?.name ?? 'Host',
      hostIsFounder: Boolean(host?.isFounder),
      hostFounderBadge: host?.isFounder ? host.founderBadge ?? null : null,
      playerCount: room.players.length,
      maxPlayers: room.maxPlayers,
      status: room.status,
      options: room.options,
      createdAt: room.createdAt,
    };
  }

  public getClosedRoomInfo(code: string): ClosedRoomRecord | null {
    return this.closedRooms.get(code) ?? null;
  }

  public expireRoomForTest(code: string): void {
    const room = this.rooms.get(code);
    if (room) {
      room.expiresAt = Date.now() - 1000;
      room.lastActivityAt = Date.now() - FINISHED_ROOM_TTL_MS - 1000;
    }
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

  private initGameState(gameId: GameId, options: RoomOptions, actualPlayerCount?: number): InternalGameState {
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
        const pCount = sanitizeDotsPlayerCount(actualPlayerCount ?? options.playerCount, 2);
        return { gameId, data: createDotsAndBoxesState(dotSize, diff, pCount) };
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
    const mySeat: DotsPlayerSeat | null = player ? player.seat : null;
    const gameViewerSeat: 0 | 1 | null = mySeat === 0 || mySeat === 1 ? mySeat : null;
    return {
      code: room.code,
      sessionId: room.sessionId,
      seq: room.seq,
      gameId: room.gameId,
      status: room.status,
      closedReason: room.closedReason,
      options: room.options,
      players: room.players,
      maxPlayers: room.maxPlayers,
      hostPlayerId: room.hostPlayerId,
      mySeat,
      rematchVotes: room.rematchVotes,
      expiresAt: room.expiresAt,
      game: this.projectGameView(room.game, gameViewerSeat),
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    room.seq += 1;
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

  private emitRoomAvatarUpdated(room: InternalRoom, payload: RoomAvatarUpdatedPayload): void {
    for (const p of room.players) {
      if (p.isBot) continue;
      const session = this.online.get(p.id);
      if (!session) continue;
      for (const sid of session.socketIds) {
        this.io.to(sid).emit('room:avatar_updated', payload);
      }
    }
  }

  private resolveVerifiedFounderTier(player: RoomPlayer | undefined): 'normal' | 'premium' | null {
    if (!player?.isFounder) return null;
    const badge = (player.founderBadge || '').toUpperCase();
    return badge.includes('DEMON CASTLE FOUNDER') || !badge ? 'premium' : 'normal';
  }

  private emitRoomFxEvent(
    room: InternalRoom,
    player: RoomPlayer,
    kind: BlackFireFxKind
  ): BlackFireFxEvent | null {
    const tier = this.resolveVerifiedFounderTier(player);
    if (!tier) return null;
    const event: BlackFireFxEvent = {
      code: room.code,
      eventId: crypto.randomUUID(),
      kind,
      playerId: player.id,
      seat: player.seat,
      tier,
      startedAt: Date.now(),
    };
    for (const p of room.players) {
      if (p.isBot) continue;
      const session = this.online.get(p.id);
      if (!session) continue;
      for (const sid of session.socketIds) {
        this.io.to(sid).emit('room:fx_event', event);
      }
    }
    return event;
  }

  private emitLobbyState(): void {
    if (this.lobbyEmitTimer) return;
    this.lobbyEmitTimer = setTimeout(() => {
      this.lobbyEmitTimer = null;
      this.io.emit('lobby:rooms', this.getOpenRooms());
      this.io.emit('lobby:online', this.getOnlinePlayers());
    }, 100);
    this.lobbyEmitTimer.unref?.();
  }

  public getOpenRooms(): RoomSummary[] {
    const now = Date.now();
    const list: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.status === 'waiting' && room.players.length < room.maxPlayers && now < room.expiresAt) {
        const host = room.players.find((p) => p.id === room.hostPlayerId) ?? room.players[0];
        list.push({
          code: room.code,
          gameId: room.gameId,
          hostName: host?.name ?? 'Host',
          hostIsFounder: Boolean(host?.isFounder),
          hostFounderBadge: host?.isFounder ? host.founderBadge ?? null : null,
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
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
          avatarVersion: Number(session.player.avatarVersion || 0),
          inRoomCode: session.roomCode,
          isFounder: Boolean(session.player.isFounder),
          founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
        });
      }
    }
    return list;
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public getOnlineCount(): number {
    let count = 0;
    for (const session of this.online.values()) {
      if (session.socketIds.size > 0) count++;
    }
    return count;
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
          rp.avatarVersion = Number(profile.avatarVersion || 0);
          rp.isFounder = Boolean(profile.isFounder);
          rp.founderBadge = profile.isFounder ? profile.founderBadge ?? null : null;
          this.emitRoomAvatarUpdated(room, {
            code: room.code,
            playerId: profile.id,
            avatarUrl: profile.avatarUrl ?? null,
            avatarVersion: Number(profile.avatarVersion || 0),
          });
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
    winnerSeat: DotsPlayerSeat | null,
    isDraw: boolean,
    scores: number[],
    summary: string
  ): void {
    room.status = 'finished';
    room.lastActivityAt = Date.now();
    this.clearRoomTimers(room);

    if (room.recordedMatch || room.players.length < 2) return;
    room.recordedMatch = true;

    const p1 = room.players[0];
    const p2 = room.players[1];
    const winner = winnerSeat !== null ? room.players.find((p) => p.seat === winnerSeat) ?? null : null;
    const participants = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      score: scores[p.seat] ?? 0,
      isWinner: !isDraw && winnerSeat === p.seat,
      isBot: p.isBot,
      isFounder: Boolean(p.isFounder),
    }));

    if (!isDraw && winner?.isFounder) {
      this.emitRoomFxEvent(room, winner, 'victory');
    }

    void recordCompletedMatch({
      id: crypto.randomUUID(),
      roomCode: room.code,
      gameId: room.gameId,
      player1Id: p1.id,
      player1Name: p1.name,
      player2Id: p2.id,
      player2Name: p2.name,
      player1Score: scores[0] ?? 0,
      player2Score: scores[1] ?? 0,
      winnerId: winner ? winner.id : null,
      winnerName: winner ? winner.name : null,
      isDraw,
      isBotMatch: Boolean(room.options.vsBot || room.players.some((p) => p.isBot)),
      player1IsFounder: Boolean(p1.isFounder),
      player2IsFounder: Boolean(p2.isFounder),
      playerCount: room.players.length,
      participants,
      summary,
    }).catch((err) => {
      console.error('Failed to persist completed match:', err);
    });
  }

  public registerSocket(socket: Socket): void {
    socket.on('ping:rtt', (clientTs: unknown, cb?: Function) => {
      cb?.({ ok: true, t: typeof clientTs === 'number' ? clientTs : null, st: Date.now() });
    });

    socket.on(
      'profile:avatar',
      async (payload: { avatarUrl?: string | null; avatarData?: string | null }, cb?: Function) => {
        const playerId = this.socketToPlayer.get(socket.id);
        if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
        if (!this.checkRateLimit(playerId)) {
          return cb?.({ ok: false, error: 'Rate limit exceeded. Wait a moment.' });
        }
        const session = this.online.get(playerId);
        if (!session) return cb?.({ ok: false, error: 'Session not found.' });

        const rawAvatar =
          payload && 'avatarData' in payload && payload.avatarData !== undefined
            ? payload.avatarData
            : payload?.avatarUrl ?? null;
        try {
          const saved = await setPlayerAvatarFromInput(playerId, rawAvatar);
          if (!saved.ok) {
            return cb?.({ ok: false, error: saved.error });
          }
          session.player = {
            ...session.player,
            avatarUrl: saved.avatarUrl,
            avatarVersion: saved.avatarVersion,
          };
          if (session.roomCode) {
            const room = this.rooms.get(session.roomCode);
            if (room) {
              const rp = room.players.find((p) => p.id === playerId);
              if (rp) {
                rp.avatarUrl = saved.avatarUrl;
                rp.avatarVersion = saved.avatarVersion;
                room.lastActivityAt = Date.now();
                this.emitRoomAvatarUpdated(room, {
                  code: room.code,
                  playerId,
                  avatarUrl: saved.avatarUrl,
                  avatarVersion: saved.avatarVersion,
                });
                if (rp.isFounder) {
                  this.emitRoomFxEvent(room, rp, 'avatar_updated');
                }
                this.broadcastRoomState(room);
              }
            }
          }
          this.emitLobbyState();
          return cb?.({
            ok: true,
            avatarUrl: saved.avatarUrl,
            avatarVersion: saved.avatarVersion,
          });
        } catch (err) {
          console.error('Failed to update player avatar:', err);
          return cb?.({ ok: false, error: 'Failed to save avatar.' });
        }
      }
    );

    socket.on(
      'auth:register',
      async (
        payload: {
          playerId?: string;
          name?: string;
          avatarColor?: string;
          avatarUrl?: string | null;
          authToken?: string;
        },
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
            // Persist guest avatar safely (never sends raw base64 in room broadcasts)
            if (payload && 'avatarUrl' in payload && payload.avatarUrl !== undefined) {
              const shouldUpdate =
                payload.avatarUrl === null
                  ? profile.avatarUrl !== null
                  : typeof payload.avatarUrl === 'string' &&
                    payload.avatarUrl.trim() !== '' &&
                    (payload.avatarUrl.startsWith('data:') || payload.avatarUrl !== profile.avatarUrl);
              if (shouldUpdate) {
                const avatarSaved = await setPlayerAvatarFromInput(profile.id, payload.avatarUrl);
                if (avatarSaved.ok) {
                  profile = {
                    ...profile,
                    avatarUrl: avatarSaved.avatarUrl,
                    avatarVersion: avatarSaved.avatarVersion,
                  };
                }
              }
            }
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
          session = {
            player: profile,
            socketIds: new Set([socket.id]),
            roomCode: null,
            disconnectedAt: null,
          };
          this.online.set(profile.id, session);
        } else {
          session.player = profile;
          session.socketIds.add(socket.id);
          session.disconnectedAt = null;
        }

        // Restore room connection ONLY if player was in an active (non-closed, non-abandoned) room
        let activeRoomView: RoomViewState | null = null;
        if (session.roomCode) {
          const room = this.rooms.get(session.roomCode);
          const isRestorableStatus = room && (room.status === 'waiting' || room.status === 'playing');
          if (room && isRestorableStatus && !room.leftPlayerIds.has(profile.id)) {
            const rp = room.players.find((p) => p.id === profile.id);
            if (rp) {
              rp.connected = true;
              rp.name = profile.name;
              rp.avatarColor = profile.avatarColor;
              rp.avatarUrl = profile.avatarUrl ?? null;
              rp.avatarVersion = Number(profile.avatarVersion || 0);
              rp.isFounder = Boolean(profile.isFounder);
              rp.founderBadge = profile.isFounder ? profile.founderBadge ?? null : null;
              room.lastActivityAt = Date.now();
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

      const now = Date.now();
      const existingCodes = new Set(this.rooms.keys());
      const code = generateRoomCode(existingCodes);
      const catalog = GAME_CATALOG.find((g) => g.id === payload.gameId)!;
      const requestedVsBot = Boolean(payload.options?.vsBot && catalog.supportsBot);
      const maxPlayers: DotsPlayerCount = requestedVsBot
        ? 2
        : catalog.maxPlayers === 4
          ? sanitizeDotsPlayerCount(payload.options?.playerCount, 2)
          : 2;

      const options: RoomOptions = {
        dotsSize: payload.options?.dotsSize,
        playerCount: maxPlayers,
        botDifficulty: payload.options?.botDifficulty ?? 'normal',
        vsBot: requestedVsBot,
        memorySize: payload.options?.memorySize === 24 ? 24 : 16,
      };

      const players: RoomPlayer[] = [
        {
          id: session.player.id,
          name: session.player.name,
          avatarColor: session.player.avatarColor,
          avatarUrl: session.player.avatarUrl ?? null,
          avatarVersion: Number(session.player.avatarVersion || 0),
          isBot: false,
          connected: true,
          ready: true,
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
        sessionId: crypto.randomUUID(),
        seq: 0,
        matchEpoch: 1,
        gameId: payload.gameId,
        status: options.vsBot ? 'playing' : 'waiting',
        closedReason: null,
        options,
        maxPlayers,
        hostPlayerId: session.player.id,
        players,
        leftPlayerIds: new Set<string>(),
        rematchVotes: players.map(() => false),
        seenActionIds: new Set<string>(),
        game: options.vsBot ? this.initGameState(payload.gameId, options, players.length) : null,
        recordedMatch: false,
        createdAt: now,
        lastActivityAt: now,
        expiresAt: now + WAITING_ROOM_TTL_MS,
        timers: {},
      };

      this.rooms.set(code, room);
      session.roomCode = code;

      if (room.status === 'playing') {
        this.startRoomTimers(room);
      }

      this.broadcastRoomState(room);
      this.emitLobbyState();
      cb?.({ ok: true, code: room.code, room: this.buildRoomView(room, playerId) });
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
      if (!room) {
        const closed = this.closedRooms.get(code);
        if (closed) {
          if (closed.reason === 'host_left') {
            return cb?.({ ok: false, code: 'HOST_LEFT', error: 'The host has left the game.' });
          }
          if (closed.reason === 'expired') {
            return cb?.({ ok: false, code: 'SESSION_EXPIRED', error: `Room "${code}" has expired. Ask the host to create a new room.` });
          }
          return cb?.({ ok: false, code: 'ROOM_CLOSED', error: `Room "${code}" has been closed.` });
        }
        return cb?.({ ok: false, code: 'ROOM_NOT_FOUND', error: `Room "${code}" was not found or has expired.` });
      }

      const now = Date.now();
      if (room.status === 'waiting' && now >= room.expiresAt) {
        this.clearRoomTimers(room);
        room.status = 'closed';
        room.closedReason = 'expired';
        this.closedRooms.set(code, {
          reason: 'expired',
          sessionId: room.sessionId,
          gameId: room.gameId,
          closedAt: now,
        });
        this.rooms.delete(code);
        this.emitLobbyState();
        return cb?.({ ok: false, code: 'SESSION_EXPIRED', error: `Room "${code}" has expired. Ask the host to create a new room.` });
      }

      if (room.status === 'host_left' || room.status === 'closed') {
        return cb?.({
          ok: false,
          code: room.status === 'host_left' ? 'HOST_LEFT' : 'ROOM_CLOSED',
          error: room.status === 'host_left' ? 'The host has left the game.' : 'This room has been closed.',
        });
      }

      const existingPlayer = room.players.find((p) => p.id === playerId);
      if (existingPlayer) {
        if (room.leftPlayerIds.has(playerId) && room.status !== 'waiting') {
          return cb?.({
            ok: false,
            code: 'ALREADY_LEFT',
            error: 'You already left this match.',
          });
        }
        existingPlayer.connected = true;
        existingPlayer.name = session.player.name;
        existingPlayer.avatarColor = session.player.avatarColor;
        existingPlayer.avatarUrl = session.player.avatarUrl ?? null;
        existingPlayer.avatarVersion = Number(session.player.avatarVersion || 0);
        existingPlayer.isFounder = Boolean(session.player.isFounder);
        existingPlayer.founderBadge = session.player.isFounder ? session.player.founderBadge ?? null : null;
        session.roomCode = code;
        room.lastActivityAt = now;
        this.broadcastRoomState(room);
        this.emitLobbyState();
        return cb?.({ ok: true, code: room.code, room: this.buildRoomView(room, playerId) });
      }

      if (room.status !== 'waiting') {
        return cb?.({ ok: false, code: 'MATCH_STARTED', error: 'That match has already started or finished.' });
      }

      if (room.players.length >= room.maxPlayers) {
        return cb?.({ ok: false, code: 'ROOM_FULL', error: `Room is already full (${room.players.length}/${room.maxPlayers}).` });
      }

      if (session.roomCode && session.roomCode !== code) {
        this.handleLeaveRoom(playerId, session.roomCode);
      }
      this.removeFromQueue(playerId);

      const usedSeats = new Set(room.players.map((p) => p.seat));
      let seat: DotsPlayerSeat = 0;
      while (usedSeats.has(seat) && seat < 3) {
        seat = (seat + 1) as DotsPlayerSeat;
      }

      room.players.push({
        id: session.player.id,
        name: session.player.name,
        avatarColor: session.player.avatarColor,
        avatarUrl: session.player.avatarUrl ?? null,
        avatarVersion: Number(session.player.avatarVersion || 0),
        isBot: false,
        connected: true,
        ready: false,
        seat,
        isFounder: Boolean(session.player.isFounder),
        founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
      });
      room.players.sort((a, b) => a.seat - b.seat);
      room.lastActivityAt = now;
      room.expiresAt = now + WAITING_ROOM_TTL_MS;
      room.rematchVotes = room.players.map(() => false);
      session.roomCode = code;

      // Auto-start when room reaches target capacity (2P starts immediately when 2nd joins; 4P starts at 4/4 or via room:start)
      const autoStarted = room.players.length >= room.maxPlayers;
      if (autoStarted) {
        room.status = 'playing';
        room.game = this.initGameState(room.gameId, room.options, room.players.length);
        room.recordedMatch = false;
        room.seenActionIds.clear();
        this.startRoomTimers(room);
      }

      this.broadcastRoomState(room);
      if (autoStarted) {
        for (const pl of room.players) {
          if (pl.isFounder && pl.founderEffectsEnabled !== false) {
            this.emitRoomFxEvent(room, pl, 'match_start');
          }
        }
      }
      this.emitLobbyState();
      cb?.({ ok: true, code: room.code, room: this.buildRoomView(room, playerId) });
    });

    socket.on('room:start', (payloadOrCb: unknown, maybeCb?: Function) => {
      const cb = typeof payloadOrCb === 'function' ? (payloadOrCb as Function) : maybeCb;
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
      const session = this.online.get(playerId);
      if (!session?.roomCode) return cb?.({ ok: false, error: 'You are not in a room.' });
      const room = this.rooms.get(session.roomCode);
      if (!room) return cb?.({ ok: false, error: 'Room not found.' });
      if (room.hostPlayerId !== playerId) {
        return cb?.({ ok: false, error: 'Only the room host can start the match.' });
      }
      if (room.status !== 'waiting') {
        return cb?.({ ok: false, error: 'Match has already started.' });
      }
      if (room.players.length < 2) {
        return cb?.({ ok: false, error: 'At least 2 players are required to start.' });
      }

      // Normalize seats cleanly 0..N-1 before initializing the board
      room.players.sort((a, b) => a.seat - b.seat);
      room.players.forEach((p, idx) => {
        p.seat = idx as DotsPlayerSeat;
      });
      room.options = {
        ...room.options,
        playerCount: room.players.length as DotsPlayerCount,
      };
      room.status = 'playing';
      room.game = this.initGameState(room.gameId, room.options, room.players.length);
      room.recordedMatch = false;
      room.seenActionIds.clear();
      room.rematchVotes = room.players.map(() => false);
      room.lastActivityAt = Date.now();

      this.startRoomTimers(room);
      this.broadcastRoomState(room);
      for (const pl of room.players) {
        if (pl.isFounder && pl.founderEffectsEnabled !== false) {
          this.emitRoomFxEvent(room, pl, 'match_start');
        }
      }
      this.emitLobbyState();
      cb?.({ ok: true, room: this.buildRoomView(room, playerId) });
    });

    socket.on('fx:event', (payload: { kind?: unknown }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
      if (!this.checkRateLimit(playerId)) {
        return cb?.({ ok: false, error: 'Rate limit exceeded. Wait a moment.' });
      }
      const session = this.online.get(playerId);
      if (!session?.roomCode) return cb?.({ ok: false, error: 'You are not in a room.' });
      const room = this.rooms.get(session.roomCode);
      if (!room) return cb?.({ ok: false, error: 'Room not found.' });
      const rp = room.players.find((p) => p.id === playerId);
      if (!rp) return cb?.({ ok: false, error: 'Seat missing.' });

      const rawKind = payload?.kind;
      if (rawKind !== 'identity_reveal' && rawKind !== 'founder_interact') {
        return cb?.({ ok: false, error: 'Unsupported FX event kind.' });
      }
      // Strictly server-authoritative: only verified Founders produce black-fire events
      const targetPlayer = rp.isFounder
        ? rp
        : rawKind === 'identity_reveal'
          ? room.players.find((p) => p.isFounder)
          : undefined;
      if (!targetPlayer) {
        return cb?.({ ok: false, error: 'No verified Founder in this room.' });
      }
      const emitted = this.emitRoomFxEvent(room, targetPlayer, rawKind);
      return cb?.({ ok: true, event: emitted });
    });

    socket.on('room:ready', (payload: { ready?: boolean } | Function, maybeCb?: Function) => {
      const cb = typeof payload === 'function' ? (payload as Function) : maybeCb;
      const body = typeof payload === 'object' && payload ? payload : {};
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Register profile first.' });
      const session = this.online.get(playerId);
      if (!session?.roomCode) return cb?.({ ok: false, error: 'You are not in a room.' });
      const room = this.rooms.get(session.roomCode);
      if (!room) return cb?.({ ok: false, error: 'Room not found.' });
      if (room.status !== 'waiting') {
        return cb?.({ ok: false, error: 'Match has already started.' });
      }
      const rp = room.players.find((p) => p.id === playerId);
      if (!rp) return cb?.({ ok: false, error: 'You are not seated in this room.' });
      rp.ready = typeof body.ready === 'boolean' ? body.ready : !rp.ready;
      room.lastActivityAt = Date.now();
      this.broadcastRoomState(room);
      cb?.({ ok: true, ready: rp.ready, room: this.buildRoomView(room, playerId) });
    });

    socket.on('room:leave', (payloadOrCb: unknown, maybeCb?: Function) => {
      const cb = typeof payloadOrCb === 'function' ? (payloadOrCb as Function) : maybeCb;
      const body =
        payloadOrCb && typeof payloadOrCb === 'object'
          ? (payloadOrCb as { code?: string; sessionId?: string })
          : undefined;
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: true });
      const session = this.online.get(playerId);
      if (session?.roomCode) {
        const room = this.rooms.get(session.roomCode);
        if (body?.code && body.code !== session.roomCode) {
          return cb?.({ ok: true, ignored: true });
        }
        if (body?.sessionId && room && body.sessionId !== room.sessionId) {
          return cb?.({ ok: true, ignored: true });
        }
        this.handleLeaveRoom(playerId, session.roomCode);
      }
      cb?.({ ok: true });
    });

    socket.on('room:invite', (payload: { targetPlayerId: string; roomCode: string }, cb?: Function) => {
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Not registered.' });
      if (!this.checkRateLimit(playerId)) {
        return cb?.({ ok: false, error: 'Rate limit exceeded. Wait a moment.' });
      }
      const sender = this.online.get(playerId);
      const target = this.online.get(payload?.targetPlayerId);
      const code = String(payload?.roomCode || '').trim();
      const room = this.rooms.get(code);

      if (!sender || !target || !room) {
        return cb?.({ ok: false, error: 'Player or room unavailable.' });
      }
      if (!room.players.some((p) => p.id === playerId && !p.isBot)) {
        return cb?.({ ok: false, error: 'Only players inside the room can send invites.' });
      }
      if (room.status !== 'waiting' || room.players.length >= room.maxPlayers) {
        return cb?.({ ok: false, error: 'Room is no longer accepting players.' });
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

      const now = Date.now();
      const room: InternalRoom = {
        code,
        sessionId: crypto.randomUUID(),
        seq: 0,
        matchEpoch: 1,
        gameId: chosenGame,
        status: 'playing',
        closedReason: null,
        options,
        maxPlayers: 2,
        hostPlayerId: oppSession.player.id,
        players: [
          {
            id: oppSession.player.id,
            name: oppSession.player.name,
            avatarColor: oppSession.player.avatarColor,
            avatarUrl: oppSession.player.avatarUrl ?? null,
            avatarVersion: Number(oppSession.player.avatarVersion || 0),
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
            avatarVersion: Number(session.player.avatarVersion || 0),
            isBot: false,
            connected: true,
            seat: 1,
            isFounder: Boolean(session.player.isFounder),
            founderBadge: session.player.isFounder ? session.player.founderBadge ?? null : null,
          },
        ],
        leftPlayerIds: new Set<string>(),
        rematchVotes: [false, false],
        seenActionIds: new Set<string>(),
        game: this.initGameState(chosenGame, options, 2),
        recordedMatch: false,
        createdAt: now,
        lastActivityAt: now,
        expiresAt: now + WAITING_ROOM_TTL_MS,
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

    socket.on(
      'game:action',
      (
        payload: { type: string; data?: Record<string, unknown>; actionId?: string; sessionId?: string },
        cb?: Function
      ) => {
        const playerId = this.socketToPlayer.get(socket.id);
        if (!playerId) return cb?.({ ok: false, error: 'Not registered.' });
        if (!this.checkRateLimit(playerId)) {
          return cb?.({ ok: false, error: 'Action rate limit exceeded. Slow down slightly.' });
        }

        const session = this.online.get(playerId);
        if (!session?.roomCode) return cb?.({ ok: false, error: 'You are not in a room.' });

        const room = this.rooms.get(session.roomCode);
        if (!room || !room.game) return cb?.({ ok: false, error: 'Game has not started.' });
        if (payload?.sessionId && payload.sessionId !== room.sessionId) {
          return cb?.({ ok: false, code: 'STALE_SESSION', error: 'Action ignored for a previous match session.' });
        }
        if (room.status !== 'playing') {
          return cb?.({
            ok: false,
            code: room.status === 'host_left' ? 'HOST_LEFT' : 'MATCH_INACTIVE',
            error: room.status === 'host_left' ? 'The host has left the game.' : 'Match is not active.',
          });
        }

        const player = room.players.find((p) => p.id === playerId);
        if (!player || room.leftPlayerIds.has(playerId)) {
          return cb?.({ ok: false, error: 'Not seated in this room.' });
        }

        const actionId =
          typeof payload?.actionId === 'string' && payload.actionId.length > 0 && payload.actionId.length <= 80
            ? `${playerId}:${payload.actionId}`
            : null;
        if (actionId && room.seenActionIds.has(actionId)) {
          return cb?.({ ok: true, duplicate: true });
        }

        const result = this.handleGameAction(room, player.seat, payload?.type, payload?.data ?? {});
        if (!result.ok) {
          return cb?.({ ok: false, error: result.error });
        }

        if (actionId) {
          room.seenActionIds.add(actionId);
          if (room.seenActionIds.size > MAX_SEEN_ACTIONS_PER_ROOM) {
            const oldest = room.seenActionIds.values().next().value;
            if (oldest) room.seenActionIds.delete(oldest);
          }
        }
        room.lastActivityAt = Date.now();

        this.broadcastRoomState(room);
        this.scheduleBotTurnIfNeeded(room);
        cb?.({ ok: true });
      }
    );

    socket.on('game:rematch', (payloadOrCb: unknown, maybeCb?: Function) => {
      const cb = typeof payloadOrCb === 'function' ? (payloadOrCb as Function) : maybeCb;
      const playerId = this.socketToPlayer.get(socket.id);
      if (!playerId) return cb?.({ ok: false, error: 'Not registered.' });
      const session = this.online.get(playerId);
      if (!session?.roomCode) return cb?.({ ok: false, error: 'Not in a room.' });
      const room = this.rooms.get(session.roomCode);
      if (!room) return cb?.({ ok: false, error: 'Room missing.' });
      if (room.status !== 'finished') {
        return cb?.({ ok: false, error: 'Rematch is only available after the current match finishes.' });
      }
      const player = room.players.find((p) => p.id === playerId);
      if (!player) return cb?.({ ok: false, error: 'Seat missing.' });

      while (room.rematchVotes.length < room.players.length) {
        room.rematchVotes.push(false);
      }
      room.rematchVotes[player.seat] = true;
      room.players.forEach((p) => {
        if (p.isBot) room.rematchVotes[p.seat] = true;
      });
      room.lastActivityAt = Date.now();

      const allVoted =
        room.players.length >= 2 && room.players.every((p) => Boolean(room.rematchVotes[p.seat]));
      if (allVoted) {
        this.clearRoomTimers(room);
        room.sessionId = crypto.randomUUID();
        room.matchEpoch++;
        room.status = 'playing';
        room.closedReason = null;
        room.game = this.initGameState(room.gameId, room.options, room.players.length);
        room.rematchVotes = room.players.map(() => false);
        room.seenActionIds.clear();
        room.recordedMatch = false;
        this.startRoomTimers(room);
      }

      this.broadcastRoomState(room);
      if (allVoted) {
        for (const pl of room.players) {
          if (pl.isFounder && pl.founderEffectsEnabled !== false) {
            this.emitRoomFxEvent(room, pl, 'match_start');
          }
        }
      }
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
        session.disconnectedAt = Date.now();
        this.removeFromQueue(playerId);
        if (session.roomCode) {
          const room = this.rooms.get(session.roomCode);
          if (room) {
            const rp = room.players.find((p) => p.id === playerId);
            if (rp) {
              rp.connected = false;
              room.lastActivityAt = Date.now();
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
    const now = Date.now();
    const wasHost = room.hostPlayerId === playerId;
    room.lastActivityAt = now;
    room.leftPlayerIds.add(playerId);

    // Waiting lobby: remove player cleanly, re-seat & migrate host if needed
    if (room.status === 'waiting') {
      room.players = room.players.filter((p) => p.id !== playerId);
      if (room.players.every((p) => p.isBot)) {
        this.clearRoomTimers(room);
        room.matchEpoch++;
        room.status = 'closed';
        room.closedReason = 'room_closed';
        this.closedRooms.set(code, {
          reason: 'room_closed',
          sessionId: room.sessionId,
          gameId: room.gameId,
          closedAt: now,
        });
        this.rooms.delete(code);
      } else {
        room.players.sort((a, b) => a.seat - b.seat);
        room.players.forEach((p, idx) => {
          p.seat = idx as DotsPlayerSeat;
        });
        if (wasHost) {
          const nextHost = room.players.find((p) => !p.isBot) ?? room.players[0];
          room.hostPlayerId = nextHost.id;
        }
        room.rematchVotes = room.players.map(() => false);
        const playerLeftPayload: RoomPlayerLeftPayload = {
          code,
          sessionId: room.sessionId,
          gameId: room.gameId,
          playerId,
          playerName: leaving.name,
          seat: leaving.seat,
          wasHost,
          matchContinues: true,
        };
        for (const p of room.players) {
          if (p.isBot) continue;
          const ps = this.online.get(p.id);
          if (!ps) continue;
          for (const sid of ps.socketIds) {
            this.io.to(sid).emit('room:player_left', playerLeftPayload);
          }
        }
        this.broadcastRoomState(room);
      }
      this.emitLobbyState();
      return;
    }

    const remainingHumans = room.players.filter((p) => p.id !== playerId && !p.isBot);

    // HOST INTENTIONALLY LEAVES AN ACTIVE MATCH (including 4-player Dots & Boxes!)
    // Immediately terminate room, block further actions, clear timers, detach all players, and notify guests.
    if (wasHost && room.status === 'playing') {
      this.clearRoomTimers(room);
      room.matchEpoch++;
      room.status = 'host_left';
      room.closedReason = 'host_left';
      leaving.connected = false;

      this.closedRooms.set(code, {
        reason: 'host_left',
        sessionId: room.sessionId,
        gameId: room.gameId,
        closedAt: now,
      });

      const hostLeftPayload: RoomHostLeftPayload = {
        code,
        sessionId: room.sessionId,
        gameId: room.gameId,
        reason: 'host_left',
        message: 'The host has left the game.',
      };

      for (const p of remainingHumans) {
        const ps = this.online.get(p.id);
        if (ps && ps.roomCode === code) {
          ps.roomCode = null;
        }
        if (!ps) continue;
        const view = this.buildRoomView(room, p.id);
        for (const sid of ps.socketIds) {
          this.io.to(sid).emit('room:host_left', hostLeftPayload);
          this.io.to(sid).emit('room:state', view);
        }
      }

      this.rooms.delete(code);
      this.emitLobbyState();
      return;
    }

    // 3–4P active Dots & Boxes when a NON-HOST guest leaves with 2+ remaining humans:
    // keep match alive, prevent leaver from restoring/rejoining, skip leaver's turn cleanly.
    if (room.status === 'playing' && room.gameId === 'dotsandboxes' && remainingHumans.length >= 2) {
      leaving.connected = false;
      if (room.game?.gameId === 'dotsandboxes' && room.game.data.turnSeat === leaving.seat) {
        const count = room.game.data.playerCount ?? room.players.length;
        let nextSeat = ((leaving.seat + 1) % count) as DotsPlayerSeat;
        for (let i = 0; i < count; i++) {
          const cand = room.players.find((p) => p.seat === nextSeat);
          if (cand && cand.connected && !room.leftPlayerIds.has(cand.id)) break;
          nextSeat = ((nextSeat + 1) % count) as DotsPlayerSeat;
        }
        room.game.data = { ...room.game.data, turnSeat: nextSeat };
      }
      const playerLeftPayload: RoomPlayerLeftPayload = {
        code,
        sessionId: room.sessionId,
        gameId: room.gameId,
        playerId,
        playerName: leaving.name,
        seat: leaving.seat,
        wasHost: false,
        matchContinues: true,
      };
      for (const p of remainingHumans) {
        const ps = this.online.get(p.id);
        if (!ps) continue;
        for (const sid of ps.socketIds) {
          this.io.to(sid).emit('room:player_left', playerLeftPayload);
        }
      }
      this.broadcastRoomState(room);
      this.emitLobbyState();
      return;
    }

    // 2P guest leave (or final remaining human in 3–4P): award win to remaining human
    const remainingHuman = remainingHumans[0];
    if (room.status === 'playing' && remainingHuman && !room.recordedMatch) {
      const remSeat = remainingHuman.seat;
      const winScores = room.players.map((p) => (p.seat === remSeat ? 1 : 0));
      this.finalizeMatch(room, remSeat, false, winScores, `${leaving.name} left the match.`);
    }

    room.players = room.players.filter((p) => p.id !== playerId);

    if (room.players.every((p) => p.isBot)) {
      this.clearRoomTimers(room);
      room.matchEpoch++;
      room.status = 'closed';
      room.closedReason = 'room_closed';
      this.closedRooms.set(code, {
        reason: 'room_closed',
        sessionId: room.sessionId,
        gameId: room.gameId,
        closedAt: now,
      });
      this.rooms.delete(code);
    } else {
      this.clearRoomTimers(room);
      if (wasHost) {
        const nextHost = room.players.find((p) => !p.isBot) ?? room.players[0];
        if (nextHost) room.hostPlayerId = nextHost.id;
      }
      if (room.status === 'playing') {
        room.status = 'finished';
      }
      const playerLeftPayload: RoomPlayerLeftPayload = {
        code,
        sessionId: room.sessionId,
        gameId: room.gameId,
        playerId,
        playerName: leaving.name,
        seat: leaving.seat,
        wasHost,
        matchContinues: false,
      };
      for (const p of room.players) {
        if (p.isBot) continue;
        const ps = this.online.get(p.id);
        if (!ps) continue;
        for (const sid of ps.socketIds) {
          this.io.to(sid).emit('room:player_left', playerLeftPayload);
        }
      }
      this.broadcastRoomState(room);
    }

    this.emitLobbyState();
  }

  private handleGameAction(
    room: InternalRoom,
    seat: DotsPlayerSeat,
    actionType: string,
    data: Record<string, unknown>
  ): { ok: true } | { ok: false; error: string } {
    if (!room.game || room.status !== 'playing') {
      return { ok: false, error: 'Match is not active.' };
    }

    const g = room.game;

    if (g.gameId === 'dotsandboxes' && actionType === 'drawEdge') {
      const edgeType = data.edgeType === 'h' || data.edgeType === 'v' ? data.edgeType : null;
      if (!edgeType) return { ok: false, error: 'Invalid edge type.' };
      const res = applyDotsMove(g.data, seat, edgeType, Number(data.index));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        const scoreSummary = res.state.scores.map((s, idx) => `P${idx + 1}:${s}`).join(' ');
        this.finalizeMatch(
          room,
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          `Dots and Boxes (${res.state.dotCount} dots, ${res.state.playerCount ?? 2}P): ${scoreSummary}`
        );
      }
      return { ok: true };
    }

    if (seat !== 0 && seat !== 1) {
      return { ok: false, error: 'Invalid seat for this 2-player game.' };
    }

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
        const expectedEpoch = room.matchEpoch;
        const expectedSessionId = room.sessionId;
        room.timers.memory = setTimeout(() => {
          if (
            room.status === 'playing' &&
            room.matchEpoch === expectedEpoch &&
            room.sessionId === expectedSessionId &&
            room.game?.gameId === 'memory'
          ) {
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
          const expectedEpoch = room.matchEpoch;
          const expectedSessionId = room.sessionId;
          room.timers.movie = setTimeout(() => {
            if (
              room.status === 'playing' &&
              room.matchEpoch === expectedEpoch &&
              room.sessionId === expectedSessionId &&
              room.game?.gameId === 'movies'
            ) {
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
          const expectedEpoch = room.matchEpoch;
          const expectedSessionId = room.sessionId;
          room.timers.movie = setTimeout(() => {
            if (
              room.status === 'playing' &&
              room.matchEpoch === expectedEpoch &&
              room.sessionId === expectedSessionId &&
              room.game?.gameId === 'movies'
            ) {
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
