import { memo, type CSSProperties } from 'react';
import type { GraphicsQuality } from '../../shared/types.ts';
import { getQualityBudget } from '../utils/animationLibrary.ts';
import { DragonSprite } from './DragonSystem.tsx';

export type FantasyEffectKind =
  | 'victory-shower'
  | 'draw-shimmer'
  | 'magic-circle'
  | 'portal'
  | 'lightning'
  | 'crystal-pulse';

interface FantasyFxOverlayProps {
  effect: FantasyEffectKind;
  animationsEnabled?: boolean;
  quality?: GraphicsQuality;
  color?: string;
  className?: string;
}

const VICTORY_PALETTE = ['#F59E0B', '#BE123C', '#1D63B8', '#1E7F6B', '#A855F7', '#FDE047'] as const;

const VICTORY_PARTICLES: readonly CSSProperties[] = Array.from({ length: 18 }).map((_, i) => {
  const bg = VICTORY_PALETTE[i % VICTORY_PALETTE.length];
  return {
    left: `${6 + ((i * 19) % 88)}%`,
    width: i % 3 === 0 ? '11px' : '9px',
    height: i % 2 === 0 ? '11px' : '15px',
    background: `radial-gradient(ellipse at center, ${bg} 0%, ${bg}cc 42%, transparent 74%)`,
    animationDelay: `${(i % 6) * 0.14}s`,
  };
});

/**
 * Reusable, non-blocking magical VFX overlay driven strictly by CSS transforms & opacity.
 * Automatically scales density for Low / Medium / High graphics tiers.
 */
export const FantasyFxOverlay = memo(function FantasyFxOverlay({
  effect,
  animationsEnabled = true,
  quality = 'medium',
  color = '#F59E0B',
  className = '',
}: FantasyFxOverlayProps) {
  if (!animationsEnabled) return null;
  const budget = getQualityBudget(quality);

  if (effect === 'victory-shower') {
    const count = Math.min(18, budget.fxBurstParticles);
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden fx-layer-contain ${className}`}
      >
        {VICTORY_PARTICLES.slice(0, count).map((particleStyle, i) => (
          <span
            key={i}
            className="fantasy-victory-burst absolute top-2 rounded-sm"
            style={particleStyle}
          />
        ))}
        {budget.enableVictoryDragon && (
          <DragonSprite
            variant="victory-entrance"
            className="absolute -top-3 right-2 w-20 h-12 opacity-85"
            animationsEnabled={animationsEnabled}
          />
        )}
      </div>
    );
  }

  if (effect === 'draw-shimmer') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      >
        <div
          className="fantasy-orb absolute inset-x-10 top-1/2 -translate-y-1/2 h-16 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(29,99,184,0.16), rgba(245,158,11,0.22), rgba(190,18,60,0.16))',
          }}
        />
      </div>
    );
  }

  if (effect === 'portal') {
    return (
      <div aria-hidden="true" className={`pointer-events-none relative ${className}`}>
        <svg viewBox="0 0 120 120" className="w-full h-full fantasy-portal-spin" fill="none">
          <circle cx="60" cy="60" r="46" stroke={color} strokeWidth="2.5" strokeDasharray="16 10" strokeOpacity="0.68" />
          <circle cx="60" cy="60" r="34" stroke="#7C3AED" strokeWidth="2" strokeDasharray="8 8" strokeOpacity="0.55" />
          <circle cx="60" cy="60" r="18" stroke="#FDE047" strokeWidth="1.6" strokeOpacity="0.45" />
        </svg>
      </div>
    );
  }

  if (effect === 'magic-circle') {
    return (
      <div aria-hidden="true" className={`pointer-events-none relative ${className}`}>
        <svg viewBox="0 0 120 120" className="w-full h-full fantasy-magic-circle" fill="none">
          <circle cx="60" cy="60" r="50" stroke={color} strokeWidth="1.8" strokeOpacity="0.55" />
          <polygon
            points="60,14 100,84 20,84"
            stroke={color}
            strokeWidth="1.4"
            strokeOpacity="0.4"
          />
          <polygon
            points="60,106 20,36 100,36"
            stroke={color}
            strokeWidth="1.4"
            strokeOpacity="0.4"
          />
        </svg>
      </div>
    );
  }

  if (effect === 'lightning') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      >
        <svg viewBox="0 0 200 100" className="w-full h-full fantasy-lightning-streak" fill="none">
          <path
            d="M20 50 L62 34 L76 58 L118 28 L138 54 L182 40"
            stroke="#EF4444"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  // crystal-pulse
  return (
    <div aria-hidden="true" className={`pointer-events-none relative ${className}`}>
      <svg viewBox="0 0 60 80" className="w-full h-full fantasy-crystal-float" fill="none">
        <polygon points="30,6 48,30 38,74 22,74 12,30" fill={color} fillOpacity="0.24" stroke={color} strokeWidth="2" />
        <line x1="30" y1="6" x2="30" y2="74" stroke="#FFFDF9" strokeOpacity="0.55" strokeWidth="1.4" />
      </svg>
    </div>
  );
});
