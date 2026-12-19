import { useState } from 'react';
import { History, Trophy } from 'lucide-react';
import {
  GAME_CATALOG,
  type GameId,
  type MatchRecord,
  type PlayerProfile,
} from '../../shared/types.ts';
import { soundEngine } from '../utils/sound.ts';
import { FounderBadge } from './FounderBadge.tsx';

interface HistoryViewProps {
  profile: PlayerProfile | null;
  matches: MatchRecord[];
}

export function HistoryView({ profile, matches }: HistoryViewProps) {
  const [filterGame, setFilterGame] = useState<'all' | GameId>('all');

  const filtered = filterGame === 'all' ? matches : matches.filter((m) => m.gameId === filterGame);

  return (
    <div className="space-y-6 animate-paper-settle">
      <section className="paper-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
          <div className="flex items-center gap-2.5">
            <History className="w-6 h-6 text-[#1D63B8]" />
            <div>
              <h1 className="font-display text-3xl font-bold text-[#1E242B]">Match Ledger</h1>
              <p className="text-sm text-[#4F5965]">Completed scores and pencil tallies saved to your logbook.</p>
            </div>
          </div>

          <select
            value={filterGame}
            onChange={(e) => {
              soundEngine.playOptionSelect();
              setFilterGame(e.target.value as 'all' | GameId);
            }}
            aria-label="Filter matches by game"
            className="px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/28 border border-[#1E242B]/50 text-sm font-semibold text-[#1E242B] focus:outline-none focus:border-[#1D63B8] min-h-[44px]"
          >
            <option value="all">All Eight Games ({matches.length})</option>
            {GAME_CATALOG.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#5B6472]">
            No matches recorded for this filter yet. Play a round to add your first entry!
          </div>
        ) : (
          <div className="divide-y divide-[#1E242B]/12 mt-2">
            {filtered.map((m) => {
              const title = GAME_CATALOG.find((g) => g.id === m.gameId)?.title || m.gameId;
              const isWin = profile && m.winnerId === profile.id;
              const isLoss = profile && !m.isDraw && m.winnerId !== null && m.winnerId !== profile.id;
              return (
                <div
                  key={m.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-xl font-bold text-[#1E242B]">{title}</span>
                      <span className="text-xs font-mono text-[#5B6472]">· Room {m.roomCode}</span>
                      <span className="text-xs text-[#5B6472]">
                        · {m.isBotMatch ? 'vs Bot' : 'Multiplayer'}
                      </span>
                    </div>
                    <div className="text-xs text-[#4F5965] flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#1E242B]">{m.player1Name}</span>
                      {m.player1IsFounder && <FounderBadge size="xs" compact />}
                      <span>vs</span>
                      <span className="font-semibold text-[#1E242B]">{m.player2Name}</span>
                      {m.player2IsFounder && <FounderBadge size="xs" compact />}
                      <span>· {new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 tabular-nums">
                    <div className="font-display text-2xl font-bold text-[#1E242B]">
                      {m.player1Score} – {m.player2Score}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                        m.isDraw
                          ? 'bg-[#F1E8D5] border-[#5B6472] text-[#4F5965]'
                          : isWin
                            ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                            : isLoss
                              ? 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
                              : 'bg-[#EFF6FF] border-[#1D63B8] text-[#1D63B8]'
                      }`}
                    >
                      {isWin && <Trophy className="w-3.5 h-3.5" />}
                      <span>{m.isDraw ? 'Draw' : isWin ? 'Won' : isLoss ? 'Lost' : m.winnerName || 'Completed'}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
