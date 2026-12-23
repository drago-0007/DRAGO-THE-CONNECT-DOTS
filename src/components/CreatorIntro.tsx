import { useEffect, useRef, useState } from 'react';
import type { GraphicsQuality } from '../../shared/types.ts';
import dragoTattooImg from '../assets/images/drago_tattoo_outline_1797774631423.jpg';
import { soundEngine } from '../utils/sound.ts';
import { setIntroStatusBar } from '../utils/nativeAndroid.ts';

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

export const INTRO_TOTAL_DURATION_MS = 2_800;
export const INTRO_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';
export const INTRO_INSTAGRAM_HANDLE = '@itzzzz_me_drago_game_lover_7';

const FADE_OUT_MS = 450;

/**
 * Minimal static app-opening intro:
 * - Centered DRAGO fantasy crest title with ONE short synchronized sound effect
 * - One completely static pencil-drawn dragon tattoo outline beside the title
 * - Founder of the Demon Castle + Instagram details cleanly beneath
 * - Zero extra scenes, particles, menus, controls, or dragon movement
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
      {/* Centered DRAGO title with the completely static pencil dragon tattoo outline beside it */}
      <div className="relative flex flex-col items-center justify-center text-center">
        <div className="relative inline-flex items-center justify-center">
          <h1
            className={`font-crest font-bold uppercase text-[#1C2026] text-[2.1rem] min-[360px]:text-[2.45rem] sm:text-[3.85rem] md:text-[4.8rem] leading-none tracking-[0.14em] sm:tracking-[0.2em] pl-[0.14em] sm:pl-[0.2em] whitespace-nowrap transition-opacity duration-500 ease-out ${
              titleVisible ? 'opacity-100' : 'opacity-0'
            }`}
            data-drago-title="true"
          >
            DRAGO
          </h1>

          {/* Completely static traditional pencil dragon tattoo outline placed beside the title */}
          <img
            src={dragoTattooImg}
            alt="Pencil-drawn dragon tattoo outline"
            data-drago-tattoo="static"
            draggable={false}
            decoding="async"
            fetchPriority="high"
            className="pointer-events-none absolute left-full top-1/2 -translate-y-[62%] sm:-translate-y-1/2 ml-2 min-[360px]:ml-2.5 sm:ml-6 md:ml-8 w-[54px] min-[360px]:w-[62px] min-[412px]:w-[70px] sm:w-[132px] md:w-[178px] lg:w-[205px] h-auto max-h-[38dvh] object-contain mix-blend-multiply opacity-90"
          />
        </div>

        {/* Founder Details cleanly aligned directly beneath DRAGO */}
        <div
          className={`mt-9 sm:mt-5 flex flex-col items-center gap-1 transition-opacity duration-500 ease-out ${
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
