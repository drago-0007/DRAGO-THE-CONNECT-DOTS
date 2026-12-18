import { useState } from 'react';
import { ArrowRight, Bot, ExternalLink, Pencil, PlusCircle, Trophy, Users } from 'lucide-react';
import {
  GAME_CATALOG,
  type DotBotDifficulty,
  type DotsSize,
  type GameId,
  type MatchRecord,
  type PlayerProfile,
  type RoomOptions,
} from '../../shared/types.ts';
import { GameIllustration, NotebookHeroIllustration } from './PaperIllustrations.tsx';

interface DashboardViewProps {
  profile: PlayerProfile | null;
  recentMatches: MatchRecord[];
  onPlayGame: (gameId: GameId, options?: RoomOptions) => void;
  onJoinCode: (code: string) => void;
  onOpenRooms: () => void;
  onOpenAbout: () => void;
}

const DOTBOT_DIFFS: { id: DotBotDifficulty; label: string; desc: string }[] = [
  { id: 'easy', label: 'Easy', desc: 'Casual sketching' },
  { id: 'normal', label: 'Normal', desc: 'Smart box play' },
  { id: 'hard', label: 'Hard', desc: 'Chain traps' },
  { id: 'expert', label: 'Expert', desc: 'Master strategist' },
];

const BOARD_SIZES: { id: DotsSize; label: string; sub: string }[] = [
  { id: 50, label: '50 Dots', sub: '10 × 5 Quick' },
  { id: 100, label: '100 Dots', sub: '10 × 10 Classic' },
  { id: 200, label: '200 Dots', sub: '20 × 10 Marathon' },
];

export function DashboardView({
  profile,
  recentMatches,
  onPlayGame,
  onJoinCode,
  onOpenRooms,
  onOpenAbout,
}: DashboardViewProps) {
  const [selectedDiff, setSelectedDiff] = useState<DotBotDifficulty>('normal');
  const [selectedDotsSize, setSelectedDotsSize] = useState<DotsSize>(50);
  const [selectedGameId, setSelectedGameId] = useState<GameId>('dotsandboxes');
  const [roomCodeInput, setRoomCodeInput] = useState('');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.trim().toUpperCase();
    if (cleaned.length >= 4) {
      onJoinCode(cleaned);
    }
  };

  return (
    <div className="space-y-8 animate-paper-settle">
      {/* Notebook Hero Spread */}
      <section className="paper-card bg-notebook-sheet overflow-hidden">
        <div className="p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5 pl-2 sm:pl-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#1D63B8]">
              <Pencil className="w-3.5 h-3.5" />
              <span>Real-Time Pen &amp; Paper Tabletop</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#1E242B] leading-[1.06]">
              Eight timeless paper games, drawn live with friends.
            </h1>

            <p className="text-[#4F5965] text-base sm:text-lg max-w-2xl leading-relaxed">
              Sketch colored-pencil lines in Dots and Boxes, puzzle through graph-paper 2048, crack six-digit codes on
              ruled notepads, and challenge DotBot AI—all synced in real time.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  onPlayGame('dotsandboxes', {
                    vsBot: true,
                    botDifficulty: selectedDiff,
                    dotsSize: selectedDotsSize,
                  })
                }
                className="paper-btn inline-flex items-center gap-2 px-5 py-3 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] font-semibold text-sm cursor-pointer min-h-[46px]"
              >
                <Bot className="w-4 h-4" />
                <span>Sketch vs DotBot ({selectedDotsSize} Dots)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onPlayGame('dotsandboxes', {
                    vsBot: false,
                    dotsSize: selectedDotsSize,
                  })
                }
                className="paper-btn inline-flex items-center gap-2 px-5 py-3 bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#1E242B] font-semibold text-sm cursor-pointer min-h-[46px]"
              >
                <PlusCircle className="w-4 h-4 text-[#BE123C]" />
                <span>Create Friend Room</span>
              </button>

              <form onSubmit={handleJoinSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="Room code"
                  aria-label="Join room by code"
                  className="w-32 px-3 py-2.5 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B]/60 text-[#1E242B] text-sm font-mono uppercase tracking-widest placeholder:text-[#7C8594] placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:border-[#1D63B8] min-h-[46px]"
                />
                <button
                  type="submit"
                  className="paper-btn px-4 py-2.5 bg-[#F1E8D5] hover:bg-[#E7DBC1] text-[#1E242B] text-sm font-semibold cursor-pointer min-h-[46px]"
                >
                  Join
                </button>
              </form>
            </div>

            {profile && (
              <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-[#4F5965] border-t border-[#1E242B]/15">
                <span>
                  Notebook of <strong className="text-[#1E242B]">{profile.name}</strong>
                </span>
                <span className="tabular-nums text-[#1E7F6B] font-semibold">
                  {profile.wins} Wins · {profile.losses} Losses · {profile.draws} Draws
                </span>
                <span className="tabular-nums text-[#1D63B8] font-semibold">
                  {profile.matchesPlayed} Total Matches
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 flex items-center justify-center">
            <NotebookHeroIllustration className="w-full max-w-md drop-shadow-[0_6px_12px_rgba(30,36,43,0.1)]" />
          </div>
        </div>
      </section>

      {/* Dots & Boxes Sketchpad Setup */}
      <section className="paper-card p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#1E242B]/15">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">
              Dots &amp; Boxes Sketchpad Setup
            </h2>
            <p className="text-sm text-[#4F5965] mt-0.5">
              Choose your grid sheet size and DotBot pencil difficulty before stepping onto the full-screen canvas.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRooms}
            className="paper-btn self-start inline-flex items-center gap-2 px-4 py-2 bg-[#F7F0E1] hover:bg-[#EFE5CF] text-[#1E242B] text-sm font-semibold cursor-pointer min-h-[42px]"
          >
            <Users className="w-4 h-4 text-[#1D63B8]" />
            <span>Open Match Rooms</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5">
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-2.5">
              Grid Size
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {BOARD_SIZES.map((b) => {
                const active = selectedDotsSize === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedDotsSize(b.id)}
                    className={`paper-btn px-3 py-2.5 text-left cursor-pointer ${
                      active
                        ? 'bg-[#DBEAFE] border-[#1D63B8] text-[#1E242B]'
                        : 'bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#4F5965]'
                    }`}
                  >
                    <div className="font-display text-lg font-bold text-[#1E242B] leading-tight">{b.label}</div>
                    <div className="text-xs text-[#5B6472]">{b.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-2.5">
              DotBot AI Difficulty
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {DOTBOT_DIFFS.map((d) => {
                const active = selectedDiff === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDiff(d.id)}
                    className={`paper-btn px-3 py-2.5 text-left cursor-pointer ${
                      active
                        ? 'bg-[#FCE7F3] border-[#BE123C] text-[#1E242B]'
                        : 'bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#4F5965]'
                    }`}
                  >
                    <div className="font-display text-lg font-bold text-[#1E242B] leading-tight">{d.label}</div>
                    <div className="text-[11px] text-[#5B6472]">{d.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* All Eight Paper Games Catalog */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#1E242B]">All Eight Notebook Games</h2>
          <p className="text-sm text-[#4F5965]">
            Tap or hover any card to preview its hand-drawn pencil sketch animation.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {GAME_CATALOG.map((game) => {
            const isSelected = selectedGameId === game.id;
            return (
              <article
                key={game.id}
                onClick={() => setSelectedGameId(game.id)}
                className={`group paper-card paper-card-interactive p-4 flex flex-col justify-between cursor-pointer ${
                  isSelected
                    ? 'card-sketch-active ring-2 ring-[#1D63B8] border-[#1D63B8]'
                    : ''
                }`}
              >
                <div>
                  <div className="w-full aspect-[3/2] rounded-xl overflow-hidden bg-[#FBF6EC] mb-3.5">
                    <GameIllustration type={game.id} className="w-full h-full" />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="uppercase tracking-wider text-[#1D63B8]">{game.category}</span>
                    <span className="text-[#5B6472]">{game.supportsBot ? '2P · Solo Bot' : '2P Live'}</span>
                  </div>

                  <h3 className="font-display text-2xl font-bold text-[#1E242B] mt-0.5">{game.title}</h3>
                  <p className="text-xs sm:text-sm text-[#4F5965] mt-1 leading-relaxed">{game.subtitle}</p>
                </div>

                <div className="pt-4 mt-4 border-t border-[#1E242B]/15 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayGame(game.id, {
                        vsBot: false,
                        dotsSize: game.id === 'dotsandboxes' ? selectedDotsSize : undefined,
                      });
                    }}
                    className="paper-btn flex-1 px-3 py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                  >
                    <span>Play Live</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {game.supportsBot && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayGame(game.id, {
                          vsBot: true,
                          botDifficulty: selectedDiff,
                          dotsSize: game.id === 'dotsandboxes' ? selectedDotsSize : undefined,
                        });
                      }}
                      className="paper-btn px-3 py-2 bg-[#F7F0E1] hover:bg-[#EFE4CC] text-[#1E242B] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1 cursor-pointer min-h-[42px]"
                      title="Practice against Bot"
                    >
                      <Bot className="w-3.5 h-3.5 text-[#BE123C]" />
                      <span>Bot</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Notebook Ledger */}
      {recentMatches.length > 0 && (
        <section className="paper-card p-6">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1E242B]/15">
            <Trophy className="w-5 h-5 text-[#B4690E]" />
            <h2 className="font-display text-2xl font-bold text-[#1E242B]">Recent Match Ledger</h2>
          </div>
          <div className="divide-y divide-[#1E242B]/12">
            {recentMatches.slice(0, 5).map((m) => {
              const title = GAME_CATALOG.find((g) => g.id === m.gameId)?.title || m.gameId;
              const isWin = profile && m.winnerId === profile.id;
              return (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-semibold text-[#1E242B]">
                      {title}{' '}
                      <span className="font-normal text-[#5B6472]">
                        · {m.player1Name} vs {m.player2Name}
                      </span>
                    </div>
                    <div className="text-xs text-[#5B6472]">
                      {new Date(m.createdAt).toLocaleDateString()} · Room {m.roomCode}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-display text-lg font-bold text-[#1E242B]">
                      {m.player1Score} – {m.player2Score}
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        m.isDraw ? 'text-[#5B6472]' : isWin ? 'text-[#1E7F6B]' : 'text-[#BE123C]'
                      }`}
                    >
                      {m.isDraw ? 'Draw' : isWin ? 'Victory' : m.winnerName || 'Completed'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Welcome Screen DEMON CASTLE Creator Stamp */}
      <footer className="paper-card-soft px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-crest text-base font-extrabold text-[#1E242B]">DEMON CASTLE</span>
          <span className="text-[#5B6472]" aria-hidden="true">·</span>
          <span className="font-signature text-2xl font-bold text-[#1D63B8]">Created by DRAGO 🖤</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <a
            href="https://www.instagram.com/itzzzz_me_drago_game_lover_7"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#1D63B8] hover:text-[#BE123C] underline underline-offset-4"
          >
            <span>@itzzzz_me_drago_game_lover_7</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
          <span className="text-[#5B6472]" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenAbout}
            className="font-semibold text-[#1E242B] hover:text-[#1D63B8] underline underline-offset-4 cursor-pointer"
          >
            About &amp; Replay Intro
          </button>
        </div>
      </footer>
    </div>
  );
}
