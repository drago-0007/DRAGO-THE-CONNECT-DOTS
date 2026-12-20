import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Play, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { GraphicsQuality } from '../../shared/types.ts';
import { ArticulatedDragon, type DragonFlightPhase } from './DragonSystem.tsx';
import { soundEngine } from '../utils/sound.ts';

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

export interface IntroSceneSpec {
  id: number;
  key: 'world' | 'arrival' | 'awaken' | 'dots' | 'logo' | 'transition';
  title: string;
  startSec: number;
  endSec: number;
}

export const INTRO_TOTAL_DURATION_MS = 22_500;

export const INTRO_SCENES: readonly IntroSceneSpec[] = [
  { id: 1, key: 'world', title: 'The Forgotten World', startSec: 0, endSec: 3.5 },
  { id: 2, key: 'arrival', title: 'The Dragon Arrives', startSec: 3.5, endSec: 8.0 },
  { id: 3, key: 'awaken', title: 'The Dragon Awakens', startSec: 8.0, endSec: 12.0 },
  { id: 4, key: 'dots', title: 'Connect Dots Awakening', startSec: 12.0, endSec: 16.0 },
  { id: 5, key: 'logo', title: 'DRAGO Logo Reveal', startSec: 16.0, endSec: 20.0 },
  { id: 6, key: 'transition', title: 'Entering Demon Castle', startSec: 20.0, endSec: 22.5 },
] as const;

export const INTRO_INSTAGRAM_URL = 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';
export const INTRO_INSTAGRAM_HANDLE = '@itzzzz_me_drago_game_lover_7';

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getSceneAtMs(elapsedMs: number): IntroSceneSpec {
  const sec = Math.max(0, elapsedMs / 1000);
  for (let i = INTRO_SCENES.length - 1; i >= 0; i--) {
    if (sec >= INTRO_SCENES[i].startSec) return INTRO_SCENES[i];
  }
  return INTRO_SCENES[0];
}

// Starfield & ember deterministic positions (no random layout flicker)
const STARS = Array.from({ length: 44 }, (_, i) => ({
  id: i,
  left: ((i * 37.3 + 11) % 98) + 1,
  top: ((i * 19.7 + 7) % 58) + 2,
  size: (i % 3) + 1.2,
  phase: (i * 0.7) % 6.28,
}));

const EMBERS = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: ((i * 29.1 + 5) % 96) + 2,
  baseBottom: ((i * 17.3) % 70) + 2,
  size: 2 + (i % 3) * 1.4,
  speed: 14 + (i % 5) * 6,
  color: i % 3 === 0 ? '#F59E0B' : i % 3 === 1 ? '#EF4444' : '#A855F7',
}));

// Constellation dots & connecting edges representing THE CONNECT DOTS
const DOT_GRID = [
  { id: 0, x: 220, y: 110 },
  { id: 1, x: 340, y: 110 },
  { id: 2, x: 460, y: 110 },
  { id: 3, x: 580, y: 110 },
  { id: 4, x: 220, y: 210 },
  { id: 5, x: 340, y: 210 },
  { id: 6, x: 460, y: 210 },
  { id: 7, x: 580, y: 210 },
  { id: 8, x: 220, y: 310 },
  { id: 9, x: 340, y: 310 },
  { id: 10, x: 460, y: 310 },
  { id: 11, x: 580, y: 310 },
];

const DOT_EDGES: Array<[number, number, number]> = [
  [0, 1, 0.0],
  [1, 2, 0.08],
  [2, 3, 0.16],
  [0, 4, 0.22],
  [1, 5, 0.28],
  [2, 6, 0.34],
  [3, 7, 0.4],
  [4, 5, 0.44],
  [5, 6, 0.5],
  [6, 7, 0.56],
  [4, 8, 0.62],
  [5, 9, 0.66],
  [6, 10, 0.7],
  [7, 11, 0.74],
  [8, 9, 0.78],
  [9, 10, 0.82],
  [10, 11, 0.86],
];

const DOT_BOXES = [
  { x: 220, y: 110, delay: 0.55 },
  { x: 340, y: 110, delay: 0.64 },
  { x: 460, y: 110, delay: 0.72 },
  { x: 340, y: 210, delay: 0.88 },
];

/**
 * 6-Scene AAA-inspired fantasy game cinematic intro for DRAGO – THE CONNECT DOTS:
 *  1. The Forgotten World (parallax mountains, castle, clouds, mist, stars)
 *  2. The Dragon Arrives (articulated DRAGO dragon swoops across depth planes)
 *  3. The Dragon Awakens (camera zoom, head turn, blink, glowing crimson eyes, ember breath)
 *  4. The Connect Dots Awakening (glowing dot grid connects with travelling energy pulses)
 *  5. Legendary Logo Reveal (metallic DRAGO crest + light sweep + THE CONNECT DOTS)
 *  6. Main Menu Transition (live idle hold + smooth non-blank dissolve)
 */
export function CreatorIntro({
  animationsEnabled = true,
  introEnabled = true,
  quality = 'medium',
  soundEnabled = true,
  soundVolume = 0.6,
  onChangeQuality,
  onToggleSound,
  onChangeVolume,
  onToggleIntroEnabled,
  onFinish,
}: CreatorIntroProps) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => !animationsEnabled);
  const [localQuality, setLocalQuality] = useState<GraphicsQuality>(quality);
  const [localSoundOn, setLocalSoundOn] = useState<boolean>(soundEnabled);
  const [localVolume, setLocalVolume] = useState<number>(soundVolume);
  const [localIntroEnabled, setLocalIntroEnabled] = useState<boolean>(introEnabled);
  const [audioUnlockedHint, setAudioUnlockedHint] = useState<boolean>(() => soundEngine.isUnlocked());

  // Initialize elapsed time directly at logo reveal when reducedMotion/SSR so static renders show the complete title
  const [elapsedMs, setElapsedMs] = useState<number>(() => (animationsEnabled ? 0 : 17_200));
  const [exiting, setExiting] = useState(false);

  const startedAtRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const triggeredScenesRef = useRef<Set<string>>(new Set());
  const dotPulseStepRef = useRef<number>(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    setLocalQuality(quality);
  }, [quality]);

  useEffect(() => {
    setLocalSoundOn(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    setLocalVolume(soundVolume);
  }, [soundVolume]);

  useEffect(() => {
    setLocalIntroEnabled(introEnabled);
  }, [introEnabled]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopLoop();
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onFinishRef.current();
    }, 360);
  }, [stopLoop]);

  const playSceneAudioCue = useCallback(
    (ms: number) => {
      if (!localSoundOn || !soundEngine.isUnlocked()) return;
      const scene = getSceneAtMs(ms);
      if (!triggeredScenesRef.current.has(scene.key)) {
        triggeredScenesRef.current.add(scene.key);
        if (scene.key === 'world') soundEngine.playIntroWind();
        else if (scene.key === 'arrival') soundEngine.playIntroDragonArrive();
        else if (scene.key === 'awaken') soundEngine.playIntroAwaken();
        else if (scene.key === 'logo') soundEngine.playIntroLogoReveal();
      }
      if (scene.key === 'dots') {
        const localT = clamp01((ms / 1000 - 12.0) / 4.0);
        const step = Math.floor(localT * 8);
        if (step > dotPulseStepRef.current) {
          dotPulseStepRef.current = step;
          soundEngine.playIntroDotPulse(step);
        }
      }
    },
    [localSoundOn]
  );

  // Main requestAnimationFrame cinematic timeline
  useEffect(() => {
    if (reducedMotion || exiting) {
      return;
    }
    finishedRef.current = false;
    startedAtRef.current = performance.now() - elapsedMs;

    const tick = (now: number) => {
      const next = Math.min(INTRO_TOTAL_DURATION_MS, now - startedAtRef.current);
      setElapsedMs(next);
      playSceneAudioCue(next);
      if (next >= INTRO_TOTAL_DURATION_MS) {
        triggerExit();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // Intentionally restart timeline only when reducedMotion or exiting flips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, exiting, playSceneAudioCue, triggerExit]);

  // Clean up all timers/rAF on unmount
  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  // Unlock Web Audio cleanly on first interaction inside the intro
  const handleUserAudioGesture = useCallback(() => {
    if (!localSoundOn) return;
    const ok = soundEngine.unlock();
    if (ok) {
      setAudioUnlockedHint(true);
    }
  }, [localSoundOn]);

  const handleReplay = () => {
    handleUserAudioGesture();
    stopLoop();
    finishedRef.current = false;
    triggeredScenesRef.current.clear();
    dotPulseStepRef.current = 0;
    setExiting(false);
    setElapsedMs(0);
    startedAtRef.current = performance.now();
    if (reducedMotion) {
      setElapsedMs(17_200);
    }
  };

  const handleJumpToScene = (scene: IntroSceneSpec) => {
    handleUserAudioGesture();
    const targetMs = scene.startSec * 1000 + 80;
    triggeredScenesRef.current.clear();
    dotPulseStepRef.current = 0;
    startedAtRef.current = performance.now() - targetMs;
    setElapsedMs(targetMs);
    playSceneAudioCue(targetMs);
  };

  const handleSkip = () => {
    handleUserAudioGesture();
    soundEngine.playBackNav();
    triggerExit();
  };

  const sec = elapsedMs / 1000;
  const activeScene = getSceneAtMs(elapsedMs);
  const progressPct = clamp01(elapsedMs / INTRO_TOTAL_DURATION_MS) * 100;

  // Quality particle limits
  const starCount = localQuality === 'low' ? 16 : localQuality === 'medium' ? 28 : 44;
  const emberCount = localQuality === 'low' ? 6 : localQuality === 'medium' ? 13 : 22;

  // ==================== Camera & Scene Choreography ====================

  // Fade-in from dark void (Scene 1)
  const worldFadeIn = reducedMotion ? 1 : easeOutCubic(sec / 1.4);

  // Camera zoom & parallax drift across scenes
  const cameraScale = reducedMotion
    ? 1
    : sec < 3.5
      ? lerp(1.06, 1.0, easeInOutCubic(sec / 3.5))
      : sec < 8.0
        ? lerp(1.0, 1.05, easeInOutCubic((sec - 3.5) / 4.5))
        : sec < 12.0
          ? lerp(1.05, 1.24, easeInOutCubic((sec - 8.0) / 3.2))
          : sec < 16.0
            ? lerp(1.24, 1.02, easeInOutCubic((sec - 12.0) / 2.6))
            : 1.0;

  const panX = reducedMotion
    ? 0
    : Math.sin(sec * 0.35) * 12;

  // Dragon choreography (arrives Scene 2, awakens Scene 3, yields center Scene 4, frames logo Scene 5–6)
  const dragonPhase: DragonFlightPhase =
    sec < 3.4 ? 'entrance' : sec < 8.0 ? 'entrance' : sec < 12.0 ? 'awaken' : sec < 16.0 ? 'idle' : 'idle';

  const dragonOpacity = reducedMotion
    ? 0.9
    : sec < 3.2
      ? 0
      : sec < 4.5
        ? easeOutCubic((sec - 3.2) / 1.3)
        : sec < 12.4
          ? 1
          : sec < 15.8
            ? lerp(1, 0.42, easeInOutCubic((sec - 12.4) / 1.6))
            : lerp(0.42, 0.88, easeOutCubic((sec - 15.8) / 1.4));

  const dragonX = reducedMotion
    ? 0
    : sec < 8.0
      ? lerp(-36, 0, easeOutCubic((sec - 3.3) / 4.2))
      : sec < 16.0
        ? Math.sin(sec * 0.9) * 2
        : 0;

  const dragonY = reducedMotion
    ? -20
    : sec < 8.0
      ? lerp(-18, -2, easeOutCubic((sec - 3.3) / 4.2)) + Math.sin(sec * 2.1) * 2.5
      : sec < 12.0
        ? lerp(-2, -6, easeInOutCubic((sec - 8.0) / 3.0))
        : sec < 16.0
          ? -12
          : -16 + Math.sin(sec * 1.1) * 1.2;

  const dragonScale = reducedMotion
    ? 0.92
    : sec < 8.0
      ? lerp(0.32, 0.92, easeOutCubic((sec - 3.3) / 4.3))
      : sec < 12.0
        ? lerp(0.92, 1.18, easeInOutCubic((sec - 8.0) / 3.0))
        : sec < 16.0
          ? lerp(1.18, 0.86, easeInOutCubic((sec - 12.0) / 1.8))
          : 0.96;

  // Articulated joint values
  const wingBeatHz = sec < 8.0 ? 1.75 : sec < 12.0 ? 0.9 : 0.48;
  const wingAngle = reducedMotion ? -6 : Math.sin(sec * Math.PI * 2 * wingBeatHz) * (sec < 8.0 ? 28 : 13);
  const wingSpread = sec < 12.0 ? 1.0 : lerp(1.0, 1.08, Math.sin(sec * 0.8) * 0.5 + 0.5);
  const tailPhase = reducedMotion ? 0 : sec * 2.4;
  const breathing = reducedMotion ? 0.2 : Math.sin(sec * 1.65) * 0.85;
  const headAngle = reducedMotion
    ? 0
    : sec < 8.0
      ? lerp(-12, 0, clamp01((sec - 5.5) / 2.2))
      : sec < 12.0
        ? Math.sin((sec - 8.0) * 1.4) * 7
        : Math.sin(sec * 0.7) * 3;
  const neckAngle = reducedMotion ? 0 : Math.sin(sec * 1.2) * 3.5;

  // Blink briefly at 8.9s and 18.2s
  const blinkPulse = (t: number, center: number) => {
    const d = Math.abs(t - center);
    return d < 0.22 ? 1 - d / 0.22 : 0;
  };
  const blinkAmount = reducedMotion ? 0 : Math.max(blinkPulse(sec, 8.9), blinkPulse(sec, 18.2));
  const eyeGlow = sec < 8.0 ? 0.55 : sec < 12.2 ? lerp(0.55, 1.18, clamp01((sec - 8.0) / 1.6)) : 0.95;

  // Controlled jaw & ember breath during Scene 3 (9.4s – 11.8s)
  const breathWindow = sec >= 9.4 && sec <= 11.9 ? Math.sin(((sec - 9.4) / 2.5) * Math.PI) : 0;
  const jawOpen = reducedMotion ? 0 : clamp01(breathWindow * 1.15);
  const breathIntensity = reducedMotion ? 0 : clamp01(breathWindow * 0.92);

  // Scene 4 – The Connect Dots Awakening (12.0s – 16.5s)
  const dotsOpacity = reducedMotion
    ? 0.25
    : sec < 11.8
      ? 0
      : sec < 12.8
        ? easeOutCubic((sec - 11.8) / 1.0)
        : sec < 15.8
          ? 1
          : lerp(1, 0.22, easeInOutCubic((sec - 15.8) / 1.4));
  const dotsProgress = reducedMotion ? 1 : clamp01((sec - 12.0) / 3.2);

  // Scene 5 & 6 – Legendary DRAGO Logo Reveal (16.0s – 22.5s)
  const logoOpacity = reducedMotion
    ? 1
    : sec < 15.8
      ? 0
      : easeOutCubic((sec - 15.8) / 1.25);
  const logoScale = reducedMotion ? 1 : lerp(0.88, 1.0, easeOutCubic(clamp01((sec - 15.8) / 1.4)));
  const sweepPct = reducedMotion ? 50 : lerp(-30, 140, clamp01((sec - 16.8) / 2.0));

  // Scene 6 live hold & smooth dissolve into main menu
  const overlayFadeOut = exiting ? 0 : sec > 21.8 ? lerp(1, 0, clamp01((sec - 21.8) / 0.7)) : 1;

  const visibleStars = useMemo(() => STARS.slice(0, starCount), [starCount]);
  const visibleEmbers = useMemo(() => EMBERS.slice(0, emberCount), [emberCount]);

  return (
    <div
      className="fixed inset-0 z-[120] overflow-hidden bg-[#05040A] text-[#F8FAFC] select-none flex flex-col justify-between"
      role="dialog"
      aria-modal="true"
      aria-label="DRAGO – THE CONNECT DOTS Legendary Cinematic Intro"
      data-intro-scene={activeScene.id}
      data-intro-key={activeScene.key}
      onPointerDown={handleUserAudioGesture}
      style={{
        opacity: overlayFadeOut,
        transition: 'opacity 360ms ease',
      }}
    >
      {/* ==================== PARALLAX FANTASY WORLD LAYER (Scene 1–6) ==================== */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{
          opacity: worldFadeIn,
          transform: `scale(${cameraScale.toFixed(3)}) translate3d(${panX.toFixed(1)}px, 0, 0)`,
          transformOrigin: '50% 48%',
        }}
      >
        {/* Deep Obsidian-Violet-Crimson Night Sky */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 60% at 50% 24%, rgba(127,29,29,0.28) 0%, rgba(59,7,100,0.38) 38%, rgba(10,8,20,0.96) 76%, #040308 100%)',
          }}
        />

        {/* Twinkling Stars */}
        {visibleStars.map((st) => {
          const tw = reducedMotion ? 0.65 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(sec * 2.2 + st.phase));
          return (
            <span
              key={st.id}
              className="absolute rounded-full bg-[#FEF9C3]"
              style={{
                left: `${st.left}%`,
                top: `${st.top}%`,
                width: `${st.size}px`,
                height: `${st.size}px`,
                opacity: tw * 0.8,
                boxShadow: localQuality === 'high' ? '0 0 6px rgba(254,240,138,0.65)' : undefined,
              }}
            />
          );
        })}

        {/* Crimson Eclipse Moon */}
        <div
          className="absolute top-[11%] right-[14%] w-24 h-24 sm:w-32 sm:h-32 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 38% 35%, #FEF3C7 0%, #F59E0B 34%, #991B1B 74%, transparent 100%)',
            opacity: 0.72,
            boxShadow: localQuality !== 'low' ? '0 0 64px rgba(185,28,28,0.45)' : undefined,
            transform: `translate3d(${(-panX * 0.25).toFixed(1)}px, 0, 0)`,
          }}
        />

        {/* Parallax Mountain Layer 1 (Far) */}
        <svg
          viewBox="0 0 1200 320"
          preserveAspectRatio="none"
          className="absolute bottom-[16%] inset-x-0 w-[112%] -left-[6%] h-[36vh]"
          style={{ transform: `translate3d(${(-panX * 0.35).toFixed(1)}px, 0, 0)` }}
          aria-hidden="true"
        >
          <path
            d="M0 320 L0 190 L130 120 L250 185 L390 88 L520 175 L640 72 L780 164 L920 96 L1080 172 L1200 112 L1200 320 Z"
            fill="#141024"
            opacity="0.92"
          />
        </svg>

        {/* Ancient Demon Castle Silhouette (Center Horizon) */}
        <svg
          viewBox="0 0 420 260"
          className="absolute bottom-[14%] left-1/2 -translate-x-1/2 w-[300px] sm:w-[420px] h-auto"
          style={{ transform: `translate3d(calc(-50% + ${(-panX * 0.5).toFixed(1)}px), 0, 0)` }}
          aria-hidden="true"
        >
          <path
            d="M30 260 L60 198 H108 V142 L126 98 L144 142 V164 H172 V108 L194 58 L210 18 L226 58 L248 108 V164 H276 V142 L294 98 L312 142 V198 H360 L390 260 Z"
            fill="#0A0812"
            stroke="#7F1D1D"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          {/* Glowing Castle Windows */}
          <rect x="205" y="76" width="10" height="18" rx="2" fill="#EF4444" opacity={0.6 + Math.sin(sec * 2.5) * 0.3} />
          <rect x="190" y="126" width="8" height="15" rx="1.5" fill="#F59E0B" opacity={0.55 + Math.sin(sec * 1.9 + 1) * 0.25} />
          <rect x="222" y="126" width="8" height="15" rx="1.5" fill="#F59E0B" opacity={0.55 + Math.sin(sec * 1.9 + 2) * 0.25} />
          <rect x="122" y="148" width="7" height="12" rx="1" fill="#DC2626" opacity="0.7" />
          <rect x="291" y="148" width="7" height="12" rx="1" fill="#DC2626" opacity="0.7" />
        </svg>

        {/* Parallax Mountain Layer 2 (Near) */}
        <svg
          viewBox="0 0 1200 240"
          preserveAspectRatio="none"
          className="absolute bottom-0 inset-x-0 w-[116%] -left-[8%] h-[28vh]"
          style={{ transform: `translate3d(${(-panX * 0.75).toFixed(1)}px, 0, 0)` }}
          aria-hidden="true"
        >
          <path
            d="M0 240 L0 120 L180 78 L340 164 L490 132 L630 176 L790 116 L960 158 L1120 88 L1200 136 L1200 240 Z"
            fill="#07050C"
          />
        </svg>

        {/* Drifting Atmospheric Clouds & Ground Mist */}
        {localQuality !== 'low' && (
          <>
            <div
              className="absolute top-[20%] inset-x-[-20%] h-28 opacity-28"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(148,163,184,0.22) 28%, rgba(126,34,206,0.2) 60%, transparent 100%)',
                transform: `translate3d(${((sec * 18) % 180) - 90}px, 0, 0)`,
              }}
            />
            <div
              className="absolute bottom-[10%] inset-x-[-20%] h-36 opacity-38"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(153,27,27,0.25) 35%, rgba(88,28,135,0.26) 65%, transparent 100%)',
                transform: `translate3d(${(-((sec * 14) % 160) + 80)}px, 0, 0)`,
              }}
            />
          </>
        )}

        {/* Rising Magical Embers */}
        {visibleEmbers.map((em) => {
          const yOffset = reducedMotion ? 0 : (sec * em.speed) % 100;
          const bottom = (em.baseBottom + yOffset) % 100;
          return (
            <span
              key={em.id}
              className="absolute rounded-full"
              style={{
                left: `${em.left}%`,
                bottom: `${bottom}%`,
                width: `${em.size}px`,
                height: `${em.size}px`,
                backgroundColor: em.color,
                opacity: bottom > 88 ? (100 - bottom) / 12 : 0.72,
                boxShadow: localQuality === 'high' ? `0 0 10px ${em.color}` : undefined,
              }}
            />
          );
        })}
      </div>

      {/* ==================== SCENE 2 & 3: ARTICULATED DRAGO DRAGON ==================== */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        style={{
          opacity: dragonOpacity,
          transform: `translate3d(${dragonX.toFixed(2)}vw, ${dragonY.toFixed(2)}vh, 0) scale(${dragonScale.toFixed(3)})`,
        }}
      >
        <div className="w-[88vw] max-w-[680px] aspect-[520/340]">
          <ArticulatedDragon
            wingAngle={wingAngle}
            wingSpread={wingSpread}
            tailPhase={tailPhase}
            headAngle={headAngle}
            neckAngle={neckAngle}
            jawOpen={jawOpen}
            breathIntensity={breathIntensity}
            eyeGlow={eyeGlow}
            blinkAmount={blinkAmount}
            breathing={breathing}
            bodyBob={reducedMotion ? 0 : Math.sin(sec * 1.9) * 5}
            bodyPitch={reducedMotion ? 0 : sec < 8.0 ? 8 : Math.sin(sec * 1.1) * 2.2}
            flightPhase={dragonPhase}
            quality={localQuality}
            reducedMotion={reducedMotion}
            filterPrefix="intro-drago"
          />
        </div>
      </div>

      {/* ==================== SCENE 4: THE CONNECT DOTS AWAKENING ==================== */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center px-4"
        style={{ opacity: dotsOpacity }}
      >
        <svg
          viewBox="0 0 800 420"
          className="w-full max-w-[780px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="intro-line-energy" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EF4444" />
            </linearGradient>
          </defs>

          {/* Claimed geometric boxes glowing in sequence */}
          {DOT_BOXES.map((box, idx) => {
            const p = clamp01((dotsProgress - box.delay) / 0.25);
            return (
              <rect
                key={`box-${idx}`}
                x={box.x + 8}
                y={box.y + 8}
                width={104}
                height={84}
                rx={10}
                fill={idx % 2 === 0 ? '#38BDF8' : '#DC2626'}
                fillOpacity={p * 0.16}
                stroke={idx % 2 === 0 ? '#38BDF8' : '#F59E0B'}
                strokeOpacity={p * 0.65}
                strokeWidth="2"
              />
            );
          })}

          {/* Animated connecting energy edges */}
          {DOT_EDGES.map(([aIdx, bIdx, delay], idx) => {
            const a = DOT_GRID[aIdx];
            const b = DOT_GRID[bIdx];
            const localP = easeOutCubic(clamp01((dotsProgress - delay) / 0.22));
            if (localP <= 0) return null;
            const curX = lerp(a.x, b.x, localP);
            const curY = lerp(a.y, b.y, localP);
            return (
              <g key={`edge-${idx}`}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={curX}
                  y2={curY}
                  stroke="url(#intro-line-energy)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                {localP > 0.05 && localP < 0.99 && (
                  <circle cx={curX} cy={curY} r="6.5" fill="#FEF08A" />
                )}
              </g>
            );
          })}

          {/* Glowing constellation dots */}
          {DOT_GRID.map((d, idx) => {
            const dotP = easeOutCubic(clamp01((dotsProgress - idx * 0.03) / 0.2));
            return (
              <g key={`dot-${d.id}`} opacity={0.2 + dotP * 0.8}>
                <circle cx={d.x} cy={d.y} r={14 * dotP} fill="#38BDF8" opacity="0.22" />
                <circle cx={d.x} cy={d.y} r={6.5} fill="#FEF08A" stroke="#EF4444" strokeWidth="2.2" />
              </g>
            );
          })}
        </svg>
      </div>

      {/* ==================== TOP HEADER BAR: SCENE INDICATOR & SKIP ==================== */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-6 pt-[max(0.85rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/45 bg-black/50 text-amber-300 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300/90 leading-none">
              Scene {activeScene.id} of {INTRO_SCENES.length}
            </div>
            <div className="text-xs font-semibold text-slate-100 truncate">
              {activeScene.title}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!audioUnlockedHint && localSoundOn && (
            <button
              type="button"
              onClick={handleUserAudioGesture}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer min-h-[36px]"
            >
              <Play className="w-3 h-3" />
              <span className="hidden sm:inline">Enable Audio</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/55 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 hover:bg-white/15 cursor-pointer min-h-[36px]"
            aria-label="Replay Intro"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Replay</span>
          </button>
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/55 bg-rose-950/75 hover:bg-rose-900/85 px-3 py-1.5 text-xs font-bold text-white cursor-pointer min-h-[36px]"
          >
            <span>Skip Intro</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ==================== SCENE 5 & 6: LEGENDARY METALLIC LOGO REVEAL ==================== */}
      <div
        className="relative z-10 flex flex-col items-center justify-center px-4 text-center pointer-events-auto"
        style={{
          opacity: logoOpacity,
          transform: `scale(${logoScale.toFixed(3)})`,
        }}
      >
        <div className="relative inline-block overflow-hidden px-3 py-1">
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.38em] text-amber-300/90 mb-1.5">
            DEMON CASTLE
          </div>
          <h1
            className="fantasy-title-glow font-crest text-5xl sm:text-7xl md:text-8xl font-extrabold tracking-[0.14em] leading-none"
            style={{
              backgroundImage:
                'linear-gradient(180deg, #F8FAFC 0%, #CBD5E1 26%, #991B1B 58%, #18181B 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 0 22px rgba(220,38,38,0.65)) drop-shadow(0 8px 18px rgba(0,0,0,0.9))',
            }}
          >
            DRAGO
          </h1>
          {/* Controlled specular light sweep */}
          {!reducedMotion && localQuality !== 'low' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-24"
              style={{
                left: `${sweepPct}%`,
                background:
                  'linear-gradient(105deg, transparent 0%, rgba(254,240,138,0.45) 50%, transparent 100%)',
                transform: 'skewX(-18deg)',
              }}
            />
          )}
        </div>

        <div className="mt-2.5 flex items-center gap-3">
          <span className="h-[1px] w-10 sm:w-16 bg-gradient-to-r from-transparent to-red-500/80" />
          <p className="font-display text-lg sm:text-2xl font-bold tracking-[0.26em] text-[#FDE68A] uppercase">
            THE CONNECT DOTS
          </p>
          <span className="h-[1px] w-10 sm:w-16 bg-gradient-to-l from-transparent to-red-500/80" />
        </div>

        <a
          href={INTRO_INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-500/45 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-950/60 transition-colors"
        >
          <span>{INTRO_INSTAGRAM_HANDLE}</span>
        </a>
      </div>

      {/* ==================== BOTTOM CONTROLS & SCENE SCRUBBER ==================== */}
      <div className="relative z-20 px-3 sm:px-6 pb-[max(0.9rem,env(safe-area-inset-bottom))] space-y-2.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-6">
        {/* Scene Progress Bar */}
        <div className="max-w-3xl mx-auto space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-purple-500 via-red-500 to-amber-400"
              style={{ width: `${progressPct.toFixed(2)}%` }}
            />
          </div>
          <div className="grid grid-cols-6 gap-1">
            {INTRO_SCENES.map((sc) => {
              const isActive = sc.id === activeScene.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleJumpToScene(sc)}
                  className={`py-1 rounded text-[9px] sm:text-[10px] font-bold truncate cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-red-700/75 text-white border border-amber-300/60'
                      : 'bg-white/5 text-slate-300/75 hover:bg-white/15 border border-transparent'
                  }`}
                  title={`Scene ${sc.id}: ${sc.title}`}
                >
                  {sc.id}. {sc.key.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        {/* Audio, Quality, Reduced Motion & Startup Toggle Bar */}
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !localSoundOn;
                setLocalSoundOn(next);
                onToggleSound?.(next);
                soundEngine.playToggle(next);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/60 px-2 py-1 font-bold hover:bg-white/15 cursor-pointer"
              aria-label={localSoundOn ? 'Mute intro audio' : 'Unmute intro audio'}
            >
              {localSoundOn ? <Volume2 className="w-3.5 h-3.5 text-amber-300" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
              <span>{localSoundOn ? 'Sound On' : 'Muted'}</span>
            </button>

            <input
              type="range"
              min={0}
              max={100}
              aria-label="Intro volume"
              value={Math.round(localVolume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                setLocalVolume(v);
                onChangeVolume?.(v);
              }}
              className="w-16 sm:w-20 accent-red-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-md border border-white/20 bg-black/60 overflow-hidden">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setLocalQuality(q);
                    onChangeQuality?.(q);
                  }}
                  className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    localQuality === q ? 'bg-red-700 text-white' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/60 px-2 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setReducedMotion(checked);
                  if (checked) {
                    setElapsedMs(17_200);
                  }
                }}
                className="accent-purple-500"
              />
              <span>Reduced Motion</span>
            </label>

            <label className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/60 px-2 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={localIntroEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setLocalIntroEnabled(checked);
                  onToggleIntroEnabled?.(checked);
                }}
                className="accent-amber-500"
              />
              <span>Show on Launch</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
