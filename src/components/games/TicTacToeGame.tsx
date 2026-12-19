import { useEffect, useRef } from 'react';
import type { RoomViewState, TicTacToeViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { FounderBadge } from '../FounderBadge.tsx';

interface TicTacToeGameProps {
  room: RoomViewState;
  state: TicTacToeViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

const CELL_CENTERS: { x: number; y: number }[] = [
  { x: 50, y: 50 },
  { x: 150, y: 50 },
  { x: 250, y: 50 },
  { x: 50, y: 150 },
  { x: 150, y: 150 },
  { x: 250, y: 150 },
  { x: 50, y: 250 },
  { x: 150, y: 250 },
  { x: 250, y: 250 },
];

export function TicTacToeGame({ room, state, onAction }: TicTacToeGameProps) {
  const isLocalPassAndPlay = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const isRobotMode = room.code === 'ROBOT';
  const mySeat = isLocalPassAndPlay ? state.turnSeat : (room.mySeat ?? 0);
  const isMyTurn = room.status === 'playing' && state.turnSeat === mySeat;
  const p1 = room.players[0];
  const p2 = room.players[1];
  const activePlayer = state.turnSeat === 0 ? p1 : p2;
  const winnerPlayer = state.winnerSeat === 0 ? p1 : p2;
  const mySymbol = mySeat === 0 ? 'X' : 'O';
  const prevBoardRef = useRef<Array<'X' | 'O' | null> | null>(null);
  const localCellRef = useRef<number | null>(null);

  useEffect(() => {
    const prev = prevBoardRef.current;
    if (prev) {
      for (let i = 0; i < state.board.length; i++) {
        if (prev[i] === null && state.board[i] !== null) {
          if (localCellRef.current === i) {
            localCellRef.current = null;
          } else {
            soundEngine.playTap();
          }
        }
      }
    }
    prevBoardRef.current = [...state.board];
  }, [state.board]);

  const handleCell = (index: number) => {
    if (!isMyTurn || state.board[index] !== null) return;
    localCellRef.current = index;
    soundEngine.playTap();
    onAction('move', { cellIndex: index });
  };

  const winStart = state.winningLine ? CELL_CENTERS[state.winningLine[0]] : null;
  const winEnd = state.winningLine ? CELL_CENTERS[state.winningLine[2]] : null;

  const statusText =
    room.status === 'finished'
      ? state.isDraw
        ? 'Drawn on Paper!'
        : !isLocalPassAndPlay && state.winnerSeat === (room.mySeat ?? 0)
          ? 'You Win!'
          : `${winnerPlayer?.name || 'Opponent'} Wins!`
      : isLocalPassAndPlay
        ? `${activePlayer?.name || `Player ${state.turnSeat + 1}`}'s Turn (${mySymbol})`
        : isMyTurn
          ? `Your Turn (${mySymbol})`
          : isRobotMode || p2?.isBot
            ? 'DotBot Thinking...'
            : 'Opponent Sketching...';

  return (
    <div className="paper-card bg-notebook-sheet p-4 sm:p-7 flex flex-col items-center gap-4 sm:gap-6">
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-5 text-xs sm:text-sm">
        <div
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border-2 font-semibold transition-colors inline-flex items-center gap-1.5 ${
            state.turnSeat === 0 && room.status === 'playing'
              ? 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
              : 'bg-[#FFFDF9] border-[#1E242B]/30 text-[#4F5965]'
          }`}
        >
          <span>{p1?.name || 'Player 1'} · X</span>
          {p1?.isFounder && <FounderBadge label={p1.founderBadge} size="xs" compact />}
        </div>

        <div
          key={`${room.status}-${state.turnSeat}`}
          className="font-display text-base sm:text-lg font-bold text-[#1E242B] animate-turn-pop text-center"
        >
          {statusText}
        </div>

        <div
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border-2 font-semibold transition-colors inline-flex items-center gap-1.5 ${
            state.turnSeat === 1 && room.status === 'playing'
              ? 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
              : 'bg-[#FFFDF9] border-[#1E242B]/30 text-[#4F5965]'
          }`}
        >
          <span>{p2?.name || 'Player 2'} · O</span>
          {p2?.isFounder && <FounderBadge label={p2.founderBadge} size="xs" compact />}
        </div>
      </div>

      <div className="relative w-[min(82vw,20rem)] aspect-square">
        <svg viewBox="0 0 300 300" className="w-full h-full" fill="none">
          <path d="M100 12 Q98 150 99 288" stroke="#1E242B" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M200 12 Q202 150 201 288" stroke="#1E242B" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 100 Q150 98 288 99" stroke="#1E242B" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 200 Q150 202 288 201" stroke="#1E242B" strokeWidth="3.5" strokeLinecap="round" />

          {state.board.map((cell, idx) => {
            const center = CELL_CENTERS[idx];
            const isWinningCell = state.winningLine?.includes(idx);
            if (cell === 'X') {
              return (
                <g key={`${idx}-X`}>
                  <path
                    pathLength={100}
                    d={`M${center.x - 24} ${center.y - 23} Q${center.x + 1} ${center.y - 2} ${center.x + 24} ${center.y + 24}`}
                    stroke="#1D63B8"
                    strokeWidth={isWinningCell ? '6' : '5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                  />
                  <path
                    pathLength={100}
                    d={`M${center.x + 24} ${center.y - 24} Q${center.x - 1} ${center.y + 2} ${center.x - 24} ${center.y + 24}`}
                    stroke="#1D63B8"
                    strokeWidth={isWinningCell ? '6' : '5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                    style={{ animationDelay: '130ms' }}
                  />
                </g>
              );
            }
            if (cell === 'O') {
              return (
                <path
                  key={`${idx}-O`}
                  pathLength={100}
                  d={`M${center.x} ${center.y - 25} C${center.x + 15} ${center.y - 25} ${center.x + 26} ${center.y - 13} ${center.x + 25} ${center.y + 1} C${center.x + 24} ${center.y + 16} ${center.x + 13} ${center.y + 26} ${center.x - 1} ${center.y + 25} C${center.x - 16} ${center.y + 24} ${center.x - 26} ${center.y + 12} ${center.x - 25} ${center.y - 1} C${center.x - 24} ${center.y - 15} ${center.x - 12} ${center.y - 25} ${center.x + 1} ${center.y - 24}`}
                  stroke="#BE123C"
                  strokeWidth={isWinningCell ? '6' : '5'}
                  strokeLinecap="round"
                  className="animate-stroke-draw"
                />
              );
            }
            return null;
          })}

          {winStart && winEnd && (
            <path
              pathLength={100}
              d={`M${winStart.x} ${winStart.y} Q${(winStart.x + winEnd.x) / 2 + 2} ${(winStart.y + winEnd.y) / 2 - 2} ${winEnd.x} ${winEnd.y}`}
              stroke="#1E7F6B"
              strokeWidth="6.5"
              strokeLinecap="round"
              className="animate-stroke-draw"
              style={{ animationDelay: '120ms' }}
            />
          )}
        </svg>

        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
          {state.board.map((cell, idx) => {
            const clickable = isMyTurn && cell === null;
            return (
              <button
                key={idx}
                type="button"
                disabled={!clickable}
                onClick={() => handleCell(idx)}
                aria-label={`Row ${Math.floor(idx / 3) + 1} Column ${(idx % 3) + 1}`}
                className={`w-full h-full rounded-xl transition-colors ${
                  clickable ? 'hover:bg-[#1D63B8]/10 cursor-pointer' : 'cursor-default'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
