import { useState } from 'react';
import { Check, Eye, EyeOff, Lock, Send } from 'lucide-react';
import type { RoomViewState, SixDigitViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';

interface SixDigitGameProps {
  room: RoomViewState;
  state: SixDigitViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

export function SixDigitGame({ room, state, onAction }: SixDigitGameProps) {
  const [secretInput, setSecretInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [showOwnSecret, setShowOwnSecret] = useState(false);

  const mySeat = room.mySeat ?? 0;
  const opponent = room.players.find((p) => p.seat !== mySeat);
  const isMyTurn = room.status === 'playing' && state.phase === 'playing' && state.turnSeat === mySeat;

  const isValidSixDigit = (val: string) => /^[1-9]\d{5}$/.test(val.trim());

  const handleSetSecret = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = secretInput.trim();
    if (!isValidSixDigit(clean)) {
      soundEngine.playError();
      return;
    }
    soundEngine.playMovePop();
    onAction('setSecret', { secret: clean });
  };

  const handleGuess = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessInput.trim();
    if (!isMyTurn || !isValidSixDigit(clean)) {
      soundEngine.playError();
      return;
    }
    soundEngine.playPencilStroke();
    onAction('guess', { guess: clean });
    setGuessInput('');
  };

  return (
    <div className="space-y-5">
      {state.phase === 'setup' && (
        <div className="paper-card bg-notebook-sheet p-6 sm:p-8 max-w-xl mx-auto text-center space-y-5">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#FEF3C7] border-2 border-[#1E242B] flex items-center justify-center text-[#B4690E]">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-3xl font-bold text-[#1E242B]">Write Your Secret 6-Digit Number</h2>
            <p className="text-sm text-[#4F5965] mt-1">
              Repeated digits allowed · First digit cannot be 0 · Kept folded privately on the server.
            </p>
          </div>

          {!state.mySecretSet ? (
            <form onSubmit={handleSetSecret} className="space-y-4 max-w-sm mx-auto">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="e.g. 482915"
                className="w-full px-4 py-3.5 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-center font-display text-3xl tracking-[0.35em] text-[#1E242B] focus:outline-none focus:border-[#1D63B8]"
              />
              {secretInput.length > 0 && !isValidSixDigit(secretInput) && (
                <p className="text-xs font-semibold text-[#BE123C]">Must be 6 digits and cannot start with 0.</p>
              )}
              <button
                type="submit"
                disabled={!isValidSixDigit(secretInput)}
                className="paper-btn w-full py-3 bg-[#1D63B8] disabled:opacity-45 text-[#FFFDF9] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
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

          <div className="flex justify-center gap-6 text-xs font-semibold text-[#5B6472] pt-2">
            <span>You: {state.mySecretSet ? 'Locked' : 'Writing...'}</span>
            <span>
              {opponent?.name || 'Opponent'}: {state.opponentSecretSet ? 'Locked' : 'Writing...'}
            </span>
          </div>
        </div>
      )}

      {state.phase !== 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 paper-card bg-notebook-sheet p-5 sm:p-6 space-y-5">
            <div className="pl-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-[#1E242B]">Crack Opponent&apos;s Code</h2>
                {state.mySecret && (
                  <button
                    type="button"
                    onClick={() => setShowOwnSecret((v) => !v)}
                    className="paper-btn px-2.5 py-1 bg-[#FFFDF9] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showOwnSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span className="font-mono">{showOwnSecret ? state.mySecret : '••••••'}</span>
                  </button>
                )}
              </div>

              <div
                className={`px-3.5 py-2.5 rounded-xl border text-sm font-semibold ${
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
                    ? 'Your turn to scribble a 6-digit guess'
                    : `${opponent?.name || 'Opponent'} is guessing...`}
              </div>

              <form onSubmit={handleGuess} className="space-y-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={!isMyTurn}
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6 digits"
                  className="w-full px-4 py-3 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-center font-display text-3xl tracking-[0.3em] text-[#1E242B] disabled:opacity-50 focus:outline-none focus:border-[#1D63B8]"
                />
                <button
                  type="submit"
                  disabled={!isMyTurn || !isValidSixDigit(guessInput)}
                  className="paper-btn w-full py-3 bg-[#1D63B8] disabled:opacity-45 text-[#FFFDF9] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit Guess</span>
                </button>
              </form>

              {state.phase === 'finished' && (
                <div className="paper-card-soft p-3.5 text-xs space-y-1">
                  <div className="font-bold uppercase tracking-wider text-[#5B6472]">Revealed Codes</div>
                  {room.players.map((p) => (
                    <div key={p.id} className="flex justify-between font-mono font-bold text-sm text-[#1E242B]">
                      <span>{p.name}</span>
                      <span className="text-[#1D63B8]">{state.revealedSecrets[p.seat] || '------'}</span>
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
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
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
                        <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#1E7F6B] text-[#1E7F6B] tabular-nums">
                          {g.correctDigits} Correct Digits
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#DBEAFE] border border-[#1D63B8] text-[#1D63B8] tabular-nums">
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
