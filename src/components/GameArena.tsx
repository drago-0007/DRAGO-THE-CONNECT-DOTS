import { useState } from 'react';
import { Check, Copy, DoorOpen, RotateCcw, Trophy, Users } from 'lucide-react';
import { GAME_CATALOG, type RoomViewState, type UserSettings } from '../../shared/types.ts';
import { TicTacToeGame } from './games/TicTacToeGame.tsx';
import { SixDigitGame } from './games/SixDigitGame.tsx';
import { MemoryGame } from './games/MemoryGame.tsx';
import { Battle2048Game } from './games/Battle2048Game.tsx';
import { RpsGame } from './games/RpsGame.tsx';
import { DotsAndBoxesGame } from './games/DotsAndBoxesGame.tsx';
import { MovieBattleGame } from './games/MovieBattleGame.tsx';
import { BingoGame } from './games/BingoGame.tsx';
import { GameIllustration } from './PaperIllustrations.tsx';
import { PencilProgressIndicator, VictorySketchCelebration } from './PaperEffects.tsx';

interface GameArenaProps {
  room: RoomViewState;
  playerId: string;
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onAction: (type: string, data?: Record<string, unknown>) => void;
  onRematch: () => void;
  onLeave: () => void;
}

function resolveWinnerInfo(room: RoomViewState): { title: string; didWin: boolean } {
  const g = room.game;
  if (!g) return { title: 'Match Finished', didWin: false };

  const mySeat = room.mySeat;
  const p1 = room.players[0];
  const p2 = room.players[1];

  let winnerSeat: 0 | 1 | null = null;
  let isDraw = false;

  if (
    g.gameId === 'tictactoe' ||
    g.gameId === 'sixdigit' ||
    g.gameId === 'memory' ||
    g.gameId === '2048' ||
    g.gameId === 'dotsandboxes' ||
    g.gameId === 'movies'
  ) {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
  } else if (g.gameId === 'rps' || g.gameId === 'bingo') {
    winnerSeat = g.data.winnerSeat;
  }

  if (isDraw || winnerSeat === null) {
    return { title: 'Match Ended in a Draw!', didWin: false };
  }
  if (mySeat !== null && winnerSeat === mySeat) {
    return { title: 'You Won the Match!', didWin: true };
  }
  const winnerName = winnerSeat === 0 ? p1?.name : p2?.name;
  return { title: `${winnerName || 'Opponent'} Wins!`, didWin: false };
}

export function GameArena({
  room,
  playerId,
  settings,
  onUpdateSettings,
  onAction,
  onRematch,
  onLeave,
}: GameArenaProps) {
  const [copied, setCopied] = useState(false);

  const meta = GAME_CATALOG.find((g) => g.id === room.gameId);
  const p1 = room.players[0];
  const p2 = room.players[1];
  const mySeat = room.mySeat ?? 0;
  const myRematchVoted = room.rematchVotes[mySeat];

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  if (
    room.gameId === 'dotsandboxes' &&
    room.status !== 'waiting' &&
    room.game?.gameId === 'dotsandboxes'
  ) {
    return (
      <DotsAndBoxesGame
        room={room}
        playerId={playerId}
        state={room.game.data}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onAction={onAction}
        onRematch={onRematch}
        onLeave={onLeave}
      />
    );
  }

  const winnerSummary = resolveWinnerInfo(room);

  return (
    <div className="space-y-5 animate-paper-settle">
      {/* Notebook Room Header */}
      <div className="paper-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-16 h-11 rounded-lg overflow-hidden hidden sm:block shrink-0">
            <GameIllustration type={room.gameId} className="w-full h-full" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">
                {meta?.title || room.gameId}
              </h1>
              <span
                className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${
                  room.status === 'playing'
                    ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                    : room.status === 'waiting'
                      ? 'bg-[#FEF3C7] border-[#B4690E] text-[#B4690E]'
                      : 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
                }`}
              >
                {room.status === 'playing' ? 'Live Match' : room.status === 'waiting' ? 'Waiting' : 'Finished'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#4F5965] mt-1">
              <span>
                <strong className={p1?.connected ? 'text-[#1D63B8]' : 'text-[#5B6472]'}>
                  {p1?.name || 'Player 1'}
                </strong>{' '}
                vs{' '}
                <strong className={p2 ? (p2.connected ? 'text-[#BE123C]' : 'text-[#5B6472]') : 'text-[#5B6472]'}>
                  {p2 ? p2.name : 'Waiting for opponent...'}
                </strong>
              </span>
              {p2 && !p2.isBot && !p2.connected && (
                <span className="text-[#B4690E] font-semibold">· Opponent offline</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyCode}
            className="paper-btn px-3 py-2 bg-[#FFFDF9] hover:bg-[#F7F0E1] text-xs font-mono font-bold text-[#1E242B] flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            title="Copy Room Code"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#1E7F6B]" /> : <Copy className="w-3.5 h-3.5 text-[#1D63B8]" />}
            <span>CODE: {room.code}</span>
          </button>

          {room.status === 'finished' && (
            <button
              type="button"
              onClick={onRematch}
              disabled={myRematchVoted}
              className="paper-btn px-3.5 py-2 bg-[#1D63B8] hover:bg-[#175197] disabled:opacity-60 text-[#FFFDF9] text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{myRematchVoted ? 'Waiting Rematch...' : 'Rematch'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="paper-btn px-3.5 py-2 bg-[#F7F0E1] hover:bg-[#EFE4CC] text-[#1E242B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <DoorOpen className="w-3.5 h-3.5 text-[#BE123C]" />
            <span>Leave</span>
          </button>
        </div>
      </div>

      {/* Waiting Room Sheet with Pencil Drawing Indicator */}
      {room.status === 'waiting' && (
        <div className="paper-card bg-notebook-sheet p-8 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#DBEAFE] border-2 border-[#1E242B] flex items-center justify-center text-[#1D63B8]">
            <Users className="w-8 h-8" />
          </div>
          <h2 className="font-display text-3xl font-bold text-[#1E242B]">Waiting for Opponent to Join</h2>
          <p className="text-sm sm:text-base text-[#4F5965] max-w-md mx-auto">
            Share the room code below with a friend. As soon as they open your code, the game sheet begins automatically.
          </p>
          <div className="inline-flex items-center gap-3 px-6 py-3.5 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] shadow-[3px_4px_0px_rgba(30,36,43,0.14)]">
            <span className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.25em] text-[#1D63B8]">
              {room.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="paper-btn px-3 py-1.5 bg-[#1D63B8] text-[#FFFDF9] text-xs font-semibold cursor-pointer"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <PencilProgressIndicator label="Pencil ready for opponent..." />
        </div>
      )}

      {/* Finished Banner with Hand-Drawn Celebration */}
      {room.status === 'finished' && (
        <div className="paper-card p-4 sm:p-5 bg-[#FEF3C7]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-paper-settle">
          <div className="flex items-center gap-3">
            {winnerSummary.didWin ? (
              <VictorySketchCelebration className="w-24 h-12 shrink-0" />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] flex items-center justify-center text-[#B4690E] shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="font-display text-2xl font-bold text-[#1E242B]">{winnerSummary.title}</div>
              <div className="text-xs text-[#4F5965]">
                Score saved to your notebook history ledger. Ready for another round?
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onRematch}
            disabled={myRematchVoted}
            className="paper-btn px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] disabled:opacity-60 text-[#FFFDF9] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{myRematchVoted ? 'Voted for Rematch' : 'Play Rematch'}</span>
          </button>
        </div>
      )}

      {/* Active Game Sheet */}
      {room.status !== 'waiting' && room.game && (
        <div className="space-y-5">
          {room.game.gameId === 'tictactoe' && (
            <TicTacToeGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'sixdigit' && (
            <SixDigitGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'memory' && (
            <MemoryGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === '2048' && (
            <Battle2048Game room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'rps' && (
            <RpsGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'movies' && (
            <MovieBattleGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'bingo' && (
            <BingoGame room={room} state={room.game.data} onAction={onAction} />
          )}

          {meta && (
            <div className="paper-card-soft p-4 text-xs sm:text-sm text-[#4F5965] leading-relaxed">
              <strong className="font-display text-base text-[#1E242B]">Notebook Rules · {meta.title}:</strong>{' '}
              {meta.rules.join(' ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
