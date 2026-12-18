import type { BingoViewState } from '../../shared/types.ts';

export interface BingoServerState {
  cards: [number[][], number[][]];
  drawDeck: number[];
  calledNumbers: number[];
  falseClaimCooldownUntil: [number, number];
  falseClaimMessage: [string | null, string | null];
  winnerSeat: 0 | 1 | null;
  winningLine: Array<[number, number]> | null;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateBingoCard(): number[][] {
  // Standard B (1-15), I (16-30), N (31-45), G (46-60), O (61-75)
  const columns: number[][] = [];
  for (let col = 0; col < 5; col++) {
    const start = col * 15 + 1;
    const nums = Array.from({ length: 15 }, (_, i) => start + i);
    columns.push(shuffle(nums).slice(0, 5));
  }

  const card: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      card[r][c] = columns[c][r];
    }
  }
  // Center FREE space represented as 0
  card[2][2] = 0;
  return card;
}

export function createBingoState(): BingoServerState {
  const allNumbers = shuffle(Array.from({ length: 75 }, (_, i) => i + 1));
  const firstCall = allNumbers.shift()!;
  return {
    cards: [generateBingoCard(), generateBingoCard()],
    drawDeck: allNumbers,
    calledNumbers: [firstCall],
    falseClaimCooldownUntil: [0, 0],
    falseClaimMessage: [null, null],
    winnerSeat: null,
    winningLine: null,
  };
}

export function callNextBingoNumber(state: BingoServerState): {
  state: BingoServerState;
  number: number | null;
  exhausted: boolean;
} {
  if (state.winnerSeat !== null || state.drawDeck.length === 0) {
    return { state, number: null, exhausted: state.drawDeck.length === 0 };
  }
  const [nextNum, ...rest] = state.drawDeck;
  return {
    number: nextNum,
    exhausted: rest.length === 0,
    state: {
      ...state,
      drawDeck: rest,
      calledNumbers: [...state.calledNumbers, nextNum],
      falseClaimMessage: [null, null],
    },
  };
}

export function computeMarkedCells(card: number[][], calledNumbers: number[]): boolean[][] {
  const calledSet = new Set(calledNumbers);
  return card.map((row) => row.map((val) => val === 0 || calledSet.has(val)));
}

export function findWinningBingoLine(
  card: number[][],
  calledNumbers: number[]
): Array<[number, number]> | null {
  const marked = computeMarkedCells(card, calledNumbers);

  // Check rows
  for (let r = 0; r < 5; r++) {
    if (marked[r].every(Boolean)) {
      return [0, 1, 2, 3, 4].map((c) => [r, c]);
    }
  }
  // Check columns
  for (let c = 0; c < 5; c++) {
    if ([0, 1, 2, 3, 4].every((r) => marked[r][c])) {
      return [0, 1, 2, 3, 4].map((r) => [r, c]);
    }
  }
  // Main diagonal
  if ([0, 1, 2, 3, 4].every((i) => marked[i][i])) {
    return [0, 1, 2, 3, 4].map((i) => [i, i]);
  }
  // Anti-diagonal
  if ([0, 1, 2, 3, 4].every((i) => marked[i][4 - i])) {
    return [0, 1, 2, 3, 4].map((i) => [i, 4 - i]);
  }
  return null;
}

export function validateBingoClaim(
  state: BingoServerState,
  seat: 0 | 1,
  now = Date.now()
): { ok: true; state: BingoServerState; valid: boolean } | { ok: false; error: string } {
  if (state.winnerSeat !== null) {
    return { ok: false, error: 'Bingo has already been won.' };
  }
  if (now < state.falseClaimCooldownUntil[seat]) {
    const secs = Math.ceil((state.falseClaimCooldownUntil[seat] - now) / 1000);
    return { ok: false, error: `Claim cooldown active (${secs}s remaining).` };
  }

  const line = findWinningBingoLine(state.cards[seat], state.calledNumbers);
  if (line) {
    return {
      ok: true,
      valid: true,
      state: {
        ...state,
        winnerSeat: seat,
        winningLine: line,
        falseClaimMessage: [null, null],
      },
    };
  }

  // Anti-cheat false claim cooldown (4 seconds)
  const nextCooldowns: [number, number] = [...state.falseClaimCooldownUntil] as [number, number];
  nextCooldowns[seat] = now + 4000;
  const nextMessages: [string | null, string | null] = [...state.falseClaimMessage] as [
    string | null,
    string | null,
  ];
  nextMessages[seat] = 'No complete line yet! 4s claim cooldown applied.';

  return {
    ok: true,
    valid: false,
    state: {
      ...state,
      falseClaimCooldownUntil: nextCooldowns,
      falseClaimMessage: nextMessages,
    },
  };
}

export function projectBingoView(state: BingoServerState, viewerSeat: 0 | 1 | null): BingoViewState {
  const seat: 0 | 1 = viewerSeat ?? 0;
  const oppSeat: 0 | 1 = seat === 0 ? 1 : 0;
  const myCard = state.cards[seat];
  const markedCells = computeMarkedCells(myCard, state.calledNumbers);
  const oppMarked = computeMarkedCells(state.cards[oppSeat], state.calledNumbers)
    .flat()
    .filter(Boolean).length;

  return {
    myCard,
    calledNumbers: state.calledNumbers,
    lastCalled: state.calledNumbers[state.calledNumbers.length - 1] ?? null,
    markedCells,
    opponentMarkedCount: oppMarked,
    falseClaimCooldownUntil: state.falseClaimCooldownUntil[seat],
    winnerSeat: state.winnerSeat,
    winningLine: state.winningLine,
    falseClaimMessage: state.falseClaimMessage[seat],
  };
}
