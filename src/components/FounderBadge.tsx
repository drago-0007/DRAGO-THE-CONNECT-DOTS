import { Crown } from 'lucide-react';
import { FOUNDER_BADGE_LABEL } from '../../shared/types.ts';

interface FounderBadgeProps {
  label?: string | null;
  size?: 'xs' | 'sm' | 'md';
  compact?: boolean;
  className?: string;
}

export function FounderBadge({
  label,
  size = 'sm',
  compact = false,
  className = '',
}: FounderBadgeProps) {
  const sizeClasses =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px]'
      : size === 'md'
        ? 'px-3.5 py-1.5 text-xs sm:text-sm'
        : 'px-2.5 py-0.5 text-[11px]';

  const iconClasses =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  const displayText = compact ? 'FOUNDER' : (label || FOUNDER_BADGE_LABEL).replace(/^👑\s*/, '');

  return (
    <span
      className={`founder-badge ${sizeClasses} ${className}`}
      title={label || FOUNDER_BADGE_LABEL}
      aria-label={label || FOUNDER_BADGE_LABEL}
    >
      <span className="founder-badge-crown" aria-hidden="true">
        <Crown className={`${iconClasses} text-[#D97706] fill-[#FBBF24]`} />
      </span>
      <span className="bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#B45309] bg-clip-text text-transparent font-extrabold">
        {displayText}
      </span>
    </span>
  );
}
