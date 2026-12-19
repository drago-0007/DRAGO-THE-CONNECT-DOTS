import {
  FOUNDER_BADGE_LABEL,
  PLAYER_BADGE_LABEL,
  VIP_BADGE_LABEL,
  type IdentityTier,
  type TierAppearanceConfig,
} from '../../shared/types.ts';

export const TIER_APPEARANCE_STORAGE_KEY = 'connect_dots_tier_appearance_v1';

export interface TierOption {
  id: string;
  label: string;
  description: string;
  minTier: IdentityTier;
  accent?: string;
}

const TIER_RANK: Record<IdentityTier, number> = {
  player: 0,
  vip: 1,
  founder: 2,
};

export function isTierUnlocked(required: IdentityTier, actual: IdentityTier): boolean {
  return TIER_RANK[actual] >= TIER_RANK[required];
}

/**
 * Strictly determines a player's effective visual tier from verified flags.
 * Local client accounts or guests can NEVER self-promote to Founder.
 */
export function resolveEffectiveTier(flags: {
  isFounder?: boolean;
  accountRole?: string | null;
  isVip?: boolean;
  requireFounderRole?: boolean;
}): IdentityTier {
  if (flags.isFounder === true) {
    if (flags.requireFounderRole && flags.accountRole !== 'founder') {
      return flags.isVip === true ? 'vip' : 'player';
    }
    return 'founder';
  }
  if (flags.isVip === true) {
    return 'vip';
  }
  return 'player';
}

export function getTierDisplayLabel(tier: IdentityTier): string {
  if (tier === 'founder') return 'FOUNDER — Legendary Dragon';
  if (tier === 'vip') return 'VIP — Royal Fantasy';
  return 'PLAYER — Magical Fantasy';
}

export function getTierBadgeLabel(tier: IdentityTier): string {
  if (tier === 'founder') return FOUNDER_BADGE_LABEL;
  if (tier === 'vip') return VIP_BADGE_LABEL;
  return PLAYER_BADGE_LABEL;
}

// ==================== Option Catalogs (Organized across all 9 categories) ====================

export const INTRO_ANIMATION_OPTIONS: TierOption[] = [
  // Player (Unlocked for all)
  { id: 'player-fade-glow', label: 'Starlight Fade', description: 'Smooth magical blue & purple entrance', minTier: 'player', accent: '#6366F1' },
  { id: 'player-portal-breeze', label: 'Arcane Breeze', description: 'Gentle swirling rune entry', minTier: 'player', accent: '#3B82F6' },
  // VIP (Unlocked for VIP + Founder)
  { id: 'vip-royal-curtain', label: 'Royal Curtain Reveal', description: 'Purple & gold shimmering VIP entrance', minTier: 'vip', accent: '#9333EA' },
  { id: 'vip-gilded-wings', label: 'Gilded Companion Entry', description: 'Golden sparkles with royal dragon silhouette', minTier: 'vip', accent: '#D97706' },
  { id: 'vip-amethyst-portal', label: 'Amethyst Portal', description: 'Radiant violet portal unveiling', minTier: 'vip', accent: '#7C3AED' },
  // Founder Exclusive (10 Legendary Dragon Intros)
  { id: 'founder-dragon-entrance', label: 'Legendary Dragon Entrance', description: 'Full obsidian dragon soaring reveal', minTier: 'founder', accent: '#DC2626' },
  { id: 'founder-giant-wings', label: 'Giant Dragon Wings Opening', description: 'Wide crimson wings unfolding behind crest', minTier: 'founder', accent: '#991B1B' },
  { id: 'founder-red-eyes', label: 'Red Glowing Dragon Eyes', description: 'Piercing crimson eyes emerging from shadow', minTier: 'founder', accent: '#EF4444' },
  { id: 'founder-dark-smoke', label: 'Black & Red Magical Smoke', description: 'Swirling obsidian and crimson ember fog', minTier: 'founder', accent: '#7F1D1D' },
  { id: 'founder-red-lightning', label: 'Red Lightning Entrance', description: 'High-contrast crimson lightning strike reveal', minTier: 'founder', accent: '#F87171' },
  { id: 'founder-crown-reveal', label: 'Legendary Crown Appearing', description: 'Royal dragon crown descending with aura', minTier: 'founder', accent: '#F59E0B' },
  { id: 'founder-dragon-behind-name', label: 'Dragon Behind Name', description: 'Majestic silhouette gliding behind Founder name', minTier: 'founder', accent: '#B91C1C' },
  { id: 'founder-fire-name', label: 'Name in Magical Fire', description: 'Crimson flame burst illuminating the title', minTier: 'founder', accent: '#EA580C' },
  { id: 'founder-gold-crimson', label: 'Golden & Crimson Energy', description: 'Dual gold/crimson shockwave burst', minTier: 'founder', accent: '#D97706' },
  { id: 'founder-cinematic-reveal', label: 'Special Cinematic Reveal', description: 'All-signature Founder title choreography', minTier: 'founder', accent: '#991B1B' },
];

export const NAME_STYLE_OPTIONS: TierOption[] = [
  // Player
  { id: 'player-classic', label: 'Classic Ink', description: 'Crisp storybook slate lettering', minTier: 'player', accent: '#1E242B' },
  { id: 'player-azure-purple', label: 'Arcane Blue-Violet', description: 'Magical blue and purple gradient', minTier: 'player', accent: '#4F46E5' },
  { id: 'player-mystic-glow', label: 'Soft Starlight', description: 'Gentle indigo shimmer text', minTier: 'player', accent: '#6366F1' },
  // VIP
  { id: 'vip-golden-glow', label: 'Golden Glowing Name', description: 'Luminous royal gold radiance', minTier: 'vip', accent: '#D97706' },
  { id: 'vip-royal-purple-gold', label: 'Purple & Gold Royal', description: 'Rich violet-to-gold royal gradient', minTier: 'vip', accent: '#9333EA' },
  // Founder
  { id: 'founder-black-metallic', label: 'Black Metallic', description: 'Forged obsidian steel finish', minTier: 'founder', accent: '#111827' },
  { id: 'founder-crimson-red', label: 'Crimson Red', description: 'Deep glowing dragon crimson', minTier: 'founder', accent: '#DC2626' },
  { id: 'founder-black-red-grad', label: 'Black & Red Gradient', description: 'Signature DRAGO dark-to-crimson fade', minTier: 'founder', accent: '#991B1B' },
  { id: 'founder-gold-red-grad', label: 'Gold & Red Gradient', description: 'Imperial gold and ember gradient', minTier: 'founder', accent: '#F59E0B' },
  { id: 'founder-silver-metallic', label: 'Silver Metallic', description: 'Brushed platinum edge sheen', minTier: 'founder', accent: '#64748B' },
  { id: 'founder-animated-glow', label: 'Animated Crimson Glow', description: 'Subtle pulsing dragon-fire aura', minTier: 'founder', accent: '#EF4444' },
];

export const NAME_FONT_OPTIONS: Array<TierOption & { font: TierAppearanceConfig['nameFont'] }> = [
  { id: 'sans', font: 'sans', label: 'Modern Clean', description: 'Balanced crisp lettering', minTier: 'player' },
  { id: 'display', font: 'display', label: 'Sketch Display', description: 'Signature storybook serif', minTier: 'player' },
  { id: 'mono', font: 'mono', label: 'Runic Mono', description: 'Sharp tactical lettering', minTier: 'vip' },
  { id: 'crest', font: 'crest', label: 'Royal Crest', description: 'Monumental fantasy title font', minTier: 'vip' },
  { id: 'signature', font: 'signature', label: 'Founder Signature', description: 'Hand-inked legendary calligraphy', minTier: 'founder' },
];

export const AVATAR_FRAME_OPTIONS: TierOption[] = [
  // Player
  { id: 'player-ink', label: 'Arcane Ink Frame', description: 'Clean blue/violet fantasy border', minTier: 'player', accent: '#4F46E5' },
  { id: 'player-star', label: 'Starlight Ring', description: 'Soft indigo glow ring', minTier: 'player', accent: '#6366F1' },
  // VIP
  { id: 'vip-royal-gold', label: 'Royal Gold Frame', description: 'Purple & gold animated VIP trim', minTier: 'vip', accent: '#D97706' },
  { id: 'vip-amethyst-crest', label: 'Amethyst Crest Frame', description: 'Double violet gem border', minTier: 'vip', accent: '#9333EA' },
  // Founder
  { id: 'founder-dragon-obsidian', label: 'Obsidian Dragon Frame', description: 'Animated black & crimson dragon ring', minTier: 'founder', accent: '#DC2626' },
  { id: 'founder-imperial-gold', label: 'Imperial Crimson-Gold', description: 'Shimmering crown-forged aura border', minTier: 'founder', accent: '#F59E0B' },
  { id: 'founder-ember-halo', label: 'Hellfire Halo Frame', description: 'Pulsing dragon ember edge glow', minTier: 'founder', accent: '#991B1B' },
];

export const PROFILE_BACKGROUND_OPTIONS: TierOption[] = [
  // Player
  { id: 'player-mist', label: 'Arcane Mist', description: 'Soft blue & violet wash', minTier: 'player', accent: '#4F46E5' },
  { id: 'player-parchment', label: 'Enchanted Parchment', description: 'Warm classic paper tint', minTier: 'player', accent: '#1D63B8' },
  // VIP
  { id: 'vip-royal-velvet', label: 'Royal Velvet', description: 'Deep purple & gold gradient card', minTier: 'vip', accent: '#7C3AED' },
  { id: 'vip-gilded-hall', label: 'Gilded Sanctuary', description: 'Warm amber-gold & plum aura', minTier: 'vip', accent: '#D97706' },
  // Founder
  { id: 'founder-demon-throne', label: 'Demon Castle Throne', description: 'Obsidian, smoke & glowing crimson', minTier: 'founder', accent: '#991B1B' },
  { id: 'founder-blood-gold', label: 'Gold & Crimson Vault', description: 'Black-gold imperial fantasy card', minTier: 'founder', accent: '#B91C1C' },
  { id: 'founder-dragon-sky', label: 'Dragon Night Horizon', description: 'Midnight storm with crimson embers', minTier: 'founder', accent: '#7F1D1D' },
];

export const PROFILE_BORDER_OPTIONS: TierOption[] = [
  { id: 'border-standard', label: 'Classic Border', description: 'Steady crisp outline', minTier: 'player' },
  { id: 'border-shimmer', label: 'Magic Shimmer', description: 'Gentle pulsing highlight', minTier: 'player' },
  { id: 'border-vip-royal', label: 'Animated Royal Border', description: 'Purple-gold flowing shimmer', minTier: 'vip' },
  { id: 'border-founder-flame', label: 'Animated Dragon Border', description: 'Pulsing black-red-gold energy edge', minTier: 'founder' },
];

export const CROWN_DESIGN_OPTIONS: TierOption[] = [
  { id: 'crown-none', label: 'No Crown', description: 'Clean emblem display', minTier: 'player' },
  { id: 'crown-spark', label: 'Star Crest', description: 'Subtle arcane star icon', minTier: 'player' },
  { id: 'crown-vip-tiara', label: 'Royal Gem Crown', description: 'Purple & gold VIP crown', minTier: 'vip' },
  { id: 'crown-founder-dragon', label: 'Legendary Dragon Crown', description: 'Horned obsidian & gold crown', minTier: 'founder' },
  { id: 'crown-founder-imperial', label: 'Imperial Crimson Crown', description: 'Ruby-forged sovereign crown', minTier: 'founder' },
];

export const BADGE_STYLE_OPTIONS: TierOption[] = [
  { id: 'badge-player-arcane', label: 'Arcane Challenger', description: 'Blue & violet animated player badge', minTier: 'player' },
  { id: 'badge-vip-royal', label: 'Royal VIP Crest', description: 'Gold & purple animated VIP badge', minTier: 'vip' },
  { id: 'badge-founder-dragon', label: 'Dragon Sovereign', description: 'Black-red-gold winged Founder badge', minTier: 'founder' },
  { id: 'badge-founder-legend', label: 'Demon Castle Legend', description: 'Crimson ember animated Founder badge', minTier: 'founder' },
];

export const DRAGON_AVATAR_OPTIONS: TierOption[] = [
  { id: 'preset:pencil-cobalt', label: 'Arcane Pencil', description: 'Classic sketchbook hero', minTier: 'player' },
  { id: 'preset:emerald-leaf', label: 'Forest Spirit', description: 'Enchanted woodland guardian', minTier: 'player' },
  { id: 'preset:magic-knight', label: 'Starlight Knight', description: 'Original fantasy knight avatar', minTier: 'player' },
  { id: 'preset:violet-star', label: 'Mystic Star', description: 'Shimmering arcane emblem', minTier: 'player' },
  { id: 'preset:paper-owl', label: 'Sketch Owl', description: 'Wise notebook companion', minTier: 'player' },
  { id: 'preset:vip-phoenix', label: 'VIP Companion Dragon', description: 'Purple & gold royal baby dragon', minTier: 'vip' },
  { id: 'preset:crown-gold', label: 'Royal Crown Seal', description: 'Golden VIP crest avatar', minTier: 'vip' },
  { id: 'preset:forest-mage', label: 'Royal Mage', description: 'Purple-cloaked fantasy mage', minTier: 'vip' },
  { id: 'preset:crimson-shield', label: 'Crimson Shield', description: 'Guarded castle crest', minTier: 'vip' },
  { id: 'preset:dragon-crimson', label: 'Crimson Obsidian Dragon', description: 'Legendary Founder dragon avatar', minTier: 'founder' },
  { id: 'preset:dragon-gold', label: 'Golden Emperor Dragon', description: 'Gold-horned sovereign dragon', minTier: 'founder' },
  { id: 'preset:dragon-shadow', label: 'Shadow Flame Dragon', description: 'Black metallic red-eyed dragon', minTier: 'founder' },
];

export const GAMEPLAY_EFFECT_OPTIONS: TierOption[] = [
  { id: 'fx-player-spark', label: 'Blue-Purple Sparks', description: 'Magical move interaction shimmer', minTier: 'player' },
  { id: 'fx-vip-petals', label: 'Royal Gold Particles', description: 'Purple & gold sparkles on moves', minTier: 'vip' },
  { id: 'fx-founder-ember', label: 'Crimson Dragon Embers', description: 'Golden & crimson move energy aura', minTier: 'founder' },
  { id: 'fx-founder-lightning', label: 'Dark Red Lightning', description: 'Electric crimson surge on turns', minTier: 'founder' },
];

export const VICTORY_EFFECT_OPTIONS: TierOption[] = [
  { id: 'win-player-stars', label: 'Starlight Celebration', description: 'Bright blue-purple confetti sparks', minTier: 'player' },
  { id: 'win-vip-royal', label: 'Royal Gold Shower', description: 'Purple & gold celebratory burst', minTier: 'vip' },
  { id: 'win-founder-dragon', label: 'Legendary Dragon Victory', description: 'Dragon salute, gold & crimson storm', minTier: 'founder' },
  { id: 'win-founder-inferno', label: 'Imperial Fire Crown', description: 'Crown reveal with fiery ember shower', minTier: 'founder' },
];

export const DEFEAT_EFFECT_OPTIONS: TierOption[] = [
  { id: 'loss-player-gentle', label: 'Gentle Mist', description: 'Clean soft fade with rematch spark', minTier: 'player' },
  { id: 'loss-vip-grace', label: 'Royal Bow', description: 'Soft violet-gold fading aura', minTier: 'vip' },
  { id: 'loss-founder-ember', label: 'Resurgent Embers', description: 'Slow crimson ashes signaling return', minTier: 'founder' },
];

export const BG_THEME_OPTIONS: TierOption[] = [
  { id: 'bg-player-enchanted', label: 'Enchanted Realm', description: 'Crisp storybook fantasy sky', minTier: 'player' },
  { id: 'bg-vip-royal', label: 'Royal Purple Twilight', description: 'VIP violet & gold ambient glow', minTier: 'vip' },
  { id: 'bg-founder-demon', label: 'Demon Castle Obsidian', description: 'Founder dark crimson atmospheric aura', minTier: 'founder' },
];

export const SOUND_PACK_OPTIONS: Array<TierOption & { pack: TierAppearanceConfig['soundPack'] }> = [
  { id: 'player', pack: 'player', label: 'Fantasy Chimes', description: 'Light magical blue-purple sound suite', minTier: 'player' },
  { id: 'vip', pack: 'vip', label: 'Royal Fanfare', description: 'VIP golden harp & shimmering flourishes', minTier: 'vip' },
  { id: 'founder', pack: 'founder', label: 'Legendary Dragon Audio', description: 'Dragon wing, crown, red lightning & victory anthem', minTier: 'founder' },
];

export const FOUNDER_TITLES = [
  'LEGENDARY DRAGON FOUNDER',
  'SOVEREIGN OF DEMON CASTLE',
  'ARCHITECT OF THE REALM',
  'CRIMSON WING MASTER',
];

export const VIP_TITLES = [
  'ROYAL FANTASY VIP',
  'GOLDEN CREST NOBLE',
  'AMETHYST CHAMPION',
];

export const PLAYER_TITLES = [
  'FANTASY CHALLENGER',
  'ARCANE STRATEGIST',
  'SKETCHBOOK DUELIST',
];

export function getAllowedTitles(tier: IdentityTier): string[] {
  if (tier === 'founder') return [...FOUNDER_TITLES, ...VIP_TITLES, ...PLAYER_TITLES];
  if (tier === 'vip') return [...VIP_TITLES, ...PLAYER_TITLES];
  return [...PLAYER_TITLES];
}

export function getDefaultAppearanceForTier(tier: IdentityTier): TierAppearanceConfig {
  if (tier === 'founder') {
    return {
      introAnimation: 'founder-dragon-entrance',
      nameStyle: 'founder-black-red-grad',
      nameFont: 'crest',
      nameSizeScale: 1.12,
      titleLabel: 'LEGENDARY DRAGON FOUNDER',
      avatarFrame: 'founder-dragon-obsidian',
      profileBackground: 'founder-demon-throne',
      profileBorder: 'border-founder-flame',
      crownDesign: 'crown-founder-dragon',
      badgeStyle: 'badge-founder-dragon',
      dragonAvatar: 'preset:dragon-crimson',
      gameplayEffect: 'fx-founder-ember',
      victoryEffect: 'win-founder-dragon',
      defeatEffect: 'loss-founder-ember',
      soundPack: 'founder',
      bgTheme: 'bg-founder-demon',
    };
  }
  if (tier === 'vip') {
    return {
      introAnimation: 'vip-royal-curtain',
      nameStyle: 'vip-golden-glow',
      nameFont: 'crest',
      nameSizeScale: 1.05,
      titleLabel: 'ROYAL FANTASY VIP',
      avatarFrame: 'vip-royal-gold',
      profileBackground: 'vip-royal-velvet',
      profileBorder: 'border-vip-royal',
      crownDesign: 'crown-vip-tiara',
      badgeStyle: 'badge-vip-royal',
      dragonAvatar: 'preset:vip-phoenix',
      gameplayEffect: 'fx-vip-petals',
      victoryEffect: 'win-vip-royal',
      defeatEffect: 'loss-vip-grace',
      soundPack: 'vip',
      bgTheme: 'bg-vip-royal',
    };
  }
  return {
    introAnimation: 'player-fade-glow',
    nameStyle: 'player-azure-purple',
    nameFont: 'display',
    nameSizeScale: 1,
    titleLabel: 'FANTASY CHALLENGER',
    avatarFrame: 'player-ink',
    profileBackground: 'player-mist',
    profileBorder: 'border-standard',
    crownDesign: 'crown-spark',
    badgeStyle: 'badge-player-arcane',
    dragonAvatar: 'preset:magic-knight',
    gameplayEffect: 'fx-player-spark',
    victoryEffect: 'win-player-stars',
    defeatEffect: 'loss-player-gentle',
    soundPack: 'player',
    bgTheme: 'bg-player-enchanted',
  };
}

function pickAllowed(
  options: TierOption[],
  candidate: unknown,
  tier: IdentityTier,
  fallback: string
): string {
  if (typeof candidate !== 'string') return fallback;
  const match = options.find((opt) => opt.id === candidate);
  if (!match) return fallback;
  return isTierUnlocked(match.minTier, tier) ? match.id : fallback;
}

/**
 * Strictly sanitizes appearance preferences against the verified account tier.
 * Tampering with localStorage or P2P payloads can NEVER unlock higher-tier visuals.
 */
export function sanitizeAppearanceForTier(
  raw: Partial<TierAppearanceConfig> | null | undefined,
  tier: IdentityTier
): TierAppearanceConfig {
  const defaults = getDefaultAppearanceForTier(tier);
  if (!raw || typeof raw !== 'object') return defaults;

  const fontMatch = NAME_FONT_OPTIONS.find((f) => f.font === raw.nameFont);
  const nameFont =
    fontMatch && isTierUnlocked(fontMatch.minTier, tier) ? fontMatch.font : defaults.nameFont;

  const packMatch = SOUND_PACK_OPTIONS.find((s) => s.pack === raw.soundPack);
  const soundPack =
    packMatch && isTierUnlocked(packMatch.minTier, tier) ? packMatch.pack : defaults.soundPack;

  const scaleRaw = Number(raw.nameSizeScale);
  const nameSizeScale = Number.isFinite(scaleRaw)
    ? Math.max(0.9, Math.min(1.25, Number(scaleRaw.toFixed(2))))
    : defaults.nameSizeScale;

  const allowedTitles = getAllowedTitles(tier);
  const rawTitle =
    typeof raw.titleLabel === 'string'
      ? raw.titleLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 36)
      : '';
  const titleLabel = allowedTitles.includes(rawTitle) ? rawTitle : defaults.titleLabel;

  return {
    introAnimation: pickAllowed(INTRO_ANIMATION_OPTIONS, raw.introAnimation, tier, defaults.introAnimation),
    nameStyle: pickAllowed(NAME_STYLE_OPTIONS, raw.nameStyle, tier, defaults.nameStyle),
    nameFont,
    nameSizeScale,
    titleLabel,
    avatarFrame: pickAllowed(AVATAR_FRAME_OPTIONS, raw.avatarFrame, tier, defaults.avatarFrame),
    profileBackground: pickAllowed(PROFILE_BACKGROUND_OPTIONS, raw.profileBackground, tier, defaults.profileBackground),
    profileBorder: pickAllowed(PROFILE_BORDER_OPTIONS, raw.profileBorder, tier, defaults.profileBorder),
    crownDesign: pickAllowed(CROWN_DESIGN_OPTIONS, raw.crownDesign, tier, defaults.crownDesign),
    badgeStyle: pickAllowed(BADGE_STYLE_OPTIONS, raw.badgeStyle, tier, defaults.badgeStyle),
    dragonAvatar: pickAllowed(DRAGON_AVATAR_OPTIONS, raw.dragonAvatar, tier, defaults.dragonAvatar),
    gameplayEffect: pickAllowed(GAMEPLAY_EFFECT_OPTIONS, raw.gameplayEffect, tier, defaults.gameplayEffect),
    victoryEffect: pickAllowed(VICTORY_EFFECT_OPTIONS, raw.victoryEffect, tier, defaults.victoryEffect),
    defeatEffect: pickAllowed(DEFEAT_EFFECT_OPTIONS, raw.defeatEffect, tier, defaults.defeatEffect),
    soundPack,
    bgTheme: pickAllowed(BG_THEME_OPTIONS, raw.bgTheme, tier, defaults.bgTheme),
  };
}

export function loadTierAppearance(tier: IdentityTier): TierAppearanceConfig {
  try {
    const raw = window.localStorage.getItem(TIER_APPEARANCE_STORAGE_KEY);
    if (!raw) return getDefaultAppearanceForTier(tier);
    const parsed = JSON.parse(raw) as Partial<TierAppearanceConfig>;
    return sanitizeAppearanceForTier(parsed, tier);
  } catch {
    return getDefaultAppearanceForTier(tier);
  }
}

export function saveTierAppearance(
  next: Partial<TierAppearanceConfig>,
  tier: IdentityTier
): TierAppearanceConfig {
  const sanitized = sanitizeAppearanceForTier(next, tier);
  try {
    window.localStorage.setItem(TIER_APPEARANCE_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
  return sanitized;
}

// ==================== Style Helper Mappings ====================

export function getNameStyleClass(nameStyleId: string): string {
  switch (nameStyleId) {
    case 'founder-black-metallic':
      return 'tier-name-black-metal';
    case 'founder-crimson-red':
      return 'tier-name-crimson';
    case 'founder-black-red-grad':
      return 'tier-name-black-red';
    case 'founder-gold-red-grad':
      return 'tier-name-gold-red';
    case 'founder-silver-metallic':
      return 'tier-name-silver-metal';
    case 'founder-animated-glow':
      return 'tier-name-glow-pulse';
    case 'vip-golden-glow':
      return 'tier-name-vip-gold';
    case 'vip-royal-purple-gold':
      return 'tier-name-vip-royal';
    case 'player-azure-purple':
      return 'tier-name-player-magic';
    case 'player-mystic-glow':
      return 'tier-name-player-glow';
    default:
      return 'text-[#1E242B]';
  }
}

export function getNameFontClass(font: TierAppearanceConfig['nameFont']): string {
  switch (font) {
    case 'crest':
      return 'font-crest tracking-wide';
    case 'signature':
      return 'font-signature';
    case 'mono':
      return 'font-mono tracking-tight';
    case 'sans':
      return 'font-sans';
    default:
      return 'font-display';
  }
}

export function getAvatarFrameClass(frameId: string): string {
  switch (frameId) {
    case 'founder-dragon-obsidian':
      return 'tier-frame-founder-dragon';
    case 'founder-imperial-gold':
      return 'tier-frame-founder-gold';
    case 'founder-ember-halo':
      return 'tier-frame-founder-ember';
    case 'vip-royal-gold':
      return 'tier-frame-vip-royal';
    case 'vip-amethyst-crest':
      return 'tier-frame-vip-amethyst';
    case 'player-star':
      return 'tier-frame-player-star';
    default:
      return 'tier-frame-player-ink';
  }
}

export function getProfileCardBgClass(bgId: string): string {
  switch (bgId) {
    case 'founder-demon-throne':
      return 'bg-gradient-to-br from-[#0F0C10]/95 via-[#2B0A10]/92 to-[#140B14]/95 text-[#F8FAFC] border-[#DC2626]/70';
    case 'founder-blood-gold':
      return 'bg-gradient-to-br from-[#1A0D0A]/94 via-[#3D1214]/90 to-[#291C0B]/94 text-[#FEF3C7] border-[#F59E0B]/70';
    case 'founder-dragon-sky':
      return 'bg-gradient-to-br from-[#0B1020]/94 via-[#2A0E1B]/90 to-[#111827]/95 text-[#F1F5F9] border-[#B91C1C]/70';
    case 'vip-royal-velvet':
      return 'bg-gradient-to-br from-[#2E1065]/92 via-[#4C1D95]/88 to-[#581C87]/92 text-[#FEF3C7] border-[#F59E0B]/65';
    case 'vip-gilded-hall':
      return 'bg-gradient-to-br from-[#3B0764]/90 via-[#6B21A8]/82 to-[#78350F]/88 text-[#FEF3C7] border-[#FBBF24]/70';
    case 'player-parchment':
      return 'bg-gradient-to-br from-[#FFFDF9]/92 via-[#F7F0E1]/90 to-[#EDE9FE]/80 text-[#1E242B] border-[#1D63B8]/40';
    default:
      return 'bg-gradient-to-br from-[#EEF2FF]/92 via-[#F5F3FF]/90 to-[#E0E7FF]/92 text-[#1E242B] border-[#6366F1]/45';
  }
}

export function isDarkProfileBg(bgId: string): boolean {
  return bgId.startsWith('founder-') || bgId.startsWith('vip-');
}
