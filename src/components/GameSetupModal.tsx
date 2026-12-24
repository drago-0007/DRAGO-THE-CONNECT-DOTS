import React, { useEffect, useState } from 'react';
import { Bot, ChevronDown, ChevronUp, Grid3X3, Users, Wifi, WifiOff, X } from 'lucide-react';
import type {
  DotBotDifficulty,
  DotsPlayerCount,
  DotsSize,
  GameId,
  GameMetadata,
  PlayMode,
  RoomOptions,
} from '../../shared/types.ts';
import { GameIllustration } from './PaperIllustrations.tsx';

export const DOTS_SIZE_OPTIONS: Array<{ value: DotsSize; label: string; grid: string }> = [
  { value: 50, label: '50 Dots', grid: '10×5' },
  { value: 100, label: '100 Dots', grid: '10×10' },
  { value: 150, label: '150 Dots', grid: '15×10' },
  { value: 200, label: '200 Dots', grid: '20×10' },
  { value: 250, label: '250 Dots', grid: '25×10' },
  { value: 300, label: '300 Dots', grid: '20×15' },
];

const PLAYER_COUNTS: DotsPlayerCount[] = [2, 3, 4];

const DIFFICULTIES: Array<{ value: DotBotDifficulty; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Hard' },
  { value: 'expert', label: 'Expert' },
];

export interface GameSetupModalProps {
  game: GameMetadata;
  initialDotsSize?: DotsSize;
  initialPlayerCount?: DotsPlayerCount;
  initialDifficulty?: DotBotDifficulty;
  initialMemorySize?: 16 | 24;
  onClose: () => void;
  onStartMode: (gameId: GameId, mode: PlayMode, options: RoomOptions) => void;
}

function getOfflineSubtitle(gameId: GameId, playerCount: DotsPlayerCount): string {
  if (gameId === 'dotsandboxes') {
    return `${playerCount}-player local Pass & Play • No internet required`;
  }
  if (gameId === '2048') {
    return 'Solo score race • No internet required';
  }
  if (gameId === 'movies') {
    return 'Solo Kollywood quiz • No internet required';
  }
  if (gameId === 'bingo') {
    return 'Solo 5×5 caller card • No internet required';
  }
  return '2-player Pass & Play on one device • No internet';
}

function getRobotSubtitle(gameId: GameId): string {
  if (gameId === 'dotsandboxes') {
    return 'Offline match against DotBot AI • Choose difficulty';
  }
  if (gameId === '2048') {
    return 'Offline score race against DotBot AI';
  }
  if (gameId === 'movies') {
    return 'Offline timed quiz against DotBot AI';
  }
  if (gameId === 'bingo') {
    return 'Offline 5×5 race against DotBot AI';
  }
  return 'Offline match against DotBot AI • No internet';
}

export const GameSetupModal: React.FC<GameSetupModalProps> = ({
  game,
  initialDotsSize = 100,
  initialPlayerCount = 2,
  initialDifficulty = 'normal',
  initialMemorySize = 16,
  onClose,
  onStartMode,
}) => {
  const [dotsSize, setDotsSize] = useState<DotsSize>(initialDotsSize);
  const [playerCount, setPlayerCount] = useState<DotsPlayerCount>(initialPlayerCount);
  const [botDifficulty, setBotDifficulty] = useState<DotBotDifficulty>(initialDifficulty);
  const [memorySize, setMemorySize] = useState<16 | 24>(initialMemorySize);
  const [showRobotPicker, setShowRobotPicker] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const buildOptions = (mode: PlayMode): RoomOptions => {
    const opts: RoomOptions = {
      playMode: mode,
      vsBot: mode === 'robot',
    };
    if (game.id === 'dotsandboxes') {
      opts.dotsSize = dotsSize;
      opts.playerCount = playerCount;
      if (mode === 'robot') {
        opts.botDifficulty = botDifficulty;
      }
    } else if (game.id === 'memory') {
      opts.memorySize = memorySize;
    } else if (mode === 'robot') {
      opts.botDifficulty = botDifficulty;
    }
    return opts;
  };

  const handleLaunch = (mode: PlayMode) => {
    onStartMode(game.id, mode, buildOptions(mode));
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-slate-950/82 backdrop-blur-[6px] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-setup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-slate-400/30 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        style={{ backgroundColor: 'rgba(11, 18, 32, 0.96)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-slate-700/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-12 rounded-2xl border border-slate-600/80 bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center">
              <GameIllustration type={game.id} className="w-full h-full" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-cyan-300">
                {game.category}
              </div>
              <h2
                id="game-setup-title"
                className="font-display text-lg sm:text-xl font-bold text-white leading-tight truncate"
              >
                {game.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            data-glass-surface="approved"
            data-glass-profile="compact-control"
            onClick={onClose}
            aria-label="Close setup"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 border border-slate-600/80 text-slate-200 hover:bg-slate-700 hover:text-white flex items-center justify-center shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto inner-scroll-contain">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {game.subtitle}
          </p>

          {/* GAME-SPECIFIC SETTINGS ONLY */}
          {game.id === 'dotsandboxes' && (
            <div className="space-y-3 rounded-2xl border border-slate-700/80 bg-slate-900/90 p-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300 mb-2">
                  <Grid3X3 className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Dot Count (50–300)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {DOTS_SIZE_OPTIONS.map((opt) => {
                    const active = dotsSize === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDotsSize(opt.value)}
                        className={`min-h-[44px] rounded-xl border px-2 py-1.5 text-center transition ${
                          active
                            ? 'bg-cyan-500/25 border-cyan-400 text-white shadow-[0_0_0_1px_rgba(34,211,238,0.4)]'
                            : 'bg-slate-800 border-slate-600/80 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{opt.label}</div>
                        <div className="text-[10px] text-slate-300">{opt.grid}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                    <Users className="w-3.5 h-3.5 text-violet-300" />
                    <span>Players</span>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Offline, Robot &amp; Online Rooms • Direct P2P is 2P
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PLAYER_COUNTS.map((count) => {
                    const active = playerCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setPlayerCount(count)}
                        className={`min-h-[44px] rounded-xl border px-2 py-1.5 text-xs font-bold transition ${
                          active
                            ? 'bg-violet-500/30 border-violet-400 text-white'
                            : 'bg-slate-800 border-slate-600/80 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {count} Players
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {game.id === 'memory' && (
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300 mb-2">
                <Grid3X3 className="w-3.5 h-3.5 text-cyan-300" />
                <span>Card Grid Size</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([16, 24] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setMemorySize(sz)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      memorySize === sz
                        ? 'bg-cyan-500/25 border-cyan-400 text-white'
                        : 'bg-slate-800 border-slate-600/80 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {sz} Cards ({sz / 2} Pairs)
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* STANDARD 3-MODE LAUNCH BUTTONS */}
          <div className="space-y-2.5">
            {/* 1. PLAY OFFLINE */}
            <button
              type="button"
              data-glass-surface="approved"
              data-glass-profile="modal-button"
              onClick={() => handleLaunch('offline')}
              className="w-full min-h-[56px] rounded-2xl border border-emerald-400/50 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-3 flex items-center gap-3 text-left transition shadow-lg"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-950/50 border border-emerald-300/40 flex items-center justify-center shrink-0">
                <WifiOff className="w-4 h-4 text-emerald-100" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold tracking-wide uppercase">
                  Play Offline
                </div>
                <div className="text-[11px] text-emerald-100/90 leading-snug">
                  {getOfflineSubtitle(game.id, playerCount)}
                </div>
              </div>
            </button>

            {/* 2. PLAY WITH ROBOT (100% offline, never online!) */}
            <div className="rounded-2xl border border-violet-400/50 bg-slate-900 overflow-hidden">
              <div className="flex items-stretch">
                <button
                  type="button"
                  data-glass-surface="approved"
                  data-glass-profile="modal-button"
                  onClick={() => handleLaunch('robot')}
                  className="flex-1 min-h-[56px] bg-violet-600 hover:bg-violet-500 text-white px-4 py-3 flex items-center gap-3 text-left transition"
                >
                  <div className="w-9 h-9 rounded-xl bg-violet-950/50 border border-violet-300/40 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-violet-100" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold tracking-wide uppercase">
                      Play With Robot
                    </div>
                    <div className="text-[11px] text-violet-100/90 leading-snug">
                      {getRobotSubtitle(game.id)}
                    </div>
                  </div>
                </button>
                {game.id === 'dotsandboxes' && (
                  <button
                    type="button"
                    onClick={() => setShowRobotPicker((prev) => !prev)}
                    aria-label="Toggle robot difficulty"
                    className="min-w-[48px] bg-violet-700 hover:bg-violet-600 border-l border-violet-400/40 text-white flex items-center justify-center transition"
                  >
                    {showRobotPicker ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>

              {game.id === 'dotsandboxes' && showRobotPicker && (
                <div className="p-3 border-t border-slate-700 bg-slate-900/95">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    DotBot Difficulty (Offline Only)
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => setBotDifficulty(d.value)}
                        className={`min-h-[40px] rounded-lg border text-xs font-bold transition ${
                          botDifficulty === d.value
                            ? 'bg-violet-500/35 border-violet-300 text-white'
                            : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 3. PLAY MULTIPLAYER (Real humans via Direct WebRTC P2P & Wi-Fi LAN) */}
            <button
              type="button"
              data-glass-surface="approved"
              data-glass-profile="modal-button"
              onClick={() => handleLaunch('multiplayer')}
              className="w-full min-h-[56px] rounded-2xl border border-blue-400/50 bg-blue-600 hover:bg-blue-500 text-white px-4 py-3 flex items-center gap-3 text-left transition shadow-lg"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-950/50 border border-blue-300/40 flex items-center justify-center shrink-0">
                <Wifi className="w-4 h-4 text-blue-100" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold tracking-wide uppercase">
                  Play Multiplayer
                </div>
                <div className="text-[11px] text-blue-100/90 leading-snug">
                  {game.maxPlayers === 4
                    ? 'Real humans • Online Rooms (2–4P) & Direct P2P (2P)'
                    : 'Real humans • Online 2P Rooms & Direct P2P'}
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
