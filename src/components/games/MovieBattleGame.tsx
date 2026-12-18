import { useState } from 'react';
import { Clapperboard, Send, SkipForward } from 'lucide-react';
import type { MovieBattleViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { IllustrationMovieBattle } from '../PaperIllustrations.tsx';

interface MovieBattleGameProps {
  room: RoomViewState;
  state: MovieBattleViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

export function MovieBattleGame({ room, state, onAction }: MovieBattleGameProps) {
  const [guess, setGuess] = useState('');
  const p1 = room.players[0];
  const p2 = room.players[1];
  const mySeat = room.mySeat ?? 0;
  const round = state.currentRound;
  const mySkipVoted = round.skipVotes[mySeat];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed || room.status !== 'playing' || round.revealedTitle !== null) return;
    soundEngine.playPencilStroke();
    onAction('guess', { guess: trimmed });
    setGuess('');
  };

  return (
    <div className="space-y-5">
      <div className="paper-card bg-notebook-sheet p-5 sm:p-7 space-y-6">
        <div className="pl-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
          <div className="flex items-center gap-4">
            <div className="w-24 h-16 rounded-lg overflow-hidden hidden sm:block shrink-0">
              <IllustrationMovieBattle className="w-full h-full" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#BE123C]">
                Round {round.round} of {round.totalRounds}
              </div>
              <h2 className="font-display text-3xl font-bold text-[#1E242B]">Hollywood Movie Clue Sheet</h2>
            </div>
          </div>

          <div className="flex items-center gap-3 tabular-nums">
            <div className="px-3.5 py-2 rounded-xl bg-[#DBEAFE] border-2 border-[#1D63B8] text-xs sm:text-sm font-bold text-[#1D63B8]">
              {p1?.name}: {state.scores[0]}
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-[#FCE7F3] border-2 border-[#BE123C] text-xs sm:text-sm font-bold text-[#BE123C]">
              {p2?.name}: {state.scores[1]}
            </div>
          </div>
        </div>

        <div key={round.round} className="pl-4 space-y-5 animate-paper-settle">
          <div className="paper-card-soft p-5 text-center space-y-2">
            <div className="text-xs font-bold uppercase tracking-widest text-[#5B6472]">Mystery Title</div>
            <div className="font-display text-2xl sm:text-4xl font-bold tracking-[0.18em] text-[#1E242B] break-words">
              {round.revealedTitle || round.maskedTitle}
            </div>
            {round.roundWinnerSeat !== null && (
              <div className="text-sm font-bold text-[#1E7F6B] pt-1 animate-paper-settle">
                Guessed correctly by {round.roundWinnerSeat === 0 ? p1?.name : p2?.name}!
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="paper-card-soft p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1D63B8]">Lead Hero</div>
              <div className="font-display text-xl font-bold text-[#1E242B] mt-1">{round.hero}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#BE123C]">Lead Heroine</div>
              <div className="font-display text-xl font-bold text-[#1E242B] mt-1">{round.heroine}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1E7F6B]">Release &amp; Genre</div>
              <div className="font-display text-xl font-bold text-[#1E242B] mt-1">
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
              className="paper-btn px-5 py-3 bg-[#1D63B8] hover:bg-[#175197] disabled:opacity-45 text-[#FFFDF9] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
            >
              <Send className="w-4 h-4" />
              <span>Guess Title</span>
            </button>
            <button
              type="button"
              disabled={room.status !== 'playing' || round.revealedTitle !== null || mySkipVoted}
              onClick={() => onAction('skip')}
              className="paper-btn px-4 py-3 bg-[#F7F0E1] hover:bg-[#EFE4CC] disabled:opacity-45 text-[#1E242B] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px]"
            >
              <SkipForward className="w-4 h-4 text-[#B4690E]" />
              <span>{mySkipVoted ? 'Skip Voted' : 'Skip'}</span>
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
