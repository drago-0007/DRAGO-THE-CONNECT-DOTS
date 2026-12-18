import type { TicTacToeViewState } from '../../shared/types.ts';

export type TicTacToeState = TicTacToeViewState;

const WIN_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createTicTacToeState(startingSeat: 0 | 1 = 0): TicTacToeState {
  return {
    board: Array(9).fill(null),
    turnSeat: startingSeat,
    winnerSeat: null,
    winningLine: null,
    isDraw: false,
  };
}

export function applyTicTacToeMove(
  state: TicTacToeState,
  seat: 0 | 1,
  cellIndex: number
): { ok: true; state: TicTacToeState; finished: boolean } | { ok: false; error: string } {
  if (state.winnerSeat !== null || state.isDraw) {
    return { ok: false, error: 'Match is already finished.' };
  }
  if (state.turnSeat !== seat) {
    return { ok: false, error: 'Not your turn.' };
  }
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex > 8) {
    return { ok: false, error: 'Invalid board cell.' };
  }
  if (state.board[cellIndex] !== null) {
    return { ok: false, error: 'Cell is already occupied.' };
  }

  const nextBoard = [...state.board];
  const mark = seat === 0 ? 'X' : 'O';
  nextBoard[cellIndex] = mark;

  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (nextBoard[a] && nextBoard[a] === nextBoard[b] && nextBoard[a] === nextBoard[c]) {
      return {
        ok: true,
        finished: true,
        state: {
          board: nextBoard,
          turnSeat: seat,
          winnerSeat: seat,
          winningLine: line,
          isDraw: false,
        },
      };
    }
  }

  const isDraw = nextBoard.every((cell) => cell !== null);
  return {
    ok: true,
    finished: isDraw,
    state: {
      board: nextBoard,
      turnSeat: isDraw ? seat : seat === 0 ? 1 : 0,
      winnerSeat: null,
      winningLine: null,
      isDraw,
    },
  };
}

export function pickTicTacToeBotMove(state: TicTacToeState, botSeat: 0 | 1): number {
  const botMark = botSeat === 0 ? 'X' : 'O';
  const oppMark = botSeat === 0 ? 'O' : 'X';
  const empty = state.board
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i !== -1);

  if (empty.length === 0) return -1;

  // Win if possible
  for (const idx of empty) {
    const copy = [...state.board];
    copy[idx] = botMark;
    if (WIN_LINES.some(([a, b, c]) => copy[a] === botMark && copy[b] === botMark && copy[c] === botMark)) {
      return idx;
    }
  }
  // Block opponent
  for (const idx of empty) {
    const copy = [...state.board];
    copy[idx] = oppMark;
    if (WIN_LINES.some(([a, b, c]) => copy[a] === oppMark && copy[b] === oppMark && copy[c] === oppMark)) {
      return idx;
    }
  }
  if (empty.includes(4)) return 4;
  const corners = [0, 2, 6, 8].filter((c) => empty.includes(c));
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}
