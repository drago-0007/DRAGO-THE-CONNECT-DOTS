import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Flag } from 'lucide-react';
import type { Battle2048ViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { FounderBadge } from '../FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from '../BlackFireBorder.tsx';

interface Battle2048GameProps {
  room: RoomViewState;
  state: Battle2048ViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

const TILE_PAPER_STYLES: Record<number, string> = {
  0: 'bg-[#F7F0E1]/75 border-[#1E242B]/15 text-transparent',
  2: 'bg-[#FFFDF9] border-[#1E242B] text-[#1E242B]',
  4: 'bg-[#F1E8D5] border-[#1E242B] text-[#1E242B]',
  8: 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]',
  16: 'bg-[#BFDBFE] border-[#1D63B8] text-[#1E3A8A]',
  32: 'bg-[#FEF3C7] border-[#B4690E] text-[#92400E]',
  64: 'bg-[#FDE68A] border-[#B4690E] text-[#78350F]',
  128: 'bg-[#FCE7F3] border-[#BE123C] text-[#9F1239] shadow-[0_0_10px_rgba(190,18,60,0.28)]',
  256: 'bg-[#FBCFE8] border-[#BE123C] text-[#881337] shadow-[0_0_12px_rgba(190,18,60,0.36)]',
  512: 'bg-[#ECFDF5] border-[#1E7F6B] text-[#065F46] shadow-[0_0_14px_rgba(30,127,107,0.4)]',
  1024: 'bg-[#A7F3D0] border-[#1E7F6B] text-[#064E3B] shadow-[0_0_16px_rgba(30,127,107,0.5)]',
  2048: 'bg-[#FEF08A] border-[#1E242B] text-[#1E242B] ring-2 ring-[#B4690E]/50 shadow-[0_0_20px_rgba(245,158,11,0.6)]',
};

export function Battle2048Game({ room, state, onAction }: Battle2048GameProps) {
  const mySeat: 0 | 1 = room.mySeat === 1 ? 1 : 0;
  const oppSeat: 0 | 1 = mySeat === 0 ? 1 : 0;
  const isSolo = room.players.length <= 1;
  const isRobotMode = room.code === 'ROBOT';
  const myBoard = state.players[mySeat];
  const oppBoard = state.players[oppSeat];
  const opponent = room.players.find((p) => p.seat === oppSeat);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const prevGridRef = useRef<number[][] | null>(null);
  const prevMovesRef = useRef<number>(myBoard.moves);
  const prevScoreRef = useRef<number>(myBoard.score);
  const prevHighestTileRef = useRef<number>(myBoard.highestTile);

  const cellAnimMap = useMemo(() => {
    const prev = prevGridRef.current;
    const anims: Record<string, 'pop' | 'merge' | ''> = {};
    for (let r = 0; r < myBoard.grid.length; r++) {
      for (let c = 0; c < myBoard.grid[r].length; c++) {
        const curVal = myBoard.grid[r][c];
        const prevVal = prev?.[r]?.[c] ?? 0;
        if (curVal > 0 && prev) {
          if (prevVal === 0) {
            anims[`${r}-${c}`] = 'pop';
          } else if (curVal > prevVal) {
            anims[`${r}-${c}`] = 'merge';
          }
        }
      }
    }
    return anims;
  }, [myBoard.grid]);

  useEffect(() => {
    let timerId: number | null = null;
    if (myBoard.moves > prevMovesRef.current && !state.finished) {
      const merged = myBoard.score > prevScoreRef.current;
      const crossedMilestone =
        myBoard.highestTile >= 128 && myBoard.highestTile > prevHighestTileRef.current;

      if (crossedMilestone) {
        soundEngine.playHighTile();
        if (myBoard.highestTile >= 512) {
          soundEngine.playFireWhoosh();
        }
      } else if (merged) {
        soundEngine.playTileSlide();
        soundEngine.playMatchPop();
      } else {
        soundEngine.playTileSlide();
        timerId = window.setTimeout(() => {
          soundEngine.playBubblePop();
        }, 55);
      }
    }

    prevMovesRef.current = myBoard.moves;
    prevScoreRef.current = myBoard.score;
    prevHighestTileRef.current = myBoard.highestTile;
    prevGridRef.current = myBoard.grid.map((row) => [...row]);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [myBoard.grid, myBoard.highestTile, myBoard.moves, myBoard.score, state.finished]);

  const canPlay = room.status === 'playing' && !state.finished && !myBoard.gameOver;

  const sendMove = useCallback(
    (direction: 'up' | 'down' | 'left' | 'right') => {
      if (!canPlay) return;
      onAction('swipe', { direction });
    },
    [canPlay, onAction]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!canPlay || e.repeat) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') sendMove('up');
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') sendMove('down');
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') sendMove('left');
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') sendMove('right');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canPlay, sendMove]);

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="2048"
      className={isSolo ? 'max-w-lg mx-auto' : 'grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start'}
    >
      <div className={`${isSolo ? '' : 'lg:col-span-7 '}paper-card bg-graph-sheet p-4 sm:p-6 space-y-4 sm:space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">
              {isSolo ? 'Solo Graph-Paper 2048' : 'Your Graph-Paper Grid'}
            </h2>
            <p className="text-xs text-[#4F5965]">Arrow keys, WASD, or swipe across the sheet to slide numbered tiles.</p>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-right tabular-nums shadow-[2px_3px_0px_rgba(30,36,43,0.12)]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5B6472]">Score</div>
            <div key={`2048-my-${myBoard.score}`} className="font-display text-2xl font-bold text-[#1D63B8] animate-score-bump">
              {myBoard.score}
            </div>
          </div>
        </div>

        <div
          onPointerDown={(e) => {
            touchStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              sendMove(dx > 0 ? 'right' : 'left');
            } else {
              sendMove(dy > 0 ? 'down' : 'up');
            }
          }}
          onPointerCancel={() => {
            touchStartRef.current = null;
          }}
          className="w-full max-w-sm mx-auto p-3 rounded-2xl bg-[#EFE4CC] border-2 border-[#1E242B] shadow-[3px_4px_0px_rgba(30,36,43,0.16)] touch-none select-none"
        >
          <div className="grid grid-cols-4 gap-2.5">
            {myBoard.grid.flatMap((row, r) =>
              row.map((val, c) => {
                const animType = cellAnimMap[`${r}-${c}`];
                const animClass =
                  animType === 'merge'
                    ? 'animate-tile-merge'
                    : animType === 'pop'
                      ? 'animate-tile-pop'
                      : '';
                return (
                  <div
                    key={`${r}-${c}-${animType ? myBoard.moves : 'idle'}`}
                    className={`aspect-square rounded-xl border-2 flex items-center justify-center font-display font-bold tabular-nums transition-colors duration-150 ${
                      val >= 1024 ? 'text-xl sm:text-2xl' : val >= 128 ? 'text-2xl sm:text-3xl' : 'text-3xl'
                    } ${TILE_PAPER_STYLES[val] || TILE_PAPER_STYLES[2048]} ${animClass}`}
                  >
                    {val > 0 ? val : ''}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-4 max-w-sm mx-auto">
          <div className="grid grid-cols-3 gap-1.5 w-[144px]">
            <div />
            <button
              type="button"
              disabled={!canPlay}
              onClick={() => sendMove('up')}
              aria-label="Slide Up"
              className="paper-btn fantasy-btn-glow min-h-[44px] min-w-[44px] bg-[#FFFDF9] flex items-center justify-center text-[#1E242B] disabled:opacity-40 cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              disabled={!canPlay}
              onClick={() => sendMove('left')}
              aria-label="Slide Left"
              className="paper-btn fantasy-btn-glow min-h-[44px] min-w-[44px] bg-[#FFFDF9] flex items-center justify-center text-[#1E242B] disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canPlay}
              onClick={() => sendMove('down')}
              aria-label="Slide Down"
              className="paper-btn fantasy-btn-glow min-h-[44px] min-w-[44px] bg-[#FFFDF9] flex items-center justify-center text-[#1E242B] disabled:opacity-40 cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canPlay}
              onClick={() => sendMove('right')}
              aria-label="Slide Right"
              className="paper-btn fantasy-btn-glow min-h-[44px] min-w-[44px] bg-[#FFFDF9] flex items-center justify-center text-[#1E242B] disabled:opacity-40 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {canPlay ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playConfirm();
                onAction('finish');
              }}
              className="paper-btn fantasy-btn-glow px-4 py-2.5 bg-[#F7F0E1] hover:bg-[#FCE7F3] text-[#1E242B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer min-h-[44px]"
            >
              <Flag className="w-3.5 h-3.5 text-[#BE123C]" />
              <span>Finish &amp; Save Score</span>
            </button>
          ) : (
            <div className="text-xs font-bold text-[#1E7F6B]">
              {myBoard.gameOver ? 'Your sheet is locked!' : 'Match Complete'}
            </div>
          )}
        </div>
      </div>

      {!isSolo && (
        <div className="lg:col-span-5 paper-card p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1E242B]/15 pb-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-[#1E242B] flex flex-wrap items-center gap-2">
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
                <span>{opponent?.name || 'Opponent'}&apos;s Sheet</span>
                {opponent?.isFounder && <FounderBadge label={opponent.founderBadge} size="xs" compact />}
              </h3>
              <p className="text-xs text-[#5B6472]">
                {oppBoard.gameOver
                  ? 'Sheet locked'
                  : isRobotMode || opponent?.isBot
                    ? 'Offline AI'
                    : 'Live sliding tiles'}{' '}
                · {oppBoard.moves} moves
              </p>
            </div>
            <div key={`2048-opp-${oppBoard.score}`} className="font-display text-2xl font-bold text-[#BE123C] tabular-nums animate-score-bump">
              {oppBoard.score}
            </div>
          </div>

          <div className="w-full max-w-[260px] mx-auto p-2.5 rounded-xl bg-[#F1E8D5] border border-[#1E242B]/60">
            <div className="grid grid-cols-4 gap-1.5">
              {oppBoard.grid.flatMap((row, r) =>
                row.map((val, c) => (
                  <div
                    key={`${r}-${c}`}
                    className={`aspect-square rounded-lg border flex items-center justify-center font-display text-base font-bold tabular-nums transition-colors duration-150 ${
                      TILE_PAPER_STYLES[val] || TILE_PAPER_STYLES[2048]
                    }`}
                  >
                    {val > 0 ? val : ''}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
