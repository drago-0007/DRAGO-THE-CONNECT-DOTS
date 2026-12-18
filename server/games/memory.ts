import type { MemoryCardView, MemoryViewState } from '../../shared/types.ts';

const MEMORY_SYMBOLS = [
  'ATOM',
  'BOLT',
  'COMET',
  'DELTA',
  'ECHO',
  'FLARE',
  'GLYPH',
  'HELIX',
  'ION',
  'NOVA',
  'ORBIT',
  'PRISM',
];

export interface MemoryServerState {
  symbols: string[];
  matchedBySeat: Array<0 | 1 | null>;
  flippedIndices: number[];
  turnSeat: 0 | 1;
  scores: [number, number];
  locked: boolean;
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
  botKnown: Record<number, string>;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createMemoryState(totalCards: 16 | 24 = 16): MemoryServerState {
  const pairCount = totalCards / 2;
  const chosen = MEMORY_SYMBOLS.slice(0, pairCount);
  const deck = shuffle([...chosen, ...chosen]);

  return {
    symbols: deck,
    matchedBySeat: Array(totalCards).fill(null),
    flippedIndices: [],
    turnSeat: 0,
    scores: [0, 0],
    locked: false,
    winnerSeat: null,
    isDraw: false,
    botKnown: {},
  };
}

export function flipMemoryCard(
  state: MemoryServerState,
  seat: 0 | 1,
  cardIndex: number
):
  | {
      ok: true;
      state: MemoryServerState;
      needsResolve: boolean;
      matched: boolean;
      finished: boolean;
    }
  | { ok: false; error: string } {
  if (state.winnerSeat !== null || state.isDraw) {
    return { ok: false, error: 'Game has already finished.' };
  }
  if (state.locked) {
    return { ok: false, error: 'Resolving previous pair...' };
  }
  if (state.turnSeat !== seat) {
    return { ok: false, error: 'Not your turn.' };
  }
  if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= state.symbols.length) {
    return { ok: false, error: 'Invalid card index.' };
  }
  if (state.matchedBySeat[cardIndex] !== null) {
    return { ok: false, error: 'Card is already matched.' };
  }
  if (state.flippedIndices.includes(cardIndex)) {
    return { ok: false, error: 'Card is already flipped.' };
  }

  const nextFlipped = [...state.flippedIndices, cardIndex];
  const nextKnown = { ...state.botKnown, [cardIndex]: state.symbols[cardIndex] };

  if (nextFlipped.length < 2) {
    return {
      ok: true,
      needsResolve: false,
      matched: false,
      finished: false,
      state: {
        ...state,
        flippedIndices: nextFlipped,
        botKnown: nextKnown,
      },
    };
  }

  const [firstIdx, secondIdx] = nextFlipped;
  const isMatch = state.symbols[firstIdx] === state.symbols[secondIdx];

  if (isMatch) {
    const nextMatched = [...state.matchedBySeat];
    nextMatched[firstIdx] = seat;
    nextMatched[secondIdx] = seat;
    const nextScores: [number, number] = [...state.scores] as [number, number];
    nextScores[seat] += 1;

    const allMatched = nextMatched.every((m) => m !== null);
    let winnerSeat: 0 | 1 | null = null;
    let isDraw = false;
    if (allMatched) {
      if (nextScores[0] > nextScores[1]) winnerSeat = 0;
      else if (nextScores[1] > nextScores[0]) winnerSeat = 1;
      else isDraw = true;
    }

    return {
      ok: true,
      needsResolve: false,
      matched: true,
      finished: allMatched,
      state: {
        ...state,
        matchedBySeat: nextMatched,
        flippedIndices: [],
        scores: nextScores,
        turnSeat: seat, // keep turn on match
        winnerSeat,
        isDraw,
        botKnown: nextKnown,
      },
    };
  }

  // Mismatch: keep both flipped briefly and lock until resolved
  return {
    ok: true,
    needsResolve: true,
    matched: false,
    finished: false,
    state: {
      ...state,
      flippedIndices: nextFlipped,
      locked: true,
      botKnown: nextKnown,
    },
  };
}

export function resolveMemoryMismatch(state: MemoryServerState): MemoryServerState {
  if (!state.locked) return state;
  return {
    ...state,
    flippedIndices: [],
    locked: false,
    turnSeat: state.turnSeat === 0 ? 1 : 0,
  };
}

export function projectMemoryView(state: MemoryServerState): MemoryViewState {
  const cards: MemoryCardView[] = state.symbols.map((symbol, index) => {
    const matched = state.matchedBySeat[index] !== null;
    const flipped = state.flippedIndices.includes(index);
    return {
      index,
      symbol: matched || flipped ? symbol : null,
      matchedBySeat: state.matchedBySeat[index],
      isFlipped: flipped,
    };
  });

  return {
    cards,
    totalCards: state.symbols.length,
    turnSeat: state.turnSeat,
    scores: state.scores,
    locked: state.locked,
    winnerSeat: state.winnerSeat,
    isDraw: state.isDraw,
  };
}

export function pickMemoryBotFlip(state: MemoryServerState): number {
  const unmatched = state.matchedBySeat
    .map((m, idx) => (m === null && !state.flippedIndices.includes(idx) ? idx : -1))
    .filter((i) => i !== -1);

  if (unmatched.length === 0) return -1;

  // If 1 card is already flipped, check if bot remembers its match
  if (state.flippedIndices.length === 1) {
    const firstIdx = state.flippedIndices[0];
    const targetSymbol = state.symbols[firstIdx];
    const rememberedMatch = unmatched.find((idx) => state.botKnown[idx] === targetSymbol);
    if (rememberedMatch !== undefined) return rememberedMatch;
  }

  // If 0 cards flipped, check if bot knows any unmatched pair
  if (state.flippedIndices.length === 0) {
    const seenBySymbol = new Map<string, number[]>();
    for (const idx of unmatched) {
      const sym = state.botKnown[idx];
      if (sym) {
        const list = seenBySymbol.get(sym) ?? [];
        list.push(idx);
        seenBySymbol.set(sym, list);
        if (list.length >= 2) {
          return list[0];
        }
      }
    }
    const unknown = unmatched.filter((idx) => !state.botKnown[idx]);
    if (unknown.length > 0) {
      return unknown[Math.floor(Math.random() * unknown.length)];
    }
  }

  return unmatched[Math.floor(Math.random() * unmatched.length)];
}
