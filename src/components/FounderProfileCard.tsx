import { ExternalLink, Instagram, ShieldCheck, Trophy } from 'lucide-react';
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
      className="paper-card p-5 sm:p-6 border border-[#D97706]/50 bg-gradient-to-br from-[#EDE9FE]/35 via-[#FFFDF9]/25 to-[#FEF3C7]/35"
      aria-label="Public Founder Profile"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#6D28D9]/15">
        <div className="flex items-center gap-3.5 min-w-0">
          <PlayerAvatar
            name={displayName}
            avatarUrl={founder?.avatarUrl ?? 'preset:crown-gold'}
            avatarColor={founder?.avatarColor || '#6D28D9'}
            isFounder
            size="lg"
          />
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#6D28D9] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span>DEMON CASTLE · Original Project Creator</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E242B] truncate">
                {displayName}
              </h2>
              <FounderBadge label={badgeLabel} size="md" />
            </div>
            <div className="text-xs text-[#4F5965] font-medium">
              {founder
                ? `Verified Founder ID · ${founder.userId.slice(0, 14)}`
                : 'Exclusive DEMON CASTLE Founder Identity'}
            </div>
          </div>
        </div>

        {founder && (
          <div className="flex items-center gap-3 shrink-0 paper-card-soft px-4 py-2.5">
            <Trophy className="w-4 h-4 text-[#D97706]" />
            <div className="text-xs tabular-nums">
              <div className="font-bold text-[#1E242B]">
                {founder.wins}W · {founder.losses}L · {founder.draws}D
              </div>
              <div className="text-[#5B6472]">{founder.matchesPlayed} Matches Played</div>
            </div>
          </div>
        )}
      </div>

      <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#4F5965]">
          Permanent creator profile under the <strong className="text-[#1E242B]">DEMON CASTLE</strong> brand.
        </p>

        {igVisible && igHandle && igUrl ? (
          <a
            href={igUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="paper-btn inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#FDF2F8] to-[#EDE9FE] hover:from-[#FCE7F3] hover:to-[#DDD6FE] text-[#6D28D9] text-xs sm:text-sm font-bold min-h-[42px]"
          >
            <Instagram className="w-4 h-4 text-[#BE123C] shrink-0" />
            <span>{igHandle}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        ) : (
          <span className="text-xs text-[#5B6472] italic">
            Instagram profile link hidden by founder privacy settings
          </span>
        )}
      </div>
    </section>
  );
}
