import type {
  DotBotDifficulty,
  DotsPlayerCount,
  DotsPlayerSeat,
  DotsSize,
  GameId,
  GameViewState,
  MatchRecord,
  PlayMode,
  RoomOptions,
  RoomPlayer,
  RoomViewState,
} from '../../shared/types.ts';
import { GAME_CATALOG } from '../../shared/types.ts';
import {
  callNextBingoNumber,
  createBingoState,
  findWinningBingoLine,
  projectBingoView,
  validateBingoClaim,
  type BingoServerState,
} from '../../server/games/bingo.ts';
import { pickDotBotMove } from '../../server/games/dotbot.ts';
import {
  applyDotsMove,
  createDotsAndBoxesState,
  sanitizeDotsPlayerCount,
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
  pickMemoryBotFlip,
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
  pickRpsBotChoice,
  projectRpsView,
  submitRpsChoice,
  type RpsServerState,
} from '../../server/games/rps.ts';
import {
  createSixDigitState,
  generateRandomSixDigitSecret,
  pickSixDigitBotGuess,
  projectSixDigitView,
  setSixDigitSecret,
  submitSixDigitGuess,
  type SixDigitServerState,
} from '../../server/games/sixdigit.ts';
import {
  applyTicTacToeMove,
  createTicTacToeState,
  pickTicTacToeBotMove,
  type TicTacToeState,
} from '../../server/games/tictactoe.ts';

type InternalOfflineGame =
  | { gameId: 'tictactoe'; data: TicTacToeState }
  | { gameId: 'sixdigit'; data: SixDigitServerState }
  | { gameId: 'memory'; data: MemoryServerState }
  | { gameId: '2048'; data: Battle2048State }
  | { gameId: 'rps'; data: RpsServerState }
  | { gameId: 'dotsandboxes'; data: DotsAndBoxesState }
  | { gameId: 'movies'; data: MovieBattleServerState }
  | { gameId: 'bingo'; data: BingoServerState };

export interface OfflineGameSessionOptions {
  gameId: GameId;
  playerId: string;
  playerName: string;
  avatarUrl?: string | null;
  profileAccentColor?: string | null;
  isFounder?: boolean;
  founderBadge?: string | null;
  founderEffectsEnabled?: boolean;
  isVip?: boolean;
  vipBadge?: string | null;
  options?: RoomOptions;
  onStateChange?: (room: RoomViewState) => void;
  onMatchFinished?: (record: MatchRecord) => void;
}

const SEAT_COLORS = ['#1D63B8', '#BE123C', '#059669', '#D97706'] as const;

function diffLabel(d: DotBotDifficulty): string {
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/**
 * Full offline local engine supporting all 8 games in both:
 * - 'offline': 100% offline Pass & Play (2-4 players in Dots & Boxes, 2P in turn-based duels, Solo in 2048/Movies/Bingo)
 * - 'robot':   100% offline vs DotBot AI (zero network / zero online-bot dependency)
 */
export class OfflineGameSession {
  public readonly gameId: GameId;
  public readonly options: RoomOptions;
  public readonly mode: Exclude<PlayMode, 'multiplayer'>;
  private players: RoomPlayer[];
  private status: 'playing' | 'finished' = 'playing';
  private game: InternalOfflineGame | null = null;
  private recorded = false;
  private timers: {
    bot?: ReturnType<typeof setTimeout>;
    botInterval?: ReturnType<typeof setInterval>;
    memory?: ReturnType<typeof setTimeout>;
    movie?: ReturnType<typeof setTimeout>;
    bingo?: ReturnType<typeof setInterval>;
  } = {};
  private onStateChange?: (room: RoomViewState) => void;
  private onMatchFinished?: (record: MatchRecord) => void;

  constructor(opts: OfflineGameSessionOptions) {
    this.gameId = opts.gameId;
    const requestedMode = opts.options?.playMode;
    this.mode =
      requestedMode === 'offline' || opts.options?.vsBot === false
        ? 'offline'
        : 'robot';

    const difficulty: DotBotDifficulty = opts.options?.botDifficulty ?? 'normal';
    const dotsSize: DotsSize = sanitizeDotsSize(opts.options?.dotsSize, 50);
    const playerCount: DotsPlayerCount =
      opts.gameId === 'dotsandboxes'
        ? sanitizeDotsPlayerCount(opts.options?.playerCount, 2)
        : 2;

    this.options = {
      vsBot: this.mode === 'robot',
      playMode: this.mode,
      botDifficulty: difficulty,
      dotsSize,
      playerCount,
      memorySize: opts.options?.memorySize === 24 ? 24 : 16,
    };

    const p1: RoomPlayer = {
      id: opts.playerId,
      name: opts.playerName || 'Player 1',
      avatarColor: opts.isFounder ? '#6D28D9' : SEAT_COLORS[0],
      avatarUrl: opts.avatarUrl ?? null,
      profileAccentColor: opts.profileAccentColor ?? null,
      isBot: false,
      connected: true,
      seat: 0,
      isFounder: Boolean(opts.isFounder),
      founderBadge: opts.isFounder ? opts.founderBadge ?? null : null,
      founderEffectsEnabled: opts.isFounder ? opts.founderEffectsEnabled !== false : false,
      isVip: Boolean(opts.isVip),
      vipBadge: opts.isVip ? opts.vipBadge ?? null : null,
    };

    const players: RoomPlayer[] = [p1];

    if (this.mode === 'offline') {
      if (opts.gameId === '2048' || opts.gameId === 'movies' || opts.gameId === 'bingo') {
        // Solo offline mode — keep 1 human player slot (no fake bot opponent)
      } else {
        for (let s = 1; s < playerCount; s++) {
          players.push({
            id: `local-p${s + 1}`,
            name: `Player ${s + 1}`,
            avatarColor: SEAT_COLORS[s] ?? '#64748B',
            isBot: false,
            connected: true,
            seat: s as DotsPlayerSeat,
            isFounder: false,
            founderBadge: null,
          });
        }
      }
    } else {
      // Robot mode: DotBot opponent(s) — 100% offline
      for (let s = 1; s < playerCount; s++) {
        const label =
          playerCount > 2
            ? `DotBot ${s} (${diffLabel(difficulty)})`
            : `DotBot (${diffLabel(difficulty)})`;
        players.push({
          id: `bot-dotbot-${s}`,
          name: label,
          avatarColor: SEAT_COLORS[s] ?? '#BE123C',
          isBot: true,
          connected: true,
          seat: s as DotsPlayerSeat,
          isFounder: false,
          founderBadge: null,
        });
      }
    }

    this.players = players;
    this.onStateChange = opts.onStateChange;
    this.onMatchFinished = opts.onMatchFinished;
  }

  public start(): RoomViewState {
    this.clearTimers();
    this.status = 'playing';
    this.recorded = false;
    this.game = this.initGame();
    this.startTimers();
    const view = this.buildView();
    this.onStateChange?.(view);
    return view;
  }

  public restart(): RoomViewState {
    return this.start();
  }

  public updatePlayerIdentity(patch: {
    name?: string;
    avatarUrl?: string | null;
    profileAccentColor?: string | null;
    isFounder?: boolean;
    founderBadge?: string | null;
    founderEffectsEnabled?: boolean;
    isVip?: boolean;
    vipBadge?: string | null;
  }): void {
    this.players[0] = {
      ...this.players[0],
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
      ...(patch.profileAccentColor !== undefined
        ? { profileAccentColor: patch.profileAccentColor }
        : {}),
      ...(patch.isFounder !== undefined ? { isFounder: patch.isFounder } : {}),
      ...(patch.founderBadge !== undefined ? { founderBadge: patch.founderBadge } : {}),
      ...(patch.founderEffectsEnabled !== undefined
        ? { founderEffectsEnabled: patch.founderEffectsEnabled }
        : {}),
      ...(patch.isVip !== undefined ? { isVip: patch.isVip } : {}),
      ...(patch.vipBadge !== undefined ? { vipBadge: patch.vipBadge } : {}),
    };
    this.onStateChange?.(this.buildView());
  }

  public dispose(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    if (this.timers.bot) clearTimeout(this.timers.bot);
    if (this.timers.botInterval) clearInterval(this.timers.botInterval);
    if (this.timers.memory) clearTimeout(this.timers.memory);
    if (this.timers.movie) clearTimeout(this.timers.movie);
    if (this.timers.bingo) clearInterval(this.timers.bingo);
    this.timers = {};
  }

  private initGame(): InternalOfflineGame {
    switch (this.gameId) {
      case 'tictactoe':
        return { gameId: 'tictactoe', data: createTicTacToeState(0) };
      case 'sixdigit': {
        let state = createSixDigitState();
        if (this.mode === 'robot') {
          const botSecret = setSixDigitSecret(state, 1, generateRandomSixDigitSecret());
          if (botSecret.ok) state = botSecret.state;
        }
        return { gameId: 'sixdigit', data: state };
      }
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
          data: createDotsAndBoxesState(
            this.options.dotsSize ?? 50,
            this.mode === 'robot' ? this.options.botDifficulty ?? 'normal' : undefined,
            this.options.playerCount ?? 2
          ),
        };
      case 'movies':
        return { gameId: 'movies', data: createMovieBattleState(5) };
      case 'bingo':
        return { gameId: 'bingo', data: createBingoState() };
    }
  }

  private scheduleMovieBotGuess(): void {
    if (this.mode !== 'robot' || this.game?.gameId !== 'movies' || this.status !== 'playing') return;
    if (this.timers.bot) clearTimeout(this.timers.bot);
    // Give human player fair time to read clues and type before DotBot tries
    const delayMs = 9500 + Math.floor(Math.random() * 5500);
    this.timers.bot = setTimeout(() => {
      if (this.status !== 'playing' || this.game?.gameId !== 'movies') return;
      if (this.game.data.revealedTitle !== null || this.game.data.finished) return;
      const currentMovie = this.game.data.rounds[this.game.data.currentIndex];
      const botRight = Math.random() < 0.65;
      const res = submitMovieGuess(
        this.game.data,
        1,
        botRight ? currentMovie.title : 'Unknown Film'
      );
      if (res.ok) {
        this.game.data = res.state;
        if (res.finished) {
          this.finalize(
            res.state.winnerSeat,
            res.state.isDraw,
            res.state.scores,
            `${res.state.scores[0]}–${res.state.scores[1]} films`
          );
        } else if (res.roundResolved) {
          if (this.timers.movie) clearTimeout(this.timers.movie);
          this.timers.movie = setTimeout(() => {
            if (this.game?.gameId === 'movies' && this.status === 'playing') {
              this.game.data = advanceMovieRound(this.game.data);
              this.scheduleMovieBotGuess();
              this.emit();
            }
          }, 1800);
        } else {
          // Bot missed — try again later
          this.scheduleMovieBotGuess();
        }
        this.emit();
      }
    }, delayMs);
  }

  private startTimers(): void {
    if (this.game?.gameId === 'bingo') {
      this.timers.bingo = setInterval(() => {
        if (this.status !== 'playing' || this.game?.gameId !== 'bingo') {
          this.clearTimers();
          return;
        }
        const next = callNextBingoNumber(this.game.data);
        this.game.data = next.state;
        if (
          this.mode === 'robot' &&
          findWinningBingoLine(this.game.data.cards[1], this.game.data.calledNumbers)
        ) {
          const claim = validateBingoClaim(this.game.data, 1);
          if (claim.ok && claim.valid) {
            this.game.data = claim.state;
            this.finalize(
              1,
              false,
              [0, 1],
              `Bingo won by DotBot after ${claim.state.calledNumbers.length} calls.`
            );
            this.emit();
            return;
          }
        }
        if (next.exhausted && this.game.data.winnerSeat === null) {
          this.finalize(null, true, [0, 0], 'All 75 Bingo numbers called — draw!');
        }
        this.emit();
      }, 2600);
    }

    if (this.mode === 'robot' && this.game?.gameId === '2048') {
      const dirs: Direction2048[] = ['down', 'left', 'right', 'up'];
      this.timers.botInterval = setInterval(() => {
        if (this.status !== 'playing' || this.game?.gameId !== '2048') {
          this.clearTimers();
          return;
        }
        if (this.game.data.players[1].gameOver || this.game.data.finished) return;
        // Properly shuffle directions while keeping a natural corner preference (down/left)
        const order: Direction2048[] = [...dirs];
        if (Math.random() < 0.65) {
          if (Math.random() < 0.5) {
            [order[0], order[1]] = [order[1], order[0]];
          }
        } else {
          for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
          }
        }
        for (const dir of order) {
          const res = apply2048Move(this.game.data, 1, dir);
          if (res.ok && res.moved) {
            this.game.data = res.state;
            if (res.finished) {
              this.finalize(
                res.state.winnerSeat,
                res.state.isDraw,
                [res.state.players[0].score, res.state.players[1].score],
                `2048 vs DotBot: ${res.state.players[0].score}–${res.state.players[1].score}`
              );
            }
            this.emit();
            break;
          }
        }
      }, 1500);
    }

    if (this.mode === 'robot' && this.game?.gameId === 'movies') {
      this.scheduleMovieBotGuess();
    }
  }

  private getViewerSeat(): DotsPlayerSeat {
    const g = this.game;
    if (!g) return 0;
    if (this.mode === 'robot') return 0;
    // Offline Pass & Play: active human perspective automatically follows the turn
    if (g.gameId === 'dotsandboxes') return g.data.turnSeat;
    if (g.gameId === 'tictactoe') return g.data.turnSeat;
    if (g.gameId === 'memory') return g.data.turnSeat;
    if (g.gameId === 'sixdigit') {
      if (g.data.phase === 'setup') {
        if (!g.data.secrets[0]) return 0;
        if (!g.data.secrets[1]) return 1;
      }
      return g.data.turnSeat;
    }
    if (g.gameId === 'rps') {
      if (g.data.pendingChoices[0] === null) return 0;
      if (g.data.pendingChoices[1] === null) return 1;
      return 0;
    }
    return 0;
  }

  private project(): GameViewState | null {
    const g = this.game;
    if (!g) return null;
    const viewerSeat = (this.getViewerSeat() > 1 ? 0 : this.getViewerSeat()) as 0 | 1;
    switch (g.gameId) {
      case 'tictactoe':
        return { gameId: 'tictactoe', data: g.data };
      case 'sixdigit':
        return { gameId: 'sixdigit', data: projectSixDigitView(g.data, viewerSeat) };
      case 'memory':
        return { gameId: 'memory', data: projectMemoryView(g.data) };
      case '2048':
        return { gameId: '2048', data: g.data };
      case 'rps':
        return { gameId: 'rps', data: projectRpsView(g.data, viewerSeat) };
      case 'dotsandboxes':
        return { gameId: 'dotsandboxes', data: g.data };
      case 'movies':
        return { gameId: 'movies', data: projectMovieBattleView(g.data) };
      case 'bingo':
        return { gameId: 'bingo', data: projectBingoView(g.data, 0) };
    }
  }

  public buildView(): RoomViewState {
    return {
      code: this.mode === 'offline' ? 'LOCAL' : 'ROBOT',
      gameId: this.gameId,
      status: this.status,
      options: this.options,
      players: this.players.map((p) => ({ ...p })),
      mySeat: this.getViewerSeat(),
      rematchVotes: [false, false],
      game: this.project(),
    };
  }

  private emit(): void {
    this.onStateChange?.(this.buildView());
  }

  private finalize(
    winnerSeat: DotsPlayerSeat | null,
    isDraw: boolean,
    scores: number[],
    summary: string
  ): void {
    if (this.recorded) return;
    this.recorded = true;
    this.status = 'finished';
    this.clearTimers();

    const p0 = this.players[0];
    const p1 = this.players[1] ?? { id: 'solo', name: 'Solo' };
    const winner = winnerSeat !== null ? this.players[winnerSeat] ?? null : null;
    const title = GAME_CATALOG.find((c) => c.id === this.gameId)?.title ?? this.gameId;
    const modeLabel = this.mode === 'robot' ? 'vs Robot' : 'Offline';

    this.onMatchFinished?.({
      id: `${this.mode}-${this.gameId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      roomCode: this.mode === 'offline' ? 'LOCAL' : 'ROBOT',
      gameId: this.gameId,
      player1Id: p0.id,
      player1Name: p0.name,
      player2Id: p1.id,
      player2Name: p1.name,
      player1Score: scores[0] ?? 0,
      player2Score: scores[1] ?? 0,
      winnerId: isDraw || !winner ? null : winner.id,
      winnerName: isDraw || !winner ? null : winner.name,
      isDraw,
      isBotMatch: this.mode === 'robot',
      player1IsFounder: Boolean(p0.isFounder),
      player2IsFounder: false,
      summary: `${modeLabel} ${title}: ${summary}`,
      createdAt: Date.now(),
    });
  }

  private scheduleBotMove(delayMs = 340): void {
    if (this.mode !== 'robot') return;
    if (this.timers.bot) clearTimeout(this.timers.bot);
    if (this.status !== 'playing' || !this.game) return;
    this.timers.bot = setTimeout(() => {
      this.runBotTurn();
    }, delayMs);
  }

  private runBotTurn(): void {
    if (this.mode !== 'robot' || this.status !== 'playing' || !this.game) return;
    const g = this.game;

    if (g.gameId === 'dotsandboxes' && g.data.turnSeat !== 0) {
      const botSeat = g.data.turnSeat;
      const decision = pickDotBotMove(g.data, this.options.botDifficulty ?? 'normal');
      if (!decision) return;
      const res = applyDotsMove(g.data, botSeat, decision.edge.type, decision.edge.index, {
        mood: decision.mood,
        message: decision.message,
      });
      if (!res.ok) return;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          res.state.scores.join('–')
        );
      } else if (res.state.turnSeat !== 0) {
        this.scheduleBotMove(320);
      }
      this.emit();
      return;
    }

    if (g.gameId === 'tictactoe' && g.data.turnSeat === 1) {
      const cell = pickTicTacToeBotMove(g.data, 1);
      if (cell < 0) return;
      const res = applyTicTacToeMove(g.data, 1, cell);
      if (!res.ok) return;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          res.state.isDraw,
          [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
          res.state.isDraw ? 'Draw' : res.state.winnerSeat === 0 ? 'Victory' : 'DotBot won'
        );
      }
      this.emit();
      return;
    }

    if (g.gameId === 'sixdigit' && g.data.phase === 'playing' && g.data.turnSeat === 1) {
      const botGuess = pickSixDigitBotGuess(g.data, 1);
      const res = submitSixDigitGuess(g.data, 1, botGuess);
      if (!res.ok) return;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          false,
          [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
          `Cracked in ${res.state.guesses.length} guesses`
        );
      }
      this.emit();
      return;
    }

    if (g.gameId === 'memory' && !g.data.locked && g.data.turnSeat === 1) {
      const cardIndex = pickMemoryBotFlip(g.data);
      if (cardIndex < 0) return;
      const res = flipMemoryCard(g.data, 1, cardIndex);
      if (!res.ok) return;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          `${res.state.scores[0]}–${res.state.scores[1]} pairs`
        );
      } else if (res.needsResolve) {
        if (this.timers.memory) clearTimeout(this.timers.memory);
        this.timers.memory = setTimeout(() => {
          if (this.game?.gameId === 'memory' && this.status === 'playing') {
            this.game.data = resolveMemoryMismatch(this.game.data);
            this.emit();
          }
        }, 900);
      } else if (res.state.turnSeat === 1) {
        this.scheduleBotMove(420);
      }
      this.emit();
      return;
    }
  }

  public applyHumanAction(
    actionType: string,
    data: Record<string, unknown> = {}
  ): { ok: true } | { ok: false; error: string } {
    if (!this.game || this.status !== 'playing') {
      return { ok: false, error: 'Match is not active.' };
    }
    const g = this.game;

    if (g.gameId === 'dotsandboxes' && (actionType === 'drawEdge' || actionType === 'move')) {
      const edgeType = data.edgeType === 'h' || data.edgeType === 'v' ? data.edgeType : null;
      if (!edgeType) return { ok: false, error: 'Invalid line.' };
      const idx = Number(data.index ?? data.edgeIndex);
      const seat: DotsPlayerSeat = this.mode === 'offline' ? g.data.turnSeat : 0;
      const res = applyDotsMove(g.data, seat, edgeType, idx);
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          res.state.scores.join('–')
        );
      } else if (this.mode === 'robot' && res.state.turnSeat !== 0) {
        this.scheduleBotMove(320);
      }
      this.emit();
      return { ok: true };
    }

    if (g.gameId === 'tictactoe' && actionType === 'move') {
      const seat: 0 | 1 = this.mode === 'offline' ? g.data.turnSeat : 0;
      const res = applyTicTacToeMove(g.data, seat, Number(data.cellIndex));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          res.state.isDraw,
          [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
          res.state.isDraw
            ? 'Draw'
            : `${this.players[res.state.winnerSeat ?? 0]?.name ?? 'Player'} won`
        );
      } else if (this.mode === 'robot') {
        this.scheduleBotMove(360);
      }
      this.emit();
      return { ok: true };
    }

    if (g.gameId === 'sixdigit') {
      if (actionType === 'setSecret') {
        const seat: 0 | 1 =
          this.mode === 'offline' ? (!g.data.secrets[0] ? 0 : 1) : 0;
        const res = setSixDigitSecret(g.data, seat, String(data.secret ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        this.emit();
        return { ok: true };
      }
      if (actionType === 'guess') {
        const seat: 0 | 1 = this.mode === 'offline' ? g.data.turnSeat : 0;
        const res = submitSixDigitGuess(g.data, seat, String(data.guess ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalize(
            res.state.winnerSeat,
            false,
            [res.state.winnerSeat === 0 ? 1 : 0, res.state.winnerSeat === 1 ? 1 : 0],
            `Cracked in ${res.state.guesses.length} guesses`
          );
        } else if (this.mode === 'robot') {
          this.scheduleBotMove(520);
        }
        this.emit();
        return { ok: true };
      }
    }

    if (g.gameId === 'memory' && actionType === 'flip') {
      const seat: 0 | 1 = this.mode === 'offline' ? g.data.turnSeat : 0;
      const res = flipMemoryCard(g.data, seat, Number(data.cardIndex));
      if (!res.ok) return res;
      g.data = res.state;
      if (res.finished) {
        this.finalize(
          res.state.winnerSeat,
          res.state.isDraw,
          res.state.scores,
          `${res.state.scores[0]}–${res.state.scores[1]} pairs`
        );
      } else if (res.needsResolve) {
        if (this.timers.memory) clearTimeout(this.timers.memory);
        this.timers.memory = setTimeout(() => {
          if (this.game?.gameId === 'memory' && this.status === 'playing') {
            this.game.data = resolveMemoryMismatch(this.game.data);
            this.emit();
            if (this.mode === 'robot' && this.game.data.turnSeat === 1) {
              this.scheduleBotMove(420);
            }
          }
        }, 900);
      }
      this.emit();
      return { ok: true };
    }

    if (g.gameId === '2048') {
      if (actionType === 'swipe') {
        const res = apply2048Move(g.data, 0, String(data.direction) as Direction2048);
        if (!res.ok) return res;
        g.data = res.state;
        if (this.mode === 'offline') {
          if (res.state.players[0].gameOver || res.state.players[0].won2048) {
            const score = res.state.players[0].score;
            this.finalize(0, false, [score, 0], `Score ${score} (Best tile ${res.state.players[0].highestTile})`);
          }
        } else if (res.finished) {
          this.finalize(
            res.state.winnerSeat,
            res.state.isDraw,
            [res.state.players[0].score, res.state.players[1].score],
            `${res.state.players[0].score}–${res.state.players[1].score}`
          );
        }
        this.emit();
        return { ok: true };
      }
      if (actionType === 'finish') {
        const res = finish2048Player(g.data, 0);
        if (!res.ok) return res;
        const p0Score = res.state.players[0].score;
        const p1Score = res.state.players[1].score;
        if (this.mode === 'offline') {
          g.data = { ...res.state, finished: true, winnerSeat: 0, isDraw: false };
          this.finalize(0, false, [p0Score, 0], `Finished with score ${p0Score}`);
        } else {
          const winnerSeat: 0 | 1 | null =
            p0Score > p1Score ? 0 : p1Score > p0Score ? 1 : null;
          const isDraw = winnerSeat === null;
          g.data = { ...res.state, finished: true, winnerSeat, isDraw };
          this.finalize(winnerSeat, isDraw, [p0Score, p1Score], `${p0Score}–${p1Score}`);
        }
        this.emit();
        return { ok: true };
      }
    }

    if (g.gameId === 'rps' && actionType === 'choose') {
      const choice = data.choice as 'rock' | 'paper' | 'scissors';
      if (this.mode === 'offline') {
        const seat: 0 | 1 = g.data.pendingChoices[0] === null ? 0 : 1;
        const res = submitRpsChoice(g.data, seat, choice);
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalize(
            res.state.winnerSeat,
            false,
            res.state.scores,
            `${res.state.scores[0]}–${res.state.scores[1]}`
          );
        }
        this.emit();
        return { ok: true };
      }
      const humanRes = submitRpsChoice(g.data, 0, choice);
      if (!humanRes.ok) return humanRes;
      const botRes = submitRpsChoice(humanRes.state, 1, pickRpsBotChoice());
      if (!botRes.ok) return botRes;
      g.data = botRes.state;
      if (botRes.finished) {
        this.finalize(
          botRes.state.winnerSeat,
          false,
          botRes.state.scores,
          `${botRes.state.scores[0]}–${botRes.state.scores[1]}`
        );
      }
      this.emit();
      return { ok: true };
    }

    if (g.gameId === 'movies') {
      if (actionType === 'guess') {
        const res = submitMovieGuess(g.data, 0, String(data.guess ?? ''));
        if (!res.ok) return res;
        g.data = res.state;
        if (res.finished) {
          this.finalize(
            this.mode === 'offline' ? 0 : res.state.winnerSeat,
            this.mode === 'offline' ? false : res.state.isDraw,
            res.state.scores,
            `${res.state.scores[0]} / ${res.state.rounds.length} films`
          );
        } else if (res.roundResolved) {
          if (this.timers.bot) clearTimeout(this.timers.bot);
          if (this.timers.movie) clearTimeout(this.timers.movie);
          this.timers.movie = setTimeout(() => {
            if (this.game?.gameId === 'movies' && this.status === 'playing') {
              this.game.data = advanceMovieRound(this.game.data);
              this.scheduleMovieBotGuess();
              this.emit();
            }
          }, 1400);
        }
        this.emit();
        return { ok: true };
      }
      if (actionType === 'skip') {
        const v0 = voteSkipMovieRound(g.data, 0);
        if (!v0.ok) return v0;
        const v1 = voteSkipMovieRound(v0.state, 1);
        if (!v1.ok) return v1;
        g.data = v1.state;
        if (this.timers.bot) clearTimeout(this.timers.bot);
        if (v1.finished) {
          this.finalize(
            this.mode === 'offline' ? 0 : v1.state.winnerSeat,
            this.mode === 'offline' ? false : v1.state.isDraw,
            v1.state.scores,
            `${v1.state.scores[0]} / ${v1.state.rounds.length} films`
          );
        } else {
          if (this.timers.movie) clearTimeout(this.timers.movie);
          this.timers.movie = setTimeout(() => {
            if (this.game?.gameId === 'movies' && this.status === 'playing') {
              this.game.data = advanceMovieRound(this.game.data);
              this.scheduleMovieBotGuess();
              this.emit();
            }
          }, 1400);
        }
        this.emit();
        return { ok: true };
      }
    }

    if (g.gameId === 'bingo' && actionType === 'claimBingo') {
      const res = validateBingoClaim(g.data, 0);
      if (!res.ok) return res;
      g.data = res.state;
      if (res.valid) {
        this.finalize(0, false, [1, 0], `Bingo after ${res.state.calledNumbers.length} calls`);
      }
      this.emit();
      return { ok: true };
    }

    return { ok: false, error: 'Unsupported action for this game.' };
  }
}
