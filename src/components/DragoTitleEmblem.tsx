import { memo, type CSSProperties } from 'react';
import type { GraphicsQuality } from '../../shared/types.ts';

interface DragoTitleEmblemProps {
  subtitle?: string;
  compact?: boolean;
  animationsEnabled?: boolean;
  quality?: GraphicsQuality;
  className?: string;
}

function buildEmbers(count: 2 | 4 | 6): readonly CSSProperties[] {
  return Array.from({ length: count }).map((_, idx): CSSProperties => {
    const even = idx % 2 === 0;
    return {
      left: `${14 + idx * (72 / Math.max(1, count - 1))}%`,
      width: even ? '11px' : '9px',
      height: even ? '11px' : '9px',
      marginLeft: even ? '-3.5px' : '-3px',
      marginBottom: even ? '-3.5px' : '-3px',
      background: even
        ? 'radial-gradient(circle, #EF4444 0%, rgba(220,38,38,0.5) 40%, transparent 72%)'
        : 'radial-gradient(circle, #F59E0B 0%, rgba(245,158,11,0.5) 40%, transparent 72%)',
      animationDelay: `${-idx * 1.4}s`,
      animationDuration: `${4.8 + (idx % 3) * 0.9}s`,
    };
  });
}

const EMBERS_BY_COUNT: Record<2 | 4 | 6, readonly CSSProperties[]> = {
  2: buildEmbers(2),
  4: buildEmbers(4),
  6: buildEmbers(6),
};

/**
 * Premium black & dark-red metallic DRAGO emblem with peeking dragon eyes,
 * smooth animated dragon wings, subtle magical smoke, and glowing crimson edges.
 */
export const DragoTitleEmblem = memo(function DragoTitleEmblem({
  subtitle = 'DEMON CASTLE',
  compact = false,
  animationsEnabled = true,
  quality = 'medium',
  className = '',
}: DragoTitleEmblemProps) {
  const pausedClass = animationsEnabled ? '' : 'living-bg-paused';
  const showSmoke = quality !== 'low';
  const emberCount = quality === 'high' ? 6 : quality === 'medium' ? 4 : 2;

  return (
    <div
      className={`drago-title-entrance relative inline-flex flex-col items-center select-none ${pausedClass} ${className}`}
    >
      {/* Subtle rising magical smoke behind title */}
      {showSmoke && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-8 -top-5 bottom-0 overflow-hidden rounded-full"
        >
          <span
            className="drago-smoke-drift absolute left-[18%] top-2 h-14 w-24 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(153,27,27,0.22) 0%, rgba(17,24,39,0.14) 55%, transparent 78%)',
            }}
          />
          <span
            className="drago-smoke-drift absolute right-[16%] top-1 h-16 w-28 rounded-full"
            style={{
              animationDelay: '-3.5s',
              background:
                'radial-gradient(circle, rgba(190,18,60,0.2) 0%, rgba(15,23,42,0.12) 55%, transparent 78%)',
            }}
          />
        </div>
      )}

      {/* Drifting crimson embers around the crest (radial-gradient halos replace box-shadow blurs) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
        {EMBERS_BY_COUNT[emberCount].map((emberStyle, idx) => (
          <span
            key={idx}
            className="fantasy-ember fx-layer-contain absolute bottom-1 rounded-full"
            style={emberStyle}
          />
        ))}
      </div>

      {/* Main SVG Dragon-Winged Metallic Crest */}
      <svg
        viewBox="0 0 420 112"
        className={`${compact ? 'w-[240px] sm:w-[290px]' : 'w-[290px] sm:w-[360px] lg:w-[400px]'} h-auto overflow-visible relative z-10`}
        role="img"
        aria-label={`DRAGO — ${subtitle}`}
      >
        <defs>
          <linearGradient id="drago-metal-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3F0A14" />
            <stop offset="32%" stopColor="#141418" />
            <stop offset="56%" stopColor="#09090B" />
            <stop offset="78%" stopColor="#7F1D1D" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <linearGradient id="drago-wing-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1F0B10" />
            <stop offset="60%" stopColor="#7F1D1D" />
            <stop offset="100%" stopColor="#991B1B" stopOpacity="0.88" />
          </linearGradient>
        </defs>

        {/* Left sweeping dragon wing behind title */}
        <g
          className="dragon-wing-unfold"
          style={{ transformOrigin: '148px 56px' }}
          aria-hidden="true"
        >
          <path
            d="M148 56 C126 32, 96 18, 42 20 C56 30, 58 38, 48 44 C64 42, 74 47, 72 56 C86 52, 98 55, 102 65 C118 59, 134 61, 148 64 Z"
            fill="url(#drago-wing-grad)"
            fillOpacity="0.92"
            stroke="#111827"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M144 57 C118 39, 86 30, 54 26 M138 59 C112 48, 86 46, 62 44 M134 61 C116 56, 100 56, 84 56"
            stroke="#FCA5A5"
            strokeOpacity="0.35"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </g>

        {/* Right sweeping dragon wing behind title */}
        <g
          className="dragon-wing-unfold-right"
          style={{ transformOrigin: '272px 56px' }}
          aria-hidden="true"
        >
          <path
            d="M272 56 C294 32, 324 18, 378 20 C364 30, 362 38, 372 44 C356 42, 346 47, 348 56 C334 52, 322 55, 318 65 C302 59, 286 61, 272 64 Z"
            fill="url(#drago-wing-grad)"
            fillOpacity="0.92"
            stroke="#111827"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M276 57 C302 39, 334 30, 366 26 M282 59 C308 48, 334 46, 358 44 M286 61 C304 56, 320 56, 336 56"
            stroke="#FCA5A5"
            strokeOpacity="0.35"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </g>

        {/* Dragon head silhouette & glowing blinking crimson eyes peeking above title */}
        <g aria-hidden="true" transform="translate(210, 26)">
          <path
            d="M-36 16 L-24 -6 L-12 6 L0 -12 L12 6 L24 -6 L36 16 Z"
            fill="#141418"
            stroke="#991B1B"
            strokeWidth="1.2"
            strokeLinejoin="round"
            opacity="0.9"
          />
          <g className="drago-eye-blink">
            {/* Layered halo replaces expensive SVG Gaussian blur filter during blink */}
            <path d="M-21 10 Q-14 5 -7 11 Q-14 14 -21 10 Z" fill="#EF4444" fillOpacity="0.35" stroke="#EF4444" strokeOpacity="0.32" strokeWidth="4" strokeLinejoin="round" />
            <path d="M7 11 Q14 5 21 10 Q14 14 7 11 Z" fill="#EF4444" fillOpacity="0.35" stroke="#EF4444" strokeOpacity="0.32" strokeWidth="4" strokeLinejoin="round" />
            <path d="M-21 10 Q-14 5 -7 11 Q-14 14 -21 10 Z" fill="#EF4444" />
            <path d="M7 11 Q14 5 21 10 Q14 14 7 11 Z" fill="#EF4444" />
            <line x1="-14" y1="8" x2="-14" y2="12" stroke="#111827" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="14" y1="8" x2="14" y2="12" stroke="#111827" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </g>

        {/* Metallic Black & Dark-Red DRAGO Wordmark (layered drop shadow + crimson edge halo, zero SVG filter stall) */}
        <text
          x="210"
          y="80"
          textAnchor="middle"
          fontFamily="'Cinzel', Georgia, serif"
          fontSize="58"
          fontWeight="900"
          letterSpacing="8"
          fill="#111827"
          fillOpacity="0.28"
          stroke="#DC2626"
          strokeOpacity="0.32"
          strokeWidth="6.5"
          paintOrder="stroke fill"
          aria-hidden="true"
        >
          DRAGO
        </text>
        <text
          x="210"
          y="78"
          textAnchor="middle"
          fontFamily="'Cinzel', Georgia, serif"
          fontSize="58"
          fontWeight="900"
          letterSpacing="8"
          fill="url(#drago-metal-grad)"
          stroke="#EF4444"
          strokeWidth="1.45"
          paintOrder="stroke fill"
        >
          DRAGO
        </text>

        {/* Metallic bevel sheen highlight across upper edge */}
        <line
          x1="92"
          y1="88"
          x2="328"
          y2="88"
          stroke="#DC2626"
          strokeWidth="2"
          strokeLinecap="round"
          strokeOpacity="0.82"
        />
        <polygon points="210,83 216,88 210,93 204,88" fill="#141418" stroke="#F87171" strokeWidth="1.2" />

        {/* Subtitle ribbon */}
        {subtitle && (
          <text
            x="210"
            y="105"
            textAnchor="middle"
            fontFamily="'Cinzel', Georgia, serif"
            fontSize="12.5"
            fontWeight="700"
            letterSpacing="4.5"
            fill="#7F1D1D"
          >
            {subtitle}
          </text>
        )}
      </svg>
    </div>
  );
});
