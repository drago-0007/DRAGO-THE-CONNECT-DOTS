import { Crown, Gem, ShieldCheck, Sparkles } from 'lucide-react';
import {
  VIP_BADGE_LABEL,
  type IdentityTier,
  type TierAppearanceConfig,
} from '../../shared/types.ts';
import { getNameFontClass, getNameStyleClass } from '../utils/tierIdentity.ts';
import { FounderBadge } from './FounderBadge.tsx';

export function TierCrownMark({
  designId = 'crown-founder-dragon',
  className = 'w-6 h-6',
}: {
  designId?: string;
  className?: string;
}) {
  if (designId === 'crown-none') return null;
  if (designId === 'crown-spark') {
    return <Sparkles className={`${className} text-[#6366F1]`} aria-hidden="true" />;
  }
  if (designId === 'crown-vip-tiara') {
    return (
      <svg viewBox="0 0 48 34" className={className} fill="none" aria-hidden="true">
        <path
          d="M4 28 L8 10 L18 18 L24 6 L30 18 L40 10 L44 28 Z"
          fill="url(#vip-crown-grad)"
          stroke="#FDE047"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="14" r="3" fill="#C084FC" />
        <defs>
          <linearGradient id="vip-crown-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#9333EA" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (designId === 'crown-founder-imperial') {
    return (
      <svg viewBox="0 0 48 34" className={className} fill="none" aria-hidden="true">
        <path
          d="M4 29 L6 9 L16 17 L24 3 L32 17 L42 9 L44 29 Z"
          fill="#991B1B"
          stroke="#FBBF24"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <polygon points="24,11 28,19 24,25 20,19" fill="#EF4444" stroke="#FEF08A" strokeWidth="1" />
      </svg>
    );
  }
  // Default: Legendary Dragon Crown
  return (
    <svg viewBox="0 0 54 36" className={className} fill="none" aria-hidden="true">
      <path
        d="M4 30 L2 10 L14 18 L19 4 L27 16 L35 4 L40 18 L52 10 L50 30 Z"
        fill="#141418"
        stroke="#DC2626"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="27" cy="21" r="3.4" fill="#EF4444" />
      <path d="M10 30 H44" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function TierBadge({
  tier,
  label,
  size = 'xs',
  compact = false,
  className = '',
}: {
  tier: IdentityTier;
  label?: string | null;
  size?: 'xs' | 'sm' | 'md';
  compact?: boolean;
  className?: string;
}) {
  if (tier === 'founder') {
    return <FounderBadge label={label} size={size} compact={compact} className={className} />;
  }

  const sizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px]'
      : size === 'md'
        ? 'px-3 py-1 text-xs'
        : 'px-2.5 py-0.5 text-[11px]';

  if (tier === 'vip') {
    return (
      <span
        className={`tier-badge-vip inline-flex items-center gap-1 rounded-full font-extrabold uppercase tracking-wider whitespace-nowrap ${sizeClass} ${className}`}
        title={label || VIP_BADGE_LABEL}
      >
        <Gem className="w-3 h-3 shrink-0" />
        <span>{compact ? 'VIP' : (label || VIP_BADGE_LABEL).replace(/^💎\s*/, '')}</span>
      </span>
    );
  }

  return (
    <span
      className={`tier-badge-player inline-flex items-center gap-1 rounded-full font-bold uppercase tracking-wider whitespace-nowrap ${sizeClass} ${className}`}
    >
      <Sparkles className="w-2.5 h-2.5 shrink-0" />
      <span>{compact ? 'PLAYER' : 'CHALLENGER'}</span>
    </span>
  );
}

export function TierChatChip({
  tier,
  name,
  accountId,
  className = '',
}: {
  tier: IdentityTier;
  name: string;
  accountId?: string;
  className?: string;
}) {
  const wrapClass =
    tier === 'founder'
      ? 'bg-[#1A0D10]/95 border-[#DC2626]/70 text-[#FEF3C7]'
      : tier === 'vip'
        ? 'bg-[#2E1065]/92 border-[#F59E0B]/65 text-[#FEF3C7]'
        : 'bg-[#EEF2FF]/90 border-[#6366F1]/45 text-[#1E242B]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${wrapClass} ${className}`}
    >
      {tier === 'founder' ? (
        <Crown className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
      ) : tier === 'vip' ? (
        <Gem className="w-3.5 h-3.5 text-[#FDE047] shrink-0" />
      ) : (
        <Sparkles className="w-3.5 h-3.5 text-[#6366F1] shrink-0" />
      )}
      <span className="truncate max-w-[140px]">{name}</span>
      {accountId && (
        <span className="font-mono text-[10px] opacity-70 truncate max-w-[90px]">#{accountId.slice(-6)}</span>
      )}
      {tier === 'founder' && <ShieldCheck className="w-3 h-3 text-[#EF4444] shrink-0" />}
    </span>
  );
}

export function TierPlayerName({
  name,
  tier,
  appearance,
  showTitle = false,
  className = '',
}: {
  name: string;
  tier: IdentityTier;
  appearance?: Partial<TierAppearanceConfig> | null;
  showTitle?: boolean;
  className?: string;
}) {
  const styleClass = getNameStyleClass(
    appearance?.nameStyle ||
      (tier === 'founder'
        ? 'founder-black-red-grad'
        : tier === 'vip'
          ? 'vip-golden-glow'
          : 'player-azure-purple')
  );
  const fontClass = getNameFontClass(appearance?.nameFont || (tier === 'player' ? 'display' : 'crest'));
  const scale = Math.max(0.9, Math.min(1.25, Number(appearance?.nameSizeScale) || 1));

  return (
    <span className={`inline-flex flex-col leading-tight ${className}`}>
      <span
        style={{ fontSize: `${scale}em` }}
        className={`font-extrabold ${fontClass} ${styleClass}`}
      >
        {name}
      </span>
      {showTitle && appearance?.titleLabel && (
        <span
          className={`text-[10px] font-bold uppercase tracking-[0.16em] mt-0.5 ${
            tier === 'founder'
              ? 'text-[#FCA5A5]'
              : tier === 'vip'
                ? 'text-[#FDE68A]'
                : 'text-[#4F46E5]'
          }`}
        >
          {appearance.titleLabel}
        </span>
      )}
    </span>
  );
}
