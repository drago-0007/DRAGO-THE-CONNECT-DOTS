import { memo, useState } from 'react';
import { Check, Copy, ShieldCheck, Swords, Trophy } from 'lucide-react';
import { VIP_BADGE_LABEL, type PlayerProfile } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';

export interface CounterRankInfo {
  level: number;
  title: string;
  progressPct: number;
  xp: number;
  nextLevelXp: number;
}

/**
 * Computes player level & rank strictly from real match stats (zero fabricated stats).
 * Each win awards 40 XP, draw 20 XP, loss 10 XP.
 */
export function computeCounterRank(stats: {
  wins: number;
  losses: number;
  draws: number;
}): CounterRankInfo {
  const wins = Math.max(0, Math.floor(stats.wins || 0));
  const losses = Math.max(0, Math.floor(stats.losses || 0));
  const draws = Math.max(0, Math.floor(stats.draws || 0));
  const xp = wins * 40 + draws * 20 + losses * 10;
  const level = Math.floor(xp / 100) + 1;
  const currentLevelFloor = (level - 1) * 100;
  const nextLevelXp = level * 100;
  const progressPct = Math.min(100, Math.max(0, xp - currentLevelFloor));

  let title = 'Initiate';
  if (level >= 25) title = 'Castle Sovereign';
  else if (level >= 15) title = 'Shadow Warden';
  else if (level >= 10) title = 'Crimson Tactician';
  else if (level >= 6) title = 'Iron Strategist';
  else if (level >= 3) title = 'Notebook Challenger';

  return { level, title, progressPct, xp, nextLevelXp };
}

export interface CounterIdCardProps {
  profile: Pick<
    PlayerProfile,
    | 'id'
    | 'userId'
    | 'name'
    | 'avatarUrl'
    | 'avatarColor'
    | 'profileAccentColor'
    | 'wins'
    | 'losses'
    | 'draws'
    | 'matchesPlayed'
    | 'isFounder'
    | 'founderBadge'
    | 'accountRole'
    | 'isVip'
    | 'vipBadge'
  >;
  isOnline?: boolean;
  isVerifiedAccount?: boolean;
  animationsEnabled?: boolean;
  compact?: boolean;
  className?: string;
}

export const CounterIdCard = memo(function CounterIdCard({
  profile,
  isOnline = false,
  isVerifiedAccount = false,
  animationsEnabled = true,
  compact = false,
  className = '',
}: CounterIdCardProps) {
  const [copied, setCopied] = useState(false);

  const counterId = profile.userId || profile.id;
  const isVerifiedFounder = Boolean(profile.isFounder && profile.accountRole === 'founder');
  const wins = Math.max(0, profile.wins || 0);
  const losses = Math.max(0, profile.losses || 0);
  const draws = Math.max(0, profile.draws || 0);
  const matches = Math.max(profile.matchesPlayed || 0, wins + losses + draws);
  const winRate = wins + losses + draws > 0 ? Math.round((wins / (wins + losses + draws)) * 100) : 0;
  const rank = computeCounterRank({ wins, losses, draws });

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(counterId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in restricted WebView
    }
  };

  return (
    <div
      data-testid="counter-id-card"
      className={`counter-flame-rect ${animationsEnabled ? '' : 'counter-flame-paused'} ${className}`}
    >
      <div className={`counter-flame-rect-inner ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
        {/* Subtle parchment-corner rulemarks */}
        <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-[#D8CBB0]/35" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 h-3 w-3 border-t border-r border-[#D8CBB0]/35" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-[#D8CBB0]/35" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-[#D8CBB0]/35" />

        {/* Header Row: Brand & Live Status */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#D8CBB0]/15">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D8CBB0]">
              Demon Castle
            </span>
            <span className="text-[#D8CBB0]/35">·</span>
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-[#FCA5A5]">
              Counter ID
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`h-2 w-2 rounded-full ${
                isOnline ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]' : 'bg-[#71717A]'
              }`}
              aria-hidden="true"
            />
            <span
              className={`text-[10px] font-mono font-bold uppercase tracking-wider ${
                isOnline ? 'text-emerald-300' : 'text-[#A1A1AA]'
              }`}
            >
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>

        {/* Identity Row: Circular Black-Flame Avatar + Sharp Typography */}
        <div className="flex items-center gap-4">
          <div
            data-testid="counter-id-avatar-ring"
            className={`counter-flame-circle shrink-0 ${animationsEnabled ? '' : 'counter-flame-paused'}`}
          >
            <div className="counter-flame-circle-inner">
              <PlayerAvatar
                name={profile.name}
                avatarUrl={profile.avatarUrl}
                avatarColor={profile.avatarColor}
                profileAccentColor={profile.profileAccentColor}
                isFounder={isVerifiedFounder}
                isVip={Boolean(profile.isVip)}
                size={compact ? 'md' : 'lg'}
                className="rounded-full border-0"
              />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-crest text-xl sm:text-2xl font-extrabold tracking-wide text-[#F5EFE0] truncate">
                {profile.name}
              </h2>
              {isVerifiedFounder && (
                <FounderBadge label={profile.founderBadge} size="xs" compact />
              )}
              {!isVerifiedFounder && profile.isVip && (
                <span className="inline-flex items-center rounded border border-[#D4A857]/55 bg-[#291C0B] px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                  {profile.vipBadge || VIP_BADGE_LABEL}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#991B1B]/55 bg-[#12070A] hover:bg-[#1E0A0F] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#EFE6D2] cursor-pointer transition-colors"
                title="Copy Counter ID"
              >
                <span className="text-[#DC2626] font-bold">ID</span>
                <span className="truncate max-w-[160px]">{counterId}</span>
                {copied ? (
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3 h-3 text-[#C7B89A]/75 shrink-0" />
                )}
              </button>

              {isVerifiedAccount && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#D8CBB0]">
                  <ShieldCheck className="w-3 h-3 text-[#DC2626]" />
                  Verified
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#C7B89A]">
              <span className="inline-flex items-center gap-1 font-bold text-[#F5EFE0]">
                <Trophy className="w-3 h-3 text-[#DC2626]" />
                LV.{rank.level}
              </span>
              <span className="text-[#D8CBB0]/35">·</span>
              <span className="font-semibold tracking-wide">{rank.title}</span>
            </div>
          </div>
        </div>

        {/* Real XP Progress Bar */}
        <div className="mt-4 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#B8AA8E]">
            <span>Rank Progress</span>
            <span className="tabular-nums text-[#EFE6D2]">
              {rank.xp} / {rank.nextLevelXp} XP
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C1C22] border border-[#D8CBB0]/12">
            <div
              className="h-full bg-gradient-to-r from-[#7F1D1D] via-[#DC2626] to-[#D8CBB0] transition-[width] duration-300"
              style={{ width: `${rank.progressPct}%` }}
            />
          </div>
        </div>

        {/* Stats Strip */}
        <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#D8CBB0]/15 pt-3.5 text-center">
          <div className="rounded-lg bg-[#111116] border border-[#D8CBB0]/12 px-2 py-2">
            <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#A1A1AA]">
              Wins
            </div>
            <div className="font-display text-lg font-bold tabular-nums text-[#EFE6D2]">
              {wins}
            </div>
          </div>
          <div className="rounded-lg bg-[#111116] border border-[#D8CBB0]/12 px-2 py-2">
            <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#A1A1AA]">
              Losses
            </div>
            <div className="font-display text-lg font-bold tabular-nums text-[#FCA5A5]">
              {losses}
            </div>
          </div>
          <div className="rounded-lg bg-[#111116] border border-[#D8CBB0]/12 px-2 py-2">
            <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#A1A1AA]">
              Draws
            </div>
            <div className="font-display text-lg font-bold tabular-nums text-[#C7B89A]">
              {draws}
            </div>
          </div>
          <div className="rounded-lg bg-[#111116] border border-[#991B1B]/35 px-2 py-2">
            <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#A1A1AA] inline-flex items-center justify-center gap-0.5">
              <Swords className="w-2.5 h-2.5 text-[#DC2626]" />
              <span>Rate</span>
            </div>
            <div className="font-display text-lg font-bold tabular-nums text-[#F5EFE0]">
              {winRate}%
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono text-[#A1A1AA]">
          <span>Matches Played: <strong className="text-[#EFE6D2] tabular-nums">{matches}</strong></span>
          <span className="uppercase tracking-widest text-[#991B1B] font-bold">Black-Flame Seal</span>
        </div>
      </div>
    </div>
  );
});
