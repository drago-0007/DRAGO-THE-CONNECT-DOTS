import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import { FOUNDER_BADGE_LABEL, type PlayerProfile, type RoomPlayer } from '../../shared/types.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import {
  buildOrganicWispPath,
  createOrganicFlameState,
  registerBlackFireTask,
  renderPerimeterBlackFire,
} from '../utils/organicBlackFireEngine.ts';

export type BlackFireTier = 'normal' | 'premium';
export type PlayerVisualFireTier = 'subtle' | BlackFireTier;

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

/**
 * Derives the 3-level visual fire hierarchy across ALL players:
 * - 'subtle'  for ordinary players (refined minimal obsidian micro-flames)
 * - 'normal'  for verified FOUNDER accounts
 * - 'premium' for verified DEMON CASTLE FOUNDER accounts
 */
export function resolvePlayerFireTier(
  identity:
    | Pick<PlayerProfile, 'isFounder' | 'accountRole' | 'founderBadge'>
    | Pick<RoomPlayer, 'isFounder' | 'founderBadge'>
    | null
    | undefined
): PlayerVisualFireTier {
  return resolveFounderBorderTier(identity) ?? 'subtle';
}

// ==================== Shared Observer Pools (O(2) observers total across entire app) ====================
type VisibilityCb = (visible: boolean) => void;
type SizeCb = (w: number, h: number) => void;

const visibilityCallbacks = new WeakMap<Element, VisibilityCb>();
const sizeCallbacks = new WeakMap<Element, SizeCb>();
let sharedIntersectionObserver: IntersectionObserver | null = null;
let sharedResizeObserver: ResizeObserver | null = null;

function observeVisibility(node: Element, cb: VisibilityCb): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {};
  if (!sharedIntersectionObserver) {
    sharedIntersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibilityCallbacks.get(entry.target)?.(entry.isIntersecting);
        }
      },
      { rootMargin: '80px' }
    );
  }
  visibilityCallbacks.set(node, cb);
  sharedIntersectionObserver.observe(node);
  return () => {
    visibilityCallbacks.delete(node);
    sharedIntersectionObserver?.unobserve(node);
  };
}

function observeElementSize(node: Element, cb: SizeCb): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  if (!sharedResizeObserver) {
    sharedResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        const rect = entry.target.getBoundingClientRect();
        const w = Math.max(0, Math.round(rect.width || cr.width));
        const h = Math.max(0, Math.round(rect.height || cr.height));
        sizeCallbacks.get(entry.target)?.(w, h);
      }
    });
  }
  sizeCallbacks.set(node, cb);
  sharedResizeObserver.observe(node);
  return () => {
    sizeCallbacks.delete(node);
    sharedResizeObserver?.unobserve(node);
  };
}

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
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
    if (!enabled) return;
    const node = ref.current;
    if (!node) return;
    return observeVisibility(node, setInView);
  }, [enabled]);

  return [ref, !enabled || !inView || !docVisible];
}

let instanceSeedSeq = 1;

export interface BlackFireBorderProps {
  tier: BlackFireTier | null;
  /** Optional subtle fire accent for normal players without granting Founder identity markup. */
  visualTier?: 'subtle';
  roundedClass?: string;
  rx?: number;
  animationsEnabled?: boolean;
  /** Incrementing token triggers a crisp one-shot selective black-fire surge on Founder events. */
  burstToken?: number;
  compact?: boolean;
  className?: string;
  innerClassName?: string;
  testId?: string;
  onClick?: () => void;
  children: ReactNode;
}

/**
 * Prominent organic supernatural black-fire perimeter border for Founder IDs.
 * - Uses a hollow DPR-capped canvas fed by the single shared rAF scheduler so flames
 *   undulate, merge, split, wrap naturally around all 4 corners, and detach rising soot curls.
 * - Never rotates the card itself and never obscures text, titles, badges, or photos.
 * - Automatically pauses offscreen, when tab is hidden, or under reduced motion.
 */
export const BlackFireBorder = memo(function BlackFireBorder({
  tier,
  visualTier,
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
  const effectiveRenderTier: PlayerVisualFireTier | null = tier ?? visualTier ?? null;
  const isSubtle = effectiveRenderTier === 'subtle';
  const [hostRef, paused] = useOffscreenPause(Boolean(effectiveRenderTier && animationsEnabled));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const burstRef = useRef<number>(burstToken);
  burstRef.current = burstToken;

  const seed = useMemo(() => (instanceSeedSeq += 1.73), []);
  const flameStateRef = useRef<ReturnType<typeof createOrganicFlameState> | null>(null);
  if (!flameStateRef.current) {
    flameStateRef.current = createOrganicFlameState(seed);
  }

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const gradId = useId().replace(/:/g, '');
  const isPremium = tier === 'premium';
  const bleed = isSubtle
    ? (compact ? 7 : 14)
    : compact
      ? (isPremium ? 16 : 12)
      : isPremium ? 40 : 26;

  // Track card dimensions via shared ResizeObserver pool
  useEffect(() => {
    if (!effectiveRenderTier) return;
    const node = hostRef.current;
    if (!node) return;
    const apply = (w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      if (sizeRef.current.w === w && sizeRef.current.h === h) return;
      sizeRef.current = { w, h };
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const rect = node.getBoundingClientRect();
    apply(Math.round(rect.width), Math.round(rect.height));
    return observeElementSize(node, apply);
  }, [hostRef, effectiveRenderTier]);

  // Register organic perimeter flame renderer on the SINGLE shared rAF loop
  useEffect(() => {
    if (!effectiveRenderTier || typeof window === 'undefined') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!ctxRef.current) {
      ctxRef.current = canvas.getContext('2d', { alpha: true });
    }
    const ctx = ctxRef.current;
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const drawFrame = (dtSec: number) => {
      const { w: cardW, h: cardH } = sizeRef.current;
      if (cardW < 8 || cardH < 8 || !flameStateRef.current) return;
      const cssW = cardW + bleed * 2;
      const cssH = cardH + bleed * 2;
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderPerimeterBlackFire({
        ctx,
        state: flameStateRef.current,
        cardW,
        cardH,
        bleed,
        rx,
        tier: effectiveRenderTier,
        compact,
        dt: dtSec,
        burstToken: burstRef.current,
      });
    };

    // Paint an immediate crisp frame even when paused or under reduced motion
    drawFrame(1 / 60);

    if (paused || !animationsEnabled || prefersReducedMotionNow()) {
      return;
    }

    return registerBlackFireTask((_nowMs, dtSec) => {
      drawFrame(dtSec);
    });
  }, [effectiveRenderTier, bleed, rx, compact, paused, animationsEnabled, size.w, size.h]);

  if (!effectiveRenderTier) {
    return (
      <div className={className} data-testid={testId} onClick={onClick}>
        <div className={innerClassName}>{children}</div>
      </div>
    );
  }

  // Subtle tier for normal players: quiet dark-charcoal organic micro-flames, zero Founder markup
  if (isSubtle) {
    return (
      <div
        ref={hostRef}
        data-testid={testId}
        data-player-fire-tier="subtle"
        data-organic-black-fire="true"
        onClick={onClick}
        className={`bf-frame bf-frame-subtle ${compact ? 'bf-frame-compact' : ''} ${
          paused ? 'bf-paused' : ''
        } ${roundedClass} ${className}`}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          data-organic-fire-canvas="subtle"
          className="bf-organic-canvas"
          style={{
            top: -bleed,
            left: -bleed,
            width: `calc(100% + ${bleed * 2}px)`,
            height: `calc(100% + ${bleed * 2}px)`,
          }}
        />
        <div className={`bf-frame-content ${roundedClass} ${innerClassName}`}>{children}</div>
      </div>
    );
  }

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
      data-organic-black-fire="true"
      onClick={onClick}
      className={`bf-frame ${isPremium ? 'bf-frame-premium' : 'bf-frame-normal'} ${
        compact ? 'bf-frame-compact' : ''
      } ${paused ? 'bf-paused' : ''} ${roundedClass} ${className}`}
    >
      {/* Procedural organic black-fire perimeter canvas sitting strictly outside card content */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-organic-fire-canvas={tier}
        className="bf-organic-canvas"
        style={{
          top: -bleed,
          left: -bleed,
          width: `calc(100% + ${bleed * 2}px)`,
          height: `calc(100% + ${bleed * 2}px)`,
        }}
      />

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

      {/* Subtle structural obsidian-crimson bevel rail (SSR fallback + crisp perimeter edge) */}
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

        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          stroke={isPremium ? '#521118' : '#2E1117'}
          strokeWidth={compact ? 1.4 : 1.9}
        />

        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          pathLength={100}
          stroke="#060405"
          strokeOpacity="0.45"
          strokeWidth={compact ? 2.0 : 2.8}
          strokeLinecap="round"
          className={isPremium ? 'bf-trail-dark-premium' : 'bf-trail-dark-normal'}
        />

        <rect
          x={strokePad}
          y={strokePad}
          width={rectW}
          height={rectH}
          rx={clampedRx}
          pathLength={100}
          stroke={`url(#bf-ink-${gradId})`}
          strokeOpacity="0.55"
          strokeWidth={compact ? 1.4 : 1.9}
          strokeLinecap="round"
          className={isPremium ? 'bf-trail-ember-premium' : 'bf-trail-ember-normal'}
        />

        {isPremium && (
          <rect
            x={strokePad}
            y={strokePad}
            width={rectW}
            height={rectH}
            rx={clampedRx}
            pathLength={100}
            stroke="#DC2626"
            strokeOpacity="0.6"
            strokeWidth={compact ? 0.9 : 1.15}
            strokeLinecap="round"
            className="bf-trail-spark-premium"
          />
        )}
      </svg>

      {/* Subtle corner crest anchors on outer premium DEMON CASTLE FOUNDER frames */}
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
  tier?: PlayerVisualFireTier | null;
  frameId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animationsEnabled?: boolean;
  eager?: boolean;
  className?: string;
}

interface PhotoFlameDef {
  baseX: number;
  baseY: number;
  width: number;
  height: number;
  lean: number;
  seed: number;
  className: string;
  hasCore?: boolean;
}

const PHOTO_FLAMES_SUBTLE: PhotoFlameDef[] = [
  { baseX: 22, baseY: 82, width: 15, height: 22, lean: -0.28, seed: 5.4, className: 'bf-photo-wisp-bl' },
  { baseX: 78, baseY: 82, width: 14, height: 20, lean: 0.30, seed: 12.1, className: 'bf-photo-wisp-br' },
];

const PHOTO_FLAMES_NORMAL: PhotoFlameDef[] = [
  { baseX: 20, baseY: 82, width: 22, height: 34, lean: -0.35, seed: 3.1, className: 'bf-photo-wisp-bl' },
  { baseX: 80, baseY: 82, width: 20, height: 31, lean: 0.38, seed: 8.7, className: 'bf-photo-wisp-br', hasCore: true },
  { baseX: 34, baseY: 22, width: 15, height: 21, lean: -0.22, seed: 14.2, className: 'bf-photo-wisp-bl' },
];

const PHOTO_FLAMES_PREMIUM: PhotoFlameDef[] = [
  { baseX: 16, baseY: 84, width: 28, height: 46, lean: -0.42, seed: 1.9, className: 'bf-photo-wisp-bl', hasCore: true },
  { baseX: 84, baseY: 84, width: 26, height: 44, lean: 0.44, seed: 6.4, className: 'bf-photo-wisp-br', hasCore: true },
  { baseX: 26, baseY: 20, width: 21, height: 30, lean: -0.30, seed: 11.7, className: 'bf-photo-wisp-tl', hasCore: true },
  { baseX: 74, baseY: 22, width: 20, height: 29, lean: 0.32, seed: 18.5, className: 'bf-photo-wisp-tr', hasCore: true },
  { baseX: 50, baseY: 14, width: 17, height: 25, lean: 0.08, seed: 25.1, className: 'bf-photo-wisp-tl' },
];

/**
 * High-clarity black-and-crimson profile photo frame.
 * Procedural organic black-fire tongues sit strictly OUTSIDE the central photo so faces are never covered.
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
  const effectiveTier: PlayerVisualFireTier | null = tier !== undefined ? tier : isFounder ? 'premium' : null;
  const [hostRef, paused] = useOffscreenPause(Boolean(effectiveTier && animationsEnabled));
  const flameRefs = useRef<Array<SVGPathElement | null>>([]);
  const coreRefs = useRef<Array<SVGPathElement | null>>([]);
  const tRef = useRef<number>(0);

  const isPremium = effectiveTier === 'premium';
  const isSubtle = effectiveTier === 'subtle';
  const defs = isPremium
    ? PHOTO_FLAMES_PREMIUM
    : isSubtle
      ? PHOTO_FLAMES_SUBTLE
      : PHOTO_FLAMES_NORMAL;

  useEffect(() => {
    if (!effectiveTier || paused || !animationsEnabled || prefersReducedMotionNow()) return;
    return registerBlackFireTask((_nowMs, dtSec) => {
      tRef.current += dtSec * (isPremium ? 1.28 : isSubtle ? 0.72 : 0.98);
      const t = tRef.current;
      for (let i = 0; i < defs.length; i++) {
        const d = defs[i];
        const pathEl = flameRefs.current[i];
        if (pathEl) {
          pathEl.setAttribute(
            'd',
            buildOrganicWispPath(d.baseX, d.baseY, d.width, d.height, t, d.seed, d.lean)
          );
        }
        const coreEl = coreRefs.current[i];
        if (coreEl && d.hasCore) {
          coreEl.setAttribute(
            'd',
            buildOrganicWispPath(
              d.baseX,
              d.baseY - 1,
              d.width * 0.48,
              d.height * 0.56,
              t + 0.14,
              d.seed + 5.1,
              d.lean * 0.85
            )
          );
        }
      }
    });
  }, [effectiveTier, isPremium, isSubtle, paused, animationsEnabled, defs]);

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
      data-black-fire-photo-frame={isSubtle ? undefined : effectiveTier}
      data-player-photo-frame={isSubtle ? 'subtle' : undefined}
      className={`bf-photo-frame ${
        isPremium
          ? 'bf-photo-frame-premium'
          : isSubtle
            ? 'bf-photo-frame-subtle'
            : 'bf-photo-frame-normal'
      } ${paused ? 'bf-paused' : ''} ${className}`}
    >
      {/* Organic irregular black-fire tongues strictly BEHIND & OUTSIDE the uncropped photo */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        className="bf-photo-fire-svg"
        fill="none"
      >
        {defs.map((d, idx) => (
          <g key={`${d.seed}-${idx}`} className={d.className}>
            <path
              ref={(el) => {
                flameRefs.current[idx] = el;
              }}
              d={buildOrganicWispPath(d.baseX, d.baseY, d.width, d.height, 0, d.seed, d.lean)}
              fill={isSubtle ? '#181417' : '#070406'}
              fillOpacity={isPremium ? 0.94 : isSubtle ? 0.42 : 0.84}
            />
            {d.hasCore && (
              <path
                ref={(el) => {
                  coreRefs.current[idx] = el;
                }}
                d={buildOrganicWispPath(d.baseX, d.baseY - 1, d.width * 0.48, d.height * 0.56, 0.14, d.seed + 5.1, d.lean * 0.85)}
                fill={isPremium ? '#DC2626' : '#991B1B'}
                fillOpacity={isPremium ? 0.72 : 0.44}
              />
            )}
          </g>
        ))}
      </svg>

      {/* Clean inset bevel ring holding the uncropped high-clarity photo */}
      <div className="bf-photo-core">
        <PlayerAvatar
          name={name}
          avatarUrl={avatarUrl}
          avatarColor={avatarColor}
          profileAccentColor={profileAccentColor}
          isFounder={!isSubtle}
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
 * Compact gameplay identity badge displaying photo, FULL saved player name (never truncated),
 * permanent verified Founder label (never shortened to "FND"), optional seat/rank tag,
 * and organic circulating black-fire edge without obstructing game boards.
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
  const roleText = tier === 'premium' ? 'DEMON CASTLE FOUNDER' : 'FOUNDER';

  return (
    <BlackFireBorder
      tier={tier}
      roundedClass="rounded-xl"
      rx={12}
      compact
      animationsEnabled={animationsEnabled}
      testId="founder-gameplay-chip"
      className={`inline-flex max-w-full ${isActive ? 'bf-active-seat' : ''} ${className}`}
      innerClassName="bg-[#0B0608] text-white px-2.5 py-1.5 flex items-center gap-2 min-w-0"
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
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="font-crest text-[11px] sm:text-xs font-extrabold text-white break-words">
            {player.name}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold uppercase tracking-[0.07em] text-red-200">
          <ShieldCheck className="w-2.5 h-2.5 text-red-400 shrink-0" aria-hidden="true" />
          <span>{roleText}</span>
          {seatTag && (
            <>
              <span className="text-red-400/70" aria-hidden="true">·</span>
              <span className="text-amber-200">{seatTag}</span>
            </>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center">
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
