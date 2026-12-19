import type { GameColorSettings } from '../../shared/types.ts';

export const GAME_COLORS_STORAGE_KEY = 'connect_dots_game_colors';

export const DEFAULT_GAME_COLORS: GameColorSettings = {
  // A. X and O colours
  xColor: '#1D63B8',
  oColor: '#BE123C',
  xGlowColor: '#3B82F6',
  oGlowColor: '#FB7185',
  // B. Connect Dots line colours
  normalLineColor: '#64748B',
  selectedLineColor: '#F59E0B',
  completedBoxOutlineColor: '#1E242B',
  player1LineColor: '#1D63B8',
  player2LineColor: '#BE123C',
  // C. Additional game colours
  dotColor: '#1E242B',
  boardBackgroundColor: '#F7F0DF',
  boardBorderColor: '#1E242B',
  winningColor: '#1E7F6B',
};

export interface GameColorPreset {
  id: string;
  label: string;
  description: string;
  colors: GameColorSettings;
}

export const GAME_COLOR_PRESETS: GameColorPreset[] = [
  {
    id: 'classic-ink',
    label: 'Classic Ink',
    description: 'Original cream paper, blue & crimson ink',
    colors: { ...DEFAULT_GAME_COLORS },
  },
  {
    id: 'demon-ember',
    label: 'Demon Ember',
    description: 'Obsidian slate with crimson & molten gold',
    colors: {
      xColor: '#F59E0B',
      oColor: '#F43F5E',
      xGlowColor: '#FBBF24',
      oGlowColor: '#FB7185',
      normalLineColor: '#64748B',
      selectedLineColor: '#FDE047',
      completedBoxOutlineColor: '#E2E8F0',
      player1LineColor: '#F59E0B',
      player2LineColor: '#F43F5E',
      dotColor: '#F8FAFC',
      boardBackgroundColor: '#1E222D',
      boardBorderColor: '#7C3AED',
      winningColor: '#10B981',
    },
  },
  {
    id: 'royal-neon',
    label: 'Royal Neon',
    description: 'Deep castle violet with electric cyan & magenta',
    colors: {
      xColor: '#38BDF8',
      oColor: '#E879F9',
      xGlowColor: '#0EA5E9',
      oGlowColor: '#D946EF',
      normalLineColor: '#6366F1',
      selectedLineColor: '#FDE047',
      completedBoxOutlineColor: '#C4B5FD',
      player1LineColor: '#38BDF8',
      player2LineColor: '#E879F9',
      dotColor: '#F5F3FF',
      boardBackgroundColor: '#18132B',
      boardBorderColor: '#8B5CF6',
      winningColor: '#2DD4BF',
    },
  },
  {
    id: 'emerald-forest',
    label: 'Emerald Forest',
    description: 'Sage parchment with forest green & amber',
    colors: {
      xColor: '#047857',
      oColor: '#B45309',
      xGlowColor: '#10B981',
      oGlowColor: '#F59E0B',
      normalLineColor: '#6B7280',
      selectedLineColor: '#D97706',
      completedBoxOutlineColor: '#064E3B',
      player1LineColor: '#047857',
      player2LineColor: '#B45309',
      dotColor: '#14532D',
      boardBackgroundColor: '#ECFDF5',
      boardBorderColor: '#065F46',
      winningColor: '#2563EB',
    },
  },
  {
    id: 'charcoal-pastel',
    label: 'Charcoal Pastel',
    description: 'Dark sketchbook with soft sky & rose chalk',
    colors: {
      xColor: '#7DD3FC',
      oColor: '#FDA4AF',
      xGlowColor: '#38BDF8',
      oGlowColor: '#FB7185',
      normalLineColor: '#94A3B8',
      selectedLineColor: '#FCD34D',
      completedBoxOutlineColor: '#F1F5F9',
      player1LineColor: '#7DD3FC',
      player2LineColor: '#FDA4AF',
      dotColor: '#F7F0E1',
      boardBackgroundColor: '#2A2E37',
      boardBorderColor: '#475569',
      winningColor: '#6EE7B7',
    },
  },
  {
    id: 'gold-sovereign',
    label: 'Gold Sovereign',
    description: 'Royal ivory & antique gold with indigo ink',
    colors: {
      xColor: '#4338CA',
      oColor: '#B45309',
      xGlowColor: '#818CF8',
      oGlowColor: '#F59E0B',
      normalLineColor: '#9CA3AF',
      selectedLineColor: '#EAB308',
      completedBoxOutlineColor: '#78350F',
      player1LineColor: '#4338CA',
      player2LineColor: '#B45309',
      dotColor: '#312E81',
      boardBackgroundColor: '#FFFBEB',
      boardBorderColor: '#92400E',
      winningColor: '#059669',
    },
  },
];

export type GameColorFieldKey = keyof GameColorSettings;

export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(trimmed)) return trimmed;
  if (/^[0-9A-F]{6}$/.test(trimmed)) return `#${trimmed}`;
  if (/^#[0-9A-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^[0-9A-F]{3}$/.test(trimmed)) {
    const [r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHex(hex, '#1D63B8');
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function isDarkColor(hex: string): boolean {
  const safe = normalizeHex(hex, '#F7F0DF');
  const r = parseInt(safe.slice(1, 3), 16) / 255;
  const g = parseInt(safe.slice(3, 5), 16) / 255;
  const b = parseInt(safe.slice(5, 7), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.45;
}

export function sanitizeGameColors(input: unknown): GameColorSettings {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  return {
    xColor: normalizeHex(src.xColor, DEFAULT_GAME_COLORS.xColor),
    oColor: normalizeHex(src.oColor, DEFAULT_GAME_COLORS.oColor),
    xGlowColor: normalizeHex(src.xGlowColor, DEFAULT_GAME_COLORS.xGlowColor),
    oGlowColor: normalizeHex(src.oGlowColor, DEFAULT_GAME_COLORS.oGlowColor),
    normalLineColor: normalizeHex(src.normalLineColor, DEFAULT_GAME_COLORS.normalLineColor),
    selectedLineColor: normalizeHex(src.selectedLineColor, DEFAULT_GAME_COLORS.selectedLineColor),
    completedBoxOutlineColor: normalizeHex(
      src.completedBoxOutlineColor,
      DEFAULT_GAME_COLORS.completedBoxOutlineColor
    ),
    player1LineColor: normalizeHex(src.player1LineColor, DEFAULT_GAME_COLORS.player1LineColor),
    player2LineColor: normalizeHex(src.player2LineColor, DEFAULT_GAME_COLORS.player2LineColor),
    dotColor: normalizeHex(src.dotColor, DEFAULT_GAME_COLORS.dotColor),
    boardBackgroundColor: normalizeHex(
      src.boardBackgroundColor,
      DEFAULT_GAME_COLORS.boardBackgroundColor
    ),
    boardBorderColor: normalizeHex(src.boardBorderColor, DEFAULT_GAME_COLORS.boardBorderColor),
    winningColor: normalizeHex(src.winningColor, DEFAULT_GAME_COLORS.winningColor),
  };
}

export function loadGameColors(): GameColorSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_GAME_COLORS };
  }
  try {
    const raw = window.localStorage.getItem(GAME_COLORS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_COLORS };
    return sanitizeGameColors(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_GAME_COLORS };
  }
}

export function saveGameColors(colors: GameColorSettings): GameColorSettings {
  const safe = sanitizeGameColors(colors);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GAME_COLORS_STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // Ignore storage quota errors
    }
  }
  return safe;
}

export function resetGameColors(): GameColorSettings {
  const defaults = { ...DEFAULT_GAME_COLORS };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GAME_COLORS_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      // Ignore storage quota errors
    }
  }
  return defaults;
}
