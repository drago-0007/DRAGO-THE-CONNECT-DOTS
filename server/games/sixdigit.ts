import type { SixDigitGuess, SixDigitViewState } from '../../shared/types.ts';

export interface SixDigitServerState {
  phase: 'setup' | 'playing' | 'finished';
  secrets: [string | null, string | null];
  turnSeat: 0 | 1;
  guesses: SixDigitGuess[];
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
}

export function isValidSixDigitNumber(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  // Exactly 6 digits, leading zero prohibited, repeated digits allowed
  return /^[1-9][0-9]{5}$/.test(value);
}

export function generateRandomSixDigitSecret(): string {
  const first = Math.floor(Math.random() * 9) + 1;
  let rest = '';
  for (let i = 0; i < 5; i++) {
    rest += String(Math.floor(Math.random() * 10));
  }
  return `${first}${rest}`;
}

export function evaluateSixDigitGuess(
  secret: string,
  guess: string
): { correctDigits: number; correctPositions: number } {
  let correctPositions = 0;
  const secretCounts = new Array<number>(10).fill(0);
  const guessCounts = new Array<number>(10).fill(0);

  for (let i = 0; i < 6; i++) {
    const sDigit = Number(secret[i]);
    const gDigit = Number(guess[i]);
    if (sDigit === gDigit) {
      correctPositions++;
    }
    secretCounts[sDigit]++;
    guessCounts[gDigit]++;
  }

  let correctDigits = 0;
  for (let d = 0; d <= 9; d++) {
    correctDigits += Math.min(secretCounts[d], guessCounts[d]);
  }

  return { correctDigits, correctPositions };
}

export function createSixDigitState(): SixDigitServerState {
  return {
    phase: 'setup',
    secrets: [null, null],
    turnSeat: 0,
    guesses: [],
    winnerSeat: null,
    isDraw: false,
  };
}

export function setSixDigitSecret(
  state: SixDigitServerState,
  seat: 0 | 1,
  secret: string
): { ok: true; state: SixDigitServerState } | { ok: false; error: string } {
  if (state.phase !== 'setup') {
    return { ok: false, error: 'Secrets are already locked in.' };
  }
  if (!isValidSixDigitNumber(secret)) {
    return {
      ok: false,
      error: 'Secret must be 6 digits with no leading zero (100000–999999).',
    };
  }
  if (state.secrets[seat] !== null) {
    return { ok: false, error: 'Your secret number is already set.' };
  }

  const nextSecrets: [string | null, string | null] = [...state.secrets] as [
    string | null,
    string | null,
  ];
  nextSecrets[seat] = secret;

  const bothReady = nextSecrets[0] !== null && nextSecrets[1] !== null;

  return {
    ok: true,
    state: {
      ...state,
      secrets: nextSecrets,
      phase: bothReady ? 'playing' : 'setup',
    },
  };
}

export function submitSixDigitGuess(
  state: SixDigitServerState,
  seat: 0 | 1,
  guess: string
): { ok: true; state: SixDigitServerState; finished: boolean } | { ok: false; error: string } {
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Both players must lock in a secret number first.' };
  }
  if (state.turnSeat !== seat) {
    return { ok: false, error: 'Wait for your turn to guess.' };
  }
  if (!isValidSixDigitNumber(guess)) {
    return {
      ok: false,
      error: 'Guess must be 6 digits with no leading zero (100000–999999).',
    };
  }

  const opponentSeat: 0 | 1 = seat === 0 ? 1 : 0;
  const targetSecret = state.secrets[opponentSeat];
  if (!targetSecret) {
    return { ok: false, error: 'Opponent secret is missing.' };
  }

  const { correctDigits, correctPositions } = evaluateSixDigitGuess(targetSecret, guess);
  const entry: SixDigitGuess = {
    seat,
    guess,
    correctDigits,
    correctPositions,
    timestamp: Date.now(),
  };

  const won = correctPositions === 6;

  return {
    ok: true,
    finished: won,
    state: {
      ...state,
      phase: won ? 'finished' : 'playing',
      turnSeat: won ? seat : opponentSeat,
      guesses: [...state.guesses, entry],
      winnerSeat: won ? seat : null,
      isDraw: false,
    },
  };
}

export function projectSixDigitView(state: SixDigitServerState, viewerSeat: 0 | 1 | null): SixDigitViewState {
  const opponentSeat: 0 | 1 | null = viewerSeat === 0 ? 1 : viewerSeat === 1 ? 0 : null;
  return {
    phase: state.phase,
    mySecretSet: viewerSeat !== null ? state.secrets[viewerSeat] !== null : false,
    opponentSecretSet: opponentSeat !== null ? state.secrets[opponentSeat] !== null : false,
    mySecret: viewerSeat !== null ? state.secrets[viewerSeat] : null,
    revealedSecrets:
      state.phase === 'finished' ? [state.secrets[0], state.secrets[1]] : [null, null],
    turnSeat: state.turnSeat,
    guesses: state.guesses,
    winnerSeat: state.winnerSeat,
    isDraw: state.isDraw,
  };
}

export function pickSixDigitBotGuess(state: SixDigitServerState, botSeat: 0 | 1): string {
  const myGuesses = state.guesses.filter((g) => g.seat === botSeat);
  // Sample candidate pool consistent with prior clues so DotBot plays intelligently
  for (let attempt = 0; attempt < 2500; attempt++) {
    const candidate = generateRandomSixDigitSecret();
    if (myGuesses.some((g) => g.guess === candidate)) continue;
    const consistent = myGuesses.every((g) => {
      const ev = evaluateSixDigitGuess(candidate, g.guess);
      return ev.correctDigits === g.correctDigits && ev.correctPositions === g.correctPositions;
    });
    if (consistent) return candidate;
  }
  return generateRandomSixDigitSecret();
}
