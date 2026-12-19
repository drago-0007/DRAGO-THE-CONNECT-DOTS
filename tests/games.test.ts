import { describe, expect, it } from 'vitest';
import {
  callNextBingoNumber,
  createBingoState,
  validateBingoClaim,
} from '../server/games/bingo.ts';
import { pickDotBotMove } from '../server/games/dotbot.ts';
import { applyDotsMove, createDotsAndBoxesState } from '../server/games/dotsandboxes.ts';
import { apply2048Move, createBattle2048State } from '../server/games/game2048.ts';
import {
  createMemoryState,
  flipMemoryCard,
  resolveMemoryMismatch,
} from '../server/games/memory.ts';
import {
  createMovieBattleState,
  submitMovieGuess,
  voteSkipMovieRound,
} from '../server/games/movies.ts';
import { createRpsState, projectRpsView, submitRpsChoice } from '../server/games/rps.ts';
import {
  createSixDigitState,
  evaluateSixDigitGuess,
  isValidSixDigitNumber,
  projectSixDigitView,
  setSixDigitSecret,
  submitSixDigitGuess,
} from '../server/games/sixdigit.ts';
import { applyTicTacToeMove, createTicTacToeState } from '../server/games/tictactoe.ts';

describe('Tic-Tac-Toe Engine', () => {
  it('enforces alternating turns and detects row victory', () => {
    let state = createTicTacToeState(0);
    expect(applyTicTacToeMove(state, 1, 0).ok).toBe(false);

    state = (applyTicTacToeMove(state, 0, 0) as { ok: true; state: typeof state }).state;
    state = (applyTicTacToeMove(state, 1, 3) as { ok: true; state: typeof state }).state;
    state = (applyTicTacToeMove(state, 0, 1) as { ok: true; state: typeof state }).state;
    state = (applyTicTacToeMove(state, 1, 4) as { ok: true; state: typeof state }).state;
    const winRes = applyTicTacToeMove(state, 0, 2);
    expect(winRes.ok).toBe(true);
    if (winRes.ok) {
      expect(winRes.finished).toBe(true);
      expect(winRes.state.winnerSeat).toBe(0);
      expect(winRes.state.winningLine).toEqual([0, 1, 2]);
    }
  });
});

describe('Six-Digit Number Battle Engine', () => {
  it('allows repeated digits, prohibits leading zero, and hides secrets until finish', () => {
    expect(isValidSixDigitNumber('012345')).toBe(false);
    expect(isValidSixDigitNumber('12345')).toBe(false);
    expect(isValidSixDigitNumber('112233')).toBe(true);

    const ev = evaluateSixDigitGuess('112345', '121199');
    expect(ev.correctPositions).toBe(1);
    expect(ev.correctDigits).toBe(3);

    let state = createSixDigitState();
    state = (setSixDigitSecret(state, 0, '112233') as { ok: true; state: typeof state }).state;
    state = (setSixDigitSecret(state, 1, '998877') as { ok: true; state: typeof state }).state;
    expect(state.phase).toBe('playing');

    // Player 0 must not see Player 1 secret
    const p0View = projectSixDigitView(state, 0);
    expect(p0View.mySecret).toBe('112233');
    expect(p0View.revealedSecrets).toEqual([null, null]);

    const winGuess = submitSixDigitGuess(state, 0, '998877');
    expect(winGuess.ok).toBe(true);
    if (winGuess.ok) {
      expect(winGuess.finished).toBe(true);
      const revealed = projectSixDigitView(winGuess.state, 0);
      expect(revealed.revealedSecrets).toEqual(['112233', '998877']);
    }
  });
});

describe('Memory Challenge Engine', () => {
  it('keeps turn on pair match and flips turn after mismatch resolution', () => {
    const state = createMemoryState(16);
    const firstSym = state.symbols[0];
    const matchIdx = state.symbols.findIndex((s, idx) => idx !== 0 && s === firstSym);
    const mismatchIdx = state.symbols.findIndex((s) => s !== firstSym);

    const f1 = flipMemoryCard(state, 0, 0);
    expect(f1.ok).toBe(true);
    if (!f1.ok) return;

    const f2Match = flipMemoryCard(f1.state, 0, matchIdx);
    expect(f2Match.ok).toBe(true);
    if (f2Match.ok) {
      expect(f2Match.matched).toBe(true);
      expect(f2Match.state.scores[0]).toBe(1);
      expect(f2Match.state.turnSeat).toBe(0);
    }

    const f3 = flipMemoryCard(f1.state, 0, mismatchIdx);
    expect(f3.ok).toBe(true);
    if (f3.ok) {
      expect(f3.needsResolve).toBe(true);
      expect(f3.state.locked).toBe(true);
      const resolved = resolveMemoryMismatch(f3.state);
      expect(resolved.locked).toBe(false);
      expect(resolved.turnSeat).toBe(1);
    }
  });
});

describe('2048 Battle Engine', () => {
  it('starts both players with identical boards and computes independent moves', () => {
    const state = createBattle2048State();
    expect(state.players[0].grid).toEqual(state.players[1].grid);

    const r1 = apply2048Move(state, 0, 'left');
    expect(r1.ok).toBe(true);
    if (r1.ok && r1.moved) {
      expect(r1.state.players[0].moves).toBe(1);
      expect(r1.state.players[1].moves).toBe(0);
    }
  });
});

describe('Rock Paper Scissors Engine', () => {
  it('keeps choices hidden until both lock in and awards match at targetWins', () => {
    let state = createRpsState(2);
    const r1 = submitRpsChoice(state, 0, 'rock');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;

    // Opponent cannot inspect pending choice
    const oppView = projectRpsView(state, 1);
    expect(oppView.opponentLocked).toBe(true);
    expect(oppView.myChoice).toBeNull();

    const r2 = submitRpsChoice(state, 1, 'scissors');
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.revealed).toBe(true);
      expect(r2.state.scores).toEqual([1, 0]);
    }
  });
});

describe('Dots and Boxes & DotBot AI', () => {
  it('supports exact 50, 100, 150, 200, 250, and 300 dot grids and grants extra turn on box capture', () => {
    const expected: Array<[50 | 100 | 150 | 200 | 250 | 300, number, number]> = [
      [50, 10, 5],
      [100, 10, 10],
      [150, 15, 10],
      [200, 20, 10],
      [250, 25, 10],
      [300, 20, 15],
    ];
    for (const [dotCount, cols, rows] of expected) {
      const s = createDotsAndBoxesState(dotCount);
      expect(s.cols).toBe(cols);
      expect(s.rows).toBe(rows);
      expect(s.cols * s.rows).toBe(dotCount);
      expect(s.boxes.length).toBe((cols - 1) * (rows - 1));
    }

    // Complete top-left box on 50-dot (cols=10, boxCols=9)
    let st = createDotsAndBoxesState(50, 'expert');
    st = (applyDotsMove(st, 0, 'h', 0) as { ok: true; state: typeof st }).state; // top of (0,0)
    st = (applyDotsMove(st, 1, 'h', 9) as { ok: true; state: typeof st }).state; // bottom of (0,0)
    st = (applyDotsMove(st, 0, 'v', 0) as { ok: true; state: typeof st }).state; // left of (0,0)
    // Seat 1 draws right edge of (0,0) -> completes box 0 and gets extra turn!
    const capture = applyDotsMove(st, 1, 'v', 1);
    expect(capture.ok).toBe(true);
    if (capture.ok) {
      expect(capture.claimedBoxes).toEqual([0]);
      expect(capture.extraTurn).toBe(true);
      expect(capture.state.turnSeat).toBe(1);
      expect(capture.state.scores).toEqual([0, 1]);
    }
  });

  it('supports 3-player and 4-player turn rotation, seat scoring, and multi-way tie detection', () => {
    let st3 = createDotsAndBoxesState(50, 'normal', 3);
    expect(st3.scores).toEqual([0, 0, 0]);
    expect(st3.turnSeat).toBe(0);
    st3 = (applyDotsMove(st3, 0, 'h', 0) as { ok: true; state: typeof st3 }).state;
    expect(st3.turnSeat).toBe(1);
    st3 = (applyDotsMove(st3, 1, 'h', 9) as { ok: true; state: typeof st3 }).state;
    expect(st3.turnSeat).toBe(2);
    st3 = (applyDotsMove(st3, 2, 'v', 0) as { ok: true; state: typeof st3 }).state;
    expect(st3.turnSeat).toBe(0);
    // Out-of-turn seat 2 must be rejected
    expect(applyDotsMove(st3, 2, 'v', 1).ok).toBe(false);
    // Seat 0 completes box 0 -> extra turn stays on seat 0
    const cap3 = applyDotsMove(st3, 0, 'v', 1);
    expect(cap3.ok).toBe(true);
    if (cap3.ok) {
      expect(cap3.state.scores).toEqual([1, 0, 0]);
      expect(cap3.state.turnSeat).toBe(0);
    }

    // 4-player rotation & final multi-way tie check (pre-fill all but 1 edge)
    const st4 = createDotsAndBoxesState(50, 'normal', 4);
    expect(st4.scores).toEqual([0, 0, 0, 0]);
    const hCount = st4.hEdges.length;
    const vCount = st4.vEdges.length;
    // Leave only last horizontal edge open, score 9 boxes each for seat 0 & seat 1, 8 each for seat 2 & 3 (34 total + 2 last boxes?) -> 36 boxes total
    for (let i = 0; i < hCount - 1; i++) st4.hEdges[i] = (i % 4) as 0 | 1 | 2 | 3;
    for (let i = 0; i < vCount; i++) st4.vEdges[i] = (i % 4) as 0 | 1 | 2 | 3;
    for (let i = 0; i < st4.boxes.length - 1; i++) st4.boxes[i] = 0;
    // Set scores so seat 0 & 1 tie at 10 after final box (currently 9 each, seat 2 & 3 at 8 each)
    st4.scores = [9, 10, 8, 8];
    st4.boxes[st4.boxes.length - 1] = null;
    st4.turnSeat = 0;
    const endTie = applyDotsMove(st4, 0, 'h', hCount - 1);
    expect(endTie.ok).toBe(true);
    if (endTie.ok) {
      expect(endTie.finished).toBe(true);
      expect(endTie.state.isDraw).toBe(true);
      expect(endTie.state.winnerSeat).toBeNull();
      expect(endTie.state.winners).toEqual([0, 1]);
    }
  });

  it('DotBot Expert spots immediate 3-sided box completions', () => {
    let st = createDotsAndBoxesState(50, 'expert');
    st = (applyDotsMove(st, 0, 'h', 0) as { ok: true; state: typeof st }).state;
    st = (applyDotsMove(st, 1, 'h', 9) as { ok: true; state: typeof st }).state;
    st = (applyDotsMove(st, 0, 'v', 0) as { ok: true; state: typeof st }).state;

    const botMove = pickDotBotMove(st, 'expert');
    expect(botMove).not.toBeNull();
    expect(botMove?.edge).toEqual({ type: 'v', index: 1 });
  });
});

describe('Kollywood Movie Battle Engine', () => {
  it('validates simultaneous guesses and handles tie/skip voting', () => {
    let state = createMovieBattleState(2);
    const title = state.rounds[0].title;

    const wrong = submitMovieGuess(state, 0, 'Wrong Film Title');
    expect(wrong.ok).toBe(true);
    if (wrong.ok) {
      expect(wrong.roundResolved).toBe(false);
    }

    const correct = submitMovieGuess(state, 1, title.toLowerCase());
    expect(correct.ok).toBe(true);
    if (correct.ok) {
      expect(correct.roundResolved).toBe(true);
      expect(correct.state.scores).toEqual([0, 1]);
    }

    // Test skip consensus
    const s1 = voteSkipMovieRound(state, 0);
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    expect(s1.skipped).toBe(false);
    const s2 = voteSkipMovieRound(s1.state, 1);
    expect(s2.ok).toBe(true);
    if (s2.ok) {
      expect(s2.skipped).toBe(true);
      expect(s2.state.scores).toEqual([0, 0]);
    }
  });
});

describe('Bingo Engine', () => {
  it('generates valid 5x5 cards, blocks false claims, and validates real Bingo lines', () => {
    let state = createBingoState();
    expect(state.cards[0][2][2]).toBe(0); // FREE space

    // False claim early in match
    const falseClaim = validateBingoClaim(state, 0, 1000);
    expect(falseClaim.ok).toBe(true);
    if (falseClaim.ok) {
      expect(falseClaim.valid).toBe(false);
      state = falseClaim.state;
    }

    // Cooldown enforced immediately after false claim
    const spamClaim = validateBingoClaim(state, 0, 2000);
    expect(spamClaim.ok).toBe(false);

    // Call numbers until row 0 of seat 0 card is covered
    const row0Nums = new Set(state.cards[0][0]);
    while (![...row0Nums].every((n) => state.calledNumbers.includes(n))) {
      state = callNextBingoNumber(state).state;
    }

    const validClaim = validateBingoClaim(state, 0, 10000);
    expect(validClaim.ok).toBe(true);
    if (validClaim.ok) {
      expect(validClaim.valid).toBe(true);
      expect(validClaim.state.winnerSeat).toBe(0);
    }
  });
});
