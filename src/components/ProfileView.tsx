import { useEffect, useState } from 'react';
import { Award, Check, Flame, Pencil, User } from 'lucide-react';
import { GAME_CATALOG, type MatchRecord, type PlayerProfile } from '../../shared/types.ts';

interface ProfileViewProps {
  profile: PlayerProfile | null;
  recentMatches: MatchRecord[];
  onUpdateName: (name: string) => void;
}

export function ProfileView({ profile, recentMatches, onUpdateName }: ProfileViewProps) {
  const [nameInput, setNameInput] = useState(profile?.name || '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profile?.name) {
      setNameInput(profile.name);
    }
  }, [profile?.name]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed.length >= 2) {
      onUpdateName(trimmed);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    }
  };

  if (!profile) {
    return (
      <div className="paper-card p-8 text-center text-sm text-[#4F5965]">
        Loading your notebook profile...
      </div>
    );
  }

  const total = profile.wins + profile.losses + profile.draws;
  const winRate = total > 0 ? Math.round((profile.wins / total) * 100) : 0;

  return (
    <div className="space-y-6 animate-paper-settle">
      <section className="paper-card bg-notebook-sheet p-6 sm:p-8">
        <div className="pl-4 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#DBEAFE] border-2 border-[#1E242B] flex items-center justify-center text-[#1D63B8]">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display text-3xl font-bold text-[#1E242B]">{profile.name}</h1>
                <p className="text-xs font-mono text-[#5B6472]">Player ID · {profile.id.slice(0, 12)}</p>
              </div>
            </div>

            <form onSubmit={handleSave} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                aria-label="Display Name"
                className="px-3.5 py-2.5 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-sm font-semibold text-[#1E242B] focus:outline-none focus:border-[#1D63B8] min-h-[44px]"
              />
              <button
                type="submit"
                className="paper-btn inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                {savedNotice ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                <span>{savedNotice ? 'Saved' : 'Rename'}</span>
              </button>
            </form>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Wins</div>
              <div className="font-display text-3xl font-bold text-[#1E7F6B] tabular-nums mt-1">{profile.wins}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Losses</div>
              <div className="font-display text-3xl font-bold text-[#BE123C] tabular-nums mt-1">{profile.losses}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Draws</div>
              <div className="font-display text-3xl font-bold text-[#1E242B] tabular-nums mt-1">{profile.draws}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Win Rate</div>
              <div className="font-display text-3xl font-bold text-[#1D63B8] tabular-nums mt-1">{winRate}%</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1 text-sm text-[#4F5965]">
            <div className="inline-flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#B4690E]" />
              <span>
                Matches Played: <strong className="text-[#1E242B] tabular-nums">{profile.matchesPlayed}</strong>
              </span>
            </div>
            <div className="inline-flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1D63B8]" />
              <span>
                Member Since:{' '}
                <strong className="text-[#1E242B]">{new Date(profile.createdAt).toLocaleDateString()}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="paper-card p-6">
        <h2 className="font-display text-2xl font-bold text-[#1E242B] pb-3 border-b border-[#1E242B]/15">
          Latest Games Played
        </h2>
        {recentMatches.length === 0 ? (
          <p className="text-sm text-[#5B6472] py-6">No completed matches yet.</p>
        ) : (
          <div className="divide-y divide-[#1E242B]/12 mt-2">
            {recentMatches.slice(0, 6).map((m) => {
              const title = GAME_CATALOG.find((g) => g.id === m.gameId)?.title || m.gameId;
              return (
                <div key={m.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold text-[#1E242B]">{title}</span>{' '}
                    <span className="text-[#5B6472]">
                      vs {m.player1Id === profile.id ? m.player2Name : m.player1Name}
                    </span>
                  </div>
                  <div className="font-display text-lg font-bold tabular-nums text-[#1E242B]">
                    {m.player1Score} – {m.player2Score}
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
