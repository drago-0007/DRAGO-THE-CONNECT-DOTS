import { Crown, ExternalLink, Instagram, ShieldCheck, Trophy } from 'lucide-react';
import type { PublicFounderProfile } from '../../shared/types.ts';
import { FOUNDER_BADGE_LABEL } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { BlackFireBorder, BlackFirePhotoFrame } from './BlackFireBorder.tsx';

interface FounderProfileCardProps {
  founder: PublicFounderProfile | null;
  animationsEnabled?: boolean;
  burstToken?: number;
}

const DEFAULT_PUBLIC_INSTAGRAM = '@itzzzz_me_drago_game_lover_7';
const DEFAULT_PUBLIC_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';

const CARD_EMBERS = [
  { left: '14%', bottom: '12%', size: 3, delay: '0s', duration: '4.8s' },
  { left: '42%', bottom: '10%', size: 2.5, delay: '1.3s', duration: '5.2s' },
  { left: '72%', bottom: '14%', size: 3.5, delay: '2.2s', duration: '4.4s' },
  { left: '88%', bottom: '18%', size: 2.5, delay: '3.1s', duration: '5.0s' },
] as const;

export function FounderDragonCrest({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M92 78C76 62 46 52 14 58C24 44 38 35 56 32C44 26 31 25 18 28C32 15 54 10 76 18C84 21 90 27 94 34C98 24 108 16 122 14C138 11 154 16 168 26C155 24 142 26 132 32C146 34 159 42 170 55C144 50 118 58 102 76C99 80 96 86 96 96C95 88 94 82 92 78Z"
        fill="currentColor"
        opacity="0.72"
      />
      <path
        d="M94 34L88 20L96 26L104 16L101 30C106 33 108 38 107 43C104 41 100 40 96 42C92 40 88 41 85 43C85 38 89 35 94 34Z"
        fill="currentColor"
        opacity="0.92"
      />
      <circle cx="91" cy="36" r="1.8" fill="#EF4444" />
      <circle cx="101" cy="36" r="1.8" fill="#EF4444" />
      <path
        d="M96 42C92 54 91 68 96 86C101 68 100 54 96 42Z"
        stroke="#DC2626"
        strokeWidth="1.2"
        opacity="0.6"
      />
    </svg>
  );
}

export function FounderProfileCard({
  founder,
  animationsEnabled = true,
  burstToken = 0,
}: FounderProfileCardProps) {
  const displayName = founder?.displayName || 'DRAGO';
  const badgeLabel = founder?.founderBadge || FOUNDER_BADGE_LABEL;
  const igVisible = founder ? founder.instagramVisible : true;
  const igHandle = founder?.instagramUsername || DEFAULT_PUBLIC_INSTAGRAM;
  const igUrl = founder?.instagramUrl || DEFAULT_PUBLIC_INSTAGRAM_URL;

  return (
    <BlackFireBorder
      tier="premium"
      roundedClass="rounded-3xl"
      rx={24}
      animationsEnabled={animationsEnabled}
      burstToken={burstToken}
      innerClassName="rounded-[calc(1.5rem-2px)]"
    >
      <section
        className="founder-castle-card rounded-[calc(1.5rem-2px)] border-0 p-5 sm:p-6 text-slate-100"
        aria-label="Public Founder Profile"
        data-founder-card="true"
      >
        {/* Contained atmospheric mist layers (radial-gradient only, zero GPU blur filters) */}
        <div
          aria-hidden="true"
          className={animationsEnabled ? 'founder-castle-smoke -top-12 -right-12 w-56 h-56' : 'pointer-events-none absolute -top-12 -right-12 w-56 h-56 rounded-full opacity-50'}
          style={{
            background: 'radial-gradient(circle, rgba(185,28,28,0.42) 0%, rgba(127,29,29,0.12) 48%, transparent 72%)',
          }}
        />
        <div
          aria-hidden="true"
          className={animationsEnabled ? 'founder-castle-smoke -bottom-16 -left-14 w-52 h-52' : 'pointer-events-none absolute -bottom-16 -left-14 w-52 h-52 rounded-full opacity-40'}
          style={{
            background: 'radial-gradient(circle, rgba(153,27,27,0.34) 0%, rgba(24,6,10,0.08) 52%, transparent 74%)',
            animationDelay: '-4.5s',
          }}
        />

        {/* Contained DEMON CASTLE dragon crest silhouette */}
        <FounderDragonCrest
          className={`${animationsEnabled ? 'founder-castle-dragon' : 'pointer-events-none absolute opacity-22'} right-2 sm:right-5 top-1/2 -translate-y-1/2 w-40 sm:w-52 h-auto text-[#7F1D1D]`}
        />

        {/* Subtle diagonal sheen sweep */}
        {animationsEnabled && <span aria-hidden="true" className="founder-castle-sheen" />}

        {/* Controlled rising embers strictly inside the card */}
        {animationsEnabled &&
          CARD_EMBERS.map((ember, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className="founder-castle-ember"
              style={{
                left: ember.left,
                bottom: ember.bottom,
                width: `${ember.size}px`,
                height: `${ember.size}px`,
                background: 'radial-gradient(circle, #FEE2E2 0%, #EF4444 55%, transparent 100%)',
                animationDelay: ember.delay,
                animationDuration: ember.duration,
              }}
            />
          ))}

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-red-500/25">
          <div className="flex items-center gap-3.5 min-w-0">
            <BlackFirePhotoFrame
              name={displayName}
              avatarUrl={founder?.avatarUrl ?? 'preset:dragon-crimson'}
              avatarColor={founder?.avatarColor || '#7F1D1D'}
              isFounder
              tier="premium"
              eager
              animationsEnabled={animationsEnabled}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <div className="font-crest text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-red-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>DEMON CASTLE · Original Creator</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-crest text-2xl sm:text-3xl font-black tracking-wide text-white break-words [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
                  {displayName}
                </h2>
                <FounderBadge label={badgeLabel} size="md" />
              </div>
              <div className="text-xs text-red-100 font-medium flex flex-wrap items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="break-all">
                  {founder
                    ? `Verified Founder Account · ID ${founder.userId}`
                    : 'Exclusive DEMON CASTLE Founder Identity'}
                </span>
              </div>
            </div>
          </div>

          {founder && (
            <div className="flex items-center gap-3 shrink-0 rounded-2xl border border-red-500/35 bg-black/60 px-4 py-2.5">
              <Trophy className="w-4 h-4 text-amber-300" />
              <div className="text-xs tabular-nums">
                <div className="font-bold text-white">
                  {founder.wins}W · {founder.losses}L · {founder.draws}D
                </div>
                <div className="text-red-200">{founder.matchesPlayed} Matches Played</div>
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 pt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-red-100">
            Verified creator profile of <strong className="text-white font-crest">DEMON CASTLE</strong>. Private credentials are never shared here.
          </p>

          {igVisible && igHandle && igUrl ? (
            <a
              href={igUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-red-400/55 bg-gradient-to-r from-[#450A0A] to-[#7F1D1D] hover:from-[#7F1D1D] hover:to-[#991B1B] text-white text-xs sm:text-sm font-bold min-h-[42px] shadow-md transition"
            >
              <Instagram className="w-4 h-4 text-red-200 shrink-0" />
              <span>{igHandle}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          ) : (
            <span className="text-xs text-red-200/60 italic">
              Instagram profile link hidden by founder privacy settings
            </span>
          )}
        </div>
      </section>
    </BlackFireBorder>
  );
}
