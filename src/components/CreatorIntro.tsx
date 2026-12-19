import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ExternalLink, SkipForward } from 'lucide-react';
import { soundEngine } from '../utils/sound.ts';

interface CreatorIntroProps {
  animationsEnabled: boolean;
  onFinish: () => void;
}

interface StrokeSpec {
  id: string;
  duration: number;
  pauseAfter: number;
  sound?: boolean;
}

const INTRO_STROKES: StrokeSpec[] = [
  // Crown (drawn first on the crest area or after signature—ordered to match the 9-step sequence!)
  { id: 'crown-base', duration: 420, pauseAfter: 80, sound: true },
  { id: 'crown-peaks', duration: 540, pauseAfter: 120, sound: true },
  { id: 'castle-body', duration: 520, pauseAfter: 70, sound: true },
  { id: 'castle-towers', duration: 480, pauseAfter: 70, sound: true },
  { id: 'castle-gate', duration: 360, pauseAfter: 140, sound: true },
  { id: 'demon-flourish', duration: 480, pauseAfter: 140, sound: true },
  { id: 'ig-frame', duration: 420, pauseAfter: 70, sound: true },
  { id: 'ig-lens', duration: 320, pauseAfter: 60 },
];

// Clean, sequenced stages driven by requestAnimationFrame
// 0..850ms: Pencil enters & writes "CREATED BY"
// 850..1850ms: Pencil writes handwritten "DRAGO 🖤"
// 1850..2900ms: Crown drawn progressively along path
// 2900..4400ms: Small castle drawn beside crown
// 4400..5400ms: "DEMON CASTLE" hand-lettering + pencil underline flourish
// 5400..6400ms: Instagram icon drawn + clickable handle revealed
export function CreatorIntro({ animationsEnabled, onFinish }: CreatorIntroProps) {
  const [stage, setStage] = useState<'drawing' | 'done'>(() => (animationsEnabled ? 'drawing' : 'done'));
  const [createdByChars, setCreatedByChars] = useState(() => (animationsEnabled ? 0 : 10));
  const [dragoRevealed, setDragoRevealed] = useState(() => !animationsEnabled);
  const [heartVisible, setHeartVisible] = useState(() => !animationsEnabled);
  const [brandRevealed, setBrandRevealed] = useState(() => !animationsEnabled);
  const [handleVisible, setHandleVisible] = useState(() => !animationsEnabled);
  const [isLeaving, setIsLeaving] = useState(false);

  const pencilGroupRef = useRef<SVGGElement>(null);
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const dragoStrokeRef = useRef<SVGPathElement>(null);

  const triggerFinish = () => {
    if (isLeaving) return;
    if (!animationsEnabled) {
      onFinish();
      return;
    }
    setIsLeaving(true);
    window.setTimeout(() => {
      onFinish();
    }, 260);
  };

  useEffect(() => {
    if (!animationsEnabled || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      setStage('done');
      setCreatedByChars(10);
      setDragoRevealed(true);
      setHeartVisible(true);
      setBrandRevealed(true);
      setHandleVisible(true);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    // Pre-initialize all traced SVG strokes to hidden
    const lengths: Record<string, number> = {};
    for (const s of INTRO_STROKES) {
      const el = pathRefs.current[s.id];
      if (el) {
        const len = el.getTotalLength();
        lengths[s.id] = len;
        el.style.strokeDasharray = `${len}`;
        el.style.strokeDashoffset = `${len}`;
      }
    }
    const dragoEl = dragoStrokeRef.current;
    const dragoLen = dragoEl ? dragoEl.getTotalLength() : 220;
    if (dragoEl) {
      dragoEl.style.strokeDasharray = `${dragoLen}`;
      dragoEl.style.strokeDashoffset = `${dragoLen}`;
    }

    let lastSoundPhase = -1;
    let curCreatedCount = 0;
    let setDrago = false;
    let setHeart = false;
    let setBrand = false;
    let setHandle = false;

    const movePencil = (x: number, y: number, tiltDeg = 22, opacity = 1) => {
      const g = pencilGroupRef.current;
      if (!g) return;
      g.style.opacity = String(opacity);
      g.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${tiltDeg.toFixed(1)})`);
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;

      // Phase 1 (0..350ms): Pencil enters naturally from top-right onto line 1
      if (elapsed < 350) {
        const t = elapsed / 350;
        const ease = 1 - Math.pow(1 - t, 3);
        movePencil(390 - ease * 218, 22 + ease * 46, 26 - ease * 5, Math.min(1, t * 1.4));
      }
      // Phase 2 (350..1050ms): Writes "CREATED BY" character by character as pencil glides left-to-right
      else if (elapsed < 1050) {
        const t = (elapsed - 350) / 700;
        const chars = Math.min(10, Math.floor(t * 10) + 1);
        if (chars !== curCreatedCount) {
          curCreatedCount = chars;
          setCreatedByChars(chars);
        }
        if (lastSoundPhase !== 1) {
          lastSoundPhase = 1;
          soundEngine.playPencilStroke();
        }
        const wave = Math.sin(t * Math.PI * 10) * 3.5;
        movePencil(172 + t * 124, 66 + wave, 20 + Math.sin(t * 18) * 3, 1);
      }
      // Phase 3 (1050..2050ms): Writes cursive "DRAGO" signature along actual path + inked heart
      else if (elapsed < 2050) {
        if (!setDrago) {
          setDrago = true;
          setDragoRevealed(true);
          soundEngine.playPencilStroke();
        }
        const t = (elapsed - 1050) / 1000;
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        if (dragoEl) {
          dragoEl.style.strokeDashoffset = `${Math.max(0, dragoLen * (1 - eased))}`;
          const pt = dragoEl.getPointAtLength(Math.min(dragoLen, dragoLen * eased));
          movePencil(pt.x, pt.y, 19 + Math.sin(t * 24) * 3.5, 1);
        }
        if (t > 0.85 && !setHeart) {
          setHeart = true;
          setHeartVisible(true);
        }
      }
      // Phase 4 (2050..4450ms): Draws Crown, Small Castle, Flourish & Instagram Icon along actual SVG paths!
      else {
        let cursorTime = 2050;
        let handled = false;
        for (let i = 0; i < INTRO_STROKES.length; i++) {
          const spec = INTRO_STROKES[i];
          const endOfStroke = cursorTime + spec.duration;
          const endOfPause = endOfStroke + spec.pauseAfter;

          // Trigger brand reveal right as demon-flourish starts
          if (spec.id === 'demon-flourish' && elapsed >= cursorTime && !setBrand) {
            setBrand = true;
            setBrandRevealed(true);
          }

          if (elapsed < endOfStroke) {
            const rawT = Math.max(0, Math.min(1, (elapsed - cursorTime) / spec.duration));
            // Natural variable pencil speed curve
            const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
            const el = pathRefs.current[spec.id];
            const len = lengths[spec.id] || 0;
            if (el && len > 0) {
              el.style.strokeDashoffset = `${len * (1 - ease)}`;
              if (!spec.id.startsWith('ig-')) {
                const pt = el.getPointAtLength(len * ease);
                movePencil(pt.x, pt.y, 20 + Math.sin(rawT * 14) * 2.5, 1);
              } else {
                const fadeOut = spec.id === 'ig-frame' ? Math.max(0, 1 - rawT * 2.5) : 0;
                movePencil(350 + rawT * 20, 245 - rawT * 18, 25, fadeOut);
              }
            }
            if (spec.sound && lastSoundPhase !== 10 + i) {
              lastSoundPhase = 10 + i;
              soundEngine.playPencilStroke();
            }
            handled = true;
            break;
          } else {
            const el = pathRefs.current[spec.id];
            if (el) el.style.strokeDashoffset = '0';
          }

          if (elapsed < endOfPause) {
            const el = pathRefs.current[spec.id];
            const len = lengths[spec.id] || 0;
            if (el && len > 0 && !spec.id.startsWith('ig-')) {
              const pt = el.getPointAtLength(len);
              movePencil(pt.x, pt.y, 22, 1);
            }
            handled = true;
            break;
          }
          cursorTime = endOfPause;
        }

        if (!handled) {
          if (!setHandle) {
            setHandle = true;
            setHandleVisible(true);
            soundEngine.playBoxClaim();
          }
          const settleT = Math.min(1, (elapsed - cursorTime) / 400);
          movePencil(370, 225, 26, 0);
          if (settleT >= 1) {
            setStage('done');
            return;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animationsEnabled]);

  const createdLabel = 'CREATED BY'.slice(0, createdByChars);

  return (
    <div
      className={`fixed inset-0 z-50 bg-paper-canvas paper-grain flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto transition-opacity duration-300 ${
        isLeaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Fantasy aura & rising magical embers */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="fantasy-orb absolute top-1/4 left-1/2 -translate-x-1/2 w-[38rem] h-[25rem] rounded-full opacity-50"
          style={{
            background:
              'radial-gradient(circle, rgba(190, 18, 60, 0.22) 0%, rgba(17, 24, 39, 0.16) 44%, rgba(245, 158, 11, 0.12) 68%, transparent 78%)',
          }}
        />
        <div
          className="drago-smoke-drift absolute top-[20%] left-[22%] w-64 h-40 rounded-full opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(127, 29, 29, 0.24) 0%, transparent 70%)',
          }}
        />
        {['16%', '34%', '52%', '68%', '84%'].map((left, idx) => (
          <span
            key={left}
            className="fantasy-ember absolute bottom-0 rounded-full"
            style={{
              left,
              width: idx % 2 === 0 ? '6px' : '4px',
              height: idx % 2 === 0 ? '6px' : '4px',
              backgroundColor: idx % 2 === 0 ? '#DC2626' : '#F59E0B',
              boxShadow: `0 0 10px ${idx % 2 === 0 ? '#DC2626' : '#F59E0B'}`,
              animationDelay: `${-idx * 2.1}s`,
              animationDuration: `${9 + idx}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-2xl flex justify-end mb-3">
        <button
          type="button"
          onClick={triggerFinish}
          className="paper-btn px-4 py-2 bg-[#FFFDF9]/90 hover:bg-[#F7F0E1] text-[#1E242B] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer min-h-[44px]"
        >
          <SkipForward className="w-4 h-4 text-[#1D63B8]" />
          <span>Skip Intro</span>
        </button>
      </div>

      <div className="relative z-10 paper-card bg-notebook-sheet fantasy-glow-border w-full max-w-2xl p-5 sm:p-8 overflow-hidden">
        {/* Binder margin holes */}
        <div className="hidden sm:flex flex-col justify-between absolute left-3 top-10 bottom-10 pointer-events-none">
          {[0, 1, 2].map((hole) => (
            <span
              key={hole}
              className="w-4 h-4 rounded-full bg-[#FBF6EC] border border-[#1E242B]/60 block"
            />
          ))}
        </div>

        <div className="pl-2 sm:pl-7">
          {/* Interactive SVG Sketchpad Sheet where the pencil actually traces every path */}
          <svg viewBox="0 0 460 272" className="w-full h-auto overflow-visible" role="img" aria-label="Created by Drago Demon Castle notebook introduction">
            {/* Step 3: CREATED BY */}
            <text
              x="230"
              y="68"
              textAnchor="middle"
              fill="#4F5965"
              fontFamily="'Patrick Hand', cursive"
              fontSize="20"
              letterSpacing="4"
              fontWeight="700"
            >
              {createdLabel}
            </text>

            {/* Step 4: DRAGO signature + inked heart */}
            <path
              ref={dragoStrokeRef}
              d="M116 122 L214 118 Q254 116 296 121"
              fill="none"
              stroke="#1D63B8"
              strokeOpacity="0.24"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <g
              style={{
                opacity: dragoRevealed ? 1 : 0,
                transition: 'opacity 320ms ease-out',
              }}
            >
              <text
                x="212"
                y="112"
                textAnchor="middle"
                fill="#1E242B"
                fontFamily="'Caveat', cursive"
                fontSize="50"
                fontWeight="700"
              >
                DRAGO
              </text>
            </g>
            {/* Hand-drawn black heart next to DRAGO */}
            <g
              style={{
                opacity: heartVisible ? 1 : 0,
                transform: heartVisible ? 'scale(1)' : 'scale(0.6)',
                transformOrigin: '306px 97px',
                transition: 'opacity 260ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <path
                d="M306 109 C292 98, 289 86, 297 82 C302 80, 306 85, 306 87 C306 85, 310 80, 315 82 C323 86, 320 98, 306 109 Z"
                fill="#1E242B"
                stroke="#1E242B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </g>

            {/* Step 5: Crown drawn by pencil */}
            <path
              ref={(el) => {
                pathRefs.current['crown-base'] = el;
              }}
              d="M150 184 L208 184"
              fill="none"
              stroke="#B4690E"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              ref={(el) => {
                pathRefs.current['crown-peaks'] = el;
              }}
              d="M152 180 L147 152 L166 165 L179 144 L192 165 L211 152 L206 180 Z"
              fill="#FEF3C7"
              fillOpacity={stage === 'done' || brandRevealed ? 0.85 : 0.35}
              stroke="#1E242B"
              strokeWidth="2.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Step 6: Small Castle drawn beside the crown */}
            <path
              ref={(el) => {
                pathRefs.current['castle-body'] = el;
              }}
              d="M236 184 L310 184 L310 156 L296 156 L296 164 L283 164 L283 156 L263 156 L263 164 L250 164 L250 156 L236 156 Z"
              fill="#F1E8D5"
              fillOpacity={stage === 'done' || brandRevealed ? 0.85 : 0.3}
              stroke="#1E242B"
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              ref={(el) => {
                pathRefs.current['castle-towers'] = el;
              }}
              d="M234 156 L243 137 L252 156 M264 156 L273 132 L282 156 M294 156 L303 137 L312 156"
              fill="none"
              stroke="#BE123C"
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              ref={(el) => {
                pathRefs.current['castle-gate'] = el;
              }}
              d="M265 184 L265 170 Q273 163 281 170 L281 184"
              fill="#1E242B"
              fillOpacity="0.16"
              stroke="#1E242B"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Subtle dragon wings & glowing eyes emerging behind DEMON CASTLE title */}
            <g
              aria-hidden="true"
              style={{
                opacity: brandRevealed ? 0.88 : 0.15,
                transition: 'opacity 550ms ease-out',
              }}
            >
              <g className="dragon-wing-unfold" style={{ transformOrigin: '160px 226px' }}>
                <path
                  d="M160 226 C132 204, 96 196, 62 202 C78 212, 78 220, 70 226 C92 224, 110 228, 120 236 Z"
                  fill="#7F1D1D"
                  fillOpacity="0.34"
                  stroke="#111827"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
              </g>
              <g className="dragon-wing-unfold-right" style={{ transformOrigin: '300px 226px' }}>
                <path
                  d="M300 226 C328 204, 364 196, 398 202 C382 212, 382 220, 390 226 C368 224, 350 228, 340 236 Z"
                  fill="#7F1D1D"
                  fillOpacity="0.34"
                  stroke="#111827"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
              </g>
              <g className="drago-eye-blink" transform="translate(230, 203)">
                <ellipse cx="-14" cy="0" rx="4.5" ry="2.2" fill="#DC2626" />
                <ellipse cx="14" cy="0" rx="4.5" ry="2.2" fill="#DC2626" />
                <line x1="-14" y1="-2" x2="-14" y2="2" stroke="#111827" strokeWidth="1.1" />
                <line x1="14" y1="-2" x2="14" y2="2" stroke="#111827" strokeWidth="1.1" />
              </g>
            </g>

            {/* Step 7: DEMON CASTLE hand-lettering + pencil flourish */}
            <g
              style={{
                opacity: brandRevealed ? 1 : 0,
                transform: brandRevealed ? 'translateY(0)' : 'translateY(6px)',
                transition: 'opacity 420ms ease-out, transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <text
                x="230"
                y="236"
                textAnchor="middle"
                fill="#111827"
                stroke="#DC2626"
                strokeWidth="0.9"
                paintOrder="stroke fill"
                fontFamily="'Cinzel', Georgia, serif"
                fontSize="30"
                fontWeight="800"
                letterSpacing="3.5"
                className="fantasy-title-glow"
              >
                DEMON CASTLE
              </text>
            </g>
            <path
              ref={(el) => {
                pathRefs.current['demon-flourish'] = el;
              }}
              d="M116 248 Q230 256 344 247"
              fill="none"
              stroke="#BE123C"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Fully Drawn Physical Wooden Pencil following active drawing tip */}
            <g ref={pencilGroupRef} style={{ opacity: 0 }} aria-hidden="true">
              {/* Tip sits right at (0,0) so translate(x,y) places graphite tip cleanly on stroke */}
              <g transform="rotate(45)">
                <polygon points="0,0 13,-4.8 13,4.8" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.4" strokeLinejoin="round" />
                <polygon points="0,0 5.5,-2 5.5,2" fill="#1E242B" />
                <path d="M13,-4.8 L15,-2.5 L13,0 L15,2.5 L13,4.8" fill="none" stroke="#1E242B" strokeWidth="1.1" strokeLinejoin="round" />
                {/* Painted hexagonal pencil barrel */}
                <rect x="13" y="-4.8" width="44" height="9.6" rx="1" fill="#1D63B8" stroke="#1E242B" strokeWidth="1.4" />
                <line x1="14" y1="-1.5" x2="56" y2="-1.5" stroke="#FFFDF9" strokeOpacity="0.45" strokeWidth="1.1" />
                <line x1="14" y1="2.1" x2="56" y2="2.1" stroke="#133D75" strokeOpacity="0.55" strokeWidth="1.1" />
                {/* Silver metal ferrule band */}
                <rect x="57" y="-4.8" width="7" height="9.6" fill="#D5DBE3" stroke="#1E242B" strokeWidth="1.4" />
                <line x1="59.5" y1="-4.5" x2="59.5" y2="4.5" stroke="#5B6472" strokeWidth="1" />
                <line x1="61.8" y1="-4.5" x2="61.8" y2="4.5" stroke="#5B6472" strokeWidth="1" />
                {/* Pink rubber eraser cap */}
                <path d="M64,-4.8 L70,-4.8 Q73,-4.8 73,-1.8 L73,1.8 Q73,4.8 70,4.8 L64,4.8 Z" fill="#F4A3B4" stroke="#1E242B" strokeWidth="1.4" strokeLinejoin="round" />
              </g>
            </g>
          </svg>

          {/* Step 8 & 9: Drawn Instagram Icon + Clickable Username aligned cleanly across all mobile/desktop widths */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3 pb-1">
            <svg viewBox="82 274 40 40" className="w-10 h-10 shrink-0" fill="none" aria-hidden="true">
              <path
                ref={(el) => {
                  pathRefs.current['ig-frame'] = el;
                }}
                d="M92 278 L112 278 Q118 278 118 284 L118 304 Q118 310 112 310 L92 310 Q86 310 86 304 L86 284 Q86 278 92 278 Z"
                fill="#FFFDF9"
                stroke="#1E242B"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                ref={(el) => {
                  pathRefs.current['ig-lens'] = el;
                }}
                d="M102 287 A7 7 0 1 1 101.9 287 Z M111 284.5 A1.2 1.2 0 1 1 110.9 284.5 Z"
                fill="none"
                stroke="#BE123C"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>

            <a
              href="https://www.instagram.com/itzzzz_me_drago_game_lover_7/"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 font-display text-base sm:text-xl font-bold text-[#1D63B8] hover:text-[#BE123C] underline decoration-2 underline-offset-4 break-all transition-all duration-300 ${
                handleVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
              }`}
            >
              <span>@itzzzz_me_drago_game_lover_7</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </div>

          <div className="pt-6 mt-4 border-t border-[#1E242B]/15 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#5B6472]">
              THE CONNECT DOTS · Demon Castle Fantasy Multiplayer Collection
            </span>
            <button
              type="button"
              onClick={triggerFinish}
              className="paper-btn px-5 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer min-h-[44px]"
            >
              <span>{stage === 'done' ? 'Open Notebook Hub' : 'Enter Arena'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
