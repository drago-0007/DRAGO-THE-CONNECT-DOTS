import type {
  GameId,
  GameViewState,
  MatchRecord,
  RoomOptions,
  RoomPlayer,
  RoomViewState,
} from '../../shared/types.ts';
import {
  callNextBingoNumber,
  createBingoState,
  projectBingoView,
  validateBingoClaim,
  type BingoServerState,
} from '../../server/games/bingo.ts';
import {
  applyDotsMove,
  createDotsAndBoxesState,
  sanitizeDotsSize,
  type DotsAndBoxesState,
} from '../../server/games/dotsandboxes.ts';
import {
  apply2048Move,
  createBattle2048State,
  finish2048Player,
  type Battle2048State,
  type Direction2048,
} from '../../server/games/game2048.ts';
import {
  createMemoryState,
  flipMemoryCard,
  projectMemoryView,
  resolveMemoryMismatch,
  type MemoryServerState,
} from '../../server/games/memory.ts';
import {
  advanceMovieRound,
  createMovieBattleState,
  projectMovieBattleView,
  submitMovieGuess,
  voteSkipMovieRound,
  type MovieBattleServerState,
} from '../../server/games/movies.ts';
import {
  createRpsState,
  projectRpsView,
  submitRpsChoice,
  type RpsServerState,
} from '../../server/games/rps.ts';
import {
  createSixDigitState,
  projectSixDigitView,
  setSixDigitSecret,
  submitSixDigitGuess,
  type SixDigitServerState,
} from '../../server/games/sixdigit.ts';
import {
  applyTicTacToeMove,
  createTicTacToeState,
  type TicTacToeState,
} from '../../server/games/tictactoe.ts';
import type { P2PPeerInfo } from './p2pSignal.ts';
import { sanitizeAppearanceForTier } from './tierIdentity.ts';

type InternalP2PGameState =
  | { gameId: 'tictactoe'; data: TicTacToeState }
  | { gameId: 'sixdigit'; data: SixDigitServerState }
  | { gameId: 'memory'; data: MemoryServerState }
  | { gameId: '2048'; data: Battle2048State }
  | { gameId: 'rps'; data: RpsServerState }
  | { gameId: 'dotsandboxes'; data: DotsAndBoxesState }
  | { gameId: 'movies'; data: MovieBattleServerState }
  | { gameId: 'bingo'; data: BingoServerState };

export interface P2PHostEngineOptions {
  gameId: GameId;
  roomCode: string;
  reconnectKey: string;
  options?: RoomOptions;
  hostPlayer: P2PPeerInfo & { isFounder?: boolean; founderBadge?: string | null };
  guestPlayer: P2PPeerInfo;
  onStateChange?: (hostView: RoomViewState, guestView: RoomViewState, seq: number) => void;
  onMatchFinished?: (record: MatchRecord) => void;
}

const MAX_ACTIONS_PER_SECOND = 25;

/**
 * Host-authoritative game engine running inside the Host peer's browser / Android WebView.
 * Reuses the exact same pure game modules as the server with zero backend dependencies.
 *
 * Security notes:
 * - Zero-leak projections for sixdigit, rps, memory, movies, and bingo keep secrets private.
 * - Remote guests can never claim founder status or another player's seat.
 */
export class P2PHostEngine {
  public readonly gameId: GameId;
  public readonly roomCode: string;
  public readonly reconnectKey: string;
  public readonly options: RoomOptions;

  private players: [RoomPlayer, RoomPlayer];
  private status: 'waiting' | 'playing' | 'finished' = 'waiting';
  private game: InternalP2PGameState | null = null;
  private rematchVotes: [boolean, boolean] = [false, false];
  private seq = 0;
  private lastMatchRecord: MatchRecord | null = null;
  private recordedCurrentMatch = false;
  private actionTimestamps: [number[], number[]] = [[], []];
  private seenActionIds: [string[], string[]] = [[], []];

  private timers: {
    memory?: ReturnType<typeof setTimeout>;
    movie?: ReturnType<typeof setTimeout>;
    bingo?: ReturnType<typeof setInterval>;
  } = {};

  private onStateChange?: (hostView: RoomViewState, guestView: RoomViewState, seq: number) => void;
  private onMatchFinished?: (record: MatchRecord) => void;

  constructor(opts: P2PHostEngineOptions) {
    this.gameId = opts.gameId;
    this.roomCode = opts.roomCode.toUpperCase();
    this.reconnectKey = opts.reconnectKey;
    this.options = {
      dotsSize: sanitizeDotsSize(opts.options?.dotsSize, 50),
      playerCount: 2,
      playMode: 'multiplayer',
      memorySize: opts.options?.memorySize === 24 ? 24 : 16,
      vsBot: false,
    };
    this.players = [
      {
        id: opts.hostPlayer.id,
        name: opts.hostPlayer.name,
        avatarColor: opts.hostPlayer.avatarColor,
        avatarUrl: opts.hostPlayer.avatarUrl ?? null,
        profileAccentColor: opts.hostPlayer.profileAccentColor ?? null,
        isBot: false,
        connected: true,
        seat: 0,
        // Local host founder badge is only displayed if already verified on the host device.
        isFounder: Boolean(opts.hostPlayer.isFounder),
        founderBadge: opts.hostPlayer.isFounder ? opts.hostPlayer.founderBadge ?? null : null,
        founderEffectsEnabled: opts.hostPlayer.isFounder
          ? opts.hostPlayer.founderEffectsEnabled !== false
          : false,
        isVip: Boolean(opts.hostPlayer.isVip),
        vipBadge: opts.hostPlayer.isVip ? opts.hostPlayer.vipBadge ?? null : null,
        appearance: sanitizeAppearanceForTier(
          opts.hostPlayer.appearance,
          opts.hostPlayer.isFounder ? 'founder' : opts.hostPlayer.isVip ? 'vip' : 'player'
        ),
      },
      {
        id: opts.guestPlayer.id,
        name: opts.guestPlayer.name,
        avatarColor: opts.guestPlayer.avatarColor,
        avatarUrl: opts.guestPlayer.avatarUrl ?? null,
        profileAccentColor: opts.guestPlayer.profileAccentColor ?? null,
        isBot: false,
        connected: true,
        seat: 1,
        // Never accept unverified founder claims from a remote P2P peer.
        isFounder: false,
        founderBadge: null,
        founderEffectsEnabled: false,
        isVip: Boolean(opts.guestPlayer.isVip),
        vipBadge: opts.guestPlayer.isVip ? opts.guestPlayer.vipBadge ?? null : null,
        appearance: sanitizeAppearanceForTier(
          opts.guestPlayer.appearance,
          opts.guestPlayer.isVip ? 'vip' : 'player'
        ),
      },
    ];
    this.onStateChange = opts.onStateChange;
    this.onMatchFinished = opts.onMatchFinished;
  }

  public getStateSeq(): number {
    return this.seq;
  }

  public getStatus(): 'waiting' | 'playing' | 'finished' {
    return this.status;
  }

  public getLastMatchRecord(): MatchRecord | null {
    return this.lastMatchRecord;
  }

  public start(): void {
    this.clearTimers();
    this.status = 'playing';
    this.rematchVotes = [false, false];
    this.recordedCurrentMatch = false;
    this.lastMatchRecord = null;
    this.game = this.initGameState();
    this.startGameTimers();
    this.emitState();
  }

  public setPeerConnected(seat: 0 | 1, connected: boolean): void {
    if (this.players[seat].connected === connected) return;
    this.players[seat] = { ...this.players[seat], connected };
    this.emitState();
  }

  public attachGuest(guest: P2PPeerInfo): void {
    this.players[1] = {
      ...this.players[1],
      id: guest.id || this.players[1].id,
      name: guest.name || this.players[1].name,
      avatarColor: guest.avatarColor || this.players[1].avatarColor,
      avatarUrl: guest.avatarUrl !== undefined ? guest.avatarUrl : this.players[1].avatarUrl ?? null,
      profileAccentColor:
        guest.profileAccentColor !== undefined
          ? guest.profileAccentColor
          : this.players[1].profileAccentColor ?? null,
      connected: true,
      // Remote guests cannot self-promote to Founder over WebRTC P2P.
      isFounder: false,
      founderBadge: null,
      founderEffectsEnabled: false,
      isVip: guest.isVip === true,
      vipBadge: guest.isVip === true ? guest.vipBadge ?? null : null,
      appearance: sanitizeAppearanceForTier(
        guest.appearance,
        guest.isVip === true ? 'vip' : 'player'
      ),
    };
    this.emitState();
  }

  private clearTimers(): void {
    if (this.timers.memory) clearTimeout(this.timers.memory);
    if (this.timers.movie) clearTimeout(this.timers.movie);
    if (this.timers.bingo) clearInterval(this.timers.bingo);
    this.timers = {};
  }

  public dispose(): void {
    this.clearTimers();
  }

  private initGameState(): InternalP2PGameState {
    switch (this.gameId) {
      case 'tictactoe':
        return { gameId: 'tictactoe', data: createTicTacToeState(0) };
      case 'sixdigit':
        return { gameId: 'sixdigit', data: createSixDigitState() };
      case 'memory':
        return {
          gameId: 'memory',
          data: createMemoryState(this.options.memorySize === 24 ? 24 : 16),
        };
      case '2048':
        return { gameId: '2048', data: createBattle2048State() };
      case 'rps':
        return { gameId: 'rps', data: createRpsState(3) };
      case 'dotsandboxes':
        return {
          gameId: 'dotsandboxes',
          data: createDotsAndBoxesState(this.options.dotsSize ?? 50),
        };
      case 'movies':
        return { gameId: 'movies', data: createMovieBattleState(5) };
      case 'bingo':
        return { gameId: 'bingo', data: createBingoState() };
    }
  }

  private startGameTimers(): void {
    if (this.game?.gameId === 'bingo') {
      this.timers.bingo = setInterval(() => {
        if (this.status !== 'playing' || this.game?.gameId !== 'bingo') {
          this.clearTimers();
          return;
        }
        const next = callNextBingoNumber(this.game.data);
        this.game.data = next.state;
        if (next.exhausted && this.game.data.winnerSeat === null) {
          this.finalizeMatch(
            null,
            true,
            [0, 0],
            'All 75 Bingo numbers called — draw!'
          );
        }
        this.emitState();
      }, 2600);
    }
  }

  private projectGameView(viewerSeat: 0 | 1): GameViewState | null {
    const game = this.game;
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

  public buildViewForSeat(seat: 0 | 1): RoomViewState {
    return {
      code: this.roomCode,
      gameId: this.gameId,
      status: this.status,
      options: this.options,
      players: [{ ...this.players[0] }, { ...this.players[1] }],
      mySeat: seat,
      rematchVotes: [this.rematchVotes[0], this.rematchVotes[1]],
      game: this.projectGameView(seat),
    };
  }

  private emitState(): void {
    this.seq += 1;
    this.onStateChange?.(this.buildViewForSeat(0), this.buildViewForSeat(1), this.seq);
  }

  private checkRateLimit(seat: 0 | 1): boolean {
    const now = Date.now();
    const filtered = this.actionTimestamps[seat].filter((t) => now - t < 1000);
    if (filtered.length >= MAX_ACTIONS_PER_SECOND) {
      this.actionTimestamps[seat] = filtered;
      return false;
    }
    filtered.push(now);
    this.actionTimestamps[seat] = filtered;
    return true;
  }

  private finalizeMatch(
    winnerSeat: 0 | 1 | null,
    isDraw: boolean,
    scores: [number, number],
    summary: string
  ): void {
    if (this.recordedCurrentMatch) return;
    this.recordedCurrentMatch = true;
    this.status = 'finished';
    this.clearTimers();

    const p0 = this.players[0];
    const p1 = this.players[1];
    const winner = winnerSeat !== null ? this.players[winnerSeat] : null;
    const record: MatchRecord = {
      id: `p2p-${this.roomCode}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      roomCode: this.roomCode,
      gameId: this.gameId,
      player1Id: p0.id,
      player1Name: p0.name,
      player2Id: p1.id,
      player2Name: p1.name,
      player1Score: scores[0],
      player2Score: scores[1],
      winnerId: isDraw || !winner ? null : winner.id,
      winnerName: isDraw || !winner ? null : winner.name,
      isDraw,
      isBotMatch: false,
      player1IsFounder: Boolean(p0.isFounder),
      player2IsFounder: false,
      summary: `${summary} (Direct P2P)`,
      createdAt: Date.now(),
    };
    this.lastMatchRecord = record;
    this.onMatchFinished?.(record);
  }

  public applyAction(
    seat: 0 | 1,
    actionType: string,
    data: Record<string, unknown> = {},
    actionId?: string
  ): { ok: true; duplicate?: boolean } | { ok: false; error: string } {
    if (!this.checkRateLimit(seat)) {
      return { ok: false, error: 'Action rate limit exceeded. Slow down slightly.' };
    }
    if (!this.game || this.status !== 'playing') {
      return { ok: false, error: 'Match is not active.' };
    }
    if (actionId && typeof actionId === 'string') {
      const seen = this.seenActionIds[seat];
      if (seen.includes(actionId)) {
        return { ok: true, duplicate: true };
      }
      seen.push(actionId);
      if (seen.length > 128) {
        seen.shift();
      }
    }

    const g = this.game;

    if (g.gameId === 'tictactoe' && actionType === 'move') {
      const cellIndex = Number(data.cellIndex);
      if (!Number.isInteger(cellIndex)) {
        return { ok: false, error: 'Invalid board cell.' };
      }
      const res = applyTicTacToeMove(g.data, seat, cellIndex);
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          res.state.winnerSeat,
          res.state.isDraw,
          [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
          res.state.isDraw ? 'Tic-Tac-Toe ended in a draw.' : 'Tic-Tac-Toe victory.'
        );
      }
      this.emitState();
      return { ok: true };
    }

    if (g.gameId === 'sixdigit') {
      if (actionType === 'setSecret') {
        const res = setSixDigitSecret(g.data, seat, String(data.secret ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        this.emitState();
        return { ok: true };
      }
      if (actionType === 'guess') {
        const res = submitSixDigitGuess(g.data, seat, String(data.guess ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            res.state.winnerSeat,
            false,
            [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
            `Six-Digit code cracked in ${res.state.guesses.length} total guesses.`
          );
        }
        this.emitState();
        return { ok: true };
      }
    }

    if (g.gameId === 'memory' && actionType === 'flip') {
      const res = flipMemoryCard(g.data, seat, Number(data.cardIndex));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          `Memory Challenge: ${res.state.scores[0]}–${res.state.scores[1]} pairs.`
        );
      } else if (res.needsResolve) {
        if (this.timers.memory) clearTimeout(this.timers.memory);
        this.timers.memory = setTimeout(() => {
          if (this.game?.gameId === 'memory' && this.status === 'playing') {
            this.game.data = resolveMemoryMismatch(this.game.data);
            this.emitState();
          }
        }, 900);
      }
      this.emitState();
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
            res.state.winnerSeat,
            res.state.isDraw,
            [res.state.players[0].score, res.state.players[1].score],
            `2048 Battle: ${res.state.players[0].score} vs ${res.state.players[1].score}`
          );
        }
        this.emitState();
        return { ok: true };
      }
      if (actionType === 'finish') {
        const res = finish2048Player(g.data, seat);
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            res.state.winnerSeat,
            res.state.isDraw,
            [res.state.players[0].score, res.state.players[1].score],
            `2048 Battle: ${res.state.players[0].score} vs ${res.state.players[1].score}`
          );
        }
        this.emitState();
        return { ok: true };
      }
    }

    if (g.gameId === 'rps' && actionType === 'choose') {
      const res = submitRpsChoice(g.data, seat, data.choice as 'rock' | 'paper' | 'scissors');
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalizeMatch(
          res.state.winnerSeat,
          false,
          res.state.scores,
          `Rock Paper Scissors: ${res.state.scores[0]}–${res.state.scores[1]}`
        );
      }
      this.emitState();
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
          res.state.winnerSeat as 0 | 1 | null,
          res.state.isDraw,
          [res.state.scores[0] ?? 0, res.state.scores[1] ?? 0],
          `Dots and Boxes (${res.state.dotCount} dots): ${res.state.scores[0]}–${res.state.scores[1]}`
        );
      }
      this.emitState();
      return { ok: true };
    }

    if (g.gameId === 'movies') {
      if (actionType === 'guess') {
        const res = submitMovieGuess(g.data, seat, String(data.guess ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            res.state.winnerSeat,
            res.state.isDraw,
            res.state.scores,
            `Kollywood Movie Battle: ${res.state.scores[0]}–${res.state.scores[1]}`
          );
        } else if (res.roundResolved) {
          if (this.timers.movie) clearTimeout(this.timers.movie);
          this.timers.movie = setTimeout(() => {
            if (this.game?.gameId === 'movies' && this.status === 'playing') {
              this.game.data = advanceMovieRound(this.game.data);
              this.emitState();
            }
          }, 1800);
        }
        this.emitState();
        return { ok: true };
      }
      if (actionType === 'skip') {
        const res = voteSkipMovieRound(g.data, seat);
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalizeMatch(
            res.state.winnerSeat,
            res.state.isDraw,
            res.state.scores,
            `Kollywood Movie Battle: ${res.state.scores[0]}–${res.state.scores[1]}`
          );
        } else if (res.skipped) {
          if (this.timers.movie) clearTimeout(this.timers.movie);
          this.timers.movie = setTimeout(() => {
            if (this.game?.gameId === 'movies' && this.status === 'playing') {
              this.game.data = advanceMovieRound(this.game.data);
              this.emitState();
            }
          }, 1800);
        }
        this.emitState();
        return { ok: true };
      }
    }

    if (g.gameId === 'bingo' && actionType === 'claimBingo') {
      const res = validateBingoClaim(g.data, seat);
      if (!res.ok) return res;
      g.data = res.state;
      if (res.valid) {
        this.finalizeMatch(
          seat,
          false,
          [seat === 0 ? 1 : 0, seat === 1 ? 1 : 0],
          `Bingo claimed after ${res.state.calledNumbers.length} numbers.`
        );
      }
      this.emitState();
      return { ok: true };
    }

    return { ok: false, error: 'Unsupported action for this game.' };
  }

  public voteRematch(seat: 0 | 1): void {
    this.rematchVotes[seat] = true;
    if (this.rematchVotes[0] && this.rematchVotes[1]) {
      this.start();
    } else {
      this.emitState();
    }
  }
}
