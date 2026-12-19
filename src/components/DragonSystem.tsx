import { memo } from 'react';

export type DragonVariant =
  | 'distant-soar'
  | 'cloud-peek'
  | 'landing'
  | 'breathing'
  | 'victory-entrance';

interface DragonSystemProps {
  variant?: DragonVariant;
  color?: string;
  accent?: string;
  className?: string;
  animationsEnabled?: boolean;
}

/**
 * Original SVG dragon sprite suite with wing flapping, tail movement,
 * blinking crimson eyes, gentle flame breath, and soaring/victory motions.
 */
export const DragonSprite = memo(function DragonSprite({
  variant = 'distant-soar',
  color = '#1E1B24',
  accent = '#B91C1C',
  className = 'w-20 h-12',
  animationsEnabled = true,
}: DragonSystemProps) {
  const paused = animationsEnabled ? '' : 'living-bg-paused';

  if (variant === 'distant-soar') {
    return (
      <svg
        viewBox="0 0 120 56"
        className={`${className} ${paused}`}
        fill="none"
        aria-hidden="true"
      >
        {/* Distant silhouette with sweeping flapping wings & swaying tail */}
        <g className="dragon-tail-sway" style={{ transformOrigin: '36px 32px' }}>
          <path
            d="M36 32 Q22 36 8 30 L14 35 Q25 40 38 35 Z"
            fill={color}
            opacity="0.72"
          />
        </g>
        <g className="dragon-wing-flap" style={{ transformOrigin: '58px 28px' }}>
          <path
            d="M58 28 C46 10, 32 6, 18 10 C28 16, 30 22, 24 26 C36 24, 46 26, 54 30 Z"
            fill={accent}
            opacity="0.76"
          />
        </g>
        <g className="dragon-wing-flap-delayed" style={{ transformOrigin: '62px 28px' }}>
          <path
            d="M62 28 C72 8, 88 5, 102 10 C92 16, 90 22, 95 26 C84 24, 74 26, 66 30 Z"
            fill={color}
            opacity="0.82"
          />
        </g>
        <path
          d="M36 31 Q54 25 76 26 Q86 24 94 27 Q88 32 76 32 Q54 35 36 33 Z"
          fill={color}
          opacity="0.88"
        />
        <circle cx="88" cy="27" r="1.4" fill="#EF4444" />
      </svg>
    );
  }

  if (variant === 'cloud-peek') {
    return (
      <svg
        viewBox="0 0 110 72"
        className={`dragon-peek-float ${className} ${paused}`}
        fill="none"
        aria-hidden="true"
      >
        {/* Soft cloud cushion */}
        <path
          d="M16 56 C8 56 8 42 18 40 C22 28 38 28 44 36 C54 26 74 28 76 40 C88 40 90 56 80 56 Z"
          fill="#FFFDF9"
          fillOpacity="0.9"
          stroke="#1E242B"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
        {/* Dragon head peeking over the cloud */}
        <g transform="translate(54, 30)">
          <path
            d="M-18 10 L-14 -10 L-5 2 L0 -12 L5 2 L14 -10 L18 10 Z"
            fill={color}
            stroke={accent}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <g className="drago-eye-blink">
            <ellipse cx="-7" cy="4" rx="3.2" ry="1.8" fill="#EF4444" />
            <ellipse cx="7" cy="4" rx="3.2" ry="1.8" fill="#EF4444" />
          </g>
        </g>
      </svg>
    );
  }

  // landing / breathing / victory-entrance
  return (
    <svg
      viewBox="0 0 150 96"
      className={`${
        variant === 'victory-entrance' ? 'dragon-victory-sweep' : 'fantasy-char-breathe'
      } ${className} ${paused}`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <filter id="dc-dragon-aura" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="0" stdDeviation="3.2" floodColor={accent} floodOpacity="0.7" />
        </filter>
      </defs>

      {/* Left Wing */}
      <g className="dragon-wing-flap" style={{ transformOrigin: '62px 46px' }}>
        <path
          d="M62 46 C46 18, 24 8, 6 16 C18 28, 18 36, 10 44 C26 40, 38 44, 44 54 C50 48, 56 48, 62 50 Z"
          fill={accent}
          stroke="#111827"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </g>
      {/* Right Wing */}
      <g className="dragon-wing-flap-delayed" style={{ transformOrigin: '88px 46px' }}>
        <path
          d="M88 46 C104 18, 126 8, 144 16 C132 28, 132 36, 140 44 C124 40, 112 44, 106 54 C100 48, 94 48, 88 50 Z"
          fill={color}
          stroke={accent}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </g>

      {/* Swaying tail */}
      <g className="dragon-tail-sway" style={{ transformOrigin: '75px 72px' }}>
        <path
          d="M74 72 Q58 84 42 78 L48 86 Q62 92 78 78 Z"
          fill={color}
          stroke="#111827"
          strokeWidth="1.4"
        />
      </g>

      {/* Body & neck */}
      <ellipse cx="75" cy="60" rx="17" ry="18" fill={color} stroke="#111827" strokeWidth="1.8" />
      <ellipse cx="75" cy="62" rx="9" ry="11" fill="#7F1D1D" fillOpacity="0.6" />

      {/* Horns & head */}
      <g filter={variant === 'victory-entrance' ? 'url(#dc-dragon-aura)' : undefined}>
        <path d="M62 34 L54 20 L67 28 Z M88 34 L96 20 L83 28 Z" fill="#F59E0B" stroke="#111827" strokeWidth="1.2" />
        <ellipse cx="75" cy="39" rx="14" ry="11" fill={color} stroke="#111827" strokeWidth="1.8" />
        <g className="drago-eye-blink">
          <ellipse cx="69" cy="37" rx="3" ry="2.2" fill="#EF4444" />
          <ellipse cx="81" cy="37" rx="3" ry="2.2" fill="#EF4444" />
          <circle cx="69" cy="37" r="1" fill="#FEF3C7" />
          <circle cx="81" cy="37" r="1" fill="#FEF3C7" />
        </g>
        <path d="M71 44 Q75 47 79 44" stroke="#FCA5A5" strokeWidth="1.2" strokeLinecap="round" />
      </g>

      {/* Gentle flame breath for breathing & victory variants */}
      {(variant === 'breathing' || variant === 'victory-entrance') && (
        <g className="fantasy-orb" style={{ transformOrigin: '75px 46px' }}>
          <path
            d="M71 45 Q75 56 79 45 Q84 52 75 62 Q66 52 71 45 Z"
            fill="#F59E0B"
            fillOpacity="0.72"
          />
          <circle cx="75" cy="52" r="3" fill="#EF4444" fillOpacity="0.82" />
        </g>
      )}
    </svg>
  );
});
