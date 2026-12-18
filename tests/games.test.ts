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
  it('supports exact 50, 100, and 200 dot grids and grants extra turn on box capture', () => {
    const s50 = createDotsAndBoxesState(50);
    const s100 = createDotsAndBoxesState(100);
    const s200 = createDotsAndBoxesState(200);

    expect(s50.cols * s50.rows).toBe(50);
    expect(s100.cols * s100.rows).toBe(100);
    expect(s200.cols * s200.rows).toBe(200);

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

describe('Hollywood Movie Battle Engine', () => {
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
