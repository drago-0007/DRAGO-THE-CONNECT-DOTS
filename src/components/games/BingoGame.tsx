import { useEffect, useRef } from 'react';
import { Trophy } from 'lucide-react';
import type { BingoViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { FounderBadge } from '../FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from '../BlackFireBorder.tsx';

interface BingoGameProps {
  room: RoomViewState;
  state: BingoViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

const LETTERS = ['B', 'I', 'N', 'G', 'O'];

function countCompletedLines(marked: boolean[][]): number {
  if (marked.length < 5) return 0;
  let lines = 0;
  for (let i = 0; i < 5; i++) {
    if (marked[i]?.every(Boolean)) lines += 1;
    if (marked.every((row) => Boolean(row?.[i]))) lines += 1;
  }
  if ([0, 1, 2, 3, 4].every((i) => Boolean(marked[i]?.[i]))) lines += 1;
  if ([0, 1, 2, 3, 4].every((i) => Boolean(marked[i]?.[4 - i]))) lines += 1;
  return lines;
}

function countMarkedSquares(marked: boolean[][]): number {
  let count = 0;
  for (const row of marked) {
    for (const cell of row) {
      if (cell) count += 1;
    }
  }
  return count;
}

export function BingoGame({ room, state, onAction }: BingoGameProps) {
  const mySeat = room.mySeat ?? 0;
  const opponent = room.players.find((p) => p.seat !== mySeat);

  const prevCalledCountRef = useRef<number>(state.calledNumbers.length);
  const prevMarkedCountRef = useRef<number>(countMarkedSquares(state.markedCells));
  const prevCompletedLinesRef = useRef<number>(countCompletedLines(state.markedCells));
  const prevFalseMsgRef = useRef<string | null>(state.falseClaimMessage);

  useEffect(() => {
    let timerId: number | null = null;
    const calledCount = state.calledNumbers.length;
    const markedCount = countMarkedSquares(state.markedCells);
    const completedLines = countCompletedLines(state.markedCells);

    if (calledCount > prevCalledCountRef.current && room.status === 'playing') {
      soundEngine.playBingoBall();
    }

    if (markedCount > prevMarkedCountRef.current && room.status === 'playing') {
      const gainedNewLine = completedLines > prevCompletedLinesRef.current;
      timerId = window.setTimeout(() => {
        if (gainedNewLine) {
          soundEngine.playLineComplete();
          soundEngine.playAchievement();
        } else {
          soundEngine.playMatchPop();
        }
      }, 75);
    }

    prevCalledCountRef.current = calledCount;
    prevMarkedCountRef.current = markedCount;
    prevCompletedLinesRef.current = completedLines;

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [room.status, state.calledNumbers.length, state.markedCells]);

  useEffect(() => {
    if (state.falseClaimMessage && state.falseClaimMessage !== prevFalseMsgRef.current) {
      soundEngine.playSoftFail();
    }
    prevFalseMsgRef.current = state.falseClaimMessage;
  }, [state.falseClaimMessage]);

  const handleClaim = () => {
    if (room.status !== 'playing') return;
    soundEngine.playConfirm();
    onAction('claimBingo');
  };

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="bingo"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start"
    >
      <div className="lg:col-span-7 paper-card p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">Your Paper BINGO Card</h2>
            <p className="text-xs text-[#4F5965]">
              Called numbers are circled automatically with colored pencil. Hit Claim BINGO when a line completes!
            </p>
          </div>
        </div>

        <div className="max-w-md mx-auto rounded-2xl overflow-hidden border-2 border-[#1E242B] bg-[#FFFDF9] shadow-[3px_4px_0px_rgba(30,36,43,0.16)]">
          <div className="grid grid-cols-5 bg-[#BE123C] text-[#FFFDF9] border-b-2 border-[#1E242B]">
            {LETTERS.map((l) => (
              <div key={l} className="py-2 text-center font-display text-2xl font-bold tracking-widest">
                {l}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-5 divide-x divide-y divide-[#1E242B]/25">
            {state.myCard.map((row, r) =>
              row.map((num, c) => {
                const isFree = num === 0;
                const marked = state.markedCells[r]?.[c] ?? isFree;
                const isWinCell = state.winningLine?.some(([wr, wc]) => wr === r && wc === c);
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`relative aspect-square flex items-center justify-center font-display text-xl sm:text-2xl font-bold tabular-nums transition-shadow ${
                      isWinCell ? 'bg-[#FEF3C7] shadow-[inset_0_0_12px_rgba(245,158,11,0.45)]' : 'bg-[#FFFDF9]'
                    } text-[#1E242B]`}
                  >
                    <span className={isFree ? 'text-sm text-[#BE123C]' : ''}>{isFree ? 'FREE' : num}</span>
                    {marked && (
                      <svg
                        viewBox="0 0 60 60"
                        className="absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] pointer-events-none"
                        fill="none"
                      >
                        <circle
                          pathLength={100}
                          cx="30"
                          cy="30"
                          r="22"
                          stroke={isFree || isWinCell ? '#BE123C' : '#1D63B8'}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          className="animate-stroke-draw"
                        />
                      </svg>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {state.falseClaimMessage && (
          <div key={state.falseClaimMessage} className="text-center text-xs font-bold text-[#BE123C] animate-paper-settle">
            {state.falseClaimMessage}
          </div>
        )}

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={room.status !== 'playing'}
            onClick={handleClaim}
            className="paper-btn fantasy-btn-glow px-7 py-3 bg-[#1E7F6B] hover:bg-[#176857] disabled:opacity-45 text-[#FFFDF9] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer min-h-[48px]"
          >
            <Trophy className="w-4 h-4" />
            <span>Claim BINGO!</span>
          </button>
        </div>
      </div>

      <div className="lg:col-span-5 paper-card bg-notebook-sheet p-4 sm:p-6 space-y-4">
        <div className="pl-2 sm:pl-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1E242B]/15 pb-3">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1E242B]">Number Caller Slip</h3>
            <span className="text-xs font-bold text-[#5B6472] tabular-nums">
              {state.calledNumbers.length} / 75 Drawn
            </span>
          </div>

          <div className="paper-card-soft p-4 sm:p-5 text-center shadow-[0_0_18px_rgba(190,18,60,0.16)]">
            <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Latest Drawn Number</div>
            <div
              key={`bingo-last-${state.lastCalled ?? 'none'}`}
              className="font-display text-5xl sm:text-6xl font-bold text-[#BE123C] tabular-nums mt-1 animate-score-bump drop-shadow-[0_0_10px_rgba(190,18,60,0.28)]"
            >
              {state.lastCalled ?? '--'}
            </div>
          </div>

          {opponent && (
            <div className="text-xs font-semibold text-[#4F5965] flex justify-between items-center gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                {opponent.isFounder && (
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
                <span>{opponent.name} marked squares:</span>
                {opponent.isFounder && <FounderBadge label={opponent.founderBadge} size="xs" compact />}
              </span>
              <span className="font-bold text-[#1E242B] tabular-nums">{state.opponentMarkedCount} / 25</span>
            </div>
          )}

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472] mb-2">Drawn History</div>
            <div className="flex flex-wrap gap-1.5 max-h-28 lg:max-h-56 overflow-y-auto inner-scroll-contain">
              {[...state.calledNumbers].reverse().map((n) => (
                <span
                  key={n}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FFFDF9] border border-[#1E242B]/60 flex items-center justify-center font-display text-sm sm:text-base font-bold text-[#1E242B] tabular-nums"
                >
                  {n}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
