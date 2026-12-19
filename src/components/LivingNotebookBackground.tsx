import { memo, useEffect, useState } from 'react';

interface LivingNotebookBackgroundProps {
  animationsEnabled?: boolean;
  paused?: boolean;
}

export const FLOATING_INSTAGRAM_USERNAME = 'itzzzz_me_drago_game_lover_7';
export const FLOATING_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';

const FLOATING_LEAVES = [
  { id: 'l1', left: '12%', delay: '0s', duration: '17s', fill: '#FBCFE8', rotate: '18deg' },
  { id: 'l2', left: '34%', delay: '-5s', duration: '21s', fill: '#FEF3C7', rotate: '-22deg' },
  { id: 'l3', left: '58%', delay: '-11s', duration: '19s', fill: '#BBF7D0', rotate: '28deg' },
  { id: 'l4', left: '78%', delay: '-3s', duration: '23s', fill: '#FED7AA', rotate: '-16deg' },
  { id: 'l5', left: '90%', delay: '-14s', duration: '18s', fill: '#E9D5FF', rotate: '12deg' },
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
];

const FANTASY_EMBERS = [
  { id: 'e1', left: '14%', delay: '0s', duration: '14s', color: '#F59E0B', size: '5px' },
  { id: 'e2', left: '38%', delay: '-4s', duration: '16s', color: '#7C3AED', size: '4px' },
  { id: 'e3', left: '62%', delay: '-8s', duration: '13s', color: '#BE123C', size: '5px' },
  { id: 'e4', left: '84%', delay: '-2s', duration: '15s', color: '#1D63B8', size: '4px' },
];

export const FloatingInstagramBadge = memo(function FloatingInstagramBadge({
  animationsEnabled = true,
  paused = false,
}: LivingNotebookBackgroundProps) {
  const isPaused = paused || !animationsEnabled;
  return (
    <a
      href={FLOATING_INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open Instagram profile @${FLOATING_INSTAGRAM_USERNAME}`}
      className={`living-float-gentle inline-flex fixed z-30 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] right-3 md:bottom-4 md:right-5 pointer-events-auto items-center gap-1.5 p-2.5 md:px-3 md:py-1.5 rounded-full md:rounded-xl bg-[#FFFDF9]/82 md:bg-[#FFFDF9]/32 backdrop-blur-[5px] border border-[#BE123C]/40 md:border-white/55 text-[#1E242B] hover:text-[#BE123C] shadow-[0_4px_16px_rgba(190,18,60,0.22)] transition-colors ${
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
}: LivingNotebookBackgroundProps) {
  const [pageHidden, setPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const isPaused = paused || pageHidden || !animationsEnabled;

  return (
    <div
      aria-hidden="true"
      className={`living-notebook-bg pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${
        isPaused ? 'living-bg-paused' : ''
      }`}
    >
      {/* Subtle mystical fantasy ambient light orbs */}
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
      {/* Gentle rising fantasy embers */}
      {FANTASY_EMBERS.map((ember) => (
        <span
          key={ember.id}
          className="fantasy-ember absolute bottom-0 rounded-full"
          style={{
            left: ember.left,
            width: ember.size,
            height: ember.size,
            backgroundColor: ember.color,
            boxShadow: `0 0 8px ${ember.color}`,
            animationDelay: ember.delay,
            animationDuration: ember.duration,
          }}
        />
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

      {/* Miniature floating animated waterfall #1 (upper-left cascade) */}
      <svg
        viewBox="0 0 76 86"
        className="living-float-gentle absolute top-[14%] left-[2%] sm:left-[4%] w-16 sm:w-20 opacity-75"
        fill="none"
      >
        {/* Tiny curled cloud/rock lip */}
        <path
          d="M14 24 Q28 14 48 18 Q60 20 62 27 Q44 30 14 26 Z"
          fill="#F1E8D5"
          stroke="#1E242B"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Soft pastel cascading water ribbon */}
        <path
          d="M24 25 Q22 48 20 68 L52 68 Q50 48 48 26 Z"
          fill="#BAE6FD"
          fillOpacity="0.65"
        />
        <line
          x1="28"
          y1="26"
          x2="26"
          y2="66"
          stroke="#1D63B8"
          strokeOpacity="0.55"
          strokeWidth="1.8"
          strokeDasharray="6 6"
          strokeLinecap="round"
          className="living-waterfall-stream"
        />
        <line
          x1="36"
          y1="26"
          x2="36"
          y2="67"
          stroke="#FFFDF9"
          strokeOpacity="0.9"
          strokeWidth="1.8"
          strokeDasharray="7 5"
          strokeLinecap="round"
          className="living-waterfall-stream"
          style={{ animationDelay: '-0.45s' }}
        />
        <line
          x1="44"
          y1="26"
          x2="46"
          y2="66"
          stroke="#1D63B8"
          strokeOpacity="0.48"
          strokeWidth="1.6"
          strokeDasharray="5 7"
          strokeLinecap="round"
          className="living-waterfall-stream"
          style={{ animationDelay: '-0.85s' }}
        />
        {/* Animated water ripples & mist */}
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

      {/* Miniature floating animated waterfall #2 (lower-right cascade) */}
      <svg
        viewBox="0 0 76 86"
        className="living-float-gentle absolute bottom-[17%] right-[2%] sm:right-[5%] w-16 sm:w-20 opacity-75"
        style={{ animationDelay: '-2.5s' }}
        fill="none"
      >
        <path
          d="M16 24 Q34 15 58 21 Q64 25 60 28 Q38 30 16 26 Z"
          fill="#ECFDF5"
          stroke="#1E7F6B"
          strokeOpacity="0.48"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M25 26 Q23 48 21 67 L51 67 Q49 48 47 26 Z"
          fill="#BAE6FD"
          fillOpacity="0.62"
        />
        <line
          x1="30"
          y1="26"
          x2="28"
          y2="65"
          stroke="#1D63B8"
          strokeOpacity="0.52"
          strokeWidth="1.7"
          strokeDasharray="6 6"
          strokeLinecap="round"
          className="living-waterfall-stream"
        />
        <line
          x1="37"
          y1="26"
          x2="37"
          y2="66"
          stroke="#FFFDF9"
          strokeOpacity="0.92"
          strokeWidth="1.7"
          strokeDasharray="6 6"
          strokeLinecap="round"
          className="living-waterfall-stream"
          style={{ animationDelay: '-0.6s' }}
        />
        <line
          x1="43"
          y1="26"
          x2="45"
          y2="65"
          stroke="#1D63B8"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeDasharray="5 7"
          strokeLinecap="round"
          className="living-waterfall-stream"
          style={{ animationDelay: '-1.0s' }}
        />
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
        <ellipse
          cx="36"
          cy="70"
          rx="10"
          ry="2.6"
          stroke="#FFFDF9"
          strokeOpacity="0.85"
          strokeWidth="1.2"
          className="living-ripple"
          style={{ animationDelay: '-1.3s' }}
        />
      </svg>

      {/* Miniature floating animated waterfall #3 (center-left subtle behind glass cards) */}
      <svg
        viewBox="0 0 64 76"
        className="living-float-gentle absolute top-[50%] left-[24%] w-14 sm:w-16 opacity-55"
        style={{ animationDelay: '-4.2s' }}
        fill="none"
      >
        <path
          d="M14 20 Q30 13 48 19 Q50 24 44 25 Q28 26 14 22 Z"
          fill="#FEF3C7"
          stroke="#B4690E"
          strokeOpacity="0.42"
          strokeWidth="1.4"
        />
        <path d="M22 23 Q20 42 19 59 L43 59 Q42 42 40 23 Z" fill="#BAE6FD" fillOpacity="0.6" />
        <line
          x1="27"
          y1="23"
          x2="25"
          y2="58"
          stroke="#1D63B8"
          strokeOpacity="0.5"
          strokeWidth="1.5"
          strokeDasharray="6 6"
          strokeLinecap="round"
          className="living-waterfall-stream"
        />
        <line
          x1="34"
          y1="23"
          x2="35"
          y2="58"
          stroke="#FFFDF9"
          strokeOpacity="0.9"
          strokeWidth="1.6"
          strokeDasharray="7 5"
          strokeLinecap="round"
          className="living-waterfall-stream"
          style={{ animationDelay: '-0.5s' }}
        />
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

      {/* Tiny floating doodle characters (no ground plane) */}
      <svg
        viewBox="0 0 48 56"
        className="living-float-bob absolute top-[26%] left-[7%] sm:left-[10%] w-10 sm:w-12 opacity-80"
        fill="none"
      >
        <circle cx="24" cy="14" r="6.5" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.6" />
        <circle cx="22" cy="13.5" r="0.9" fill="#1E242B" />
        <circle cx="26" cy="13.5" r="0.9" fill="#1E242B" />
        <path d="M22 16 Q24 18 26 16" stroke="#1E242B" strokeWidth="1.1" strokeLinecap="round" />
        <rect x="18.5" y="21" width="11" height="13" rx="4.5" fill="#BFDBFE" stroke="#1E242B" strokeWidth="1.6" />
        <path d="M18.5 24 L11 19 M29.5 24 L37 28" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M21 34 L19 42 M27 34 L30 41" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
        <polygon points="9,12 11,15 14,15.5 11.5,17.5 12,20.5 9,19 6,20.5 6.5,17.5 4,15.5 7,15" fill="#FDE68A" stroke="#B4690E" strokeWidth="1" />
      </svg>

      <svg
        viewBox="0 0 54 54"
        className="living-float-bob absolute top-[68%] right-[14%] sm:right-[22%] w-11 sm:w-12 opacity-75"
        style={{ animationDelay: '-2.1s' }}
        fill="none"
      >
        <circle cx="25" cy="15" r="6.2" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.6" />
        <circle cx="23.5" cy="14.5" r="0.9" fill="#1E242B" />
        <circle cx="27" cy="14.5" r="0.9" fill="#1E242B" />
        <rect x="20" y="22" width="10" height="12" rx="4" fill="#FCE7F3" stroke="#1E242B" strokeWidth="1.6" />
        <path d="M20 25 L14 29 M30 25 L36 20 M22 34 L20 42 M28 34 L31 41" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M36 20 L43 13" stroke="#BE123C" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="2 2" />
        <polygon points="43,7 48,13 43,19 38,13" fill="#FEF3C7" stroke="#BE123C" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>

      {/* Tiny floating puppy */}
      <svg
        viewBox="0 0 50 40"
        className="living-float-gentle absolute bottom-[18%] left-[11%] sm:left-[18%] w-11 sm:w-12 opacity-80"
        style={{ animationDelay: '-1.5s' }}
        fill="none"
      >
        <path d="M13 21 Q8 16 10 12" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
        <ellipse cx="22" cy="23" rx="8.5" ry="5" fill="#FDE68A" stroke="#1E242B" strokeWidth="1.5" />
        <circle cx="31" cy="17" r="5" fill="#FEF3C7" stroke="#1E242B" strokeWidth="1.5" />
        <ellipse cx="28" cy="17.5" rx="2" ry="3.8" fill="#D97706" stroke="#1E242B" strokeWidth="1.2" />
        <circle cx="32.5" cy="16" r="0.9" fill="#1E242B" />
        <circle cx="35.5" cy="17.5" r="1.1" fill="#1E242B" />
        <path d="M17 27 L16 32 M27 27 L29 32" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
      </svg>

      {/* Tiny floating kitten */}
      <svg
        viewBox="0 0 46 42"
        className="living-float-bob absolute top-[41%] right-[5%] sm:right-[9%] w-10 sm:w-11 opacity-75"
        style={{ animationDelay: '-3.4s' }}
        fill="none"
      >
        <path d="M15 26 Q8 22 11 15" stroke="#1E242B" strokeWidth="1.5" strokeLinecap="round" />
        <ellipse cx="22" cy="25" rx="6.8" ry="6" fill="#F3E8FF" stroke="#1E242B" strokeWidth="1.5" />
        <circle cx="25" cy="16.5" r="5.2" fill="#FAF5FF" stroke="#1E242B" strokeWidth="1.5" />
        <polygon points="20,13 19,7 24,11" fill="#E9D5FF" stroke="#1E242B" strokeWidth="1.3" strokeLinejoin="round" />
        <polygon points="26,11 29,7 30,13" fill="#E9D5FF" stroke="#1E242B" strokeWidth="1.3" strokeLinejoin="round" />
        <circle cx="24" cy="16" r="0.9" fill="#1E242B" />
        <circle cx="27.5" cy="16" r="0.9" fill="#1E242B" />
        <circle cx="26" cy="17.8" r="0.8" fill="#FB7185" />
      </svg>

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

      {/* Small gliding birds */}
      <svg
        viewBox="0 0 80 34"
        className="living-bird-glide absolute top-[13%] left-[52%] w-16 sm:w-20 opacity-65"
        fill="none"
      >
        <path d="M8 18 Q16 9 24 18 Q32 9 40 18" stroke="#1D63B8" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M46 11 Q52 4 58 11 Q64 4 70 11" stroke="#1E242B" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
      </svg>

      <svg
        viewBox="0 0 60 28"
        className="living-bird-glide absolute top-[74%] left-[64%] w-12 sm:w-14 opacity-55"
        style={{ animationDelay: '-4.4s' }}
        fill="none"
      >
        <path d="M8 16 Q15 8 22 16 Q29 8 36 16" stroke="#1E7F6B" strokeWidth="1.6" strokeLinecap="round" />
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

      <svg
        viewBox="0 0 74 42"
        className="living-plane-glide absolute bottom-[22%] left-[8%] w-14 sm:w-18 opacity-65"
        style={{ animationDelay: '-6s' }}
        fill="none"
      >
        <path d="M4 30 Q18 25 28 21" stroke="#BE123C" strokeOpacity="0.35" strokeWidth="1.3" strokeDasharray="3 3" strokeLinecap="round" />
        <polygon points="30,19 62,11 42,29 37,22" fill="#FFFDF9" stroke="#BE123C" strokeWidth="1.6" strokeLinejoin="round" />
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

      <svg
        viewBox="0 0 36 36"
        className="living-float-spin absolute bottom-[12%] left-[48%] w-7 sm:w-8 opacity-65"
        style={{ animationDelay: '-8s' }}
        fill="none"
      >
        <circle cx="18" cy="11" r="3.8" fill="#E9D5FF" stroke="#7E22CE" strokeWidth="1.2" />
        <circle cx="25" cy="16" r="3.8" fill="#E9D5FF" stroke="#7E22CE" strokeWidth="1.2" />
        <circle cx="22" cy="24" r="3.8" fill="#E9D5FF" stroke="#7E22CE" strokeWidth="1.2" />
        <circle cx="14" cy="24" r="3.8" fill="#E9D5FF" stroke="#7E22CE" strokeWidth="1.2" />
        <circle cx="11" cy="16" r="3.8" fill="#E9D5FF" stroke="#7E22CE" strokeWidth="1.2" />
        <circle cx="18" cy="18" r="3.2" fill="#FEF3C7" stroke="#B4690E" strokeWidth="1.2" />
      </svg>

      {/* Slowly falling & floating pastel leaves */}
      {FLOATING_LEAVES.map((leaf) => (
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
      {SPARKLES.map((sp) => (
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
      {/* Floating creator name DRAGO naturally integrated into the notebook sky */}
      <div
        className="living-float-bob absolute top-[10%] left-[24%] sm:left-[30%] pointer-events-none select-none"
        style={{ animationDelay: '-1.2s' }}
      >
        <span
          className="font-signature text-lg sm:text-xl font-bold tracking-[0.14em] text-[#1D63B8]/80"
          style={{
            textShadow: '0 0 10px rgba(29, 99, 184, 0.25), 0 0 18px rgba(254, 243, 199, 0.7)',
          }}
        >
          DRAGO
        </span>
      </div>
    </div>
  );
});
