import type { Battle2048ViewState, Board2048PlayerState } from '../../shared/types.ts';

export type Direction2048 = 'up' | 'down' | 'left' | 'right';
export type Battle2048State = Battle2048ViewState;

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

function spawnTile(grid: number[][]): boolean {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return false;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  grid[r][c] = Math.random() < 0.9 ? 2 : 4;
  return true;
}

export function hasAvailable2048Moves(grid: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

function slideLineLeft(line: number[]): { result: number[]; gained: number; moved: boolean } {
  const nonZero = line.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 2;
    } else {
      merged.push(nonZero[i]);
      i += 1;
    }
  }

  while (merged.length < 4) merged.push(0);
  const moved = merged.some((v, idx) => v !== line[idx]);
  return { result: merged, gained, moved };
}

export function createBattle2048State(): Battle2048State {
  const initialGrid = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  spawnTile(initialGrid);
  spawnTile(initialGrid);

  const highest = Math.max(...initialGrid.flat());

  const makePlayer = (): Board2048PlayerState => ({
    grid: cloneGrid(initialGrid),
    score: 0,
    highestTile: highest,
    gameOver: false,
    won2048: false,
    moves: 0,
  });

  return {
    players: [makePlayer(), makePlayer()],
    finished: false,
    winnerSeat: null,
    isDraw: false,
  };
}

export function apply2048Move(
  state: Battle2048State,
  seat: 0 | 1,
  direction: Direction2048
): { ok: true; state: Battle2048State; moved: boolean; finished: boolean } | { ok: false; error: string } {
  if (state.finished) {
    return { ok: false, error: '2048 Battle has already concluded.' };
  }
  if (!['up', 'down', 'left', 'right'].includes(direction)) {
    return { ok: false, error: 'Invalid direction.' };
  }

  const player = state.players[seat];
  if (player.gameOver) {
    return { ok: false, error: 'Your board has no remaining moves.' };
  }

  const nextGrid = cloneGrid(player.grid);
  let totalGained = 0;
  let anyMoved = false;

  if (direction === 'left' || direction === 'right') {
    for (let r = 0; r < 4; r++) {
      const row = direction === 'right' ? [...nextGrid[r]].reverse() : [...nextGrid[r]];
      const { result, gained, moved } = slideLineLeft(row);
      if (moved) anyMoved = true;
      totalGained += gained;
      nextGrid[r] = direction === 'right' ? result.reverse() : result;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [nextGrid[0][c], nextGrid[1][c], nextGrid[2][c], nextGrid[3][c]];
      const ordered = direction === 'down' ? [...col].reverse() : col;
      const { result, gained, moved } = slideLineLeft(ordered);
      if (moved) anyMoved = true;
      totalGained += gained;
      const restored = direction === 'down' ? result.reverse() : result;
      for (let r = 0; r < 4; r++) {
        nextGrid[r][c] = restored[r];
      }
    }
  }

  if (!anyMoved) {
    return { ok: true, state, moved: false, finished: false };
  }

  spawnTile(nextGrid);
  const highestTile = Math.max(...nextGrid.flat());
  const won2048 = highestTile >= 2048;
  const boardOver = won2048 || !hasAvailable2048Moves(nextGrid);

  const updatedPlayer: Board2048PlayerState = {
    grid: nextGrid,
    score: player.score + totalGained,
    highestTile,
    gameOver: boardOver,
    won2048,
    moves: player.moves + 1,
  };

  const nextPlayers: [Board2048PlayerState, Board2048PlayerState] =
    seat === 0 ? [updatedPlayer, state.players[1]] : [state.players[0], updatedPlayer];

  let finished = false;
  let winnerSeat: 0 | 1 | null = null;
  let isDraw = false;

  if (won2048) {
    finished = true;
    winnerSeat = seat;
  } else if (nextPlayers[0].gameOver && nextPlayers[1].gameOver) {
    finished = true;
    if (nextPlayers[0].score > nextPlayers[1].score) winnerSeat = 0;
    else if (nextPlayers[1].score > nextPlayers[0].score) winnerSeat = 1;
    else isDraw = true;
  }

  return {
    ok: true,
    moved: true,
    finished,
    state: {
      players: nextPlayers,
      finished,
      winnerSeat,
      isDraw,
    },
  };
}

export function finish2048Player(
  state: Battle2048State,
  seat: 0 | 1
): { ok: true; state: Battle2048State; finished: boolean } | { ok: false; error: string } {
  if (state.finished) return { ok: false, error: 'Match already finished.' };

  const nextPlayers: [Board2048PlayerState, Board2048PlayerState] = [
    { ...state.players[0] },
    { ...state.players[1] },
  ];
  nextPlayers[seat].gameOver = true;

  let finished = false;
  let winnerSeat: 0 | 1 | null = null;
  let isDraw = false;

  if (nextPlayers[0].gameOver && nextPlayers[1].gameOver) {
    finished = true;
    if (nextPlayers[0].score > nextPlayers[1].score) winnerSeat = 0;
    else if (nextPlayers[1].score > nextPlayers[0].score) winnerSeat = 1;
    else isDraw = true;
  }

  return {
    ok: true,
    finished,
    state: {
      players: nextPlayers,
      finished,
      winnerSeat,
      isDraw,
    },
  };
}
