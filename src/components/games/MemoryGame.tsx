import type { MemoryViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { MemoryDoodleIcon } from '../PaperIllustrations.tsx';

interface MemoryGameProps {
  room: RoomViewState;
  state: MemoryViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

export function MemoryGame({ room, state, onAction }: MemoryGameProps) {
  const mySeat = room.mySeat ?? 0;
  const isMyTurn = room.status === 'playing' && !state.locked && state.turnSeat === mySeat;
  const p1 = room.players[0];
  const p2 = room.players[1];

  const handleFlip = (index: number) => {
    const card = state.cards[index];
    if (!isMyTurn || !card || card.matchedBySeat !== null || card.isFlipped) return;
    soundEngine.playMovePop();
    onAction('flip', { cardIndex: index });
  };

  return (
    <div className="paper-card p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
        <div className="flex items-center gap-3">
          <div
            className={`px-4 py-2 rounded-xl border-2 text-sm font-bold tabular-nums ${
              state.turnSeat === 0 && room.status === 'playing'
                ? 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
                : 'bg-[#FFFDF9] border-[#1E242B]/25 text-[#4F5965]'
            }`}
          >
            {p1?.name}: {state.scores[0]} pairs
          </div>
          <div
            className={`px-4 py-2 rounded-xl border-2 text-sm font-bold tabular-nums ${
              state.turnSeat === 1 && room.status === 'playing'
                ? 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
                : 'bg-[#FFFDF9] border-[#1E242B]/25 text-[#4F5965]'
            }`}
          >
            {p2?.name}: {state.scores[1]} pairs
          </div>
        </div>

        <div className="font-display text-xl font-bold text-[#1E242B]">
          {room.status === 'finished'
            ? 'All Paper Cards Matched!'
            : isMyTurn
              ? 'Your Turn — Flip a Card'
              : state.locked
                ? 'Checking Pair...'
                : 'Opponent Flipping...'}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 max-w-2xl mx-auto">
        {state.cards.map((card) => {
          const isOpen = card.isFlipped || card.matchedBySeat !== null;
          const clickable = isMyTurn && !isOpen;
          const matchedByP1 = card.matchedBySeat === 0;
          return (
            <button
              key={card.index}
              type="button"
              disabled={!clickable}
              onClick={() => handleFlip(card.index)}
              className={`aspect-[3/4] rounded-xl border-2 flex flex-col items-center justify-center p-2 transition-transform ${
                isOpen
                  ? `animate-paper-flip ${
                      card.matchedBySeat !== null
                        ? matchedByP1
                          ? 'bg-[#DBEAFE] border-[#1D63B8]'
                          : 'bg-[#FCE7F3] border-[#BE123C]'
                        : 'bg-[#FFFDF9] border-[#1E242B]'
                    }`
                  : `bg-[#F1E8D5] border-[#1E242B] shadow-[2px_3px_0px_rgba(30,36,43,0.16)] ${
                      clickable ? 'hover:-translate-y-0.5 cursor-pointer' : 'cursor-default opacity-80'
                    }`
              }`}
            >
              {isOpen && card.symbol ? (
                <>
                  <MemoryDoodleIcon token={card.symbol} className="w-9 h-9" />
                  <span className="font-display text-xs font-bold text-[#1E242B] mt-1">{card.symbol}</span>
                </>
              ) : (
                <div className="w-full h-full rounded-lg border border-dashed border-[#1E242B]/35 flex items-center justify-center">
                  <span className="font-display text-xl font-bold text-[#5B6472]">?</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
