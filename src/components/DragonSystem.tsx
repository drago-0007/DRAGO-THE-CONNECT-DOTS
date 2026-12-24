import { memo } from 'react';
import type { GraphicsQuality } from '../../shared/types.ts';

export type DragonVariant =
  | 'distant-soar'
  | 'cloud-peek'
  | 'landing'
  | 'breathing'
  | 'victory-entrance';

export type DragonFlightPhase = 'entrance' | 'idle' | 'awaken' | 'exit';

export interface ArticulatedDragonProps {
  /** Normalized wingbeat angle in degrees (negative = upstroke, positive = downstroke). */
  wingAngle?: number;
  /** Wing expansion factor from folded (0.35) to full majestic span (1.0). */
  wingSpread?: number;
  /** Serpentine tail sway phase in radians. */
  tailPhase?: number;
  /** Head tilt/turn angle in degrees. */
  headAngle?: number;
  /** Neck extension/pitch angle in degrees. */
  neckAngle?: number;
  /** Jaw open factor 0..1 for awakening roar/breath. */
  jawOpen?: number;
  /** Controlled ember/plasma breath intensity 0..1. */
  breathIntensity?: number;
  /** Eye glow luminance factor 0..1. */
  eyeGlow?: number;
  /** Eyelid closure 0 (open) .. 1 (fully blinked). */
  blinkAmount?: number;
  /** Chest breathing expansion factor -1..1. */
  breathing?: number;
  /** Body hover bob offset in SVG units. */
  bodyBob?: number;
  /** Body banking pitch angle in degrees. */
  bodyPitch?: number;
  /** High-level cinematic flight phase for semantic hooks & CSS fallback. */
  flightPhase?: DragonFlightPhase;
  /** Quality budget for secondary glow/ribs/embers. */
  quality?: GraphicsQuality;
  /** Disable intensive glow & secondary motion when reduced motion is active. */
  reducedMotion?: boolean;
  /** Optional class name for positioning/sizing. */
  className?: string;
  /** Primary metallic obsidian scale colour. */
  color?: string;
  /** Crimson membrane & horn rim accent colour. */
  accent?: string;
  /** Gold/amber molten core accent. */
  goldAccent?: string;
  /** Unique filter ID prefix when rendering multiple dragons simultaneously. */
  filterPrefix?: string;
}

interface DragonSystemProps {
  variant?: DragonVariant;
  color?: string;
  accent?: string;
  className?: string;
  animationsEnabled?: boolean;
}

/**
 * Multi-joint articulated original DRAGO dragon rig.
 * Supports independent control over outer/inner wings, segmented serpentine tail,
 * neck, head turn, jaw, breathing chest core, eyelid blink, crimson eye glow,
 * and molten ember breath—driven cleanly by requestAnimationFrame in cinematics
 * or CSS fallback in ambient scenes.
 */
export const ArticulatedDragon = memo(function ArticulatedDragon({
  wingAngle = 0,
  wingSpread = 1,
  tailPhase = 0,
  headAngle = 0,
  neckAngle = 0,
  jawOpen = 0,
  breathIntensity = 0,
  eyeGlow = 0.85,
  blinkAmount = 0,
  breathing = 0,
  bodyBob = 0,
  bodyPitch = 0,
  flightPhase = 'idle',
  quality = 'high',
  reducedMotion = false,
  className = 'w-full h-full',
  color = '#12101A',
  accent = '#991B1B',
  goldAccent = '#F59E0B',
  filterPrefix = 'drago-rig',
}: ArticulatedDragonProps) {
  const safeWing = Math.max(-42, Math.min(42, wingAngle));
  const safeSpread = Math.max(0.35, Math.min(1.15, wingSpread));
  const safeBreath = Math.max(0, Math.min(1, breathIntensity));
  const safeJaw = Math.max(0, Math.min(1, jawOpen));
  const safeBlink = Math.max(0, Math.min(1, blinkAmount));
  const safeGlow = Math.max(0.15, Math.min(1.2, eyeGlow));
  const eyeScaleY = Math.max(0.08, 1 - safeBlink * 0.92);

  // Segmented 3-joint serpentine tail sway
  const t1 = Math.sin(tailPhase) * (reducedMotion ? 2 : 9);
  const t2 = Math.sin(tailPhase - 0.85) * (reducedMotion ? 3 : 14);
  const t3 = Math.sin(tailPhase - 1.7) * (reducedMotion ? 3 : 18);

  const chestScaleX = 1 + breathing * 0.035;
  const chestScaleY = 1 + breathing * 0.05;
  const enableGlow = quality !== 'low' && !reducedMotion;
  const enableMembraneDetails = quality !== 'low';

  const wingGradL = `${filterPrefix}-wl`;
  const wingGradR = `${filterPrefix}-wr`;
  const bodyGrad = `${filterPrefix}-body`;
  const breathGrad = `${filterPrefix}-breath`;

  return (
    <svg
      viewBox="-260 -180 520 340"
      className={className}
      fill="none"
      aria-hidden="true"
      data-dragon-rig="articulated"
      data-flight-phase={flightPhase}
    >
      <defs>
        <linearGradient id={wingGradL} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.96" />
          <stop offset="52%" stopColor="#450A0A" stopOpacity="0.96" />
          <stop offset="100%" stopColor={color} stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id={wingGradR} x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.96" />
          <stop offset="52%" stopColor="#450A0A" stopOpacity="0.96" />
          <stop offset="100%" stopColor={color} stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id={bodyGrad} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#3B3348" />
          <stop offset="38%" stopColor={color} />
          <stop offset="100%" stopColor="#07060B" />
        </linearGradient>
        <radialGradient id={breathGrad} cx="50%" cy="15%" r="85%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
          <stop offset="35%" stopColor={goldAccent} stopOpacity="0.72" />
          <stop offset="68%" stopColor="#DC2626" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#450A0A" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g transform={`translate(0 ${bodyBob}) rotate(${bodyPitch})`}>
        {/* === JOINT 1–3: ARTICULATED SERPENTINE TAIL === */}
        <g transform={`translate(0 38) rotate(${t1 * 0.55})`}>
          <path
            d="M-12 0 Q0 18 12 0 L8 42 Q0 48 -8 42 Z"
            fill={`url(#${bodyGrad})`}
            stroke="#52525B"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <g transform={`translate(0 36) rotate(${t2})`}>
            <path
              d="M-8 0 L8 0 L5 38 Q0 42 -5 38 Z"
              fill={color}
              stroke={accent}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <g transform={`translate(0 34) rotate(${t3})`}>
              <path
                d="M-5 0 L5 0 L2 28 L0 36 L-2 28 Z"
                fill={color}
                stroke={goldAccent}
                strokeOpacity="0.5"
                strokeWidth="0.9"
              />
              {/* Spear tail tip */}
              <path
                d="M0 24 L9 38 L0 48 L-9 38 Z"
                fill={accent}
                stroke={goldAccent}
                strokeOpacity="0.65"
                strokeWidth="0.9"
              />
            </g>
          </g>
        </g>

        {/* === LEFT WING (Inner Shoulder + Outer Elbow Joint) === */}
        <g transform={`translate(-22 -8) rotate(${safeWing}) scale(${safeSpread} 1)`}>
          {/* Inner arm & membrane */}
          <path
            d="M0 0 C-36 -48, -96 -90, -148 -78 C-122 -42, -108 -12, -114 26 C-80 10, -44 10, -8 24 Z"
            fill={`url(#${wingGradL})`}
            stroke="#1E1B24"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Leading wing bone highlight */}
          <path
            d="M0 0 C-34 -46, -86 -82, -146 -78"
            stroke={goldAccent}
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Outer articulated wingtip */}
          <g transform={`translate(-112 -52) rotate(${safeWing * 0.42})`}>
            <path
              d="M0 0 C-48 -28, -96 -22, -128 8 C-102 18, -86 38, -80 62 C-58 46, -34 40, -10 52 C-6 30, -4 14, 0 0 Z"
              fill={`url(#${wingGradL})`}
              stroke="#1E1B24"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {enableMembraneDetails && (
              <>
                <path d="M0 0 L-82 58" stroke="#18181B" strokeOpacity="0.7" strokeWidth="1.4" />
                <path d="M0 0 L-108 26" stroke="#18181B" strokeOpacity="0.7" strokeWidth="1.4" />
                <path d="M-24 -12 L-126 6" stroke={accent} strokeOpacity="0.55" strokeWidth="1.2" />
              </>
            )}
          </g>
          {enableMembraneDetails && (
            <>
              <path d="M-24 -14 L-98 18" stroke="#18181B" strokeOpacity="0.65" strokeWidth="1.5" />
              <path d="M-64 -44 L-62 14" stroke="#18181B" strokeOpacity="0.6" strokeWidth="1.4" />
            </>
          )}
        </g>

        {/* === RIGHT WING (Inner Shoulder + Outer Elbow Joint) === */}
        <g transform={`translate(22 -8) rotate(${-safeWing}) scale(${safeSpread} 1)`}>
          <path
            d="M0 0 C36 -48, 96 -90, 148 -78 C122 -42, 108 -12, 114 26 C80 10, 44 10, 8 24 Z"
            fill={`url(#${wingGradR})`}
            stroke="#1E1B24"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M0 0 C34 -46, 86 -82, 146 -78"
            stroke={goldAccent}
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <g transform={`translate(112 -52) rotate(${-safeWing * 0.42})`}>
            <path
              d="M0 0 C48 -28, 96 -22, 128 8 C102 18, 86 38, 80 62 C58 46, 34 40, 10 52 C6 30, 4 14, 0 0 Z"
              fill={`url(#${wingGradR})`}
              stroke="#1E1B24"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {enableMembraneDetails && (
              <>
                <path d="M0 0 L82 58" stroke="#18181B" strokeOpacity="0.7" strokeWidth="1.4" />
                <path d="M0 0 L108 26" stroke="#18181B" strokeOpacity="0.7" strokeWidth="1.4" />
                <path d="M24 -12 L126 6" stroke={accent} strokeOpacity="0.55" strokeWidth="1.2" />
              </>
            )}
          </g>
          {enableMembraneDetails && (
            <>
              <path d="M24 -14 L98 18" stroke="#18181B" strokeOpacity="0.65" strokeWidth="1.5" />
              <path d="M64 -44 L62 14" stroke="#18181B" strokeOpacity="0.6" strokeWidth="1.4" />
            </>
          )}
        </g>

        {/* === LOWER TALONS (Subtle depth silhouette) === */}
        <g opacity="0.86">
          <path d="M-24 28 L-34 52 L-40 58 M-34 52 L-30 62 M-34 52 L-24 58" stroke="#3F3F46" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M24 28 L34 52 L40 58 M34 52 L30 62 M34 52 L24 58" stroke="#3F3F46" strokeWidth="2.4" strokeLinecap="round" />
        </g>

        {/* === TORSO & BREATHING MOLTEN CHEST CORE === */}
        <g transform={`scale(${chestScaleX} ${chestScaleY})`}>
          <path
            d="M0 -34 C28 -30, 38 -4, 30 28 C22 46, 12 52, 0 54 C-12 52, -22 46, -30 28 C-38 -4, -28 -30, 0 -34 Z"
            fill={`url(#${bodyGrad})`}
            stroke="#52525B"
            strokeOpacity="0.55"
            strokeWidth="1.6"
          />
          {/* Armored chest plates */}
          <path d="M-16 -10 Q0 -2 16 -10 M-18 6 Q0 14 18 6 M-14 22 Q0 28 14 22" stroke="#71717A" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Glowing ember chest core during awakening/breathing */}
          <ellipse
            cx="0"
            cy="2"
            rx="12"
            ry="15"
            fill={accent}
            opacity={0.18 + Math.max(0, breathing) * 0.22 + safeBreath * 0.42}
          />
          <ellipse
            cx="0"
            cy="2"
            rx="5.5"
            ry="7.5"
            fill={goldAccent}
            opacity={0.1 + safeBreath * 0.65}
          />
        </g>

        {/* === ARTICULATED NECK === */}
        <g transform={`translate(0 -30) rotate(${neckAngle})`}>
          <path
            d="M-16 6 Q-18 -20 -11 -40 L11 -40 Q18 -20 16 6 Z"
            fill={`url(#${bodyGrad})`}
            stroke="#52525B"
            strokeOpacity="0.45"
            strokeWidth="1.4"
          />
          {/* Dorsal crest spines */}
          <path d="M-3 -32 L0 -42 L3 -32 M-3 -18 L0 -27 L3 -18 M-3 -4 L0 -12 L3 -4" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />

          {/* === ARTICULATED HEAD, HORNS, EYES & JAW === */}
          <g transform={`translate(0 -44) rotate(${headAngle})`}>
            {/* Swept Crown Horns */}
            <path
              d="M-14 -10 C-26 -24, -36 -42, -30 -58 C-24 -44, -14 -28, -6 -16 Z"
              fill={color}
              stroke={goldAccent}
              strokeOpacity="0.72"
              strokeWidth="1.3"
            />
            <path
              d="M14 -10 C26 -24, 36 -42, 30 -58 C24 -44, 14 -28, 6 -16 Z"
              fill={color}
              stroke={goldAccent}
              strokeOpacity="0.72"
              strokeWidth="1.3"
            />
            {/* Secondary cheek spikes */}
            <path d="M-20 0 L-36 -8 L-24 10 Z M20 0 L36 -8 L24 10 Z" fill={accent} stroke="#18181B" strokeWidth="1" />

            {/* Skull plate */}
            <path
              d="M0 -24 C18 -22, 26 -8, 22 10 C18 22, 10 30, 0 32 C-10 30, -18 22, -22 10 C-26 -8, -18 -22, 0 -24 Z"
              fill={`url(#${bodyGrad})`}
              stroke="#71717A"
              strokeOpacity="0.6"
              strokeWidth="1.5"
            />
            {/* Brow ridge */}
            <path d="M-20 -4 L-6 2 L0 -2 L6 2 L20 -4" stroke={goldAccent} strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />

            {/* Blinking Crimson-Gold Dragon Eyes (layered halos avoid SVG Gaussian blur stalls) */}
            <g opacity={safeGlow}>
              <g transform={`translate(-10 -2) scale(1 ${eyeScaleY})`}>
                {enableGlow && (
                  <ellipse cx="0" cy="-0.5" rx="11" ry="6.5" fill="#EF4444" fillOpacity="0.28" />
                )}
                {enableGlow && (
                  <path d="M-7 -2 Q0 -5.5 7 1 Q0 4.5 -7 -2 Z" fill="#EF4444" fillOpacity="0.38" stroke="#EF4444" strokeOpacity="0.34" strokeWidth="4.2" strokeLinejoin="round" />
                )}
                <path d="M-7 -2 Q0 -5.5 7 1 Q0 4.5 -7 -2 Z" fill="#EF4444" />
                <ellipse cx="0.5" cy="0" rx="1.6" ry="3.2" fill="#FEF08A" />
              </g>
              <g transform={`translate(10 -2) scale(1 ${eyeScaleY})`}>
                {enableGlow && (
                  <ellipse cx="0" cy="-0.5" rx="11" ry="6.5" fill="#EF4444" fillOpacity="0.28" />
                )}
                {enableGlow && (
                  <path d="M7 -2 Q0 -5.5 -7 1 Q0 4.5 7 -2 Z" fill="#EF4444" fillOpacity="0.38" stroke="#EF4444" strokeOpacity="0.34" strokeWidth="4.2" strokeLinejoin="round" />
                )}
                <path d="M7 -2 Q0 -5.5 -7 1 Q0 4.5 7 -2 Z" fill="#EF4444" />
                <ellipse cx="-0.5" cy="0" rx="1.6" ry="3.2" fill="#FEF08A" />
              </g>
            </g>

            {/* Lower Jaw & Controlled Fire/Energy Breath */}
            <g transform={`translate(0 ${14 + safeJaw * 7})`}>
              <path
                d="M-11 0 Q0 14 11 0 Q6 16 0 19 Q-6 16 -11 0 Z"
                fill="#09090B"
                stroke={accent}
                strokeOpacity="0.7"
                strokeWidth="1.2"
              />
              {/* Mouth embers */}
              {safeJaw > 0.15 && (
                <ellipse cx="0" cy="-2" rx={5 + safeJaw * 3} ry={2.5 + safeJaw * 2.5} fill="#FEF08A" opacity={Math.min(1, safeJaw * 0.9)} />
              )}
            </g>

            {/* Layered Breath Plume */}
            {safeBreath > 0.02 && (
              <g opacity={safeBreath} transform={`translate(0 18) scale(${0.5 + safeBreath * 0.85} ${0.4 + safeBreath * 1.15})`}>
                <path
                  d="M-8 0 Q-26 42 -34 94 Q0 118 34 94 Q26 42 8 0 Z"
                  fill={`url(#${breathGrad})`}
                />
                <path
                  d="M-3 0 Q-10 30 -8 64 Q0 76 8 64 Q10 30 3 0 Z"
                  fill="#FEF08A"
                  opacity={0.75 * safeBreath}
                />
              </g>
            )}

            {/* Glowing nostril slits */}
            <circle cx="-4.5" cy="14" r="1.4" fill={safeBreath > 0.1 ? '#FEF08A' : '#EF4444'} opacity="0.8" />
            <circle cx="4.5" cy="14" r="1.4" fill={safeBreath > 0.1 ? '#FEF08A' : '#EF4444'} opacity="0.8" />
          </g>
        </g>
      </g>
    </svg>
  );
});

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
        <path
          d="M16 56 C8 56 8 42 18 40 C22 28 38 28 44 36 C54 26 74 28 76 40 C88 40 90 56 80 56 Z"
          fill="#FFFDF9"
          fillOpacity="0.9"
          stroke="#1E242B"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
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

  return (
    <svg
      viewBox="0 0 150 96"
      className={`${
        variant === 'victory-entrance' ? 'dragon-victory-sweep' : 'fantasy-char-breathe'
      } ${className} ${paused}`}
      fill="none"
      aria-hidden="true"
    >
      <g className="dragon-wing-flap" style={{ transformOrigin: '62px 46px' }}>
        <path
          d="M62 46 C46 18, 24 8, 6 16 C18 28, 18 36, 10 44 C26 40, 38 44, 44 54 C50 48, 56 48, 62 50 Z"
          fill={accent}
          stroke="#111827"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </g>
      <g className="dragon-wing-flap-delayed" style={{ transformOrigin: '88px 46px' }}>
        <path
          d="M88 46 C104 18, 126 8, 144 16 C132 28, 132 36, 140 44 C124 40, 112 44, 106 54 C100 48, 94 48, 88 50 Z"
          fill={color}
          stroke={accent}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </g>

      <g className="dragon-tail-sway" style={{ transformOrigin: '75px 72px' }}>
        <path
          d="M74 72 Q58 84 42 78 L48 86 Q62 92 78 78 Z"
          fill={color}
          stroke="#111827"
          strokeWidth="1.4"
        />
      </g>

      <ellipse cx="75" cy="60" rx="17" ry="18" fill={color} stroke="#111827" strokeWidth="1.8" />
      <ellipse cx="75" cy="62" rx="9" ry="11" fill="#7F1D1D" fillOpacity="0.6" />

      <g>
        {variant === 'victory-entrance' && (
          <ellipse cx="75" cy="39" rx="18" ry="15" fill={accent} fillOpacity="0.24" />
        )}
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
