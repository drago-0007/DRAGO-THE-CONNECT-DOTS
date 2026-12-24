import { memo } from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import { FOUNDER_BADGE_LABEL, type RoomPlayer } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { FounderDragonCrest } from './FounderProfileCard.tsx';
import {
  BlackFireBorder,
  BlackFirePhotoFrame,
  resolveFounderBorderTier,
} from './BlackFireBorder.tsx';

interface FounderMatchCardProps {
  player: RoomPlayer;
  seatLabel?: string;
  animationsEnabled?: boolean;
  compact?: boolean;
  burstToken?: number;
  onSelect?: () => void;
}

const MATCH_EMBERS = [
  { left: '12%', bottom: '8%', size: 2.5, delay: '0s', duration: '4.4s' },
  { left: '54%', bottom: '6%', size: 2, delay: '1.6s', duration: '5.0s' },
  { left: '84%', bottom: '10%', size: 2.5, delay: '2.9s', duration: '4.2s' },
] as const;

/**
 * Compact obsidian-black and deep-crimson DEMON CASTLE FOUNDER card for
 * multiplayer matches and waiting lobbies. Strictly returns null unless the
 * server-verified `player.isFounder` flag is true.
 */
export const FounderMatchCard = memo(function FounderMatchCard({
  player,
  seatLabel,
  animationsEnabled = true,
  compact = false,
  burstToken = 0,
  onSelect,
}: FounderMatchCardProps) {
  if (!player.isFounder) return null;

  const badgeLabel = player.founderBadge || FOUNDER_BADGE_LABEL;
  const tier = resolveFounderBorderTier(player) ?? 'premium';

  return (
    <BlackFireBorder
      tier={tier}
      roundedClass="rounded-2xl"
      rx={16}
      compact={compact}
      animationsEnabled={animationsEnabled}
      burstToken={burstToken}
      onClick={onSelect}
      className={onSelect ? 'cursor-pointer' : ''}
      innerClassName="rounded-[calc(1rem-2px)]"
    >
      <div
        data-founder-match-card="true"
        data-glass-crack-ignore="true"
        className={`founder-castle-card rounded-[calc(1rem-2px)] border-0 text-white ${
          compact ? 'px-3 py-2' : 'px-4 py-3'
        }`}
      >
        {/* Contained atmospheric red mist */}
        <div
          aria-hidden="true"
          className={
            animationsEnabled
              ? 'founder-castle-smoke -top-8 -right-8 w-36 h-36'
              : 'pointer-events-none absolute -top-8 -right-8 w-36 h-36 rounded-full opacity-45'
          }
          style={{
            background:
              'radial-gradient(circle, rgba(220,38,38,0.4) 0%, rgba(127,29,29,0.1) 52%, transparent 74%)',
          }}
        />

        {/* Contained dragon crest silhouette */}
        <FounderDragonCrest
          className={`${
            animationsEnabled
              ? 'founder-castle-dragon'
              : 'pointer-events-none absolute opacity-20'
          } right-2 top-1/2 -translate-y-1/2 ${
            compact ? 'w-20' : 'w-28 sm:w-36'
          } h-auto text-[#991B1B]`}
        />

        {/* Gentle metallic sheen */}
        {animationsEnabled && <span aria-hidden="true" className="founder-castle-sheen" />}

        {/* Controlled embers strictly inside the card bounds */}
        {animationsEnabled &&
          MATCH_EMBERS.map((ember, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className="founder-castle-ember"
              style={{
                left: ember.left,
                bottom: ember.bottom,
                width: `${ember.size}px`,
                height: `${ember.size}px`,
                background:
                  'radial-gradient(circle, #FEE2E2 0%, #DC2626 58%, transparent 100%)',
                animationDelay: ember.delay,
                animationDuration: ember.duration,
              }}
            />
          ))}

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BlackFirePhotoFrame
              name={player.name}
              avatarUrl={player.avatarUrl ?? 'preset:dragon-crimson'}
              avatarColor={player.avatarColor || '#7F1D1D'}
              isFounder
              tier={tier}
              eager
              animationsEnabled={animationsEnabled}
              frameId={player.appearance?.avatarFrame}
              size={compact ? 'xs' : 'sm'}
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 text-[10px] font-crest font-bold uppercase tracking-[0.18em] text-red-300">
                <Crown className="w-3 h-3 text-amber-300 shrink-0" />
                <span>{seatLabel || `Player ${player.seat + 1}`}</span>
              </div>
              <div className="font-crest text-sm sm:text-base font-black tracking-wide text-white truncate [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
                {player.name}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-red-200 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-red-400 shrink-0" />
                <span className="truncate">
                  {tier === 'premium' ? 'DEMON CASTLE FOUNDER' : 'FOUNDER'}
                </span>
              </div>
            </div>
          </div>

          <div className="shrink-0 hidden sm:flex items-center">
            <FounderBadge label={badgeLabel} size="xs" compact />
          </div>
        </div>
      </div>
    </BlackFireBorder>
  );
});
