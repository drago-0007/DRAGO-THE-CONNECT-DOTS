import { memo } from 'react';

export type FantasyCharacterType =
  | 'knight'
  | 'princess-mage'
  | 'forest-spirit'
  | 'baby-dragon'
  | 'sketch-owl'
  | 'pencil-sprite';

interface FantasyCharacterProps {
  character: FantasyCharacterType;
  mood?: 'idle' | 'happy' | 'victory';
  className?: string;
  animationsEnabled?: boolean;
}

/**
 * Original fantasy & storybook companion characters with natural idle bobbing,
 * blinking, floating, and happy/victory motion classes.
 */
export const FantasyCharacter = memo(function FantasyCharacter({
  character,
  mood = 'idle',
  className = 'w-12 h-14',
  animationsEnabled = true,
}: FantasyCharacterProps) {
  const animClass = !animationsEnabled
    ? 'living-bg-paused'
    : mood === 'victory'
      ? 'fantasy-char-hop'
      : mood === 'happy'
        ? 'living-float-bob'
        : 'living-float-gentle';

  if (character === 'knight') {
    return (
      <svg viewBox="0 0 56 64" className={`${animClass} ${className}`} fill="none" aria-hidden="true">
        <path d="M24 12 L28 4 L34 11" stroke="#BE123C" strokeWidth="3" strokeLinecap="round" />
        <rect x="19" y="13" width="18" height="16" rx="7" fill="#E2E8F0" stroke="#1E242B" strokeWidth="1.8" />
        <rect x="22" y="19" width="12" height="4" rx="2" fill="#1E242B" />
        <g className="drago-eye-blink">
          <circle cx="25" cy="21" r="1" fill="#60A5FA" />
          <circle cx="31" cy="21" r="1" fill="#60A5FA" />
        </g>
        <path d="M18 30 L38 30 L36 48 L20 48 Z" fill="#1D63B8" stroke="#1E242B" strokeWidth="1.8" strokeLinejoin="round" />
        {/* Tiny shield */}
        <path d="M10 31 L20 31 L19 42 L15 46 L11 42 Z" fill="#FEF3C7" stroke="#B4690E" strokeWidth="1.5" />
        {/* Wooden practice sword */}
        <path d="M40 38 L48 18" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M38 35 L43 37" stroke="#B4690E" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (character === 'princess-mage') {
    return (
      <svg viewBox="0 0 56 64" className={`${animClass} ${className}`} fill="none" aria-hidden="true">
        <path d="M20 14 L23 7 L28 11 L33 7 L36 14 Z" fill="#FDE68A" stroke="#B4690E" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="28" cy="20" r="8" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.7" />
        <g className="drago-eye-blink">
          <circle cx="25.5" cy="19.5" r="1" fill="#1E242B" />
          <circle cx="30.5" cy="19.5" r="1" fill="#1E242B" />
        </g>
        <path d="M25.5 23 Q28 25 30.5 23" stroke="#BE123C" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M20 29 Q28 27 36 29 L41 51 L15 51 Z" fill="#FCE7F3" stroke="#BE123C" strokeWidth="1.7" strokeLinejoin="round" />
        {/* Star wand */}
        <line x1="37" y1="36" x2="47" y2="21" stroke="#7C3AED" strokeWidth="1.8" strokeLinecap="round" />
        <polygon points="48,15 50,19 54,20 51,22 52,26 48,24 44,26 45,22 42,20 46,19" fill="#FEF08A" stroke="#B4690E" strokeWidth="1" />
      </svg>
    );
  }

  if (character === 'forest-spirit') {
    return (
      <svg viewBox="0 0 52 58" className={`${animClass} ${className}`} fill="none" aria-hidden="true">
        <path d="M26 12 Q18 4 14 14 Q22 16 26 14 Z M26 12 Q34 4 38 14 Q30 16 26 14 Z" fill="#86EFAC" stroke="#1E7F6B" strokeWidth="1.3" />
        <ellipse cx="26" cy="29" rx="13" ry="15" fill="#ECFDF5" stroke="#1E7F6B" strokeWidth="1.7" />
        <g className="drago-eye-blink">
          <circle cx="22" cy="27" r="1.5" fill="#1E242B" />
          <circle cx="30" cy="27" r="1.5" fill="#1E242B" />
        </g>
        <circle cx="19" cy="31" r="2" fill="#FBCFE8" opacity="0.7" />
        <circle cx="33" cy="31" r="2" fill="#FBCFE8" opacity="0.7" />
      </svg>
    );
  }

  if (character === 'baby-dragon') {
    return (
      <svg viewBox="0 0 58 58" className={`${animClass} ${className}`} fill="none" aria-hidden="true">
        <g className="dragon-wing-flap" style={{ transformOrigin: '20px 30px' }}>
          <path d="M20 30 Q8 18 6 28 Q12 34 20 34 Z" fill="#BE123C" stroke="#1E242B" strokeWidth="1.4" />
        </g>
        <g className="dragon-wing-flap-delayed" style={{ transformOrigin: '38px 30px' }}>
          <path d="M38 30 Q50 18 52 28 Q46 34 38 34 Z" fill="#BE123C" stroke="#1E242B" strokeWidth="1.4" />
        </g>
        <ellipse cx="29" cy="34" rx="11" ry="12" fill="#1F2937" stroke="#111827" strokeWidth="1.6" />
        <ellipse cx="29" cy="36" rx="6" ry="7" fill="#FCA5A5" opacity="0.55" />
        <path d="M22 18 L19 10 L26 16 M36 18 L39 10 L32 16" fill="#F59E0B" stroke="#1E242B" strokeWidth="1.2" />
        <circle cx="29" cy="22" r="8" fill="#1F2937" stroke="#111827" strokeWidth="1.6" />
        <g className="drago-eye-blink">
          <circle cx="26" cy="21.5" r="1.5" fill="#EF4444" />
          <circle cx="32" cy="21.5" r="1.5" fill="#EF4444" />
        </g>
      </svg>
    );
  }

  if (character === 'sketch-owl') {
    return (
      <svg viewBox="0 0 54 58" className={`${animClass} ${className}`} fill="none" aria-hidden="true">
        <path d="M16 18 L14 9 L22 14 M38 18 L40 9 L32 14" fill="#DDD6FE" stroke="#1E242B" strokeWidth="1.5" />
        <ellipse cx="27" cy="32" rx="14" ry="17" fill="#EDE9FE" stroke="#1E242B" strokeWidth="1.7" />
        <g className="drago-eye-blink">
          <circle cx="22" cy="26" r="4" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.4" />
          <circle cx="32" cy="26" r="4" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.4" />
          <circle cx="22" cy="26" r="1.5" fill="#1E242B" />
          <circle cx="32" cy="26" r="1.5" fill="#1E242B" />
        </g>
        <polygon points="27,29 24,33 30,33" fill="#F59E0B" stroke="#1E242B" strokeWidth="1.1" />
      </svg>
    );
  }

  // pencil-sprite
  return (
    <svg viewBox="0 0 52 60" className={`${animClass} ${className}`} fill="none" aria-hidden="true">
      <rect x="20" y="14" width="12" height="28" rx="3" fill="#FDE68A" stroke="#1E242B" strokeWidth="1.7" />
      <rect x="20" y="9" width="12" height="6" rx="2" fill="#F4A3B4" stroke="#1E242B" strokeWidth="1.5" />
      <polygon points="20,42 26,54 32,42" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="24,50 26,54 28,50" fill="#1E242B" />
      <g className="drago-eye-blink">
        <circle cx="24" cy="26" r="1.2" fill="#1E242B" />
        <circle cx="28" cy="26" r="1.2" fill="#1E242B" />
      </g>
      <path d="M24 30 Q26 32 28 30" stroke="#BE123C" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
});
