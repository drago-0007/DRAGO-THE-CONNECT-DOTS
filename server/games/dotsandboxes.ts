import type { DotBotDifficulty, DotBotMood, DotsAndBoxesViewState, DotsSize } from '../../shared/types.ts';

export type DotsAndBoxesState = DotsAndBoxesViewState;

export function getDotsDimensions(dotCount: DotsSize): { cols: number; rows: number } {
  if (dotCount === 50) return { cols: 10, rows: 5 };
  if (dotCount === 200) return { cols: 20, rows: 10 };
  return { cols: 10, rows: 10 };
}

export function createDotsAndBoxesState(
  dotCount: DotsSize = 50,
  botDifficulty?: DotBotDifficulty
): DotsAndBoxesState {
  const { cols, rows } = getDotsDimensions(dotCount);
  const hCount = rows * (cols - 1);
  const vCount = (rows - 1) * cols;
  const boxCount = (rows - 1) * (cols - 1);

  return {
    dotCount,
    cols,
    rows,
    hEdges: Array(hCount).fill(null),
    vEdges: Array(vCount).fill(null),
    boxes: Array(boxCount).fill(null),
    scores: [0, 0],
    turnSeat: 0,
    lastEdge: null,
    lastClaimedBoxes: [],
    winnerSeat: null,
    isDraw: false,
    botDifficulty,
    botMood: 'idle',
    botMessage: botDifficulty
      ? `Sharp pencils ready! Playing on ${dotCount} dots (${botDifficulty}).`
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
  hEdges: Array<0 | 1 | null>,
  vEdges: Array<0 | 1 | null>,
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
  seat: 0 | 1,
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
  const nextScores: [number, number] = [...state.scores] as [number, number];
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
  const finished = nextScores[0] + nextScores[1] === totalBoxes;

  let winnerSeat: 0 | 1 | null = null;
  let isDraw = false;
  if (finished) {
    if (nextScores[0] > nextScores[1]) winnerSeat = 0;
    else if (nextScores[1] > nextScores[0]) winnerSeat = 1;
    else isDraw = true;
  }

  // Automatic context-aware DotBot mood if human just played
  let nextMood = botReaction?.mood ?? state.botMood;
  let nextMessage = botReaction?.message ?? state.botMessage;

  if (!botReaction && state.botDifficulty && seat === 0) {
    if (finished) {
      if (winnerSeat === 0) {
        nextMood = 'gg';
        nextMessage = 'Great match! You out-sketched me on the final grid.';
      } else if (winnerSeat === 1) {
        nextMood = 'smug';
        nextMessage = 'Grid complete! Good game—want a rematch?';
      } else {
        nextMood = 'happy';
        nextMessage = 'Dead even! Every pencil stroke counted.';
      }
    } else if (claimedBoxes.length >= 2) {
      nextMood = 'surprised';
      nextMessage = 'Double box capture! Nicely spotted!';
    } else if (claimedBoxes.length === 1) {
      nextMood = 'focused';
      nextMessage = 'Clean box! You earned an extra turn.';
    } else {
      // Check if human left a 3-sided box open for DotBot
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
      hEdges: nextHEdges,
      vEdges: nextVEdges,
      boxes: nextBoxes,
      scores: nextScores,
      turnSeat: finished ? seat : extraTurn ? seat : seat === 0 ? 1 : 0,
      lastEdge: { type, index, seat },
      lastClaimedBoxes: claimedBoxes,
      winnerSeat,
      isDraw,
      botMood: nextMood,
      botMessage: nextMessage,
    },
  };
}
