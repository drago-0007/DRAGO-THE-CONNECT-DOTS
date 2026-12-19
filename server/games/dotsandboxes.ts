import type {
  DotBotDifficulty,
  DotBotMood,
  DotsAndBoxesViewState,
  DotsPlayerCount,
  DotsPlayerSeat,
  DotsSize,
} from '../../shared/types.ts';

export type DotsAndBoxesState = DotsAndBoxesViewState;

export const VALID_DOTS_SIZES: readonly DotsSize[] = [50, 100, 150, 200, 250, 300] as const;

export function sanitizeDotsSize(value: unknown, fallback: DotsSize = 50): DotsSize {
  const n = Number(value);
  if (n === 50 || n === 100 || n === 150 || n === 200 || n === 250 || n === 300) {
    return n;
  }
  return fallback;
}

export function sanitizeDotsPlayerCount(value: unknown, fallback: DotsPlayerCount = 2): DotsPlayerCount {
  const n = Number(value);
  if (n === 2 || n === 3 || n === 4) return n;
  return fallback;
}

export function getDotsDimensions(dotCount: DotsSize): { cols: number; rows: number } {
  switch (dotCount) {
    case 50:
      return { cols: 10, rows: 5 };
    case 100:
      return { cols: 10, rows: 10 };
    case 150:
      return { cols: 15, rows: 10 };
    case 200:
      return { cols: 20, rows: 10 };
    case 250:
      return { cols: 25, rows: 10 };
    case 300:
      return { cols: 20, rows: 15 };
    default:
      return { cols: 10, rows: 10 };
  }
}

export function createDotsAndBoxesState(
  dotCount: DotsSize = 50,
  botDifficulty?: DotBotDifficulty,
  playerCount: DotsPlayerCount = 2
): DotsAndBoxesState {
  const safeDotCount = sanitizeDotsSize(dotCount, 50);
  const safePlayerCount = sanitizeDotsPlayerCount(playerCount, 2);
  const { cols, rows } = getDotsDimensions(safeDotCount);
  const hCount = rows * (cols - 1);
  const vCount = (rows - 1) * cols;
  const boxCount = (rows - 1) * (cols - 1);

  return {
    dotCount: safeDotCount,
    playerCount: safePlayerCount,
    cols,
    rows,
    hEdges: Array(hCount).fill(null),
    vEdges: Array(vCount).fill(null),
    boxes: Array(boxCount).fill(null),
    scores: Array(safePlayerCount).fill(0),
    turnSeat: 0,
    lastEdge: null,
    lastClaimedBoxes: [],
    winnerSeat: null,
    winners: [],
    isDraw: false,
    botDifficulty,
    botMood: 'idle',
    botMessage: botDifficulty
      ? `Sharp pencils ready! Playing on ${safeDotCount} dots (${botDifficulty}).`
      : '',
  };
}

export function getBoxEdges(
  cols: number,
  br: number,
  bc: number
): { top: number; bottom: number; left: number; right: number } {
  const boxCols = cols - 1;
  return {
    top: br * boxCols + bc,
    bottom: (br + 1) * boxCols + bc,
    left: br * cols + bc,
    right: br * cols + (bc + 1),
  };
}

export function countBoxSides(
  hEdges: Array<DotsPlayerSeat | null>,
  vEdges: Array<DotsPlayerSeat | null>,
  cols: number,
  br: number,
  bc: number
): number {
  const e = getBoxEdges(cols, br, bc);
  let count = 0;
  if (hEdges[e.top] !== null) count++;
  if (hEdges[e.bottom] !== null) count++;
  if (vEdges[e.left] !== null) count++;
  if (vEdges[e.right] !== null) count++;
  return count;
}

export function getAdjacentBoxes(
  cols: number,
  rows: number,
  type: 'h' | 'v',
  index: number
): Array<{ br: number; bc: number; boxIndex: number }> {
  const boxCols = cols - 1;
  const boxRows = rows - 1;
  const result: Array<{ br: number; bc: number; boxIndex: number }> = [];

  if (type === 'h') {
    const r = Math.floor(index / boxCols);
    const c = index % boxCols;
    if (r > 0) result.push({ br: r - 1, bc: c, boxIndex: (r - 1) * boxCols + c });
    if (r < boxRows) result.push({ br: r, bc: c, boxIndex: r * boxCols + c });
  } else {
    const r = Math.floor(index / cols);
    const c = index % cols;
    if (c > 0) result.push({ br: r, bc: c - 1, boxIndex: r * boxCols + (c - 1) });
    if (c < boxCols) result.push({ br: r, bc: c, boxIndex: r * boxCols + c });
  }

  return result;
}

export function applyDotsMove(
  state: DotsAndBoxesState,
  seat: DotsPlayerSeat,
  type: 'h' | 'v',
  index: number,
  botReaction?: { mood: DotBotMood; message: string }
):
  | {
      ok: true;
      state: DotsAndBoxesState;
      claimedBoxes: number[];
      extraTurn: boolean;
      finished: boolean;
    }
  | { ok: false; error: string } {
  if (state.winnerSeat !== null || state.isDraw) {
    return { ok: false, error: 'Match is already finished.' };
  }
  const playerCount = sanitizeDotsPlayerCount(state.playerCount ?? state.scores.length, 2);
  if (seat < 0 || seat >= playerCount) {
    return { ok: false, error: 'Invalid player seat.' };
  }
  if (state.turnSeat !== seat) {
    return { ok: false, error: 'Not your turn.' };
  }
  if (type !== 'h' && type !== 'v') {
    return { ok: false, error: 'Invalid edge orientation.' };
  }

  const targetArray = type === 'h' ? state.hEdges : state.vEdges;
  if (!Number.isInteger(index) || index < 0 || index >= targetArray.length) {
    return { ok: false, error: 'Edge index out of bounds.' };
  }
  if (targetArray[index] !== null) {
    return { ok: false, error: 'That line is already drawn.' };
  }

  const nextHEdges = [...state.hEdges];
  const nextVEdges = [...state.vEdges];
  if (type === 'h') nextHEdges[index] = seat;
  else nextVEdges[index] = seat;

  const nextBoxes = [...state.boxes];
  const nextScores = [...state.scores];
  while (nextScores.length < playerCount) nextScores.push(0);
  const claimedBoxes: number[] = [];

  const adjacent = getAdjacentBoxes(state.cols, state.rows, type, index);
  for (const adj of adjacent) {
    if (
      nextBoxes[adj.boxIndex] === null &&
      countBoxSides(nextHEdges, nextVEdges, state.cols, adj.br, adj.bc) === 4
    ) {
      nextBoxes[adj.boxIndex] = seat;
      nextScores[seat] += 1;
      claimedBoxes.push(adj.boxIndex);
    }
  }

  const extraTurn = claimedBoxes.length > 0;
  const totalBoxes = nextBoxes.length;
  const totalClaimed = nextScores.reduce((sum, val) => sum + val, 0);
  const finished = totalClaimed === totalBoxes;

  let winnerSeat: DotsPlayerSeat | null = null;
  let winners: DotsPlayerSeat[] = [];
  let isDraw = false;
  if (finished) {
    const maxScore = Math.max(...nextScores);
    winners = nextScores
      .map((s, idx) => (s === maxScore ? (idx as DotsPlayerSeat) : null))
      .filter((x): x is DotsPlayerSeat => x !== null);
    if (winners.length === 1) {
      winnerSeat = winners[0];
    } else {
      isDraw = true;
    }
  }

  const nextTurnSeat: DotsPlayerSeat = finished
    ? seat
    : extraTurn
      ? seat
      : (((seat + 1) % playerCount) as DotsPlayerSeat);

  // Automatic context-aware DotBot mood if human just played
  let nextMood = botReaction?.mood ?? state.botMood;
  let nextMessage = botReaction?.message ?? state.botMessage;

  if (!botReaction && state.botDifficulty && seat === 0) {
    if (finished) {
      if (winnerSeat === 0) {
        nextMood = 'gg';
        nextMessage = 'Great match! You out-sketched me on the final grid.';
      } else if (winnerSeat !== null) {
        nextMood = 'smug';
        nextMessage = 'Grid complete! Good game—want a rematch?';
      } else {
        nextMood = 'happy';
        nextMessage = 'Tie finish! Every pencil stroke counted.';
      }
    } else if (claimedBoxes.length >= 2) {
      nextMood = 'surprised';
      nextMessage = 'Double box capture! Nicely spotted!';
    } else if (claimedBoxes.length === 1) {
      nextMood = 'focused';
      nextMessage = 'Clean box! You earned an extra turn.';
    } else {
      const boxCols = state.cols - 1;
      const boxRows = state.rows - 1;
      let openedCount = 0;
      for (let br = 0; br < boxRows; br++) {
        for (let bc = 0; bc < boxCols; bc++) {
          if (countBoxSides(nextHEdges, nextVEdges, state.cols, br, bc) === 3) {
            openedCount++;
          }
        }
      }
      if (openedCount > 0) {
        nextMood = 'happy';
        nextMessage = 'Ooh, I see an open 3-sided box!';
      } else {
        nextMood = 'thinking';
        nextMessage = 'Solid defensive line. Let me inspect the grid...';
      }
    }
  }

  return {
    ok: true,
    claimedBoxes,
    extraTurn,
    finished,
    state: {
      ...state,
      playerCount,
      hEdges: nextHEdges,
      vEdges: nextVEdges,
      boxes: nextBoxes,
      scores: nextScores,
      turnSeat: nextTurnSeat,
      lastEdge: { type, index, seat },
      lastClaimedBoxes: claimedBoxes,
      winnerSeat,
      winners,
      isDraw,
      botMood: nextMood,
      botMessage: nextMessage,
    },
  };
}
