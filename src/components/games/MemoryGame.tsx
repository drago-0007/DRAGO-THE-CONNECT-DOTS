import { useEffect, useRef } from 'react';
import type { MemoryViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { MemoryDoodleIcon } from '../PaperIllustrations.tsx';
import { FounderBadge } from '../FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from '../BlackFireBorder.tsx';

interface MemoryGameProps {
  room: RoomViewState;
  state: MemoryViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

export function MemoryGame({ room, state, onAction }: MemoryGameProps) {
  const isLocalPassAndPlay = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const isRobotMode = room.code === 'ROBOT';
  const mySeat = isLocalPassAndPlay ? state.turnSeat : (room.mySeat ?? 0);
  const isMyTurn = room.status === 'playing' && !state.locked && state.turnSeat === mySeat;
  const p1 = room.players[0];
  const p2 = room.players[1];
  const activePlayer = state.turnSeat === 0 ? p1 : p2;
  const prevTotalMatchedRef = useRef<number | null>(null);
  const prevLockedRef = useRef<boolean | null>(null);

  const totalMatched = state.scores[0] + state.scores[1];
  const isLargeDeck = state.cards.length > 16;

  useEffect(() => {
    const prevMatched = prevTotalMatchedRef.current;
    const prevLocked = prevLockedRef.current;

    if (prevMatched !== null && prevLocked !== null) {
      if (totalMatched > prevMatched && room.status !== 'finished') {
        soundEngine.playMatchPop();
        soundEngine.playCrystalActivate();
      } else if (!prevLocked && state.locked && totalMatched === prevMatched) {
        soundEngine.playSoftFail();
      }
    }

    prevTotalMatchedRef.current = totalMatched;
    prevLockedRef.current = state.locked;
  }, [room.status, state.locked, totalMatched]);

  const handleFlip = (index: number) => {
    const card = state.cards[index];
    if (!isMyTurn || !card || card.matchedBySeat !== null || card.isFlipped) return;
    soundEngine.playCardFlip();
    onAction('flip', { cardIndex: index });
  };

  const statusText =
    room.status === 'finished'
      ? 'All Paper Cards Matched!'
      : state.locked
        ? 'Checking Pair...'
        : isLocalPassAndPlay
          ? `${activePlayer?.name || `Player ${state.turnSeat + 1}`}'s Turn — Flip`
          : isMyTurn
            ? 'Your Turn — Flip a Card'
            : isRobotMode || p2?.isBot
              ? 'DotBot Flipping...'
              : 'Opponent Flipping...';

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="memory"
      className="paper-card p-3.5 sm:p-6 space-y-4 sm:space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pb-3 sm:pb-4 border-b border-[#1E242B]/15">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div
            key={`mem-p1-${state.scores[0]}-${state.turnSeat === 0}`}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border-2 text-xs sm:text-sm font-bold tabular-nums animate-score-bump inline-flex items-center gap-1.5 ${
              p1?.isFounder
                ? `bg-[#0B0608] text-white border-red-700/80 ${state.turnSeat === 0 && room.status === 'playing' ? 'bf-active-seat' : ''}`
                : state.turnSeat === 0 && room.status === 'playing'
                  ? 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
                  : 'bg-[#FFFDF9] border-[#1E242B]/25 text-[#4F5965]'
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
          <div
            key={`mem-p2-${state.scores[1]}-${state.turnSeat === 1}`}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border-2 text-xs sm:text-sm font-bold tabular-nums animate-score-bump inline-flex items-center gap-1.5 ${
              p2?.isFounder
                ? `bg-[#0B0608] text-white border-red-700/80 ${state.turnSeat === 1 && room.status === 'playing' ? 'bf-active-seat' : ''}`
                : state.turnSeat === 1 && room.status === 'playing'
                  ? 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
                  : 'bg-[#FFFDF9] border-[#1E242B]/25 text-[#4F5965]'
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

        <div
          key={`${room.status}-${state.turnSeat}-${state.locked}`}
          className="font-display text-lg sm:text-xl font-bold text-[#1E242B] animate-turn-pop"
        >
          {statusText}
        </div>
      </div>

      <div
        className={`grid gap-2 sm:gap-3 mx-auto ${
          isLargeDeck ? 'grid-cols-4 sm:grid-cols-6 max-w-3xl' : 'grid-cols-4 max-w-xl'
        }`}
      >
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
              className={`${
                isLargeDeck ? 'aspect-square sm:aspect-[4/5]' : 'aspect-[4/5] sm:aspect-[3/4]'
              } rounded-xl border-2 flex flex-col items-center justify-center p-1.5 sm:p-2 transition-[transform,background-color,border-color,box-shadow] duration-150 ${
                isOpen
                  ? `animate-paper-flip ${
                      card.matchedBySeat !== null
                        ? matchedByP1
                          ? 'bg-[#DBEAFE] border-[#1D63B8] shadow-[0_0_12px_rgba(29,99,184,0.32)]'
                          : 'bg-[#FCE7F3] border-[#BE123C] shadow-[0_0_12px_rgba(190,18,60,0.32)]'
                        : 'bg-[#FFFDF9] border-[#1E242B]'
                    }`
                  : `bg-[#F1E8D5] border-[#1E242B] shadow-[2px_3px_0px_rgba(30,36,43,0.16)] ${
                      clickable ? 'fantasy-btn-glow hover:-translate-y-0.5 hover:border-[#1D63B8] cursor-pointer' : 'cursor-default opacity-80'
                    }`
              }`}
            >
              {isOpen && card.symbol ? (
                <>
                  <MemoryDoodleIcon token={card.symbol} className={isLargeDeck ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-8 h-8 sm:w-9 sm:h-9'} />
                  <span className="font-display text-[10px] sm:text-xs font-bold text-[#1E242B] mt-0.5 leading-tight truncate max-w-full">
                    {card.symbol}
                  </span>
                </>
              ) : (
                <div className="w-full h-full rounded-lg border border-dashed border-[#1E242B]/35 flex items-center justify-center">
                  <span className="font-display text-lg sm:text-xl font-bold text-[#5B6472]">?</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
