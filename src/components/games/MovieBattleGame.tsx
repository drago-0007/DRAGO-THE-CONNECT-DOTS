import { useEffect, useRef, useState } from 'react';
import { Clapperboard, Send, SkipForward } from 'lucide-react';
import type { MovieBattleViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { IllustrationMovieBattle } from '../PaperIllustrations.tsx';
import { FounderBadge } from '../FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from '../BlackFireBorder.tsx';

interface MovieBattleGameProps {
  room: RoomViewState;
  state: MovieBattleViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

export function MovieBattleGame({ room, state, onAction }: MovieBattleGameProps) {
  const [guess, setGuess] = useState('');
  const p1 = room.players[0];
  const p2 = room.players[1];
  const isSolo = room.players.length <= 1;
  const isOfflineOrRobot =
    room.code === 'LOCAL' || room.code === 'OFFLINE' || room.code === 'ROBOT';
  const mySeat: 0 | 1 = room.mySeat === 1 ? 1 : 0;
  const round = state.currentRound;
  const mySkipVoted = round.skipVotes[mySeat];
  const prevRoundRef = useRef<number>(round.round);
  const prevFeedbackRef = useRef(round.lastFeedback);

  useEffect(() => {
    if (round.round > prevRoundRef.current && !state.finished) {
      soundEngine.playRoundComplete();
    }
    prevRoundRef.current = round.round;
  }, [round.round, state.finished]);

  useEffect(() => {
    const fb = round.lastFeedback;
    if (fb && fb !== prevFeedbackRef.current && !state.finished) {
      if (fb.correct) {
        soundEngine.playSuccess();
        soundEngine.playMagicSpell();
      } else if (fb.seat === mySeat) {
        soundEngine.playSoftFail();
      }
    }
    prevFeedbackRef.current = fb;
  }, [mySeat, round.lastFeedback, state.finished]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed || room.status !== 'playing' || round.revealedTitle !== null) return;
    soundEngine.playOptionSelect();
    onAction('guess', { guess: trimmed });
    setGuess('');
  };

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="movies"
      className="space-y-4 sm:space-y-5"
    >
      <div className="paper-card bg-notebook-sheet p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="pl-2 sm:pl-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-[#1E242B]/15">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-24 h-16 rounded-lg overflow-hidden hidden sm:block shrink-0">
              <IllustrationMovieBattle className="w-full h-full" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#BE123C]">
                Round {round.round} of {round.totalRounds}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">Kollywood Movie Clue Sheet</h2>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 tabular-nums flex-wrap">
            <div
              key={`movie-p1-${state.scores[0]}`}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border-2 text-xs sm:text-sm font-bold animate-score-bump inline-flex items-center gap-1.5 ${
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
            {!isSolo && (
              <div
                key={`movie-p2-${state.scores[1]}`}
                className={`px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border-2 text-xs sm:text-sm font-bold animate-score-bump inline-flex items-center gap-1.5 ${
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
            )}
          </div>
        </div>

        <div key={round.round} className="pl-2 sm:pl-4 space-y-4 sm:space-y-5 animate-paper-settle">
          <div
            className={`paper-card-soft p-4 sm:p-5 text-center space-y-2 transition-shadow ${
              round.revealedTitle ? 'ring-2 ring-[#F59E0B]/55 shadow-[0_0_20px_rgba(245,158,11,0.28)]' : ''
            }`}
          >
            <div className="text-xs font-bold uppercase tracking-widest text-[#5B6472]">Mystery Title</div>
            <div className="font-display text-2xl sm:text-4xl font-bold tracking-[0.14em] sm:tracking-[0.18em] text-[#1E242B] break-words">
              {round.revealedTitle || round.maskedTitle}
            </div>
            {round.roundWinnerSeat !== null && (
              <div className="text-sm font-bold text-[#1E7F6B] pt-1 animate-paper-settle">
                Guessed correctly by {round.roundWinnerSeat === 0 ? p1?.name : p2?.name}!
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
            <div className="paper-card-soft p-3 sm:p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1D63B8]">Lead Hero</div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#1E242B] mt-0.5">{round.hero}</div>
            </div>
            <div className="paper-card-soft p-3 sm:p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#BE123C]">Lead Heroine</div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#1E242B] mt-0.5">{round.heroine}</div>
            </div>
            <div className="paper-card-soft p-3 sm:p-4 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1E7F6B]">Release &amp; Genre</div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#1E242B] mt-0.5">
                {round.year} · {round.genre}
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Clapperboard className="w-4 h-4 text-[#5B6472] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                disabled={room.status !== 'playing' || round.revealedTitle !== null}
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                placeholder="Write the movie title..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-sm font-semibold text-[#1E242B] placeholder:text-[#7C8594] focus:outline-none focus:border-[#1D63B8] disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={room.status !== 'playing' || round.revealedTitle !== null || !guess.trim()}
              className="paper-btn fantasy-btn-glow px-5 py-3 bg-[#1D63B8] hover:bg-[#175197] disabled:opacity-45 text-[#FFFDF9] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
            >
              <Send className="w-4 h-4" />
              <span>Guess Title</span>
            </button>
            <button
              type="button"
              disabled={room.status !== 'playing' || round.revealedTitle !== null || mySkipVoted}
              onClick={() => {
                soundEngine.playUiClick();
                onAction('skip');
              }}
              className="paper-btn fantasy-btn-glow px-4 py-3 bg-[#F7F0E1] hover:bg-[#EFE4CC] disabled:opacity-45 text-[#1E242B] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px]"
            >
              <SkipForward className="w-4 h-4 text-[#B4690E]" />
              <span>
                {mySkipVoted ? 'Skip Voted' : isOfflineOrRobot ? 'Reveal & Skip' : 'Skip'}
              </span>
            </button>
          </form>

          {round.lastFeedback && (
            <div
              className={`animate-paper-settle p-3 rounded-xl border text-xs font-semibold ${
                round.lastFeedback.correct
                  ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                  : 'bg-[#FFFDF9] border-[#1E242B]/30 text-[#4F5965]'
              }`}
            >
              {(round.lastFeedback.seat === 0 ? p1?.name : p2?.name) || 'Player'}: {round.lastFeedback.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
