import { useEffect, useRef } from 'react';
import type { GameColorSettings, RoomViewState, TicTacToeViewState } from '../../../shared/types.ts';
import { DEFAULT_GAME_COLORS, hexToRgba, isDarkColor, sanitizeGameColors } from '../../utils/gameColors.ts';
import { soundEngine } from '../../utils/sound.ts';
import { FounderBadge } from '../FounderBadge.tsx';
import {
  BlackFirePhotoFrame,
  resolveFounderBorderTier,
} from '../BlackFireBorder.tsx';

interface TicTacToeGameProps {
  room: RoomViewState;
  state: TicTacToeViewState;
  gameColors?: GameColorSettings;
  founderEffectsEnabled?: boolean;
  animationsEnabled?: boolean;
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

export function TicTacToeGame({
  room,
  state,
  gameColors,
  founderEffectsEnabled = true,
  animationsEnabled = true,
  onAction,
}: TicTacToeGameProps) {
  const colors = sanitizeGameColors(gameColors ?? DEFAULT_GAME_COLORS);
  const darkBoard = isDarkColor(colors.boardBackgroundColor);
  const isLocalPassAndPlay = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const isRobotMode = room.code === 'ROBOT';
  const mySeat = isLocalPassAndPlay ? state.turnSeat : (room.mySeat ?? 0);
  const isMyTurn = room.status === 'playing' && state.turnSeat === mySeat;
  const p1 = room.players[0];
  const p2 = room.players[1];
  // Gate strictly on each seat's server-verified isFounder flag so BOTH players
  // see the verified Founder's black-fire strokes (never allowing non-Founders to spoof).
  const p1FounderFx = Boolean(
    founderEffectsEnabled && p1?.isFounder && p1.founderEffectsEnabled !== false
  );
  const p2FounderFx = Boolean(
    founderEffectsEnabled && p2?.isFounder && p2.founderEffectsEnabled !== false
  );
  const hasFounderFxInMatch = p1FounderFx || p2FounderFx;
  const p1Tier = p1 ? resolveFounderBorderTier(p1) : null;
  const p2Tier = p2 ? resolveFounderBorderTier(p2) : null;
  const founderInkColor = darkBoard ? '#F5F0EE' : '#0B0608';
  const founderCrimson = '#DC2626';
  const xStrokeColor = p1FounderFx ? founderInkColor : colors.xColor;
  const oStrokeColor = p2FounderFx ? founderInkColor : colors.oColor;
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
          } else if (state.board[i] === 'X') {
            soundEngine.playXDraw();
          } else {
            soundEngine.playODraw();
          }
        }
      }
    }
    prevBoardRef.current = [...state.board];
  }, [state.board]);

  const handleCell = (index: number) => {
    if (!isMyTurn || state.board[index] !== null) return;
    localCellRef.current = index;
    if (mySymbol === 'X') {
      soundEngine.playXDraw();
    } else {
      soundEngine.playODraw();
    }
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
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="tictactoe"
      className={`rounded-2xl border-2 p-4 sm:p-7 flex flex-col items-center gap-4 sm:gap-6 shadow-md transition-colors ${
        hasFounderFxInMatch ? 'founder-aura-frame' : ''
      }`}
      style={{
        backgroundColor: colors.boardBackgroundColor,
        borderColor: colors.boardBorderColor,
        boxShadow: `0 10px 28px ${hexToRgba(colors.boardBorderColor, 0.16)}`,
      }}
    >
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-5 text-xs sm:text-sm">
        <div
          data-founder-seat={p1FounderFx ? 'true' : undefined}
          className={`px-3 sm:px-3.5 py-1.5 rounded-xl border-2 font-semibold transition-colors inline-flex items-center gap-2 ${
            p1FounderFx ? 'bg-[#0B0608] text-white border-red-700/80' : ''
          } ${p1FounderFx && state.turnSeat === 0 && room.status === 'playing' ? 'bf-active-seat' : ''}`}
          style={
            p1FounderFx
              ? { borderColor: state.turnSeat === 0 && room.status === 'playing' ? '#EF4444' : 'rgba(185,28,28,0.62)' }
              : state.turnSeat === 0 && room.status === 'playing'
                ? {
                    backgroundColor: hexToRgba(colors.xColor, darkBoard ? 0.24 : 0.14),
                    borderColor: colors.xColor,
                    color: colors.xColor,
                    boxShadow: `0 0 12px ${hexToRgba(colors.xGlowColor, 0.35)}`,
                  }
                : {
                    backgroundColor: darkBoard ? 'rgba(255,255,255,0.06)' : '#FFFDF9',
                    borderColor: darkBoard ? 'rgba(255,255,255,0.2)' : 'rgba(30,36,43,0.3)',
                    color: darkBoard ? '#CBD5E1' : '#4F5965',
                  }
          }
        >
          {p1?.isFounder && (
            <BlackFirePhotoFrame
              name={p1.name}
              avatarUrl={p1.avatarUrl ?? 'preset:dragon-crimson'}
              avatarColor={p1.avatarColor || '#7F1D1D'}
              isFounder
              tier={p1Tier}
              size="xs"
              animationsEnabled={animationsEnabled}
              eager
            />
          )}
          <span className={p1FounderFx ? 'font-crest text-white' : undefined}>{p1?.name || 'Player 1'} · X</span>
          {p1?.isFounder && <FounderBadge label={p1.founderBadge} size="xs" compact />}
        </div>

        <div
          key={`${room.status}-${state.turnSeat}`}
          className={`text-base sm:text-lg font-bold animate-turn-pop text-center ${
            hasFounderFxInMatch ? 'font-crest tracking-wide' : 'font-display'
          }`}
          style={{
            color:
              room.status === 'finished' && !state.isDraw
                ? hasFounderFxInMatch && winnerPlayer?.isFounder
                  ? founderCrimson
                  : colors.winningColor
                : darkBoard
                  ? '#F8FAFC'
                  : '#1E242B',
          }}
        >
          {statusText}
        </div>

        <div
          data-founder-seat={p2FounderFx ? 'true' : undefined}
          className={`px-3 sm:px-3.5 py-1.5 rounded-xl border-2 font-semibold transition-colors inline-flex items-center gap-2 ${
            p2FounderFx ? 'bg-[#0B0608] text-white border-red-700/80' : ''
          } ${p2FounderFx && state.turnSeat === 1 && room.status === 'playing' ? 'bf-active-seat' : ''}`}
          style={
            p2FounderFx
              ? { borderColor: state.turnSeat === 1 && room.status === 'playing' ? '#EF4444' : 'rgba(185,28,28,0.62)' }
              : state.turnSeat === 1 && room.status === 'playing'
                ? {
                    backgroundColor: hexToRgba(colors.oColor, darkBoard ? 0.24 : 0.14),
                    borderColor: colors.oColor,
                    color: colors.oColor,
                    boxShadow: `0 0 12px ${hexToRgba(colors.oGlowColor, 0.35)}`,
                  }
                : {
                    backgroundColor: darkBoard ? 'rgba(255,255,255,0.06)' : '#FFFDF9',
                    borderColor: darkBoard ? 'rgba(255,255,255,0.2)' : 'rgba(30,36,43,0.3)',
                    color: darkBoard ? '#CBD5E1' : '#4F5965',
                  }
          }
        >
          {p2?.isFounder && (
            <BlackFirePhotoFrame
              name={p2.name}
              avatarUrl={p2.avatarUrl ?? 'preset:dragon-crimson'}
              avatarColor={p2.avatarColor || '#7F1D1D'}
              isFounder
              tier={p2Tier}
              size="xs"
              animationsEnabled={animationsEnabled}
              eager
            />
          )}
          <span className={p2FounderFx ? 'font-crest text-white' : undefined}>{p2?.name || 'Player 2'} · O</span>
          {p2?.isFounder && <FounderBadge label={p2.founderBadge} size="xs" compact />}
        </div>
      </div>

      <div className="relative w-[min(82vw,20rem)] aspect-square">
        <svg viewBox="0 0 300 300" className="w-full h-full" fill="none">
          <path d="M100 12 Q98 150 99 288" stroke={colors.boardBorderColor} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M200 12 Q202 150 201 288" stroke={colors.boardBorderColor} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 100 Q150 98 288 99" stroke={colors.boardBorderColor} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 200 Q150 202 288 201" stroke={colors.boardBorderColor} strokeWidth="3.5" strokeLinecap="round" />

          {state.board.map((cell, idx) => {
            const center = CELL_CENTERS[idx];
            const isWinningCell = state.winningLine?.includes(idx);
            if (cell === 'X') {
              const xGlow = p1FounderFx ? founderCrimson : colors.xGlowColor;
              return (
                <g
                  key={`${idx}-X`}
                  className={p1FounderFx ? 'founder-symbol-glow' : undefined}
                  data-founder-ink={p1FounderFx ? 'true' : undefined}
                >
                  {/* Layered halo matches feDropShadow glow with compositor-fast vector rendering */}
                  <path
                    pathLength={100}
                    d={`M${center.x - 24} ${center.y - 23} Q${center.x + 1} ${center.y - 2} ${center.x + 24} ${center.y + 24}`}
                    stroke={xGlow}
                    strokeOpacity="0.34"
                    strokeWidth={isWinningCell ? '13.5' : '11.5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                  />
                  <path
                    pathLength={100}
                    d={`M${center.x + 24} ${center.y - 24} Q${center.x - 1} ${center.y + 2} ${center.x - 24} ${center.y + 24}`}
                    stroke={xGlow}
                    strokeOpacity="0.34"
                    strokeWidth={isWinningCell ? '13.5' : '11.5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                    style={{ animationDelay: '130ms' }}
                  />
                  <path
                    pathLength={100}
                    d={`M${center.x - 24} ${center.y - 23} Q${center.x + 1} ${center.y - 2} ${center.x + 24} ${center.y + 24}`}
                    stroke={xStrokeColor}
                    strokeWidth={isWinningCell ? '6.5' : '5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                  />
                  <path
                    pathLength={100}
                    d={`M${center.x + 24} ${center.y - 24} Q${center.x - 1} ${center.y + 2} ${center.x - 24} ${center.y + 24}`}
                    stroke={xStrokeColor}
                    strokeWidth={isWinningCell ? '6.5' : '5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                    style={{ animationDelay: '130ms' }}
                  />
                  {p1FounderFx && (
                    <>
                      <path
                        pathLength={100}
                        d={`M${center.x - 22} ${center.y - 25} Q${center.x + 3} ${center.y - 1} ${center.x + 26} ${center.y + 22}`}
                        stroke={founderCrimson}
                        strokeOpacity="0.78"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        className="animate-stroke-draw"
                        style={{ animationDelay: '80ms' }}
                      />
                      <path
                        pathLength={100}
                        d={`M${center.x + 26} ${center.y - 22} Q${center.x - 3} ${center.y + 2} ${center.x - 22} ${center.y + 26}`}
                        stroke={founderCrimson}
                        strokeOpacity="0.65"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        className="animate-stroke-draw"
                        style={{ animationDelay: '150ms' }}
                      />
                      <circle
                        cx={center.x}
                        cy={center.y}
                        r="31"
                        stroke="#090507"
                        strokeOpacity="0.48"
                        strokeWidth="1.6"
                        strokeDasharray="10 6"
                      />
                      <circle
                        cx={center.x}
                        cy={center.y}
                        r="31"
                        stroke="#DC2626"
                        strokeOpacity={isWinningCell ? '0.92' : '0.62'}
                        strokeWidth={isWinningCell ? '2' : '1.4'}
                        strokeDasharray="4 12"
                      />
                    </>
                  )}
                </g>
              );
            }
            if (cell === 'O') {
              const oGlow = p2FounderFx ? founderCrimson : colors.oGlowColor;
              return (
                <g
                  key={`${idx}-O`}
                  className={p2FounderFx ? 'founder-symbol-glow' : undefined}
                  data-founder-ink={p2FounderFx ? 'true' : undefined}
                >
                  <path
                    pathLength={100}
                    d={`M${center.x} ${center.y - 25} C${center.x + 15} ${center.y - 25} ${center.x + 26} ${center.y - 13} ${center.x + 25} ${center.y + 1} C${center.x + 24} ${center.y + 16} ${center.x + 13} ${center.y + 26} ${center.x - 1} ${center.y + 25} C${center.x - 16} ${center.y + 24} ${center.x - 26} ${center.y + 12} ${center.x - 25} ${center.y - 1} C${center.x - 24} ${center.y - 15} ${center.x - 12} ${center.y - 25} ${center.x + 1} ${center.y - 24}`}
                    stroke={oGlow}
                    strokeOpacity="0.34"
                    strokeWidth={isWinningCell ? '13.5' : '11.5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                  />
                  <path
                    pathLength={100}
                    d={`M${center.x} ${center.y - 25} C${center.x + 15} ${center.y - 25} ${center.x + 26} ${center.y - 13} ${center.x + 25} ${center.y + 1} C${center.x + 24} ${center.y + 16} ${center.x + 13} ${center.y + 26} ${center.x - 1} ${center.y + 25} C${center.x - 16} ${center.y + 24} ${center.x - 26} ${center.y + 12} ${center.x - 25} ${center.y - 1} C${center.x - 24} ${center.y - 15} ${center.x - 12} ${center.y - 25} ${center.x + 1} ${center.y - 24}`}
                    stroke={oStrokeColor}
                    strokeWidth={isWinningCell ? '6.5' : '5'}
                    strokeLinecap="round"
                    className="animate-stroke-draw"
                  />
                  {p2FounderFx && (
                    <>
                      <path
                        pathLength={100}
                        d={`M${center.x + 2} ${center.y - 26} C${center.x + 17} ${center.y - 24} ${center.x + 27} ${center.y - 11} ${center.x + 26} ${center.y + 3} C${center.x + 22} ${center.y + 17} ${center.x + 11} ${center.y + 27} ${center.x - 2} ${center.y + 26} C${center.x - 18} ${center.y + 23} ${center.x - 27} ${center.y + 10} ${center.x - 24} ${center.y - 3} C${center.x - 22} ${center.y - 17} ${center.x - 10} ${center.y - 26} ${center.x + 2} ${center.y - 25}`}
                        stroke={founderCrimson}
                        strokeOpacity="0.72"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        className="animate-stroke-draw"
                        style={{ animationDelay: '85ms' }}
                      />
                      <circle
                        cx={center.x}
                        cy={center.y}
                        r="31"
                        stroke="#090507"
                        strokeOpacity="0.48"
                        strokeWidth="1.6"
                        strokeDasharray="10 6"
                      />
                      <circle
                        cx={center.x}
                        cy={center.y}
                        r="31"
                        stroke="#DC2626"
                        strokeOpacity={isWinningCell ? '0.92' : '0.62'}
                        strokeWidth={isWinningCell ? '2' : '1.4'}
                        strokeDasharray="4 12"
                      />
                    </>
                  )}
                </g>
              );
            }
            return null;
          })}

          {winStart && winEnd && (() => {
            const founderWon = Boolean(
              (state.winnerSeat === 0 && p1FounderFx) ||
                (state.winnerSeat === 1 && p2FounderFx)
            );
            const winStroke = founderWon ? founderCrimson : colors.winningColor;
            const winPath = `M${winStart.x} ${winStart.y} Q${(winStart.x + winEnd.x) / 2 + 2} ${(winStart.y + winEnd.y) / 2 - 2} ${winEnd.x} ${winEnd.y}`;
            return (
              <g data-founder-win-line={founderWon ? 'true' : undefined}>
                <path
                  d={winPath}
                  stroke={founderWon ? '#090507' : winStroke}
                  strokeWidth={founderWon ? '14' : '15'}
                  strokeLinecap="round"
                  strokeOpacity={founderWon ? '0.62' : '0.28'}
                />
                <path
                  pathLength={100}
                  d={winPath}
                  stroke={winStroke}
                  strokeWidth="6"
                  strokeLinecap="round"
                  className="animate-stroke-draw"
                  style={{ animationDelay: '110ms' }}
                />
                {founderWon && (
                  <path
                    pathLength={100}
                    d={winPath}
                    stroke="#FCA5A5"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeDasharray="10 18"
                    className="bf-trail-tip-premium"
                  />
                )}
              </g>
            );
          })()}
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
                className={`w-full h-full rounded-xl transition-all duration-150 ${
                  clickable
                    ? 'hover:bg-black/5 hover:scale-[0.97] active:scale-95 cursor-pointer'
                    : 'cursor-default'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
