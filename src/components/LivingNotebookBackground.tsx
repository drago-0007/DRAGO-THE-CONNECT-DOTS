import { memo, useEffect, useMemo, useState } from 'react';
import type { GraphicsQuality, SkyMoodTheme } from '../../shared/types.ts';
import { getQualityBudget } from '../utils/animationLibrary.ts';
import { isAnimationSystemPaused, subscribeAnimationPaused } from '../utils/animationController.ts';
import { DragonSprite } from './DragonSystem.tsx';
import { FantasyCharacter } from './FantasyCharacters.tsx';

interface LivingNotebookBackgroundProps {
  animationsEnabled?: boolean;
  paused?: boolean;
  quality?: GraphicsQuality;
  skyTheme?: SkyMoodTheme;
}

export const FLOATING_INSTAGRAM_USERNAME = 'itzzzz_me_drago_game_lover_7';
export const FLOATING_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';

const FLOATING_LEAVES = [
  { id: 'l1', left: '10%', delay: '0s', duration: '17s', fill: '#FBCFE8', rotate: '18deg' },
  { id: 'l2', left: '26%', delay: '-5s', duration: '21s', fill: '#FEF3C7', rotate: '-22deg' },
  { id: 'l3', left: '48%', delay: '-11s', duration: '19s', fill: '#BBF7D0', rotate: '28deg' },
  { id: 'l4', left: '68%', delay: '-3s', duration: '23s', fill: '#FED7AA', rotate: '-16deg' },
  { id: 'l5', left: '84%', delay: '-14s', duration: '18s', fill: '#E9D5FF', rotate: '12deg' },
  { id: 'l6', left: '18%', delay: '-8s', duration: '22s', fill: '#FDE68A', rotate: '32deg' },
  { id: 'l7', left: '58%', delay: '-16s', duration: '20s', fill: '#BFDBFE', rotate: '-24deg' },
  { id: 'l8', left: '92%', delay: '-6s', duration: '24s', fill: '#FBCFE8', rotate: '14deg' },
];

const SPARKLES = [
  { id: 's1', top: '12%', left: '22%', delay: '0s', color: '#B4690E', kind: 'star' as const },
  { id: 's2', top: '24%', left: '74%', delay: '-1.8s', color: '#1D63B8', kind: 'spark' as const },
  { id: 's3', top: '42%', left: '44%', delay: '-3.1s', color: '#BE123C', kind: 'star' as const },
  { id: 's4', top: '57%', left: '66%', delay: '-0.9s', color: '#1E7F6B', kind: 'spark' as const },
  { id: 's5', top: '71%', left: '26%', delay: '-2.4s', color: '#B4690E', kind: 'star' as const },
  { id: 's6', top: '84%', left: '56%', delay: '-4.0s', color: '#1D63B8', kind: 'spark' as const },
  { id: 's7', top: '31%', left: '16%', delay: '-2.7s', color: '#7E22CE', kind: 'spark' as const },
  { id: 's8', top: '64%', left: '84%', delay: '-1.3s', color: '#B4690E', kind: 'star' as const },
  { id: 's9', top: '10%', left: '62%', delay: '-2.1s', color: '#D97706', kind: 'star' as const },
  { id: 's10', top: '18%', left: '88%', delay: '-3.5s', color: '#BE123C', kind: 'spark' as const },
  { id: 's11', top: '49%', left: '10%', delay: '-0.6s', color: '#1D63B8', kind: 'star' as const },
  { id: 's12', top: '77%', left: '78%', delay: '-4.2s', color: '#7E22CE', kind: 'spark' as const },
  { id: 's13', top: '8%', left: '38%', delay: '-1.5s', color: '#B4690E', kind: 'spark' as const },
  { id: 's14', top: '88%', left: '16%', delay: '-2.9s', color: '#1E7F6B', kind: 'star' as const },
];

const FANTASY_EMBERS = [
  { id: 'e1', style: { left: '12%', width: '13px', height: '13px', marginLeft: '-4px', marginBottom: '-4px', background: 'radial-gradient(circle, #F59E0B 0%, rgba(245,158,11,0.52) 38%, transparent 72%)', animationDelay: '0s', animationDuration: '14s' } },
  { id: 'e2', style: { left: '28%', width: '11px', height: '11px', marginLeft: '-3.5px', marginBottom: '-3.5px', background: 'radial-gradient(circle, #7C3AED 0%, rgba(124,58,237,0.52) 38%, transparent 72%)', animationDelay: '-4s', animationDuration: '16s' } },
  { id: 'e3', style: { left: '46%', width: '13px', height: '13px', marginLeft: '-4px', marginBottom: '-4px', background: 'radial-gradient(circle, #BE123C 0%, rgba(190,18,60,0.52) 38%, transparent 72%)', animationDelay: '-8s', animationDuration: '13s' } },
  { id: 'e4', style: { left: '64%', width: '11px', height: '11px', marginLeft: '-3.5px', marginBottom: '-3.5px', background: 'radial-gradient(circle, #1D63B8 0%, rgba(29,99,184,0.52) 38%, transparent 72%)', animationDelay: '-2s', animationDuration: '15s' } },
  { id: 'e5', style: { left: '82%', width: '13px', height: '13px', marginLeft: '-4px', marginBottom: '-4px', background: 'radial-gradient(circle, #EF4444 0%, rgba(239,68,68,0.52) 38%, transparent 72%)', animationDelay: '-6s', animationDuration: '17s' } },
  { id: 'e6', style: { left: '20%', width: '11px', height: '11px', marginLeft: '-3.5px', marginBottom: '-3.5px', background: 'radial-gradient(circle, #F59E0B 0%, rgba(245,158,11,0.52) 38%, transparent 72%)', animationDelay: '-10s', animationDuration: '14s' } },
  { id: 'e7', style: { left: '54%', width: '11px', height: '11px', marginLeft: '-3.5px', marginBottom: '-3.5px', background: 'radial-gradient(circle, #DC2626 0%, rgba(220,38,38,0.52) 38%, transparent 72%)', animationDelay: '-3s', animationDuration: '18s' } },
  { id: 'e8', style: { left: '74%', width: '13px', height: '13px', marginLeft: '-4px', marginBottom: '-4px', background: 'radial-gradient(circle, #7C3AED 0%, rgba(124,58,237,0.52) 38%, transparent 72%)', animationDelay: '-9s', animationDuration: '16s' } },
  { id: 'e9', style: { left: '36%', width: '11px', height: '11px', marginLeft: '-3.5px', marginBottom: '-3.5px', background: 'radial-gradient(circle, #1E7F6B 0%, rgba(30,127,107,0.52) 38%, transparent 72%)', animationDelay: '-7s', animationDuration: '15s' } },
  { id: 'e10', style: { left: '92%', width: '11px', height: '11px', marginLeft: '-3.5px', marginBottom: '-3.5px', background: 'radial-gradient(circle, #F59E0B 0%, rgba(245,158,11,0.52) 38%, transparent 72%)', animationDelay: '-5s', animationDuration: '13s' } },
] as const;

const FIREFLY_GLOW_BG =
  'radial-gradient(circle, #FEF08A 0%, rgba(250,204,21,0.68) 34%, rgba(250,204,21,0) 72%)';

const FIREFLIES = [
  { id: 'f1', style: { top: '26%', left: '18%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '0s', animationDuration: '7.5s' } },
  { id: 'f2', style: { top: '44%', left: '76%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-2.2s', animationDuration: '8.4s' } },
  { id: 'f3', style: { top: '68%', left: '42%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-4.1s', animationDuration: '6.9s' } },
  { id: 'f4', style: { top: '34%', left: '62%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-1.4s', animationDuration: '9.1s' } },
  { id: 'f5', style: { top: '76%', left: '22%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-3.3s', animationDuration: '7.8s' } },
  { id: 'f6', style: { top: '58%', left: '88%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-5.0s', animationDuration: '8.8s' } },
  { id: 'f7', style: { top: '16%', left: '46%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-2.8s', animationDuration: '7.2s' } },
  { id: 'f8', style: { top: '82%', left: '68%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-1.1s', animationDuration: '8.0s' } },
  { id: 'f9', style: { top: '52%', left: '30%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-4.6s', animationDuration: '9.4s' } },
  { id: 'f10', style: { top: '22%', left: '84%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-3.7s', animationDuration: '7.6s' } },
  { id: 'f11', style: { top: '72%', left: '12%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-0.9s', animationDuration: '8.5s' } },
  { id: 'f12', style: { top: '38%', left: '50%', marginTop: '-4px', marginLeft: '-4px', background: FIREFLY_GLOW_BG, animationDelay: '-5.4s', animationDuration: '7.1s' } },
] as const;

const FOG_BG =
  'linear-gradient(90deg, transparent 0%, rgba(255,253,249,0.42) 30%, rgba(186,230,253,0.22) 60%, transparent 100%)';

const FOG_LAYERS = [
  { id: 'fog-0', style: { bottom: '0%', animationDelay: '0s', background: FOG_BG } },
  { id: 'fog-1', style: { bottom: '24%', animationDelay: '-6s', background: FOG_BG } },
  { id: 'fog-2', style: { bottom: '48%', animationDelay: '-12s', background: FOG_BG } },
] as const;

const CRYSTALS = [
  { id: 'c1', color: '#7C3AED', style: { top: '36%', left: '3%', animationDelay: '0s' } },
  { id: 'c2', color: '#1D63B8', style: { top: '16%', right: '7%', animationDelay: '-2.2s' } },
  { id: 'c3', color: '#BE123C', style: { bottom: '28%', right: '4%', animationDelay: '-3.8s' } },
  { id: 'c4', color: '#1E7F6B', style: { top: '66%', left: '5%', animationDelay: '-1.5s' } },
  { id: 'c5', color: '#D97706', style: { top: '12%', left: '42%', animationDelay: '-4.2s' } },
] as const;

function getSkyGradient(skyTheme: SkyMoodTheme): { gradient: string; isMoonlight: boolean } {
  const resolved: Exclude<SkyMoodTheme, 'auto'> =
    skyTheme === 'auto'
      ? (() => {
          const hour = new Date().getHours();
          if (hour >= 5 && hour < 8) return 'dawn';
          if (hour >= 8 && hour < 17) return 'day';
          if (hour >= 17 && hour < 20) return 'sunset';
          return 'moonlight';
        })()
      : skyTheme;

  switch (resolved) {
    case 'dawn':
      return {
        gradient:
          'linear-gradient(160deg, rgba(254,215,170,0.28) 0%, rgba(251,207,232,0.18) 45%, rgba(186,230,253,0.14) 100%)',
        isMoonlight: false,
      };
    case 'sunset':
      return {
        gradient:
          'linear-gradient(165deg, rgba(251,146,60,0.22) 0%, rgba(190,18,60,0.14) 50%, rgba(109,40,217,0.12) 100%)',
        isMoonlight: false,
      };
    case 'moonlight':
      return {
        gradient:
          'linear-gradient(165deg, rgba(30,41,59,0.20) 0%, rgba(76,29,149,0.12) 48%, rgba(29,99,184,0.12) 100%)',
        isMoonlight: true,
      };
    case 'day':
    default:
      return {
        gradient:
          'linear-gradient(165deg, rgba(186,230,253,0.18) 0%, rgba(254,243,199,0.12) 55%, rgba(236,253,245,0.12) 100%)',
        isMoonlight: false,
      };
  }
}

export const FloatingInstagramBadge = memo(function FloatingInstagramBadge({
  animationsEnabled = true,
  paused = false,
}: LivingNotebookBackgroundProps) {
  const [sysPaused, setSysPaused] = useState(() => isAnimationSystemPaused());

  useEffect(() => subscribeAnimationPaused(setSysPaused), []);

  const isPaused = paused || sysPaused || !animationsEnabled;
  return (
    <a
      href={FLOATING_INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open Instagram profile @${FLOATING_INSTAGRAM_USERNAME}`}
      className={`ig-float-glass living-float-gentle inline-flex fixed z-30 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] right-3 md:bottom-4 md:right-5 pointer-events-auto items-center gap-1.5 p-2.5 md:px-3 md:py-1.5 rounded-full md:rounded-xl bg-[#FFFDF9]/82 md:bg-[#FFFDF9]/32 backdrop-blur-[5px] border border-[#BE123C]/40 md:border-white/55 text-[#1E242B] hover:text-[#BE123C] shadow-[0_4px_16px_rgba(190,18,60,0.22)] transition-colors ${
        isPaused ? 'living-bg-paused' : ''
      }`}
      style={{ animationDelay: '-1.4s' }}
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 text-[#BE123C]" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" />
      </svg>
      <span className="hidden md:inline font-signature text-base font-bold leading-none tracking-wide drop-shadow-[0_0_8px_rgba(190,18,60,0.22)]">
        @{FLOATING_INSTAGRAM_USERNAME}
      </span>
    </a>
  );
});

export const LivingNotebookBackground = memo(function LivingNotebookBackground({
  animationsEnabled = true,
  paused = false,
  quality = 'medium',
  skyTheme = 'auto',
}: LivingNotebookBackgroundProps) {
  const [sysPaused, setSysPaused] = useState(() => isAnimationSystemPaused());

  useEffect(() => subscribeAnimationPaused(setSysPaused), []);

  const budget = useMemo(() => getQualityBudget(quality), [quality]);
  const sky = useMemo(() => getSkyGradient(skyTheme), [skyTheme]);
  const isPaused = paused || sysPaused || !animationsEnabled;

  return (
    <div
      aria-hidden="true"
      data-graphics-quality={budget.quality}
      className={`living-notebook-bg pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${
        isPaused ? 'living-bg-paused' : ''
      }`}
    >
      {/* Dynamic sunrise / day / sunset / moonlight sky wash */}
      <div
        className="fantasy-sky-overlay absolute inset-0"
        style={{ background: sky.gradient }}
      />

      {/* Glowing Crescent Moon (prominent in moonlight/auto night) or Warm Sun Aura */}
      {sky.isMoonlight ? (
        <svg
          viewBox="0 0 80 80"
          className="living-float-gentle absolute top-[5%] right-[6%] w-16 sm:w-20 opacity-80"
          fill="none"
        >
          <circle cx="40" cy="40" r="30" fill="#FEF3C7" fillOpacity="0.18" />
          <path
            d="M46 16 A24 24 0 1 0 64 52 A19 19 0 1 1 46 16 Z"
            fill="#FEF3C7"
            stroke="#D97706"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
        </svg>
      ) : (
        <div
          className="fantasy-orb absolute -top-20 right-[8%] w-52 h-52 rounded-full opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(254,240,138,0.42) 0%, rgba(251,146,60,0.12) 48%, transparent 74%)',
          }}
        />
      )}

      {/* Subtle mystical fantasy ambient light orbs */}
      {budget.enableBackdropGlow && (
        <>
          <div
            className="fantasy-orb absolute -top-24 -left-24 w-72 h-72 rounded-full opacity-40"
            style={{ background: 'radial-gradient(circle, rgba(29,99,184,0.16) 0%, transparent 72%)' }}
          />
          <div
            className="fantasy-orb absolute -bottom-24 right-0 w-80 h-80 rounded-full opacity-35"
            style={{
              animationDelay: '-4s',
              background: 'radial-gradient(circle, rgba(109, 40, 217, 0.14) 0%, transparent 70%)',
            }}
          />
        </>
      )}

      {/* Distant Demon Castle Silhouette on a Floating Island with Glowing Windows */}
      {budget.showSecondaryLayers && (
        <svg
          viewBox="0 0 220 140"
          className="living-float-gentle fx-layer-contain absolute bottom-[6%] left-[2%] sm:left-[4%] w-40 sm:w-52 opacity-55"
          style={{ animationDelay: '-3.2s' }}
          fill="none"
        >
          {/* Floating rock island */}
          <path
            d="M18 82 Q110 70 202 82 L176 112 Q118 134 102 126 Q62 114 44 102 Z"
            fill="#CBD5E1"
            fillOpacity="0.6"
            stroke="#1E242B"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
          {/* Gently swaying fantasy trees beside the castle */}
          <g className="fantasy-tree-sway" style={{ transformOrigin: '42px 80px' }}>
            <rect x="40" y="66" width="4" height="14" fill="#78350F" opacity="0.65" />
            <ellipse cx="42" cy="60" rx="10" ry="12" fill="#86EFAC" stroke="#1E7F6B" strokeWidth="1.2" opacity="0.82" />
          </g>
          <g className="fantasy-tree-sway" style={{ transformOrigin: '176px 79px', animationDelay: '-2s' }}>
            <rect x="174" y="67" width="4" height="12" fill="#78350F" opacity="0.65" />
            <ellipse cx="176" cy="61" rx="9" ry="11" fill="#BBF7D0" stroke="#1E7F6B" strokeWidth="1.2" opacity="0.82" />
          </g>
          {/* Castle towers & glowing crimson/amber windows */}
          <path
            d="M68 80 V44 L78 24 L88 44 V50 H98 V32 L110 12 L122 32 V50 H132 V44 L142 24 L152 44 V80 Z"
            fill="#1E242B"
            fillOpacity="0.46"
            stroke="#1E242B"
            strokeOpacity="0.55"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="76" y="48" width="4" height="8" rx="1" fill="#FDE047" className="living-sparkle-twinkle" />
          <rect x="108" y="34" width="4.5" height="9" rx="1" fill="#EF4444" className="living-sparkle-twinkle" style={{ animationDelay: '-1.3s' }} />
          <rect x="108" y="54" width="5" height="11" rx="2" fill="#F59E0B" className="living-sparkle-twinkle" style={{ animationDelay: '-2.6s' }} />
          <rect x="140" y="48" width="4" height="8" rx="1" fill="#FDE047" className="living-sparkle-twinkle" style={{ animationDelay: '-0.8s' }} />
        </svg>
      )}

      {/* Slowly drifting mist / fog ribbons */}
      {FOG_LAYERS.slice(0, budget.maxFogLayers).map((fog) => (
        <div
          key={fog.id}
          className="fantasy-fog-drift fx-layer-contain absolute inset-x-[-10%] h-24 rounded-full"
          style={fog.style}
        />
      ))}

      {/* Distant soaring dragons crossing the sky */}
      {budget.showDistantDragons && (
        <>
          <div className="dragon-soar-path absolute top-[14%] left-0">
            <DragonSprite
              variant="distant-soar"
              className="w-20 sm:w-28 h-12 opacity-60"
              animationsEnabled={!isPaused}
            />
          </div>
          {budget.quality === 'high' && (
            <div
              className="dragon-soar-path absolute top-[38%] left-0"
              style={{ animationDelay: '-13s', animationDuration: '32s' }}
            >
              <DragonSprite
                variant="distant-soar"
                color="#312E81"
                accent="#BE123C"
                className="w-16 sm:w-22 h-10 opacity-45"
                animationsEnabled={!isPaused}
              />
            </div>
          )}
        </>
      )}

      {/* Gentle rising fantasy embers (radial-gradient halos replace per-frame box-shadow blurs) */}
      {FANTASY_EMBERS.slice(0, budget.maxEmbers).map((ember) => (
        <span
          key={ember.id}
          className="fantasy-ember fx-layer-contain absolute bottom-0 rounded-full"
          style={ember.style}
        />
      ))}

      {/* Floating magical fireflies (radial-gradient halos replace per-frame box-shadow blurs) */}
      {FIREFLIES.slice(0, budget.maxFireflies).map((ff) => (
        <span
          key={ff.id}
          className="fantasy-firefly fx-layer-contain absolute w-3.5 h-3.5 rounded-full"
          style={ff.style}
        />
      ))}

      {/* Floating magical crystals (vector halo polygon replaces continuous drop-shadow filter) */}
      {CRYSTALS.slice(0, budget.maxCrystals).map((cr) => (
        <svg
          key={cr.id}
          viewBox="0 0 40 60"
          className="fantasy-crystal-float fx-layer-contain absolute w-6 sm:w-8 opacity-65"
          style={cr.style}
          fill="none"
        >
          <polygon
            points="20,0 37,22 28,58 12,58 3,22"
            fill={cr.color}
            fillOpacity="0.12"
          />
          <polygon
            points="20,4 33,22 26,56 14,56 7,22"
            fill={cr.color}
            fillOpacity="0.24"
            stroke={cr.color}
            strokeWidth="1.6"
          />
          <line x1="20" y1="4" x2="20" y2="56" stroke="#FFFDF9" strokeOpacity="0.65" strokeWidth="1.2" />
        </svg>
      ))}

      {/* Gentle drifting pastel clouds */}
      <svg
        viewBox="0 0 96 46"
        className="living-drift-slow absolute top-[9%] left-[4%] w-20 sm:w-24 opacity-65"
        fill="none"
      >
        <path
          d="M22 34 C12 34 10 21 20 19 C22 8 38 7 44 16 C52 9 67 13 66 23 C75 24 74 34 65 34 Z"
          fill="#FFFDF9"
          fillOpacity="0.82"
          stroke="#1E242B"
          strokeOpacity="0.34"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>

      <svg
        viewBox="0 0 96 46"
        className="living-drift-reverse absolute top-[21%] right-[12%] w-16 sm:w-22 opacity-55"
        fill="none"
      >
        <path
          d="M22 34 C12 34 10 21 20 19 C22 8 38 7 44 16 C52 9 67 13 66 23 C75 24 74 34 65 34 Z"
          fill="#EFF6FF"
          fillOpacity="0.78"
          stroke="#1D63B8"
          strokeOpacity="0.32"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>

      <svg
        viewBox="0 0 96 46"
        className="living-drift-slow absolute top-[62%] left-[38%] w-16 sm:w-20 opacity-45"
        style={{ animationDelay: '-7s' }}
        fill="none"
      >
        <path
          d="M22 34 C12 34 10 21 20 19 C22 8 38 7 44 16 C52 9 67 13 66 23 C75 24 74 34 65 34 Z"
          fill="#FFFDF9"
          fillOpacity="0.75"
          stroke="#1E242B"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* Miniature floating animated waterfall #1 (upper-left cascade — GPU-composited clip flow) */}
      <svg
        viewBox="0 0 76 86"
        className="living-float-gentle fx-layer-contain absolute top-[14%] left-[2%] sm:left-[4%] w-16 sm:w-20 opacity-75"
        fill="none"
      >
        <defs>
          <clipPath id="dc-wf-clip-1">
            <path d="M24 25 Q22 48 20 68 L52 68 Q50 48 48 26 Z" />
          </clipPath>
        </defs>
        <path
          d="M14 24 Q28 14 48 18 Q60 20 62 27 Q44 30 14 26 Z"
          fill="#F1E8D5"
          stroke="#1E242B"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M24 25 Q22 48 20 68 L52 68 Q50 48 48 26 Z" fill="#BAE6FD" fillOpacity="0.65" />
        <g clipPath="url(#dc-wf-clip-1)">
          <g className="living-waterfall-stream">
            <line x1="27" y1="0" x2="27" y2="96" stroke="#1D63B8" strokeOpacity="0.55" strokeWidth="1.8" strokeDasharray="6 6" strokeLinecap="round" />
            <line x1="36" y1="0" x2="36" y2="96" stroke="#FFFDF9" strokeOpacity="0.9" strokeWidth="1.8" strokeDasharray="7 5" strokeLinecap="round" />
            <line x1="45" y1="0" x2="45" y2="96" stroke="#1D63B8" strokeOpacity="0.48" strokeWidth="1.6" strokeDasharray="5 7" strokeLinecap="round" />
          </g>
        </g>
        <ellipse
          cx="36"
          cy="71"
          rx="18"
          ry="4.5"
          stroke="#1D63B8"
          strokeOpacity="0.55"
          strokeWidth="1.4"
          className="living-ripple"
        />
        <ellipse
          cx="36"
          cy="71"
          rx="11"
          ry="2.8"
          stroke="#FFFDF9"
          strokeOpacity="0.85"
          strokeWidth="1.2"
          className="living-ripple"
          style={{ animationDelay: '-1.1s' }}
        />
        <circle cx="23" cy="67" r="3" fill="#EFF6FF" fillOpacity="0.8" className="living-mist" />
        <circle cx="49" cy="66" r="2.6" fill="#EFF6FF" fillOpacity="0.8" className="living-mist" style={{ animationDelay: '-0.9s' }} />
      </svg>

      {/* Miniature floating animated waterfall #2 (lower-right cascade — GPU-composited clip flow) */}
      <svg
        viewBox="0 0 76 86"
        className="living-float-gentle fx-layer-contain absolute bottom-[17%] right-[2%] sm:right-[5%] w-16 sm:w-20 opacity-75"
        style={{ animationDelay: '-2.5s' }}
        fill="none"
      >
        <defs>
          <clipPath id="dc-wf-clip-2">
            <path d="M25 26 Q23 48 21 67 L51 67 Q49 48 47 26 Z" />
          </clipPath>
        </defs>
        <path
          d="M16 24 Q34 15 58 21 Q64 25 60 28 Q38 30 16 26 Z"
          fill="#ECFDF5"
          stroke="#1E7F6B"
          strokeOpacity="0.48"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M25 26 Q23 48 21 67 L51 67 Q49 48 47 26 Z" fill="#BAE6FD" fillOpacity="0.62" />
        <g clipPath="url(#dc-wf-clip-2)">
          <g className="living-waterfall-stream" style={{ animationDelay: '-0.6s' }}>
            <line x1="29" y1="0" x2="29" y2="96" stroke="#1D63B8" strokeOpacity="0.52" strokeWidth="1.7" strokeDasharray="6 6" strokeLinecap="round" />
            <line x1="37" y1="0" x2="37" y2="96" stroke="#FFFDF9" strokeOpacity="0.92" strokeWidth="1.7" strokeDasharray="6 6" strokeLinecap="round" />
          </g>
        </g>
        <ellipse
          cx="36"
          cy="70"
          rx="18"
          ry="4.5"
          stroke="#1D63B8"
          strokeOpacity="0.52"
          strokeWidth="1.4"
          className="living-ripple"
        />
      </svg>

      {/* Miniature floating animated waterfall #3 (center-left subtle behind glass cards — GPU-composited clip flow) */}
      {budget.showSecondaryLayers && (
        <svg
          viewBox="0 0 64 76"
          className="living-float-gentle fx-layer-contain absolute top-[50%] left-[24%] w-14 sm:w-16 opacity-55"
          style={{ animationDelay: '-4.2s' }}
          fill="none"
        >
          <defs>
            <clipPath id="dc-wf-clip-3">
              <path d="M22 23 Q20 42 19 59 L43 59 Q42 42 40 23 Z" />
            </clipPath>
          </defs>
          <path
            d="M14 20 Q30 13 48 19 Q50 24 44 25 Q28 26 14 22 Z"
            fill="#FEF3C7"
            stroke="#B4690E"
            strokeOpacity="0.42"
            strokeWidth="1.4"
          />
          <path d="M22 23 Q20 42 19 59 L43 59 Q42 42 40 23 Z" fill="#BAE6FD" fillOpacity="0.6" />
          <g clipPath="url(#dc-wf-clip-3)">
            <g className="living-waterfall-stream" style={{ animationDelay: '-0.3s' }}>
              <line x1="26" y1="0" x2="26" y2="84" stroke="#1D63B8" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="6 6" strokeLinecap="round" />
              <line x1="34" y1="0" x2="34" y2="84" stroke="#FFFDF9" strokeOpacity="0.82" strokeWidth="1.5" strokeDasharray="6 6" strokeLinecap="round" />
            </g>
          </g>
          <ellipse
            cx="31"
            cy="62"
            rx="14"
            ry="3.6"
            stroke="#1D63B8"
            strokeOpacity="0.48"
            strokeWidth="1.2"
            className="living-ripple"
          />
        </svg>
      )}

      {/* Original Fantasy Companion Characters */}
      {budget.showAmbientCharacters && (
        <>
          <FantasyCharacter
            character="knight"
            className="hidden sm:block absolute top-[28%] left-[7%] w-11 h-12 opacity-75"
            animationsEnabled={!isPaused}
          />
          <FantasyCharacter
            character="princess-mage"
            className="hidden sm:block absolute top-[66%] right-[14%] w-11 h-12 opacity-75"
            animationsEnabled={!isPaused}
          />
          <FantasyCharacter
            character="forest-spirit"
            className="absolute bottom-[20%] left-[12%] w-10 h-11 opacity-72"
            animationsEnabled={!isPaused}
          />
          <FantasyCharacter
            character="baby-dragon"
            mood="happy"
            className="absolute top-[42%] right-[5%] w-11 h-11 opacity-75"
            animationsEnabled={!isPaused}
          />
          {budget.quality === 'high' && (
            <>
              <FantasyCharacter
                character="sketch-owl"
                className="hidden md:block absolute top-[18%] left-[26%] w-10 h-11 opacity-65"
                animationsEnabled={!isPaused}
              />
              <FantasyCharacter
                character="pencil-sprite"
                mood="happy"
                className="hidden md:block absolute bottom-[14%] left-[44%] w-9 h-11 opacity-65"
                animationsEnabled={!isPaused}
              />
            </>
          )}
        </>
      )}

      {/* Small floating butterflies */}
      <svg
        viewBox="0 0 44 36"
        className="living-butterfly-path absolute top-[32%] left-[48%] w-9 sm:w-10 opacity-80"
        fill="none"
      >
        <g className="living-butterfly-wings">
          <ellipse cx="15" cy="15" rx="7" ry="5" transform="rotate(-24 15 15)" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.4" />
          <ellipse cx="29" cy="15" rx="7" ry="5" transform="rotate(24 29 15)" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.4" />
          <ellipse cx="16" cy="22" rx="5" ry="3.8" transform="rotate(20 16 22)" fill="#EFF6FF" stroke="#1D63B8" strokeWidth="1.2" />
          <ellipse cx="28" cy="22" rx="5" ry="3.8" transform="rotate(-20 28 22)" fill="#EFF6FF" stroke="#1D63B8" strokeWidth="1.2" />
        </g>
        <line x1="22" y1="11" x2="22" y2="25" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
      </svg>

      {budget.maxButterflies >= 2 && (
        <svg
          viewBox="0 0 44 36"
          className="living-butterfly-path absolute bottom-[28%] left-[32%] w-8 sm:w-9 opacity-75"
          style={{ animationDelay: '-3.8s' }}
          fill="none"
        >
          <g className="living-butterfly-wings" style={{ animationDelay: '-0.3s' }}>
            <ellipse cx="15" cy="15" rx="7" ry="5" transform="rotate(-24 15 15)" fill="#FCE7F3" stroke="#BE123C" strokeWidth="1.4" />
            <ellipse cx="29" cy="15" rx="7" ry="5" transform="rotate(24 29 15)" fill="#FCE7F3" stroke="#BE123C" strokeWidth="1.4" />
          </g>
          <line x1="22" y1="11" x2="22" y2="24" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}

      {/* Small gliding birds */}
      <svg
        viewBox="0 0 80 34"
        className="living-bird-glide absolute top-[13%] left-[52%] w-16 sm:w-20 opacity-65"
        fill="none"
      >
        <path d="M8 18 Q16 9 24 18 Q32 9 40 18" stroke="#1D63B8" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M46 11 Q52 4 58 11 Q64 4 70 11" stroke="#1E242B" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
      </svg>

      {/* Floating paper airplanes */}
      <svg
        viewBox="0 0 74 42"
        className="living-plane-glide absolute top-[18%] right-[24%] w-16 sm:w-20 opacity-75"
        fill="none"
      >
        <path d="M4 32 Q20 26 30 22" stroke="#1D63B8" strokeOpacity="0.38" strokeWidth="1.4" strokeDasharray="3 3" strokeLinecap="round" />
        <polygon points="32,20 66,10 44,30 39,23" fill="#FFFDF9" stroke="#1D63B8" strokeWidth="1.7" strokeLinejoin="round" />
        <line x1="39" y1="23" x2="66" y2="10" stroke="#1E242B" strokeOpacity="0.45" strokeWidth="1.2" />
      </svg>

      {/* Tiny floating flowers */}
      <svg
        viewBox="0 0 36 36"
        className="living-float-spin absolute top-[46%] left-[4%] w-8 sm:w-9 opacity-75"
        fill="none"
      >
        <circle cx="18" cy="10" r="4.2" fill="#FBCFE8" stroke="#BE123C" strokeWidth="1.2" />
        <circle cx="26" cy="16" r="4.2" fill="#FBCFE8" stroke="#BE123C" strokeWidth="1.2" />
        <circle cx="23" cy="25" r="4.2" fill="#FBCFE8" stroke="#BE123C" strokeWidth="1.2" />
        <circle cx="13" cy="25" r="4.2" fill="#FBCFE8" stroke="#BE123C" strokeWidth="1.2" />
        <circle cx="10" cy="16" r="4.2" fill="#FBCFE8" stroke="#BE123C" strokeWidth="1.2" />
        <circle cx="18" cy="18" r="3.6" fill="#FEF3C7" stroke="#B4690E" strokeWidth="1.2" />
      </svg>

      {budget.showSecondaryLayers && (
        <svg
          viewBox="0 0 36 36"
          className="living-float-spin absolute top-[22%] right-[3%] w-8 sm:w-9 opacity-70"
          style={{ animationDelay: '-4s' }}
          fill="none"
        >
          <circle cx="18" cy="10" r="4" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.2" />
          <circle cx="26" cy="16" r="4" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.2" />
          <circle cx="23" cy="25" r="4" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.2" />
          <circle cx="13" cy="25" r="4" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.2" />
          <circle cx="10" cy="16" r="4" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="1.2" />
          <circle cx="18" cy="18" r="3.4" fill="#FEF3C7" stroke="#B4690E" strokeWidth="1.2" />
        </svg>
      )}

      {/* Slowly falling & floating pastel leaves */}
      {FLOATING_LEAVES.slice(0, budget.maxLeaves).map((leaf) => (
        <svg
          key={leaf.id}
          viewBox="0 0 24 24"
          className="living-leaf-fall absolute -top-8 w-5 h-5 opacity-70"
          style={{
            left: leaf.left,
            animationDelay: leaf.delay,
            animationDuration: leaf.duration,
          }}
          fill="none"
        >
          <g style={{ transform: `rotate(${leaf.rotate})`, transformOrigin: '12px 12px' }}>
            <path
              d="M12 3 Q19 10 12 21 Q5 10 12 3 Z"
              fill={leaf.fill}
              stroke="#1E242B"
              strokeOpacity="0.45"
              strokeWidth="1.3"
            />
            <line x1="12" y1="6" x2="12" y2="19" stroke="#1E242B" strokeOpacity="0.35" strokeWidth="1" />
          </g>
        </svg>
      ))}

      {/* Subtle twinkling stars & sparkles distributed across the full sheet */}
      {SPARKLES.slice(0, budget.maxSparkles).map((sp) => (
        <svg
          key={sp.id}
          viewBox="0 0 24 24"
          className="living-sparkle-twinkle absolute w-4 h-4 sm:w-5 sm:h-5"
          style={{ top: sp.top, left: sp.left, animationDelay: sp.delay }}
          fill="none"
        >
          {sp.kind === 'star' ? (
            <path
              d="M12 3 L14.4 9.6 L21 12 L14.4 14.4 L12 21 L9.6 14.4 L3 12 L9.6 9.6 Z"
              fill="#FEF3C7"
              stroke={sp.color}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M12 4 L12 20 M4 12 L20 12 M7 7 L17 17 M17 7 L7 17"
              stroke={sp.color}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          )}
        </svg>
      ))}

      {/* Floating creator name DRAGO naturally integrated into the sky */}
      <div
        className="living-float-bob absolute top-[10%] left-[24%] sm:left-[30%] pointer-events-none select-none"
        style={{ animationDelay: '-1.2s' }}
      >
        <span
          className="font-signature text-lg sm:text-xl font-bold tracking-[0.14em] text-[#7F1D1D]/80"
          style={{
            textShadow: '0 0 10px rgba(190, 18, 60, 0.25), 0 0 18px rgba(254, 243, 199, 0.7)',
          }}
        >
          DRAGO
        </span>
      </div>
    </div>
  );
});
