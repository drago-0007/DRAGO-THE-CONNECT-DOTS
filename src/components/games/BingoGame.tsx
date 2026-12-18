import { Trophy } from 'lucide-react';
import type { BingoViewState, RoomViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';

interface BingoGameProps {
  room: RoomViewState;
  state: BingoViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

const LETTERS = ['B', 'I', 'N', 'G', 'O'];

export function BingoGame({ room, state, onAction }: BingoGameProps) {
  const mySeat = room.mySeat ?? 0;
  const opponent = room.players.find((p) => p.seat !== mySeat);

  const handleClaim = () => {
    if (room.status !== 'playing') return;
    soundEngine.playReveal();
    onAction('claimBingo');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 paper-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#1E242B]">Your Paper BINGO Card</h2>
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
                    className={`relative aspect-square flex items-center justify-center font-display text-xl sm:text-2xl font-bold tabular-nums ${
                      isWinCell ? 'bg-[#FEF3C7]' : 'bg-[#FFFDF9]'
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
          <div className="text-center text-xs font-bold text-[#BE123C]">{state.falseClaimMessage}</div>
        )}

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={room.status !== 'playing'}
            onClick={handleClaim}
            className="paper-btn px-6 py-3 bg-[#1E7F6B] hover:bg-[#176857] disabled:opacity-45 text-[#FFFDF9] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer min-h-[46px]"
          >
            <Trophy className="w-4 h-4" />
            <span>Claim BINGO!</span>
          </button>
        </div>
      </div>

      <div className="lg:col-span-5 paper-card bg-notebook-sheet p-5 sm:p-6 space-y-5">
        <div className="pl-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1E242B]/15 pb-3">
            <h3 className="font-display text-2xl font-bold text-[#1E242B]">Number Caller Slip</h3>
            <span className="text-xs font-bold text-[#5B6472] tabular-nums">
              {state.calledNumbers.length} / 75 Drawn
            </span>
          </div>

          <div className="paper-card-soft p-5 text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Latest Drawn Number</div>
            <div className="font-display text-6xl font-bold text-[#BE123C] tabular-nums mt-1">
              {state.lastCalled ?? '--'}
            </div>
          </div>

          {opponent && (
            <div className="text-xs font-semibold text-[#4F5965] flex justify-between px-1">
              <span>{opponent.name} marked squares:</span>
              <span className="font-bold text-[#1E242B] tabular-nums">{state.opponentMarkedCount} / 25</span>
            </div>
          )}

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472] mb-2">Drawn History</div>
            <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto">
              {[...state.calledNumbers].reverse().map((n) => (
                <span
                  key={n}
                  className="w-9 h-9 rounded-full bg-[#FFFDF9] border border-[#1E242B]/60 flex items-center justify-center font-display text-base font-bold text-[#1E242B] tabular-nums"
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
