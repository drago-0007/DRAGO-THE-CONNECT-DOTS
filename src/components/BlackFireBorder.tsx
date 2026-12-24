import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import { FOUNDER_BADGE_LABEL, type PlayerProfile, type RoomPlayer } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';

export type BlackFireTier = 'normal' | 'premium';

/**
 * Strictly derives the black-fire border tier from verified Founder identity.
 * Returns null for non-Founder accounts so ordinary players cannot spoof Founder borders.
 */
export function resolveFounderBorderTier(
  identity:
    | Pick<PlayerProfile, 'isFounder' | 'accountRole' | 'founderBadge'>
    | Pick<RoomPlayer, 'isFounder' | 'founderBadge'>
    | null
    | undefined
): BlackFireTier | null {
  if (!identity || !identity.isFounder) return null;
  if ('accountRole' in identity && identity.accountRole !== undefined && identity.accountRole !== 'founder') {
    return null;
  }
  const badge = (identity.founderBadge || '').toUpperCase();
  if (badge.includes('DEMON CASTLE FOUNDER') || !badge) {
    return 'premium';
  }
  return 'normal';
}

function useOffscreenPause(enabled: boolean): [React.RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [docVisible, setDocVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const onVisibility = () => setDocVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === 'undefined') return;
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin: '80px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled]);

  return [ref, !enabled || !inView || !docVisible];
}

export interface BlackFireBorderProps {
  tier: BlackFireTier | null;
  roundedClass?: string;
  rx?: number;
  animationsEnabled?: boolean;
  /** Incrementing token triggers a crisp one-shot selective black-fire interaction pulse. */
  burstToken?: number;
  compact?: boolean;
  className?: string;
  innerClassName?: string;
  testId?: string;
  onClick?: () => void;
  children: ReactNode;
}

/**
 * Razor-sharp hollow rectangular perimeter black-fire border.
 * - Circulates strictly clockwise around all 4 edges & corners via SVG stroke-dashoffset.
 * - Never rotates the card itself, never blurs inner text/avatars/stats.
 * - Automatically pauses offscreen, when tab is hidden, or under reduced motion.
 */
export const BlackFireBorder = memo(function BlackFireBorder({
  tier,
  roundedClass = 'rounded-2xl',
  rx = 16,
  animationsEnabled = true,
  burstToken = 0,
  compact = false,
  className = '',
  innerClassName = '',
  testId,
  onClick,
  children,
}: BlackFireBorderProps) {
  const [hostRef, paused] = useOffscreenPause(Boolean(tier && animationsEnabled));
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const gradId = useId().replace(/:/g, '');

  useEffect(() => {
    if (!tier || typeof ResizeObserver === 'undefined') return;
    const node = hostRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.max(0, Math.round(rect.width));
      const h = Math.max(0, Math.round(rect.height));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [hostRef, tier]);

  if (!tier) {
    return (
      <div className={className} data-testid={testId} onClick={onClick}>
        <div className={innerClassName}>{children}</div>
      </div>
    );
  }

  const isPremium = tier === 'premium';
  const strokePad = compact ? 1.5 : 2;
  const vbW = size.w > 8 ? size.w : 320;
  const vbH = size.h > 8 ? size.h : 120;
  const rectW = Math.max(4, vbW - strokePad * 2);
  const rectH = Math.max(4, vbH - strokePad * 2);
  const clampedRx = Math.min(rx, rectW / 2, rectH / 2);

  return (
    <div
      ref={hostRef}
      data-testid={testId}
      data-black-fire-tier={tier}
      data-black-fire-paused={paused ? 'true' : 'false'}
      onClick={onClick}
      className={`bf-frame ${isPremium ? 'bf-frame-premium' : 'bf-frame-normal'} ${
        compact ? 'bf-frame-compact' : ''
      } ${paused ? 'bf-paused' : ''} ${roundedClass} ${className}`}
    >
      {/* Sharp inner content plane — zero filter/transform interference */}
      <div className={`bf-frame-content ${roundedClass} ${innerClassName}`}>{children}</div>

      {/* Selective one-shot interaction burst strictly on Founder events */}
      {burstToken > 0 && animationsEnabled && (
        <span
          key={burstToken}
          aria-hidden="true"
          data-black-fire-burst="true"
          className={`bf-interaction-burst ${roundedClass}`}
        />
      )}

      {/* Hollow SVG perimeter flame rail circulating clockwise around all 4 edges & corners */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${vbW} ${vbH}`}
        preserveAspectRatio={size.w > 8 ? 'xMidYMid meet' : 'none'}
        className={`bf-perimeter-svg ${roundedClass}`}
        fill="none"
      >
        <defs>
          <linearGradient id={`bf-ink-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#090507" />
            <stop offset="45%" stopColor="#2A090F" />
            <stop offset="100%" stopColor={isPremium ? '#DC2626' : '#991B1B'} />
          </linearGradient>
        </defs>

        {/* Crisp obsidian structural rail */}
        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          stroke={isPremium ? '#521118' : '#2E1117'}
          strokeWidth={compact ? 1.6 : 2.1}
        />

        {/* Primary clockwise black-fire trail */}
        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          pathLength={100}
          stroke="#060405"
          strokeWidth={compact ? 2.4 : 3.4}
          strokeLinecap="round"
          className={isPremium ? 'bf-trail-dark-premium' : 'bf-trail-dark-normal'}
        />

        {/* Secondary charcoal-crimson flame sheath */}
        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          pathLength={100}
          stroke={`url(#bf-ink-${gradId})`}
          strokeWidth={compact ? 1.8 : 2.4}
          strokeLinecap="round"
          className={isPremium ? 'bf-trail-ember-premium' : 'bf-trail-ember-normal'}
        />

        {/* Controlled sharp crimson spear highlights */}
        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          pathLength={100}
          stroke={isPremium ? '#EF4444' : '#B91C1C'}
          strokeWidth={compact ? 1.15 : 1.5}
          strokeLinecap="round"
          className={isPremium ? 'bf-trail-tip-premium' : 'bf-trail-tip-normal'}
        />

        {/* Subtle opposite-phase black spark on premium DEMON CASTLE FOUNDER tier */}
        {isPremium && (
          <rect
            x={strokePad}
            y={strokePad}
            width={rectW}
            height={rectH}
            rx={clampedRx}
            pathLength={100}
            stroke="#FCA5A5"
            strokeWidth={compact ? 0.9 : 1.15}
            strokeLinecap="round"
            className="bf-trail-spark-premium"
          />
        )}
      </svg>

      {/* Premium DEMON CASTLE FOUNDER corner spearhead brackets strictly on the outer frame */}
      {isPremium && !compact && (
        <>
          <span aria-hidden="true" className="bf-corner bf-corner-tl" />
          <span aria-hidden="true" className="bf-corner bf-corner-tr" />
          <span aria-hidden="true" className="bf-corner bf-corner-bl" />
          <span aria-hidden="true" className="bf-corner bf-corner-br" />
        </>
      )}
    </div>
  );
});

export interface BlackFirePhotoFrameProps {
  name: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  profileAccentColor?: string | null;
  isFounder?: boolean;
  isVip?: boolean;
  tier?: BlackFireTier | null;
  frameId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animationsEnabled?: boolean;
  eager?: boolean;
  className?: string;
}

/**
 * High-clarity black-and-crimson profile photo frame.
 * Animated black-fire corner wisps stay strictly OUTSIDE the central photo so faces are never covered.
 */
export const BlackFirePhotoFrame = memo(function BlackFirePhotoFrame({
  name,
  avatarUrl,
  avatarColor,
  profileAccentColor,
  isFounder = false,
  isVip = false,
  tier,
  frameId = null,
  size = 'md',
  animationsEnabled = true,
  eager = true,
  className = '',
}: BlackFirePhotoFrameProps) {
  const effectiveTier: BlackFireTier | null = tier !== undefined ? tier : isFounder ? 'premium' : null;
  const [hostRef, paused] = useOffscreenPause(Boolean(effectiveTier && animationsEnabled));
  const cornerSize = size === 'xs' ? 6 : size === 'sm' ? 8 : size === 'xl' ? 14 : 11;

  if (!effectiveTier) {
    return (
      <PlayerAvatar
        name={name}
        avatarUrl={avatarUrl}
        avatarColor={avatarColor}
        profileAccentColor={profileAccentColor}
        isFounder={false}
        isVip={isVip}
        frameId={frameId}
        size={size}
        eager={eager}
        className={className}
      />
    );
  }

  return (
    <div
      ref={hostRef}
      data-black-fire-photo-frame={effectiveTier}
      className={`bf-photo-frame ${
        effectiveTier === 'premium' ? 'bf-photo-frame-premium' : 'bf-photo-frame-normal'
      } ${paused ? 'bf-paused' : ''} ${className}`}
    >
      {/* Animated corner black-fire wisps rendered strictly outside the central image */}
      <span
        aria-hidden="true"
        className="bf-photo-wisp bf-photo-wisp-bl"
        style={{ width: cornerSize, height: cornerSize }}
      />
      <span
        aria-hidden="true"
        className="bf-photo-wisp bf-photo-wisp-br"
        style={{ width: cornerSize, height: cornerSize }}
      />
      {effectiveTier === 'premium' && (
        <>
          <span
            aria-hidden="true"
            className="bf-photo-wisp bf-photo-wisp-tl"
            style={{ width: Math.max(5, cornerSize - 2), height: Math.max(5, cornerSize - 2) }}
          />
          <span
            aria-hidden="true"
            className="bf-photo-wisp bf-photo-wisp-tr"
            style={{ width: Math.max(5, cornerSize - 2), height: Math.max(5, cornerSize - 2) }}
          />
        </>
      )}

      {/* Clean obsidian-crimson inset bevel ring holding the uncropped high-clarity photo */}
      <div className="bf-photo-core">
        <PlayerAvatar
          name={name}
          avatarUrl={avatarUrl}
          avatarColor={avatarColor}
          profileAccentColor={profileAccentColor}
          isFounder
          isVip={isVip}
          frameId={frameId}
          size={size}
          eager={eager}
          bare
        />
      </div>
    </div>
  );
});

export interface FounderGameplayChipProps {
  player: RoomPlayer;
  seatTag?: string;
  isActive?: boolean;
  animationsEnabled?: boolean;
  score?: number | string | null;
  className?: string;
}

/**
 * Compact gameplay identity badge displaying photo, name, verified Founder status,
 * small seat/rank tag, and circulating black-fire edge without obstructing game boards.
 */
export const FounderGameplayChip = memo(function FounderGameplayChip({
  player,
  seatTag,
  isActive = false,
  animationsEnabled = true,
  score = null,
  className = '',
}: FounderGameplayChipProps) {
  const tier = resolveFounderBorderTier(player);
  if (!tier) return null;

  const badgeLabel = player.founderBadge || FOUNDER_BADGE_LABEL;

  return (
    <BlackFireBorder
      tier={tier}
      roundedClass="rounded-xl"
      rx={12}
      compact
      animationsEnabled={animationsEnabled}
      testId="founder-gameplay-chip"
      className={`inline-flex max-w-full ${isActive ? 'bf-active-seat' : ''} ${className}`}
      innerClassName="bg-[#0B0608] text-white px-2 py-1 flex items-center gap-2 min-w-0"
    >
      <BlackFirePhotoFrame
        name={player.name}
        avatarUrl={player.avatarUrl ?? 'preset:dragon-crimson'}
        avatarColor={player.avatarColor || '#7F1D1D'}
        isFounder
        tier={tier}
        size="xs"
        animationsEnabled={animationsEnabled}
        eager
      />
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1 min-w-0">
          <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="font-crest text-[11px] font-extrabold text-white truncate max-w-[110px]">
            {player.name}
          </span>
        </div>
        <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.08em] text-red-200">
          <ShieldCheck className="w-2.5 h-2.5 text-red-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{seatTag || (tier === 'premium' ? 'FOUNDER' : 'FND')}</span>
        </div>
      </div>
      <div className="hidden min-[380px]:flex shrink-0 items-center">
        <FounderBadge label={badgeLabel} size="xs" compact />
      </div>
      {score !== null && (
        <span className="ml-auto font-display text-base font-bold tabular-nums text-red-200 shrink-0">
          {score}
        </span>
      )}
    </BlackFireBorder>
  );
});
