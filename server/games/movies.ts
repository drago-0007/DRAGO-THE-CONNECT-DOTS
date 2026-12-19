import type { MovieBattleViewState } from '../../shared/types.ts';
import {
  buildMaskedTitleClue,
  KOLLYWOOD_MOVIES,
  normalizeMovieTitle,
  type KollywoodMovie,
} from '../data/movies.ts';

export interface MovieBattleServerState {
  rounds: KollywoodMovie[];
  currentIndex: number;
  scores: [number, number];
  roundWinnerSeat: 0 | 1 | null;
  revealedTitle: string | null;
  skipVotes: [boolean, boolean];
  lastFeedback: { seat: 0 | 1; message: string; correct: boolean } | null;
  history: Array<{
    round: number;
    title: string;
    winnerSeat: 0 | 1 | null;
  }>;
  finished: boolean;
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
}

function pickRandomMovies(count: number): KollywoodMovie[] {
  const pool = [...KOLLYWOOD_MOVIES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function createMovieBattleState(totalRounds = 5): MovieBattleServerState {
  return {
    rounds: pickRandomMovies(totalRounds),
    currentIndex: 0,
    scores: [0, 0],
    roundWinnerSeat: null,
    revealedTitle: null,
    skipVotes: [false, false],
    lastFeedback: null,
    history: [],
    finished: false,
    winnerSeat: null,
    isDraw: false,
  };
}

function advanceOrFinish(state: MovieBattleServerState): MovieBattleServerState {
  const nextIdx = state.currentIndex + 1;
  if (nextIdx >= state.rounds.length) {
    let winnerSeat: 0 | 1 | null = null;
    let isDraw = false;
    if (state.scores[0] > state.scores[1]) winnerSeat = 0;
    else if (state.scores[1] > state.scores[0]) winnerSeat = 1;
    else isDraw = true;

    return {
      ...state,
      finished: true,
      winnerSeat,
      isDraw,
    };
  }

  return {
    ...state,
    currentIndex: nextIdx,
    roundWinnerSeat: null,
    revealedTitle: null,
    skipVotes: [false, false],
    lastFeedback: null,
  };
}

export function submitMovieGuess(
  state: MovieBattleServerState,
  seat: 0 | 1,
  guess: string
):
  | {
      ok: true;
      state: MovieBattleServerState;
      roundResolved: boolean;
      finished: boolean;
    }
  | { ok: false; error: string } {
  if (state.finished) {
    return { ok: false, error: 'Movie battle has already ended.' };
  }
  if (state.revealedTitle !== null) {
    return { ok: false, error: 'Round already resolved; advancing shortly.' };
  }

  const trimmed = String(guess || '').trim().slice(0, 80);
  if (!trimmed) {
    return { ok: false, error: 'Enter a movie title guess.' };
  }

  const currentMovie = state.rounds[state.currentIndex];
  const expected = normalizeMovieTitle(currentMovie.title);
  const actual = normalizeMovieTitle(trimmed);

  const isCorrect =
    actual === expected ||
    (expected.startsWith('the ') && actual === expected.slice(4));

  if (!isCorrect) {
    return {
      ok: true,
      roundResolved: false,
      finished: false,
      state: {
        ...state,
        lastFeedback: {
          seat,
          message: `"${trimmed}" is not a match — try again!`,
          correct: false,
        },
      },
    };
  }

  const nextScores: [number, number] = [...state.scores] as [number, number];
  nextScores[seat] += 1;

  const updatedHistory = [
    ...state.history,
    {
      round: state.currentIndex + 1,
      title: currentMovie.title,
      winnerSeat: seat,
    },
  ];

  const resolved: MovieBattleServerState = {
    ...state,
    scores: nextScores,
    roundWinnerSeat: seat,
    revealedTitle: currentMovie.title,
    history: updatedHistory,
    lastFeedback: {
      seat,
      message: `Exact match: ${currentMovie.title}!`,
      correct: true,
    },
  };

  // Immediately check if final round
  if (state.currentIndex + 1 >= state.rounds.length) {
    return {
      ok: true,
      roundResolved: true,
      finished: true,
      state: advanceOrFinish(resolved),
    };
  }

  return {
    ok: true,
    roundResolved: true,
    finished: false,
    state: resolved,
  };
}

export function voteSkipMovieRound(
  state: MovieBattleServerState,
  seat: 0 | 1
): { ok: true; state: MovieBattleServerState; skipped: boolean; finished: boolean } | { ok: false; error: string } {
  if (state.finished || state.revealedTitle !== null) {
    return { ok: false, error: 'Round cannot be skipped right now.' };
  }

  const nextVotes: [boolean, boolean] = [...state.skipVotes] as [boolean, boolean];
  nextVotes[seat] = true;

  if (!nextVotes[0] || !nextVotes[1]) {
    return {
      ok: true,
      skipped: false,
      finished: false,
      state: {
        ...state,
        skipVotes: nextVotes,
      },
    };
  }

  const currentMovie = state.rounds[state.currentIndex];
  const resolved: MovieBattleServerState = {
    ...state,
    skipVotes: nextVotes,
    roundWinnerSeat: null,
    revealedTitle: currentMovie.title,
    history: [
      ...state.history,
      {
        round: state.currentIndex + 1,
        title: currentMovie.title,
        winnerSeat: null,
      },
    ],
    lastFeedback: {
      seat,
      message: `Round tied/skipped. Answer was ${currentMovie.title}.`,
      correct: false,
    },
  };

  if (state.currentIndex + 1 >= state.rounds.length) {
    return {
      ok: true,
      skipped: true,
      finished: true,
      state: advanceOrFinish(resolved),
    };
  }

  return {
    ok: true,
    skipped: true,
    finished: false,
    state: resolved,
  };
}

export function advanceMovieRound(state: MovieBattleServerState): MovieBattleServerState {
  if (state.finished || state.revealedTitle === null) return state;
  return advanceOrFinish(state);
}

export function projectMovieBattleView(state: MovieBattleServerState): MovieBattleViewState {
  const movie = state.rounds[state.currentIndex];
  const clue = buildMaskedTitleClue(movie.title);

  return {
    scores: state.scores,
    currentRound: {
      round: state.currentIndex + 1,
      totalRounds: state.rounds.length,
      hero: movie.hero,
      heroine: movie.heroine,
      year: movie.year,
      genre: movie.genre,
      maskedTitle: clue.maskedTitle,
      wordLengths: clue.wordLengths,
      roundWinnerSeat: state.roundWinnerSeat,
      revealedTitle: state.revealedTitle,
      skipVotes: state.skipVotes,
      lastFeedback: state.lastFeedback,
    },
    history: state.history,
    finished: state.finished,
    winnerSeat: state.winnerSeat,
    isDraw: state.isDraw,
  };
}
