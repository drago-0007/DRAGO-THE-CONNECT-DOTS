import { memo } from 'react';
import { ExternalLink, Gamepad2, Pencil, QrCode, Trophy } from 'lucide-react';
import {
  GAME_CATALOG,
  type GameId,
  type GameMetadata,
  type GraphicsQuality,
  type MatchRecord,
  type PlayerProfile,
} from '../../shared/types.ts';
import { GameIllustration, NotebookHeroIllustration } from './PaperIllustrations.tsx';
import { FounderBadge } from './FounderBadge.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { DragoTitleEmblem } from './DragoTitleEmblem.tsx';
import { FantasyFxOverlay } from './FantasyFxOverlay.tsx';
import { soundEngine } from '../utils/sound.ts';

interface GlassGameCardProps {
  game: GameMetadata;
  animationsEnabled: boolean;
  onSelectGame: (gameId: GameId) => void;
}

const GlassGameCard = memo(function GlassGameCard({
  game,
  onSelectGame,
}: Omit<GlassGameCardProps, 'animationsEnabled'>) {
  return (
    <article
      data-glass-surface="approved"
      data-glass-profile="game-card"
      onClick={() => {
        soundEngine.playCardSelect();
        onSelectGame(game.id);
      }}
      className="group glass-game-card p-2.5 sm:p-4 flex flex-col justify-between cursor-pointer transition hover:-translate-y-0.5"
    >
      <div>
        <div className="w-full aspect-[16/10] rounded-xl overflow-hidden [contain:strict] bg-[#FFFDF9]/[0.03] border border-white/35 mb-2 sm:mb-3">
          <GameIllustration type={game.id} className="w-full h-full" />
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
          <span className="uppercase tracking-wider text-[#1D63B8] truncate">{game.category}</span>
          <span className="hidden sm:inline text-[#4F5965] shrink-0">
            {game.id === 'dotsandboxes' ? '2–4P · 50–300' : 'Offline · Bot · P2P'}
          </span>
        </div>

        <h3 className="font-display text-base sm:text-2xl font-bold text-[#1E242B] mt-0.5 leading-tight">
          {game.title}
        </h3>
        <p className="hidden sm:block text-xs text-[#3B4452] mt-1 leading-relaxed line-clamp-2">
          {game.subtitle}
        </p>
      </div>

      <div className="pt-2 sm:pt-3 mt-2 sm:mt-3 border-t border-[#1E242B]/12">
        <button
          type="button"
          data-glass-surface="approved"
          data-glass-profile="cta-button"
          onClick={(e) => {
            e.stopPropagation();
            soundEngine.playCardSelect();
            onSelectGame(game.id);
          }}
          className="paper-btn w-full min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 sm:py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
        >
          <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">
            <span className="sm:hidden">Play</span>
            <span className="hidden sm:inline">
              Play {game.id === 'dotsandboxes' ? 'Dots & Boxes' : 'Now'}
            </span>
          </span>
        </button>
      </div>
    </article>
  );
});

interface DashboardViewProps {
  profile: PlayerProfile | null;
  recentMatches: MatchRecord[];
  animationsEnabled?: boolean;
  graphicsQuality?: GraphicsQuality;
  onSelectGame: (gameId: GameId) => void;
  onOpenP2P: (gameId?: GameId) => void;
  onOpenAbout: () => void;
}

export const DashboardView = memo(function DashboardView({
  profile,
  recentMatches,
  animationsEnabled = true,
  graphicsQuality = 'medium',
  onSelectGame,
  onOpenP2P,
  onOpenAbout,
}: DashboardViewProps) {
  return (
    <div className="space-y-6 animate-paper-settle">
      {/* Compact Fantasy Notebook Hero Spread */}
      <section className="paper-card bg-notebook-sheet fantasy-glow-border relative">
        <div className="p-5 sm:p-7 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center rounded-[inherit] overflow-hidden">
          <div className="lg:col-span-7 space-y-3.5 pl-1 sm:pl-4 relative z-10">
            <DragoTitleEmblem
              subtitle="DEMON CASTLE"
              compact
              animationsEnabled={animationsEnabled}
              quality={graphicsQuality}
              className="-ml-1"
            />

            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#1D63B8]">
              <Pencil className="w-3.5 h-3.5" />
              <span>Pen &amp; Paper Fantasy Realm • All 8 Games</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#1E242B] leading-[1.1]">
              Eight timeless paper games, one living fantasy world.
            </h1>

            <p className="text-[#4F5965] text-sm sm:text-base max-w-2xl leading-relaxed">
              Play Offline pass &amp; play, challenge DotBot offline, or connect directly with friends over Wi-Fi LAN and P2P — no server required.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="cta-button"
                onClick={() => {
                  soundEngine.playCardSelect();
                  onSelectGame('dotsandboxes');
                }}
                className="paper-btn fantasy-btn-glow inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] font-semibold text-sm cursor-pointer min-h-[44px]"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>Play Dots &amp; Boxes</span>
              </button>

              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="cta-button"
                onClick={() => {
                  soundEngine.playPortalOpen();
                  onOpenP2P('dotsandboxes');
                }}
                className="paper-btn fantasy-btn-glow inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-[#FFFDF9] font-semibold text-sm cursor-pointer min-h-[44px]"
              >
                <QrCode className="w-4 h-4" />
                <span>Direct P2P Multiplayer</span>
              </button>
            </div>

            {profile && (
              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[#4F5965] border-t border-[#1E242B]/15">
                <span className="inline-flex items-center gap-2 flex-wrap">
                  <PlayerAvatar
                    name={profile.name}
                    avatarUrl={profile.avatarUrl}
                    avatarColor={profile.avatarColor}
                    isFounder={Boolean(profile.isFounder)}
                    size="xs"
                  />
                  <span>
                    Notebook of <strong className="text-[#1E242B]">{profile.name}</strong>
                  </span>
                  {profile.isFounder && <FounderBadge label={profile.founderBadge} size="xs" />}
                </span>
                <span className="tabular-nums text-[#1E7F6B] font-semibold">
                  {profile.wins}W · {profile.losses}L · {profile.draws}D
                </span>
                <span className="tabular-nums text-[#1D63B8] font-semibold">
                  {profile.matchesPlayed} Matches
                </span>
              </div>
            )}
          </div>

          <div className="hidden lg:flex lg:col-span-5 items-center justify-center relative">
            <FantasyFxOverlay
              effect="magic-circle"
              animationsEnabled={animationsEnabled}
              quality={graphicsQuality}
              color="#BE123C"
              className="absolute w-72 h-72 opacity-25"
            />
            <NotebookHeroIllustration className="relative z-10 w-full max-w-sm" />
          </div>
        </div>
      </section>

      {/* All Eight Paper Games Catalog — Clean 3-Mode Standardized Entry */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B]">All Eight Games</h2>
            <p className="text-xs sm:text-sm text-[#4F5965]">
              Tap any game to choose <strong>Play Offline</strong>, <strong>Play With Robot</strong>, or <strong>Play Multiplayer</strong>.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {GAME_CATALOG.map((game) => (
            <GlassGameCard
              key={game.id}
              game={game}
              onSelectGame={onSelectGame}
            />
          ))}
        </div>
      </section>

      {/* Recent Notebook Ledger */}
      {recentMatches.length > 0 && (
        <section className="paper-card p-5">
          <div className="flex items-center gap-2 mb-3 pb-2.5 border-b border-[#1E242B]/15">
            <Trophy className="w-5 h-5 text-[#B4690E]" />
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E242B]">Recent Match Ledger</h2>
          </div>
          <div className="divide-y divide-[#1E242B]/12">
            {recentMatches.slice(0, 5).map((m) => {
              const title = GAME_CATALOG.find((g) => g.id === m.gameId)?.title || m.gameId;
              const isWin = profile && m.winnerId === profile.id;
              return (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1E242B] flex flex-wrap items-center gap-1.5">
                      <span>{title} ·</span>
                      <span className="inline-flex items-center gap-1 font-normal text-[#4F5965]">
                        <span>{m.player1Name}</span>
                        {m.player1IsFounder && <FounderBadge size="xs" compact />}
                        <span>vs</span>
                        <span>{m.player2Name}</span>
                        {m.player2IsFounder && <FounderBadge size="xs" compact />}
                      </span>
                    </div>
                    <div className="text-xs text-[#5B6472]">
                      {new Date(m.createdAt).toLocaleDateString()} · {m.roomCode === 'LOCAL' ? 'Offline' : m.roomCode === 'ROBOT' ? 'vs Robot' : m.roomCode === 'OFFLINE' ? 'Offline' : `Room ${m.roomCode}`}
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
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
      <footer className="paper-card-soft px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-crest text-sm sm:text-base font-extrabold text-[#1E242B]">DEMON CASTLE</span>
          <span className="text-[#5B6472]" aria-hidden="true">·</span>
          <span className="font-signature text-xl sm:text-2xl font-bold text-[#1D63B8]">Created by DRAGO 🖤</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <a
            href="https://www.instagram.com/itzzzz_me_drago_game_lover_7/"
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
            data-glass-surface="approved"
            data-glass-profile="chip"
            onClick={onOpenAbout}
            className="font-semibold text-[#1E242B] hover:text-[#1D63B8] underline underline-offset-4 cursor-pointer"
          >
            About &amp; Replay Intro
          </button>
        </div>
      </footer>
    </div>
  );
});
