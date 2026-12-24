import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import type { RoomViewState, RpsChoice, RpsViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { RpsHandDrawing } from '../PaperIllustrations.tsx';
import { FounderBadge } from '../FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from '../BlackFireBorder.tsx';

interface RpsGameProps {
  room: RoomViewState;
  state: RpsViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

const MOVES: { id: RpsChoice; label: string; hint: string }[] = [
  { id: 'rock', label: 'Rock', hint: 'Crushes Scissors' },
  { id: 'paper', label: 'Paper', hint: 'Covers Rock' },
  { id: 'scissors', label: 'Scissors', hint: 'Cuts Paper' },
];

export function RpsGame({ room, state, onAction }: RpsGameProps) {
  const [handoffKey, setHandoffKey] = useState<string | null>(null);
  const isLocalPassAndPlay = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const mySeat = room.mySeat ?? 0;
  const p1 = room.players[0];
  const p2 = room.players[1];
  const activePlayer = mySeat === 0 ? p1 : p2;
  const hasSubmitted = state.myChoice !== null;
  const lastRound = state.lastReveal;
  const prevRevealRoundRef = useRef<number | null>(lastRound?.round ?? null);

  const currentHandoffKey = `rps-${state.round}-${mySeat}`;
  const needsHandoffShield =
    isLocalPassAndPlay &&
    room.status === 'playing' &&
    mySeat === 1 &&
    !hasSubmitted &&
    handoffKey !== currentHandoffKey;

  useEffect(() => {
    let timerId: number | null = null;
    if (lastRound && lastRound.round !== prevRevealRoundRef.current) {
      prevRevealRoundRef.current = lastRound.round;
      soundEngine.playSwoosh();
      if (room.status !== 'finished') {
        timerId = window.setTimeout(() => {
          if (lastRound.winnerSeat === null) {
            soundEngine.playDraw();
          } else if (lastRound.winnerSeat === mySeat) {
            soundEngine.playSuccess();
            soundEngine.playLightning();
          } else {
            soundEngine.playSoftFail();
          }
        }, 120);
      }
    } else if (!lastRound) {
      prevRevealRoundRef.current = null;
    }

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [lastRound, mySeat, room.status]);

  const handleChoose = (choice: RpsChoice) => {
    if (room.status !== 'playing' || hasSubmitted) return;
    soundEngine.playTap();
    onAction('choose', { choice });
  };

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="rps"
      className="space-y-4 sm:space-y-5"
    >
      <div className="paper-card bg-notebook-sheet p-4 sm:p-6 space-y-4 sm:space-y-6">
        <div className="pl-2 sm:pl-4 flex flex-wrap items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-[#1E242B]/15">
          <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
            <div
              key={`rps-p1-${state.scores[0]}`}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border-2 font-bold text-xs sm:text-sm tabular-nums animate-score-bump inline-flex items-center gap-1.5 ${
                p1?.isFounder
                  ? 'bg-[#0B0608] border-red-700/80 text-white'
                  : 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
              }`}
            >
              {p1?.isFounder && (
                <BlackFirePhotoFrame
                  name={p1.name}
                  avatarUrl={p1.avatarUrl ?? 'preset:dragon-crimson'}
                  avatarColor={p1.avatarColor || '#7F1D1D'}
                  isFounder
                  tier={resolveFounderBorderTier(p1)}
                  size="xs"
                  eager
                />
              )}
              <span>{p1?.name}: {state.scores[0]}</span>
              {p1?.isFounder && <FounderBadge label={p1.founderBadge} size="xs" compact />}
            </div>
            <span className="font-display text-base sm:text-lg font-bold text-[#5B6472]">vs</span>
            <div
              key={`rps-p2-${state.scores[1]}`}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border-2 font-bold text-xs sm:text-sm tabular-nums animate-score-bump inline-flex items-center gap-1.5 ${
                p2?.isFounder
                  ? 'bg-[#0B0608] border-red-700/80 text-white'
                  : 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
              }`}
            >
              {p2?.isFounder && (
                <BlackFirePhotoFrame
                  name={p2.name}
                  avatarUrl={p2.avatarUrl ?? 'preset:dragon-crimson'}
                  avatarColor={p2.avatarColor || '#7F1D1D'}
                  isFounder
                  tier={resolveFounderBorderTier(p2)}
                  size="xs"
                  eager
                />
              )}
              <span>{p2?.name}: {state.scores[1]}</span>
              {p2?.isFounder && <FounderBadge label={p2.founderBadge} size="xs" compact />}
            </div>
          </div>

          <div key={`rps-round-${state.round}`} className="font-display text-lg sm:text-xl font-bold text-[#1E242B] animate-turn-pop">
            Round {state.round} · First to {state.targetWins}
          </div>
        </div>

        {needsHandoffShield ? (
          <div
            style={{ backgroundColor: 'rgba(11, 18, 32, 0.96)' }}
            className="ml-2 sm:ml-4 max-w-md mx-auto rounded-2xl border border-slate-700/80 shadow-2xl p-6 text-center space-y-4 text-slate-100"
          >
            <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center text-rose-300">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-rose-300">
                Pass &amp; Play Privacy Shield
              </p>
              <h3 className="font-display text-2xl font-bold text-white">
                {p1?.name || 'Player 1'} Locked In!
              </h3>
              <p className="text-xs text-slate-300">
                Pass the device to {p2?.name || 'Player 2'} to pick in secret.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setHandoffKey(currentHandoffKey);
              }}
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400/60 text-white text-sm font-bold cursor-pointer min-h-[46px]"
            >
              I&apos;m Ready ({p2?.name || 'Player 2'})
            </button>
          </div>
        ) : (
          <div className="pl-2 sm:pl-4 space-y-3 sm:space-y-4">
            <div
              key={`${room.status}-${mySeat}-${state.myChoice ?? 'open'}`}
              className="text-center font-display text-xl sm:text-2xl font-bold text-[#1E242B] animate-turn-pop"
            >
              {room.status === 'finished'
                ? 'Match Complete!'
                : hasSubmitted
                  ? `You picked ${state.myChoice?.toUpperCase()} — Waiting for Opponent...`
                  : isLocalPassAndPlay
                    ? `${activePlayer?.name || `Player ${mySeat + 1}`}: Pick Your Card`
                    : 'Pick Your Hand-Drawn Card'}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-4 max-w-2xl mx-auto">
              {MOVES.map((m) => {
                const disabled = room.status !== 'playing' || hasSubmitted;
                const selected = state.myChoice === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleChoose(m.id)}
                    className={`paper-btn p-2.5 sm:p-5 flex flex-col items-center justify-center gap-1.5 sm:gap-2 text-center min-h-[96px] transition-all duration-150 ${
                      selected
                        ? 'bg-[#DBEAFE] border-[#1D63B8] shadow-[0_0_14px_rgba(29,99,184,0.32)]'
                        : disabled
                          ? 'bg-[#FFFDF9] opacity-50 cursor-default'
                          : 'fantasy-btn-glow bg-[#FFFDF9] hover:bg-[#F7F0E1] hover:-translate-y-0.5 cursor-pointer'
                    }`}
                  >
                    <RpsHandDrawing move={m.id} className="w-12 h-12 sm:w-20 sm:h-20" />
                    <div className="font-display text-base sm:text-2xl font-bold text-[#1E242B] leading-tight">
                      {m.label}
                    </div>
                    <div className="hidden sm:block text-xs text-[#5B6472]">{m.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {lastRound && (
          <div
            className={`ml-2 sm:ml-4 paper-card-soft p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-around gap-3 sm:gap-4 animate-paper-flip fantasy-transition-fade ${
              lastRound.winnerSeat === mySeat
                ? 'ring-2 ring-[#1E7F6B]/50 shadow-[0_0_18px_rgba(30,127,107,0.22)]'
                : ''
            }`}
          >
            <div className="flex items-center gap-3">
              <RpsHandDrawing move={lastRound.choices[0]} className="w-14 h-14" />
              <div>
                <div className="text-xs font-bold text-[#1D63B8]">{p1?.name}</div>
                <div className="font-display text-xl font-bold capitalize text-[#1E242B]">
                  {lastRound.choices[0]}
                </div>
              </div>
            </div>

            <div className="text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                Round {lastRound.round}
              </div>
              <div className="font-display text-xl font-bold text-[#1E242B]">
                {lastRound.winnerSeat === null
                  ? 'Tie!'
                  : `${lastRound.winnerSeat === 0 ? p1?.name : p2?.name} Scores!`}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs font-bold text-[#BE123C]">{p2?.name}</div>
                <div className="font-display text-xl font-bold capitalize text-[#1E242B]">
                  {lastRound.choices[1]}
                </div>
              </div>
              <RpsHandDrawing move={lastRound.choices[1]} className="w-14 h-14" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
