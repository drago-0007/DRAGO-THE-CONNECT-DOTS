import { useState } from 'react';
import { Bot, DoorOpen, Plus, Search, Users } from 'lucide-react';
import {
  GAME_CATALOG,
  type DotBotDifficulty,
  type DotsSize,
  type GameId,
  type OnlinePlayerSummary,
  type RoomOptions,
  type RoomSummary,
} from '../../shared/types.ts';
import { GameIllustration } from './PaperIllustrations.tsx';

interface RoomsViewProps {
  rooms: RoomSummary[];
  onlinePlayers: OnlinePlayerSummary[];
  currentPlayerId: string;
  queueStatus: { inQueue: boolean; gameId?: GameId | 'any' };
  onCreateRoom: (gameId: GameId, options: RoomOptions) => void;
  onJoinCode: (code: string) => void;
  onToggleQueue: (gameId: GameId) => void;
}

export function RoomsView({
  rooms,
  onlinePlayers,
  currentPlayerId,
  queueStatus,
  onCreateRoom,
  onJoinCode,
  onToggleQueue,
}: RoomsViewProps) {
  const [selectedGame, setSelectedGame] = useState<GameId>('dotsandboxes');
  const [dotsSize, setDotsSize] = useState<DotsSize>(50);
  const [difficulty, setDifficulty] = useState<DotBotDifficulty>('normal');
  const [joinCode, setJoinCode] = useState('');

  const selectedMeta = GAME_CATALOG.find((g) => g.id === selectedGame) || GAME_CATALOG[0];

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length >= 4) {
      onJoinCode(cleaned);
    }
  };

  return (
    <div className="space-y-6 animate-paper-settle">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Room Notebook Card */}
        <section className="lg:col-span-7 paper-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1E242B]/15">
            <div>
              <h1 className="font-display text-3xl font-bold text-[#1E242B]">Create or Match</h1>
              <p className="text-sm text-[#4F5965]">
                Open a room code for a friend, enter matchmaking, or practice against DotBot.
              </p>
            </div>
            <div className="w-24 h-16 shrink-0 rounded-lg overflow-hidden hidden sm:block">
              <GameIllustration type={selectedGame} className="w-full h-full" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {GAME_CATALOG.map((g) => {
              const active = selectedGame === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGame(g.id)}
                  className={`paper-btn px-3 py-2.5 text-left text-xs font-semibold cursor-pointer min-h-[46px] ${
                    active
                      ? 'bg-[#DBEAFE] border-[#1D63B8] text-[#1E242B]'
                      : 'bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#4F5965]'
                  }`}
                >
                  <div className="font-display text-base font-bold leading-tight">{g.title}</div>
                  <div className="text-[11px] text-[#5B6472] mt-0.5">{g.category}</div>
                </button>
              );
            })}
          </div>

          {selectedGame === 'dotsandboxes' && (
            <div className="paper-card-soft p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472] mb-2">Board Size</div>
                <div className="flex gap-2">
                  {([50, 100, 200] as DotsSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setDotsSize(sz)}
                      className={`paper-btn flex-1 py-2 text-xs font-bold cursor-pointer ${
                        dotsSize === sz
                          ? 'bg-[#1D63B8] text-[#FFFDF9]'
                          : 'bg-[#FFFDF9] text-[#1E242B]'
                      }`}
                    >
                      {sz} Dots
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472] mb-2">
                  DotBot Difficulty
                </div>
                <div className="flex gap-1.5">
                  {(['easy', 'normal', 'hard', 'expert'] as DotBotDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setDifficulty(diff)}
                      className={`paper-btn flex-1 py-2 text-[11px] font-bold capitalize cursor-pointer ${
                        difficulty === diff
                          ? 'bg-[#BE123C] text-[#FFFDF9]'
                          : 'bg-[#FFFDF9] text-[#1E242B]'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() =>
                onCreateRoom(selectedGame, {
                  vsBot: false,
                  dotsSize: selectedGame === 'dotsandboxes' ? dotsSize : undefined,
                })
              }
              className="paper-btn inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Create Multiplayer Room</span>
            </button>

            {selectedMeta.supportsBot && (
              <button
                type="button"
                onClick={() =>
                  onCreateRoom(selectedGame, {
                    vsBot: true,
                    botDifficulty: difficulty,
                    dotsSize: selectedGame === 'dotsandboxes' ? dotsSize : undefined,
                  })
                }
                className="paper-btn inline-flex items-center gap-2 px-4 py-2.5 bg-[#F7F0E1] hover:bg-[#EFE4CC] text-[#1E242B] text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                <Bot className="w-4 h-4 text-[#BE123C]" />
                <span>Play vs Bot</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleQueue(selectedGame)}
              className={`paper-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px] ${
                queueStatus.inQueue
                  ? 'bg-[#FEF3C7] text-[#B4690E] border-[#B4690E]'
                  : 'bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#1E242B]'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>{queueStatus.inQueue ? 'Leave Queue' : 'Find Opponent'}</span>
            </button>
          </div>
        </section>

        {/* Join by Code Notepad */}
        <section className="lg:col-span-5 paper-card bg-notebook-sheet p-6 flex flex-col justify-between gap-5">
          <div className="pl-4">
            <h2 className="font-display text-2xl font-bold text-[#1E242B]">Join with Room Code</h2>
            <p className="text-sm text-[#4F5965] mt-1">
              Got a 6-character code from a friend? Scribble it below to hop straight onto their sheet.
            </p>
            <form onSubmit={handleJoin} className="mt-5 space-y-3">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="e.g. A7K9P2"
                className="w-full px-4 py-3 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-[#1E242B] font-mono text-lg tracking-[0.22em] uppercase text-center focus:outline-none focus:border-[#1D63B8]"
              />
              <button
                type="submit"
                className="paper-btn w-full py-3 bg-[#1E7F6B] hover:bg-[#176857] text-[#FFFDF9] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
              >
                <DoorOpen className="w-4 h-4" />
                <span>Enter Room</span>
              </button>
            </form>
          </div>

          <div className="paper-card-soft p-3.5 text-xs text-[#4F5965] leading-relaxed ml-4">
            Players currently online in lobby:{' '}
            <strong className="text-[#1E242B]">
              {onlinePlayers.filter((p) => p.id !== currentPlayerId).length} others
            </strong>
            . Waiting rooms appear automatically below.
          </div>
        </section>
      </div>

      {/* Open Public Tables */}
      <section className="paper-card p-6">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1E242B]/15 mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#1D63B8]" />
            <h2 className="font-display text-2xl font-bold text-[#1E242B]">Open Public Tables</h2>
          </div>
          <span className="text-xs font-semibold text-[#5B6472] tabular-nums">{rooms.length} Waiting</span>
        </div>

        {rooms.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#5B6472]">
            No open tables are waiting right now. Create a multiplayer room above or play vs DotBot!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((room) => {
              const title = GAME_CATALOG.find((g) => g.id === room.gameId)?.title || room.gameId;
              return (
                <div key={room.code} className="paper-card-soft p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display text-xl font-bold text-[#1E242B]">{title}</div>
                    <div className="text-xs text-[#4F5965]">
                      Host: <strong className="text-[#1E242B]">{room.hostName}</strong> ·{' '}
                      <span className="font-mono font-semibold">{room.code}</span>
                    </div>
                    {room.options.dotsSize && (
                      <div className="text-[11px] font-semibold text-[#1D63B8] mt-0.5">
                        {room.options.dotsSize} Dots Sheet
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinCode(room.code)}
                    className="paper-btn px-4 py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs font-semibold cursor-pointer min-h-[40px]"
                  >
                    Join
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
