import type { GameId } from '../../shared/types.ts';

/**
 * Centralized Glass Fracture Allowlist & Gameplay Exclusion Policy
 *
 * Security / Safety model: FAIL-CLOSED.
 *   - Glass crack effects are STRICTLY DISABLED inside all 8 active game screens
 *     (offline, robot, multiplayer host/guest, waiting/playing/finished active rooms,
 *     fullscreen boards, cells, pieces, gameplay buttons, and match overlays).
 *   - Glass crack effects are ALLOWED ONLY on explicitly approved external UI surfaces
 *     (Home screen, game-selection cards, main navigation, and selected external menus).
 *   - If screen context is unknown or ambiguous, the policy returns false / null.
 */

export const EXCLUDED_GAME_IDS: readonly GameId[] = [
  'dotsandboxes',
  'tictactoe',
  'memory',
  'bingo',
  'rps',
  '2048',
  'sixdigit',
  'movies',
];

export const APPROVED_EXTERNAL_GLASS_TABS: ReadonlySet<string> = new Set([
  'dashboard',
  'rooms',
  'history',
  'profile',
  'founder',
  'about',
  'settings',
]);

/** Explicit DOM allowlist — only approved external decorative/nav glass elements */
export const APPROVED_GLASS_SURFACE_SELECTOR = [
  '[data-glass-surface="approved"]',
  '.glass-game-card',
  '[data-glass-interactive="true"]',
].join(', ');

/** Strict DOM exclusion selector — blocks every gameplay element and nested control */
export const GAMEPLAY_EXCLUSION_SELECTOR = [
  '[data-gameplay-area="true"]',
  '[data-glass-crack-ignore="true"]',
  '[data-active-match="true"]',
  '[data-game-id]',
  '[data-game-board]',
  '[data-game-cell]',
  '[data-glass-context="gameplay"]',
  '.game-arena-root',
  'canvas',
].join(', ');

export interface GlassCrackPolicyInput {
  animationsEnabled: boolean;
  inActiveMatch: boolean;
  isDotsFullscreenActive?: boolean;
  activeTab: string;
  showIntro?: boolean;
  appearanceOpen?: boolean;
}

/**
 * Determines whether the global glass micro-crack controller may mount at all.
 * Fails closed whenever match state or active tab cannot be verified as external UI.
 */
export function shouldEnableGlassCracks(input: GlassCrackPolicyInput): boolean {
  if (!input.animationsEnabled) return false;
  if (input.inActiveMatch) return false;
  if (input.isDotsFullscreenActive) return false;
  if (input.showIntro) return false;
  if (input.appearanceOpen) return false;
  if (!APPROVED_EXTERNAL_GLASS_TABS.has(input.activeTab)) return false;
  return true;
}

/**
 * Resolves the approved external glass surface for a given event target.
 * Returns null if:
 *   - root context is not explicitly marked data-glass-context="external-ui",
 *   - target is inside any gameplay/excluded subtree, or
 *   - target does not belong to an explicitly approved external surface.
 */
export function resolveApprovedGlassSurface(
  target: EventTarget | null,
  rootContext: string | null | undefined = null
): HTMLElement | null {
  if (rootContext !== 'external-ui') return null;
  if (typeof Element === 'undefined' || !(target instanceof Element)) return null;

  // Hard exclusion check first — fail closed if inside any active game/ignored zone
  if (target.closest(GAMEPLAY_EXCLUSION_SELECTOR)) return null;

  const matched = target.closest(APPROVED_GLASS_SURFACE_SELECTOR);
  if (!(matched instanceof HTMLElement)) return null;

  // Ensure matched ancestor itself is not inside an excluded area
  if (matched.closest(GAMEPLAY_EXCLUSION_SELECTOR)) return null;

  if (matched instanceof HTMLButtonElement && matched.disabled) return null;
  if (matched.getAttribute('aria-disabled') === 'true') return null;
  if (matched.getAttribute('data-glass-crack-ignore') === 'true') return null;

  return matched;
}

export type GlassComponentProfileId =
  | 'nav-button'
  | 'game-card'
  | 'cta-button'
  | 'panel-card'
  | 'modal-button'
  | 'compact-control'
  | 'chip';

export interface GlassComponentProfile {
  id: GlassComponentProfileId;
  /** Total fracture animation duration in ms (kept within 1.5s–2.0s band) */
  durationMs: number;
  /** Scales the fracture radius relative to the element's micro-crack baseline */
  reachScale: number;
  /** Scales line/facet clarity slightly for dark/light surface readability */
  intensity: number;
  /** Edge highlight emphasis for rounded vs broad glass surfaces */
  edgeTreatment: 'crisp' | 'soft' | 'beveled';
}

export const GLASS_COMPONENT_PROFILES: Record<GlassComponentProfileId, GlassComponentProfile> = {
  'nav-button': {
    id: 'nav-button',
    durationMs: 1750,
    reachScale: 0.85,
    intensity: 0.92,
    edgeTreatment: 'crisp',
  },
  'game-card': {
    id: 'game-card',
    durationMs: 1950,
    reachScale: 1.0,
    intensity: 1.05,
    edgeTreatment: 'beveled',
  },
  'cta-button': {
    id: 'cta-button',
    durationMs: 1850,
    reachScale: 0.92,
    intensity: 1.02,
    edgeTreatment: 'crisp',
  },
  'panel-card': {
    id: 'panel-card',
    durationMs: 1950,
    reachScale: 0.96,
    intensity: 0.95,
    edgeTreatment: 'soft',
  },
  'modal-button': {
    id: 'modal-button',
    durationMs: 1800,
    reachScale: 0.88,
    intensity: 0.98,
    edgeTreatment: 'crisp',
  },
  'compact-control': {
    id: 'compact-control',
    durationMs: 1600,
    reachScale: 0.72,
    intensity: 0.9,
    edgeTreatment: 'crisp',
  },
  chip: {
    id: 'chip',
    durationMs: 1550,
    reachScale: 0.68,
    intensity: 0.88,
    edgeTreatment: 'soft',
  },
};

export function resolveGlassComponentProfile(
  profileAttr: string | null | undefined,
  width: number,
  height: number
): GlassComponentProfile {
  if (profileAttr && profileAttr in GLASS_COMPONENT_PROFILES) {
    return GLASS_COMPONENT_PROFILES[profileAttr as GlassComponentProfileId];
  }
  const minDim = Math.min(Math.max(1, width), Math.max(1, height));
  const area = Math.max(1, width) * Math.max(1, height);
  if (minDim <= 38 || area <= 2600) return GLASS_COMPONENT_PROFILES['compact-control'];
  if (height <= 56 && width <= 190) return GLASS_COMPONENT_PROFILES['nav-button'];
  if (area >= 22000) return GLASS_COMPONENT_PROFILES['game-card'];
  return GLASS_COMPONENT_PROFILES['panel-card'];
}

