import { useEffect, useRef, useState } from 'react';
import type { GraphicsQuality } from '../../shared/types.ts';
import dragoDragonPng from '../assets/images/drago_dragon_transparent.png';
import { soundEngine } from '../utils/sound.ts';
import { setIntroStatusBar } from '../utils/nativeAndroid.ts';
import { buildOrganicWispPath, registerBlackFireTask } from '../utils/organicBlackFireEngine.ts';

export interface CreatorIntroProps {
  animationsEnabled?: boolean;
  introEnabled?: boolean;
  quality?: GraphicsQuality;
  soundEnabled?: boolean;
  soundVolume?: number;
  onChangeQuality?: (quality: GraphicsQuality) => void;
  onToggleSound?: (enabled: boolean) => void;
  onChangeVolume?: (volume: number) => void;
  onToggleIntroEnabled?: (enabled: boolean) => void;
  onFinish: () => void;
}

export const INTRO_TOTAL_DURATION_MS = 4_800;
export const INTRO_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';
export const INTRO_INSTAGRAM_HANDLE = '@itzzzz_me_drago_game_lover_7';

const FADE_OUT_MS = 450;

interface IntroTongueDef {
  id: string;
  baseX: number;
  baseY: number;
  width: number;
  height: number;
  lean: number;
  seed: number;
  startSec: number;
  endSec: number;
  risePx: number;
  peakOpacity: number;
  layer: 'smoke' | 'body' | 'secondary';
  hasCore?: boolean;
  speedMul: number;
}

/**
 * Multi-tongue organic 2D fantasy black-fire corner clusters anchored strictly in the
 * outer parchment margins. Leaves DRAGO, the transparent dragon illustration, the Founder
 * subtitle, and the Instagram link completely unobstructed.
 */
const INTRO_WISPS: IntroTongueDef[] = [
  // Bottom-left primary corner cluster (rich layered organic tongues)
  { id: 'bl-smoke', baseX: 98, baseY: 982, width: 126, height: 228, lean: 0.24, seed: 2.1, startSec: 0.08, endSec: 4.55, risePx: 26, peakOpacity: 0.16, layer: 'smoke', speedMul: 0.85 },
  { id: 'bl-main', baseX: 92, baseY: 978, width: 82, height: 196, lean: 0.22, seed: 4.3, startSec: 0.12, endSec: 4.48, risePx: 34, peakOpacity: 0.56, layer: 'body', hasCore: true, speedMul: 1.18 },
  { id: 'bl-mid', baseX: 152, baseY: 986, width: 58, height: 142, lean: 0.30, seed: 7.8, startSec: 0.24, endSec: 4.32, risePx: 30, peakOpacity: 0.44, layer: 'body', hasCore: true, speedMul: 1.32 },
  { id: 'bl-side', baseX: 46, baseY: 942, width: 46, height: 128, lean: 0.18, seed: 13.4, startSec: 0.40, endSec: 4.18, risePx: 38, peakOpacity: 0.38, layer: 'secondary', speedMul: 1.44 },
  { id: 'bl-lick', baseX: 198, baseY: 992, width: 34, height: 84, lean: 0.36, seed: 17.6, startSec: 0.65, endSec: 3.95, risePx: 28, peakOpacity: 0.28, layer: 'secondary', speedMul: 1.56 },

  // Bottom-right primary corner cluster
  { id: 'br-smoke', baseX: 904, baseY: 984, width: 122, height: 222, lean: -0.24, seed: 21.3, startSec: 0.16, endSec: 4.58, risePx: 28, peakOpacity: 0.16, layer: 'smoke', speedMul: 0.88 },
  { id: 'br-main', baseX: 908, baseY: 980, width: 78, height: 188, lean: -0.22, seed: 27.4, startSec: 0.20, endSec: 4.52, risePx: 36, peakOpacity: 0.54, layer: 'body', hasCore: true, speedMul: 1.22 },
  { id: 'br-mid', baseX: 848, baseY: 988, width: 54, height: 136, lean: -0.29, seed: 31.2, startSec: 0.36, endSec: 4.38, risePx: 32, peakOpacity: 0.42, layer: 'body', hasCore: true, speedMul: 1.35 },
  { id: 'br-side', baseX: 954, baseY: 938, width: 42, height: 118, lean: -0.18, seed: 36.8, startSec: 0.52, endSec: 4.24, risePx: 40, peakOpacity: 0.36, layer: 'secondary', speedMul: 1.48 },
  { id: 'br-lick', baseX: 802, baseY: 994, width: 32, height: 78, lean: -0.34, seed: 41.5, startSec: 0.78, endSec: 4.02, risePx: 26, peakOpacity: 0.26, layer: 'secondary', speedMul: 1.58 },

  // Top-left subtle rising corner cluster (softer, balanced atmosphere)
  { id: 'tl-smoke', baseX: 84, baseY: 224, width: 78, height: 146, lean: 0.20, seed: 48.2, startSec: 0.55, endSec: 4.40, risePx: 34, peakOpacity: 0.11, layer: 'smoke', speedMul: 0.82 },
  { id: 'tl-main', baseX: 88, baseY: 218, width: 46, height: 112, lean: 0.18, seed: 52.9, startSec: 0.62, endSec: 4.30, risePx: 42, peakOpacity: 0.32, layer: 'body', speedMul: 1.16 },
  { id: 'tl-lick', baseX: 134, baseY: 184, width: 30, height: 72, lean: 0.28, seed: 59.1, startSec: 0.90, endSec: 4.05, risePx: 34, peakOpacity: 0.22, layer: 'secondary', speedMul: 1.42 },

  // Top-right subtle rising corner cluster
  { id: 'tr-smoke', baseX: 916, baseY: 230, width: 82, height: 152, lean: -0.22, seed: 64.5, startSec: 0.68, endSec: 4.44, risePx: 34, peakOpacity: 0.11, layer: 'smoke', speedMul: 0.84 },
  { id: 'tr-main', baseX: 912, baseY: 224, width: 48, height: 118, lean: -0.20, seed: 71.9, startSec: 0.74, endSec: 4.34, risePx: 44, peakOpacity: 0.34, layer: 'body', hasCore: true, speedMul: 1.19 },
  { id: 'tr-lick', baseX: 866, baseY: 192, width: 32, height: 76, lean: -0.26, seed: 77.3, startSec: 1.02, endSec: 4.10, risePx: 36, peakOpacity: 0.22, layer: 'secondary', speedMul: 1.45 },
];

/**
 * Minimal static app-opening intro:
 * - Centered DRAGO fantasy crest title with ONE short synchronized sound effect
 * - True RGBA-transparent dragon illustration (zero white paper background on any WebView)
 * - Founder of the Demon Castle + Instagram details cleanly beneath
 * - Multi-tongue organic 2D black-fire clusters rising softly in outer parchment corners
 * - Zero extra scenes, menus, controls, canvas, or dragon movement
 */
export function CreatorIntro({
  animationsEnabled = true,
  soundEnabled = true,
  onFinish,
}: CreatorIntroProps) {
  const [titleVisible, setTitleVisible] = useState(!animationsEnabled);
  const [isLeaving, setIsLeaving] = useState(false);
  const onFinishRef = useRef(onFinish);
  const soundPlayedRef = useRef(false);
  const wispRefs = useRef<Array<SVGGElement | null>>([]);
  const bodyRefs = useRef<Array<SVGPathElement | null>>([]);
  const coreRefs = useRef<Array<SVGPathElement | null>>([]);
  const elapsedRef = useRef(0);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const prevTheme = metaTheme?.getAttribute('content') ?? null;

    html.classList.add('intro-fullscreen-lock');
    body.classList.add('intro-fullscreen-lock');
    if (metaTheme) metaTheme.setAttribute('content', '#FBF6EC');
    void setIntroStatusBar(true);

    // Reveal the centered title and play the single short synchronized sound effect
    const revealTimer = window.setTimeout(() => {
      setTitleVisible(true);
      if (soundEnabled && !soundPlayedRef.current) {
        soundPlayedRef.current = true;
        soundEngine.playIntroLogoReveal();
      }
    }, animationsEnabled ? 120 : 0);

    const fadeTimer = window.setTimeout(
      () => {
        setIsLeaving(true);
      },
      Math.max(400, INTRO_TOTAL_DURATION_MS - FADE_OUT_MS)
    );

    const finishTimer = window.setTimeout(() => {
      onFinishRef.current();
    }, INTRO_TOTAL_DURATION_MS);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(finishTimer);
      html.classList.remove('intro-fullscreen-lock');
      body.classList.remove('intro-fullscreen-lock');
      if (metaTheme && prevTheme) metaTheme.setAttribute('content', prevTheme);
      void setIntroStatusBar(false);
    };
  }, [animationsEnabled, soundEnabled]);

  useEffect(() => {
    if (!animationsEnabled) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    elapsedRef.current = 0;
    return registerBlackFireTask((_nowMs, dtSec) => {
      elapsedRef.current += dtSec;
      const elapsed = elapsedRef.current;

      for (let i = 0; i < INTRO_WISPS.length; i++) {
        const w = INTRO_WISPS[i];
        const group = wispRefs.current[i];
        if (!group) continue;
        if (elapsed < w.startSec || elapsed > w.endSec) {
          group.setAttribute('opacity', '0');
          continue;
        }
        const progress = (elapsed - w.startSec) / (w.endSec - w.startSec);
        // Smooth organic ignition, gentle sustained flicker, and soft dissipation — zero pop or reset
        const fadeIn = Math.min(1, progress / 0.22);
        const fadeOut = Math.min(1, (1 - progress) / 0.26);
        const smoothEnv = (fadeIn * fadeIn * (3 - 2 * fadeIn)) * (fadeOut * fadeOut * (3 - 2 * fadeOut));
        const flicker = 0.88 + 0.12 * Math.sin(elapsed * 4.2 * w.speedMul + w.seed);
        const curY = w.baseY - progress * w.risePx;
        group.setAttribute('opacity', (smoothEnv * flicker * w.peakOpacity).toFixed(3));

        const bodyPath = bodyRefs.current[i];
        if (bodyPath) {
          bodyPath.setAttribute(
            'd',
            buildOrganicWispPath(
              w.baseX,
              curY,
              w.width,
              w.height,
              elapsed * 1.18 * w.speedMul,
              w.seed,
              w.lean
            )
          );
        }
        const corePath = coreRefs.current[i];
        if (corePath && w.hasCore) {
          corePath.setAttribute(
            'd',
            buildOrganicWispPath(
              w.baseX,
              curY - 2,
              w.width * 0.42,
              w.height * 0.50,
              elapsed * 1.24 * w.speedMul + 0.18,
              w.seed + 6.7,
              w.lean * 0.84
            )
          );
        }
      }
    });
  }, [animationsEnabled]);

  return (
    <div
      className={`fixed inset-0 z-[120] w-full h-[100dvh] m-0 p-6 overflow-hidden bg-[#FBF6EC] text-[#1C2026] flex flex-col items-center justify-center select-none transition-opacity duration-[450ms] ease-out ${
        isLeaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="DRAGO — Founder of the Demon Castle"
      data-intro-viewport="locked"
    >
      {/* Subtle layered organic 2D black-fire clusters anchored in empty parchment corners */}
      {animationsEnabled && (
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          data-intro-organic-fire="true"
          className="pointer-events-none absolute inset-0 w-full h-full mix-blend-multiply"
          fill="none"
        >
          {INTRO_WISPS.map((w, idx) => (
            <g
              key={w.id}
              ref={(el) => {
                wispRefs.current[idx] = el;
              }}
              data-intro-flame-layer={w.layer}
              opacity="0"
            >
              <path
                ref={(el) => {
                  bodyRefs.current[idx] = el;
                }}
                d={buildOrganicWispPath(w.baseX, w.baseY, w.width, w.height, 0, w.seed, w.lean)}
                fill={
                  w.layer === 'smoke'
                    ? '#231A1D'
                    : w.layer === 'secondary'
                      ? '#150D10'
                      : '#090507'
                }
              />
              {w.hasCore && (
                <path
                  ref={(el) => {
                    coreRefs.current[idx] = el;
                  }}
                  d={buildOrganicWispPath(
                    w.baseX,
                    w.baseY - 2,
                    w.width * 0.42,
                    w.height * 0.50,
                    0.18,
                    w.seed + 6.7,
                    w.lean * 0.84
                  )}
                  fill="#7F1D1D"
                  opacity="0.56"
                />
              )}
            </g>
          ))}
        </svg>
      )}

      {/* Centered DRAGO title with the true-alpha transparent dragon illustration beside it */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center">
        <div className="relative inline-flex items-center justify-center">
          <h1
            className={`font-crest font-bold uppercase text-[#1C2026] text-[2.1rem] min-[360px]:text-[2.45rem] sm:text-[3.85rem] md:text-[4.8rem] leading-none tracking-[0.14em] sm:tracking-[0.2em] pl-[0.14em] sm:pl-[0.2em] whitespace-nowrap transition-opacity duration-500 ease-out ${
              titleVisible ? 'opacity-100' : 'opacity-0'
            }`}
            data-drago-title="true"
          >
            DRAGO
          </h1>

          {/* True RGBA-transparent dragon illustration — zero white paper background on every browser & Android WebView */}
          <img
            src={dragoDragonPng}
            alt="Detailed dragon ink illustration"
            data-drago-tattoo="static"
            data-dragon-alpha="transparent"
            draggable={false}
            decoding="async"
            fetchPriority="high"
            className="pointer-events-none absolute left-full top-1/2 -translate-y-[58%] sm:-translate-y-1/2 ml-2 min-[360px]:ml-3 sm:ml-6 md:ml-8 w-[70px] min-[360px]:w-[82px] min-[412px]:w-[94px] sm:w-[158px] md:w-[206px] lg:w-[238px] h-auto max-h-[44dvh] object-contain opacity-[0.96]"
          />
        </div>

        {/* Founder Details cleanly aligned directly beneath DRAGO */}
        <div
          className={`mt-10 sm:mt-6 flex flex-col items-center gap-1 transition-opacity duration-500 ease-out ${
            titleVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <p className="font-serif text-[13px] sm:text-[15px] tracking-[0.14em] sm:tracking-[0.16em] uppercase text-[#2D333B]">
            Founder of the Demon Castle
          </p>
          <p className="font-sans text-[12px] sm:text-[13px] tracking-[0.03em] sm:tracking-[0.04em] text-[#555D68]">
            Instagram:{' '}
            <a
              href={INTRO_INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1C2026] underline underline-offset-4 decoration-[#1C2026]/35 hover:decoration-[#1C2026]"
            >
              {INTRO_INSTAGRAM_HANDLE}
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
