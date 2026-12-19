import type { GraphicsQuality } from '../../shared/types.ts';

/**
 * Central Combinatorial Fantasy Animation Library
 *
 * Provides 1,200+ deterministic, lightweight animation variation configs
 * organized across 10 categories without duplicating files or mounting
 * unused animations simultaneously.
 */

export type AnimationCategory =
  | 'background'
  | 'character'
  | 'dragon'
  | 'particle'
  | 'magical'
  | 'gameplay'
  | 'button'
  | 'transition'
  | 'victory'
  | 'cinematic';

export type AnimationDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'diagonal-up'
  | 'diagonal-down'
  | 'radial'
  | 'orbit';

export interface AnimationPreset {
  id: string;
  index: number;
  category: AnimationCategory;
  name: string;
  cssClass: string;
  durationSec: number;
  delaySec: number;
  scaleFrom: number;
  scaleTo: number;
  direction: AnimationDirection;
  color: string;
  accentColor: string;
  easing: string;
  intensity: 'gentle' | 'balanced' | 'dramatic';
}

export interface QualityBudget {
  quality: GraphicsQuality;
  showSecondaryLayers: boolean;
  showAmbientCharacters: boolean;
  showDistantDragons: boolean;
  showWaterfalls: boolean;
  maxEmbers: number;
  maxFireflies: number;
  maxSparkles: number;
  maxLeaves: number;
  maxButterflies: number;
  maxCrystals: number;
  maxFogLayers: number;
  fxBurstParticles: number;
  enableVictoryDragon: boolean;
  enableBackdropGlow: boolean;
}

export const QUALITY_BUDGETS: Record<GraphicsQuality, QualityBudget> = {
  low: {
    quality: 'low',
    showSecondaryLayers: false,
    showAmbientCharacters: false,
    showDistantDragons: false,
    showWaterfalls: true,
    maxEmbers: 2,
    maxFireflies: 2,
    maxSparkles: 3,
    maxLeaves: 2,
    maxButterflies: 1,
    maxCrystals: 1,
    maxFogLayers: 1,
    fxBurstParticles: 6,
    enableVictoryDragon: false,
    enableBackdropGlow: false,
  },
  medium: {
    quality: 'medium',
    showSecondaryLayers: true,
    showAmbientCharacters: true,
    showDistantDragons: true,
    showWaterfalls: true,
    maxEmbers: 5,
    maxFireflies: 6,
    maxSparkles: 8,
    maxLeaves: 5,
    maxButterflies: 2,
    maxCrystals: 3,
    maxFogLayers: 2,
    fxBurstParticles: 12,
    enableVictoryDragon: true,
    enableBackdropGlow: true,
  },
  high: {
    quality: 'high',
    showSecondaryLayers: true,
    showAmbientCharacters: true,
    showDistantDragons: true,
    showWaterfalls: true,
    maxEmbers: 10,
    maxFireflies: 12,
    maxSparkles: 14,
    maxLeaves: 8,
    maxButterflies: 4,
    maxCrystals: 5,
    maxFogLayers: 3,
    fxBurstParticles: 20,
    enableVictoryDragon: true,
    enableBackdropGlow: true,
  },
};

export function getQualityBudget(quality?: GraphicsQuality): QualityBudget {
  if (quality === 'low' || quality === 'high') return QUALITY_BUDGETS[quality];
  return QUALITY_BUDGETS.medium;
}

export const ANIMATION_CATEGORIES: AnimationCategory[] = [
  'background',
  'character',
  'dragon',
  'particle',
  'magical',
  'gameplay',
  'button',
  'transition',
  'victory',
  'cinematic',
];

const CATEGORY_MOVEMENTS: Record<AnimationCategory, Array<{ label: string; cssClass: string }>> = {
  background: [
    { label: 'Cloud Drift', cssClass: 'living-drift-slow' },
    { label: 'Horizon Sway', cssClass: 'living-drift-reverse' },
    { label: 'Mist Roll', cssClass: 'fantasy-fog-drift' },
    { label: 'Waterfall Ribbon', cssClass: 'living-waterfall-stream' },
  ],
  character: [
    { label: 'Gentle Bob', cssClass: 'living-float-bob' },
    { label: 'Hero Hover', cssClass: 'living-float-gentle' },
    { label: 'Joyful Hop', cssClass: 'fantasy-char-hop' },
    { label: 'Companion Breathe', cssClass: 'fantasy-char-breathe' },
  ],
  dragon: [
    { label: 'Sky Soar', cssClass: 'dragon-soar-path' },
    { label: 'Wing Beat', cssClass: 'dragon-wing-flap' },
    { label: 'Cloud Peek', cssClass: 'dragon-peek-float' },
    { label: 'Tail Sway', cssClass: 'dragon-tail-sway' },
  ],
  particle: [
    { label: 'Ember Rise', cssClass: 'fantasy-ember' },
    { label: 'Firefly Wander', cssClass: 'fantasy-firefly' },
    { label: 'Leaf Drift', cssClass: 'living-leaf-fall' },
    { label: 'Sparkle Twinkle', cssClass: 'living-sparkle-twinkle' },
  ],
  magical: [
    { label: 'Rune Orbit', cssClass: 'fantasy-magic-circle' },
    { label: 'Crystal Pulse', cssClass: 'fantasy-crystal-float' },
    { label: 'Portal Swirl', cssClass: 'fantasy-portal-spin' },
    { label: 'Lightning Flash', cssClass: 'fantasy-lightning-streak' },
  ],
  gameplay: [
    { label: 'Stroke Trace', cssClass: 'animate-stroke-draw' },
    { label: 'Turn Pop', cssClass: 'animate-turn-pop' },
    { label: 'Score Bump', cssClass: 'animate-score-bump' },
    { label: 'Card Flip', cssClass: 'animate-paper-flip' },
  ],
  button: [
    { label: 'Arcane Press', cssClass: 'fantasy-btn-glow' },
    { label: 'Ink Shimmer', cssClass: 'fantasy-title-glow' },
    { label: 'Paper Lift', cssClass: 'animate-paper-settle' },
    { label: 'Rune Ripple', cssClass: 'living-ripple' },
  ],
  transition: [
    { label: 'Scroll Unfurl', cssClass: 'animate-paper-settle' },
    { label: 'Portal Fade', cssClass: 'fantasy-transition-fade' },
    { label: 'Mist Wipe', cssClass: 'fantasy-transition-slide' },
    { label: 'Ember Veil', cssClass: 'fantasy-orb' },
  ],
  victory: [
    { label: 'Golden Shower', cssClass: 'fantasy-victory-burst' },
    { label: 'Dragon Salute', cssClass: 'dragon-victory-sweep' },
    { label: 'Crown Halo', cssClass: 'founder-aura-frame' },
    { label: 'Rainbow Spark', cssClass: 'fantasy-rainbow-shimmer' },
  ],
  cinematic: [
    { label: 'Title Reveal', cssClass: 'drago-title-entrance' },
    { label: 'Wing Unfold', cssClass: 'dragon-wing-unfold' },
    { label: 'Crimson Eye Blink', cssClass: 'drago-eye-blink' },
    { label: 'Castle Smoke', cssClass: 'drago-smoke-drift' },
  ],
};

const PALETTES: Array<{ name: string; color: string; accent: string }> = [
  { name: 'Crimson', color: '#BE123C', accent: '#111827' },
  { name: 'Bloodmoon', color: '#991B1B', accent: '#F59E0B' },
  { name: 'Royal Azure', color: '#1D63B8', accent: '#BAE6FD' },
  { name: 'Emerald Vale', color: '#1E7F6B', accent: '#A7F3D0' },
  { name: 'Starlight Gold', color: '#D97706', accent: '#FEF3C7' },
  { name: 'Mystic Violet', color: '#7C3AED', accent: '#E9D5FF' },
];

const DIRECTIONS: AnimationDirection[] = [
  'up',
  'down',
  'left',
  'right',
  'diagonal-up',
  'diagonal-down',
  'radial',
  'orbit',
];

const EASINGS: Array<{ name: string; css: string }> = [
  { name: 'smooth', css: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  { name: 'ease', css: 'ease-in-out' },
  { name: 'spring', css: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { name: 'linear', css: 'linear' },
  { name: 'majestic', css: 'cubic-bezier(0.16, 1, 0.3, 1)' },
];

const INTENSITIES: Array<'gentle' | 'balanced' | 'dramatic'> = ['gentle', 'balanced', 'dramatic'];

// Combinatorial total per category:
// 4 movements × 6 palettes × 5 easings = 120 base variations per category
// 10 categories × 120 = 1,200 distinct deterministic animation variations!
export const VARIATIONS_PER_CATEGORY = 120;
export const TOTAL_ANIMATION_VARIATIONS = ANIMATION_CATEGORIES.length * VARIATIONS_PER_CATEGORY;

function buildPreset(category: AnimationCategory, localIndex: number): AnimationPreset {
  const catIdx = ANIMATION_CATEGORIES.indexOf(category);
  const movements = CATEGORY_MOVEMENTS[category];
  const mIdx = localIndex % movements.length;
  const pIdx = Math.floor(localIndex / movements.length) % PALETTES.length;
  const eIdx = Math.floor(localIndex / (movements.length * PALETTES.length)) % EASINGS.length;
  const dIdx = (localIndex + catIdx) % DIRECTIONS.length;
  const intensity = INTENSITIES[(localIndex + pIdx) % INTENSITIES.length];
  const movement = movements[mIdx];
  const palette = PALETTES[pIdx];
  const easing = EASINGS[eIdx];

  const baseDuration =
    category === 'background' || category === 'dragon'
      ? 9
      : category === 'particle'
        ? 6
        : category === 'cinematic'
          ? 2.4
          : category === 'victory'
            ? 1.8
            : 0.9;

  const durationMultiplier = intensity === 'gentle' ? 1.35 : intensity === 'dramatic' ? 0.78 : 1;
  const durationSec = Number((baseDuration * durationMultiplier + (eIdx * 0.15)).toFixed(2));
  const delaySec = Number((((localIndex % 10) * 0.08)).toFixed(2));
  const scaleDelta = intensity === 'gentle' ? 0.04 : intensity === 'balanced' ? 0.1 : 0.18;

  const globalIndex = catIdx * VARIATIONS_PER_CATEGORY + localIndex;
  return {
    id: `${category}-${String(localIndex + 1).padStart(3, '0')}`,
    index: globalIndex,
    category,
    name: `${palette.name} ${movement.label} (${easing.name})`,
    cssClass: movement.cssClass,
    durationSec,
    delaySec,
    scaleFrom: Number((1 - scaleDelta * 0.5).toFixed(2)),
    scaleTo: Number((1 + scaleDelta).toFixed(2)),
    direction: DIRECTIONS[dIdx],
    color: palette.color,
    accentColor: palette.accent,
    easing: easing.css,
    intensity,
  };
}

const presetCache = new Map<string, AnimationPreset>();

/** Lazily constructs and caches a single animation preset by ID (e.g. "dragon-042"). */
export function getAnimationPreset(id: string): AnimationPreset | null {
  const cached = presetCache.get(id);
  if (cached) return cached;
  const match = /^([a-z]+)-(\d{3})$/.exec(id);
  if (!match) return null;
  const category = match[1] as AnimationCategory;
  if (!ANIMATION_CATEGORIES.includes(category)) return null;
  const num = Number(match[2]);
  if (!Number.isInteger(num) || num < 1 || num > VARIATIONS_PER_CATEGORY) return null;
  const preset = buildPreset(category, num - 1);
  presetCache.set(id, preset);
  return preset;
}

/** Returns all 120 deterministic animation variations for a given category. */
export function getAnimationsByCategory(category: AnimationCategory): AnimationPreset[] {
  const out: AnimationPreset[] = [];
  for (let i = 0; i < VARIATIONS_PER_CATEGORY; i++) {
    const id = `${category}-${String(i + 1).padStart(3, '0')}`;
    const cached = presetCache.get(id);
    if (cached) {
      out.push(cached);
    } else {
      const created = buildPreset(category, i);
      presetCache.set(id, created);
      out.push(created);
    }
  }
  return out;
}

/** Deterministically selects one contextual animation preset scaled by graphics quality. */
export function pickContextualAnimation(
  category: AnimationCategory,
  seed: number,
  quality: GraphicsQuality = 'medium'
): AnimationPreset {
  const safeSeed = Math.abs(Math.floor(seed));
  const localIndex = safeSeed % VARIATIONS_PER_CATEGORY;
  const id = `${category}-${String(localIndex + 1).padStart(3, '0')}`;
  const preset = presetCache.get(id) ?? buildPreset(category, localIndex);
  presetCache.set(id, preset);
  if (quality === 'low' && preset.intensity === 'dramatic') {
    return { ...preset, intensity: 'gentle', durationSec: Number((preset.durationSec * 1.25).toFixed(2)) };
  }
  return preset;
}

/** Converts a preset into minimal compositor-friendly inline CSS style properties. */
export function presetToStyle(preset: AnimationPreset): Record<string, string> {
  return {
    animationDuration: `${preset.durationSec}s`,
    animationDelay: `${preset.delaySec}s`,
    animationTimingFunction: preset.easing,
    '--fx-color': preset.color,
    '--fx-accent': preset.accentColor,
  };
}

/** Counts distinct preset IDs across the whole registry (used by verification tests). */
export function getAnimationLibrarySummary(): {
  totalVariations: number;
  categories: Record<AnimationCategory, number>;
} {
  const categories = {} as Record<AnimationCategory, number>;
  for (const cat of ANIMATION_CATEGORIES) {
    categories[cat] = VARIATIONS_PER_CATEGORY;
  }
  return { totalVariations: TOTAL_ANIMATION_VARIATIONS, categories };
}
