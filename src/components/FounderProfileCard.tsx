import { Crown, ExternalLink, Instagram, ShieldCheck, Trophy } from 'lucide-react';
import type { PublicFounderProfile } from '../../shared/types.ts';
import { FOUNDER_BADGE_LABEL } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface FounderProfileCardProps {
  founder: PublicFounderProfile | null;
}

const DEFAULT_PUBLIC_INSTAGRAM = '@itzzzz_me_drago_game_lover_7';
const DEFAULT_PUBLIC_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';

export function FounderProfileCard({ founder }: FounderProfileCardProps) {
  const displayName = founder?.displayName || 'DRAGO';
  const badgeLabel = founder?.founderBadge || FOUNDER_BADGE_LABEL;
  const igVisible = founder ? founder.instagramVisible : true;
  const igHandle = founder?.instagramUsername || DEFAULT_PUBLIC_INSTAGRAM;
  const igUrl = founder?.instagramUrl || DEFAULT_PUBLIC_INSTAGRAM_URL;

  return (
    <section
      className="rounded-3xl p-5 sm:p-6 border border-amber-400/45 bg-gradient-to-br from-[#0A0612] via-[#160A24] to-[#240812] text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.6)] relative overflow-hidden"
      aria-label="Public Founder Profile"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-rose-700/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-purple-700/25 blur-3xl"
      />

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-amber-400/20">
        <div className="flex items-center gap-3.5 min-w-0">
          <PlayerAvatar
            name={displayName}
            avatarUrl={founder?.avatarUrl ?? 'preset:crown-gold'}
            avatarColor={founder?.avatarColor || '#6D28D9'}
            isFounder
            size="lg"
          />
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>DEMON CASTLE · Original Project Creator</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-crest text-2xl sm:text-3xl font-black tracking-wide text-white truncate">
                {displayName}
              </h2>
              <FounderBadge label={badgeLabel} size="md" />
            </div>
            <div className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                {founder
                  ? `Verified Public Founder · ID ${founder.userId.slice(0, 14)}`
                  : 'Exclusive DEMON CASTLE Founder Identity'}
              </span>
            </div>
          </div>
        </div>

        {founder && (
          <div className="flex items-center gap-3 shrink-0 rounded-2xl border border-amber-400/30 bg-black/45 px-4 py-2.5">
            <Trophy className="w-4 h-4 text-amber-300" />
            <div className="text-xs tabular-nums">
              <div className="font-bold text-white">
                {founder.wins}W · {founder.losses}L · {founder.draws}D
              </div>
              <div className="text-slate-300">{founder.matchesPlayed} Matches Played</div>
            </div>
          </div>
        )}
      </div>

      <div className="relative pt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-300">
          Permanent public creator profile under <strong className="text-amber-200">DEMON CASTLE</strong>. Private credentials are never shared here.
        </p>

        {igVisible && igHandle && igUrl ? (
          <a
            href={igUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-400/45 bg-gradient-to-r from-[#7F1D1D]/80 to-[#4C1D95]/80 hover:brightness-115 text-white text-xs sm:text-sm font-bold min-h-[42px] shadow-md transition"
          >
            <Instagram className="w-4 h-4 text-rose-200 shrink-0" />
            <span>{igHandle}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        ) : (
          <span className="text-xs text-slate-400 italic">
            Instagram profile link hidden by founder privacy settings
          </span>
        )}
      </div>
    </section>
  );
}
