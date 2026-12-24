import { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Lock, Send } from 'lucide-react';
import type { RoomViewState, SixDigitViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { FounderBadge } from '../FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from '../BlackFireBorder.tsx';

interface SixDigitGameProps {
  room: RoomViewState;
  state: SixDigitViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

export function SixDigitGame({ room, state, onAction }: SixDigitGameProps) {
  const [secretInput, setSecretInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [showOwnSecret, setShowOwnSecret] = useState(false);
  const [handoffKey, setHandoffKey] = useState<string | null>(null);

  const isLocalPassAndPlay = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const mySeat = room.mySeat ?? 0;
  const activePlayer = room.players.find((p) => p.seat === mySeat);
  const opponent = room.players.find((p) => p.seat !== mySeat);
  const isMyTurn = room.status === 'playing' && state.phase === 'playing' && state.turnSeat === mySeat;
  const prevGuessCountRef = useRef<number | null>(null);

  const currentHandoffKey = `${state.phase}-${mySeat}`;
  const needsHandoffShield =
    isLocalPassAndPlay &&
    room.status === 'playing' &&
    state.phase !== 'finished' &&
    handoffKey !== currentHandoffKey &&
    (state.phase === 'setup' ? mySeat === 1 || state.mySecretSet : state.guesses.length >= 0);

  useEffect(() => {
    setShowOwnSecret(false);
  }, [mySeat, state.phase]);

  useEffect(() => {
    if (prevGuessCountRef.current === null) {
      prevGuessCountRef.current = state.guesses.length;
      return;
    }
    if (state.guesses.length > prevGuessCountRef.current && state.phase === 'playing') {
      const latest = state.guesses[state.guesses.length - 1];
      if (latest && latest.seat === mySeat) {
        if (latest.correctPositions >= 3 || latest.correctDigits >= 4) {
          soundEngine.playMagicSpell();
        } else if (latest.correctDigits > 0 || latest.correctPositions > 0) {
          soundEngine.playBubblePop();
        } else {
          soundEngine.playSoftFail();
        }
      }
    }
    prevGuessCountRef.current = state.guesses.length;
  }, [mySeat, state.guesses, state.phase]);

  const isValidSixDigit = (val: string) => /^[1-9]\d{5}$/.test(val.trim());

  const handleSetSecret = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = secretInput.trim();
    if (!isValidSixDigit(clean)) {
      soundEngine.playSoftFail();
      return;
    }
    soundEngine.playCrystalActivate();
    onAction('setSecret', { secret: clean });
    setSecretInput('');
  };

  const handleGuess = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessInput.trim();
    if (!isMyTurn || !isValidSixDigit(clean)) {
      soundEngine.playSoftFail();
      return;
    }
    soundEngine.playConfirm();
    onAction('guess', { guess: clean });
    setGuessInput('');
  };

  if (needsHandoffShield) {
    return (
      <div
        data-gameplay-area="true"
        data-glass-crack-ignore="true"
        data-game-id="sixdigit"
        style={{ backgroundColor: 'rgba(11, 18, 32, 0.96)' }}
        className="max-w-md mx-auto rounded-2xl border border-slate-700/80 shadow-2xl p-6 sm:p-8 text-center space-y-5 text-slate-100"
      >
        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/20 border border-indigo-400/50 flex items-center justify-center text-indigo-300">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-300">
            Pass &amp; Play Privacy Shield
          </p>
          <h2 className="font-display text-3xl font-bold text-white">
            Pass Device to {activePlayer?.name || `Player ${mySeat + 1}`}
          </h2>
          <p className="text-sm text-slate-300">
            {state.phase === 'setup'
              ? 'Keep the previous secret hidden while setting your 6-digit number.'
              : 'It is your turn to peek at your own code and submit a guess.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            setHandoffKey(currentHandoffKey);
          }}
          className="fantasy-btn-glow w-full py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-400/60 text-white font-bold text-sm cursor-pointer min-h-[48px] transition-colors"
        >
          I&apos;m Ready ({activePlayer?.name || `Player ${mySeat + 1}`})
        </button>
      </div>
    );
  }

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="sixdigit"
      className="space-y-4 sm:space-y-5"
    >
      {state.phase === 'setup' && (
        <div className="paper-card bg-notebook-sheet p-4 sm:p-8 max-w-xl mx-auto text-center space-y-4 sm:space-y-5 overflow-hidden">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#FEF3C7] border-2 border-[#1E242B] flex items-center justify-center text-[#B4690E]">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">
              {isLocalPassAndPlay
                ? `${activePlayer?.name || `Player ${mySeat + 1}`}: Secret 6-Digit Number`
                : 'Write Your Secret 6-Digit Number'}
            </h2>
            <p className="text-xs sm:text-sm text-[#4F5965] mt-1">
              Repeated digits allowed · First digit cannot be 0 · Kept folded privately until revealed.
            </p>
          </div>

          {!state.mySecretSet ? (
            <form onSubmit={handleSetSecret} className="space-y-4 max-w-sm mx-auto">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={secretInput}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                  if (next !== secretInput) soundEngine.playDigitClick();
                  setSecretInput(next);
                }}
                placeholder="Enter 6 digits (100000–999999)"
                className="w-full px-3 sm:px-4 py-3.5 rounded-xl bg-[#FFFDF9]/35 border border-[#1E242B]/60 text-center font-display text-2xl sm:text-3xl tracking-[0.2em] sm:tracking-[0.35em] text-[#1E242B] focus:outline-none focus:border-[#1D63B8]"
              />
              {secretInput.length > 0 && !isValidSixDigit(secretInput) && (
                <p className="text-xs font-semibold text-[#BE123C]">Must be 6 digits and cannot start with 0.</p>
              )}
              <button
                type="submit"
                disabled={!isValidSixDigit(secretInput)}
                className="paper-btn fantasy-btn-glow w-full py-3 bg-[#1D63B8] disabled:opacity-45 text-[#FFFDF9] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
              >
                <Check className="w-4 h-4" />
                <span>Fold &amp; Lock Secret Number</span>
              </button>
            </form>
          ) : (
            <div className="paper-card-soft p-4 text-sm text-[#1E7F6B] font-semibold">
              Your secret number is locked in! Waiting for {opponent?.name || 'opponent'}...
            </div>
          )}

          <div className="flex justify-center gap-6 text-xs font-semibold text-[#5B6472] pt-2 flex-wrap">
            <span>
              {isLocalPassAndPlay ? activePlayer?.name || 'You' : 'You'}: {state.mySecretSet ? 'Locked' : 'Writing...'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {opponent?.isFounder && (
                <BlackFirePhotoFrame
                  name={opponent.name}
                  avatarUrl={opponent.avatarUrl ?? 'preset:dragon-crimson'}
                  avatarColor={opponent.avatarColor || '#7F1D1D'}
                  isFounder
                  tier={resolveFounderBorderTier(opponent)}
                  size="xs"
                  eager
                />
              )}
              <span>{opponent?.name || 'Opponent'}</span>
              {opponent?.isFounder && <FounderBadge label={opponent.founderBadge} size="xs" compact />}
              <span>: {state.opponentSecretSet ? 'Locked' : 'Writing...'}</span>
            </span>
          </div>
        </div>
      )}

      {state.phase !== 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <div className="lg:col-span-5 paper-card bg-notebook-sheet p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-hidden">
            <div className="pl-2 sm:pl-4 space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E242B]">
                  {isLocalPassAndPlay
                    ? `${activePlayer?.name || `Player ${mySeat + 1}`}'s Turn`
                    : "Crack Opponent's Code"}
                </h2>
                {state.mySecret && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setShowOwnSecret((v) => !v);
                    }}
                    className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/35 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {showOwnSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span className="font-mono">{showOwnSecret ? state.mySecret : '••••••'}</span>
                  </button>
                )}
              </div>

              <div
                key={`${room.status}-${state.turnSeat}`}
                className={`animate-turn-pop px-3.5 py-2.5 rounded-xl border text-sm font-semibold break-words ${
                  room.status === 'finished'
                    ? 'bg-[#FEF3C7] border-[#B4690E] text-[#1E242B]'
                    : isMyTurn
                      ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                      : 'bg-[#F1E8D5] border-[#1E242B]/25 text-[#4F5965]'
                }`}
              >
                {room.status === 'finished'
                  ? 'Match Finished — Secrets Revealed!'
                  : isMyTurn
                    ? isLocalPassAndPlay
                      ? `${activePlayer?.name || `Player ${mySeat + 1}`}, scribble a 6-digit guess`
                      : 'Your turn to scribble a 6-digit guess'
                    : `${opponent?.name || 'Opponent'} is guessing...`}
              </div>

              <form onSubmit={handleGuess} className="space-y-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={!isMyTurn}
                  value={guessInput}
                  onChange={(e) => {
                    const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                    if (next !== guessInput) soundEngine.playDigitClick();
                    setGuessInput(next);
                  }}
                  placeholder="Enter 6 digits"
                  className="w-full px-3 sm:px-4 py-3 rounded-xl bg-[#FFFDF9]/35 border border-[#1E242B]/60 text-center font-display text-2xl sm:text-3xl tracking-[0.2em] sm:tracking-[0.3em] text-[#1E242B] disabled:opacity-50 focus:outline-none focus:border-[#1D63B8]"
                />
                <button
                  type="submit"
                  disabled={!isMyTurn || !isValidSixDigit(guessInput)}
                  className="paper-btn fantasy-btn-glow w-full py-3 bg-[#1D63B8] disabled:opacity-45 text-[#FFFDF9] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit Guess</span>
                </button>
              </form>

              {state.phase === 'finished' && (
                <div className="paper-card-soft p-3.5 text-xs space-y-1">
                  <div className="font-bold uppercase tracking-wider text-[#5B6472]">Revealed Codes</div>
                  {room.players.map((p) => (
                    <div key={p.id} className="flex justify-between items-center font-mono font-bold text-sm text-[#1E242B] gap-2">
                      <span className="inline-flex items-center gap-1.5 font-sans">
                        <span>{p.name}</span>
                        {p.isFounder && <FounderBadge label={p.founderBadge} size="xs" compact />}
                      </span>
                      <span className="text-[#1D63B8]">{state.revealedSecrets[p.seat as 0 | 1] || '------'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 paper-card p-5 sm:p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E242B]/15 mb-3">
              <h3 className="font-display text-2xl font-bold text-[#1E242B]">Pencil Guess Log</h3>
              <span className="text-xs font-semibold text-[#5B6472] tabular-nums">{state.guesses.length} Guesses</span>
            </div>

            {state.guesses.length === 0 ? (
              <p className="text-sm text-[#5B6472] py-10 text-center">
                No guesses written yet. Each guess reveals matching digits and exact positions!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto inner-scroll-contain pr-1">
                {[...state.guesses].reverse().map((g, idx) => {
                  const isMine = g.seat === mySeat;
                  const author = room.players.find((p) => p.seat === g.seat)?.name || `Seat ${g.seat + 1}`;
                  return (
                    <div
                      key={`${g.seat}-${g.guess}-${state.guesses.length - idx}`}
                      className={`animate-paper-settle p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        isMine
                          ? 'bg-[#EFF6FF] border-[#1D63B8]/50'
                          : 'bg-[#FFFDF9] border-[#1E242B]/25'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[#5B6472]">{isMine ? 'You' : author}</div>
                        <div className="font-display text-2xl font-bold tracking-[0.22em] text-[#1E242B]">
                          {g.guess}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="animate-score-bump px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#1E7F6B] text-[#1E7F6B] tabular-nums">
                          {g.correctDigits} Correct Digits
                        </span>
                        <span className="animate-score-bump px-2.5 py-1 rounded-lg bg-[#DBEAFE] border border-[#1D63B8] text-[#1D63B8] tabular-nums">
                          {g.correctPositions} Exact Spot
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
