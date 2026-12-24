import { memo, useState } from 'react';
import { Check, Copy, ShieldCheck, Swords, Trophy } from 'lucide-react';
import { VIP_BADGE_LABEL, type PlayerProfile } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import {
  BlackFireBorder,
  BlackFirePhotoFrame,
  resolveFounderBorderTier,
} from './BlackFireBorder.tsx';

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
  const [burstToken, setBurstToken] = useState(0);

  const counterId = profile.userId || profile.id;
  const isVerifiedFounder = Boolean(profile.isFounder && profile.accountRole === 'founder');
  const borderTier = resolveFounderBorderTier(profile);
  const wins = Math.max(0, profile.wins || 0);
  const losses = Math.max(0, profile.losses || 0);
  const draws = Math.max(0, profile.draws || 0);
  const matches = Math.max(profile.matchesPlayed || 0, wins + losses + draws);
  const winRate = wins + losses + draws > 0 ? Math.round((wins / (wins + losses + draws)) * 100) : 0;
  const rank = computeCounterRank({ wins, losses, draws });

  const triggerBurst = () => {
    if (isVerifiedFounder && animationsEnabled) {
      setBurstToken((n) => n + 1);
    }
  };

  const handleCopyId = async () => {
    triggerBurst();
    try {
      await navigator.clipboard.writeText(counterId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in restricted WebView
    }
  };

  return (
    <BlackFireBorder
      tier={borderTier}
      visualTier={borderTier ? undefined : 'subtle'}
      roundedClass="rounded-[1.25rem]"
      rx={20}
      animationsEnabled={animationsEnabled}
      burstToken={burstToken}
      testId="counter-id-card"
      onClick={triggerBurst}
      className={`${borderTier ? '' : 'counter-flame-rect'} ${className}`}
      innerClassName={`counter-id-sharp-content ${compact ? 'p-4' : 'p-5 sm:p-6'}`}
    >
      {/* Crisp parchment-corner rulemarks */}
      <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-[#D8CBB0]/45" />
      <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 h-3 w-3 border-t border-r border-[#D8CBB0]/45" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-[#D8CBB0]/45" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-[#D8CBB0]/45" />

      {/* Header Row: Crisp Brand Titles & Live Status */}
      <div className="flex items-start justify-between gap-2 pb-3 mb-4 border-b border-[#D8CBB0]/20">
        <div className="min-w-0 leading-tight">
          <div className="font-crest text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#F5EFE0]">
            DEMON CASTLE
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-[#D8CBB0]">
              THE CONNECT DOTS
            </span>
            <span className="text-[#D8CBB0]/40">·</span>
            <span className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.1em] text-[#F87171]">
              COUNTER ID
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isOnline ? 'bg-emerald-400' : 'bg-[#71717A]'
            }`}
            aria-hidden="true"
          />
          <span
            className={`text-[11px] font-mono font-bold uppercase tracking-wider ${
              isOnline ? 'text-emerald-300' : 'text-[#C4C4CC]'
            }`}
          >
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Identity Row: Face-Safe Black-Flame Avatar Frame + Sharp Typography */}
      <div className="flex items-center gap-4">
        <div data-testid="counter-id-avatar-ring" className="shrink-0">
          <BlackFirePhotoFrame
            name={profile.name}
            avatarUrl={profile.avatarUrl}
            avatarColor={profile.avatarColor}
            profileAccentColor={profile.profileAccentColor}
            isFounder={isVerifiedFounder}
            isVip={Boolean(profile.isVip)}
            tier={borderTier ?? 'subtle'}
            size={compact ? 'md' : 'lg'}
            animationsEnabled={animationsEnabled}
            eager
          />
        </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-crest text-xl sm:text-2xl font-extrabold tracking-wide text-[#FAF5E8] leading-tight break-words">
                {profile.name}
              </h2>
              {isVerifiedFounder && (
                <FounderBadge label={profile.founderBadge} size="xs" />
              )}
              {!isVerifiedFounder && profile.isVip && (
                <span className="inline-flex items-center rounded border border-[#D4A857]/65 bg-[#291C0B] px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                  {profile.vipBadge || VIP_BADGE_LABEL}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#B91C1C]/70 bg-[#14070B] hover:bg-[#220B11] px-2.5 py-1 font-mono text-xs font-semibold text-[#F5EFE0] cursor-pointer transition-colors"
                title="Copy Counter ID"
              >
                <span className="text-[#EF4444] font-bold">ID</span>
                <span className="break-all">{counterId}</span>
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#D8CBB0] shrink-0" />
                )}
              </button>

              {isVerifiedAccount && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#E6DAC0]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#EF4444]" />
                  Verified
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-[#D8CBB0]">
              <span className="inline-flex items-center gap-1 font-bold text-[#FAF5E8]">
                <Trophy className="w-3.5 h-3.5 text-[#EF4444]" />
                LV.{rank.level}
              </span>
              <span className="text-[#D8CBB0]/45">·</span>
              <span className="font-semibold tracking-wide">{rank.title}</span>
            </div>
          </div>
        </div>

        {/* Real XP Progress Bar */}
        <div className="mt-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#D0C3A8]">
            <span>Rank Progress</span>
            <span className="tabular-nums font-bold text-[#F5EFE0]">
              {rank.xp} / {rank.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C1C22] border border-[#D8CBB0]/20">
            <div
              className="h-full bg-gradient-to-r from-[#7F1D1D] via-[#DC2626] to-[#D8CBB0] transition-[width] duration-300"
              style={{ width: `${rank.progressPct}%` }}
            />
          </div>
        </div>

        {/* Stats Strip */}
        <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#D8CBB0]/20 pt-3.5 text-center">
          <div className="rounded-lg bg-[#121218] border border-[#D8CBB0]/18 px-2 py-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#C4C4CC]">
              Wins
            </div>
            <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#FAF5E8]">
              {wins}
            </div>
          </div>
          <div className="rounded-lg bg-[#121218] border border-[#D8CBB0]/18 px-2 py-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#C4C4CC]">
              Losses
            </div>
            <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#FCA5A5]">
              {losses}
            </div>
          </div>
          <div className="rounded-lg bg-[#121218] border border-[#D8CBB0]/18 px-2 py-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#C4C4CC]">
              Draws
            </div>
            <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#DFD3BA]">
              {draws}
            </div>
          </div>
          <div className="rounded-lg bg-[#121218] border border-[#B91C1C]/45 px-2 py-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#D8CBB0] inline-flex items-center justify-center gap-0.5">
              <Swords className="w-3 h-3 text-[#EF4444]" />
              <span>Rate</span>
            </div>
            <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#FAF5E8]">
              {winRate}%
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-[#C4C4CC]">
          <span>Matches Played: <strong className="text-[#F5EFE0] tabular-nums">{matches}</strong></span>
          <span className="uppercase tracking-widest text-[#F87171] font-bold">Black-Flame Seal</span>
        </div>
    </BlackFireBorder>
  );
});
