import type { RpsChoice, RpsRoundResult, RpsViewState } from '../../shared/types.ts';

export interface RpsServerState {
  round: number;
  targetWins: number;
  scores: [number, number];
  pendingChoices: [RpsChoice | null, RpsChoice | null];
  lastReveal: RpsRoundResult | null;
  history: RpsRoundResult[];
  winnerSeat: 0 | 1 | null;
}

export function isValidRpsChoice(value: unknown): value is RpsChoice {
  return value === 'rock' || value === 'paper' || value === 'scissors';
}

export function createRpsState(targetWins = 3): RpsServerState {
  return {
    round: 1,
    targetWins,
    scores: [0, 0],
    pendingChoices: [null, null],
    lastReveal: null,
    history: [],
    winnerSeat: null,
  };
}

function resolveRpsWinner(a: RpsChoice, b: RpsChoice): 0 | 1 | null {
  if (a === b) return null;
  if (
    (a === 'rock' && b === 'scissors') ||
    (a === 'paper' && b === 'rock') ||
    (a === 'scissors' && b === 'paper')
  ) {
    return 0;
  }
  return 1;
}

export function submitRpsChoice(
  state: RpsServerState,
  seat: 0 | 1,
  choice: RpsChoice
): { ok: true; state: RpsServerState; revealed: boolean; finished: boolean } | { ok: false; error: string } {
  if (state.winnerSeat !== null) {
    return { ok: false, error: 'Match has already ended.' };
  }
  if (!isValidRpsChoice(choice)) {
    return { ok: false, error: 'Invalid choice.' };
  }
  if (state.pendingChoices[seat] !== null) {
    return { ok: false, error: 'Choice already locked for this round.' };
  }

  const nextChoices: [RpsChoice | null, RpsChoice | null] = [...state.pendingChoices] as [
    RpsChoice | null,
    RpsChoice | null,
  ];
  nextChoices[seat] = choice;

  if (nextChoices[0] === null || nextChoices[1] === null) {
    return {
      ok: true,
      revealed: false,
      finished: false,
      state: {
        ...state,
        pendingChoices: nextChoices,
      },
    };
  }

  const roundWinner = resolveRpsWinner(nextChoices[0], nextChoices[1]);
  const nextScores: [number, number] = [...state.scores] as [number, number];
  if (roundWinner !== null) {
    nextScores[roundWinner] += 1;
  }

  const roundResult: RpsRoundResult = {
    round: state.round,
    choices: [nextChoices[0], nextChoices[1]],
    winnerSeat: roundWinner,
  };

  let matchWinner: 0 | 1 | null = null;
  if (nextScores[0] >= state.targetWins) matchWinner = 0;
  else if (nextScores[1] >= state.targetWins) matchWinner = 1;

  return {
    ok: true,
    revealed: true,
    finished: matchWinner !== null,
    state: {
      ...state,
      round: matchWinner !== null ? state.round : state.round + 1,
      scores: nextScores,
      pendingChoices: [null, null],
      lastReveal: roundResult,
      history: [...state.history, roundResult],
      winnerSeat: matchWinner,
    },
  };
}

export function projectRpsView(state: RpsServerState, viewerSeat: 0 | 1 | null): RpsViewState {
  const oppSeat: 0 | 1 | null = viewerSeat === 0 ? 1 : viewerSeat === 1 ? 0 : null;
  return {
    round: state.round,
    targetWins: state.targetWins,
    scores: state.scores,
    myChoice: viewerSeat !== null ? state.pendingChoices[viewerSeat] : null,
    opponentLocked: oppSeat !== null ? state.pendingChoices[oppSeat] !== null : false,
    lastReveal: state.lastReveal,
    history: state.history,
    winnerSeat: state.winnerSeat,
  };
}

export function pickRpsBotChoice(): RpsChoice {
  const choices: RpsChoice[] = ['rock', 'paper', 'scissors'];
  return choices[Math.floor(Math.random() * 3)];
}
