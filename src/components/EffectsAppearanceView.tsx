import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  Flame,
  Gem,
  Lock,
  Palette,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Type,
  User,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  GraphicsQuality,
  IdentityTier,
  PlayerProfile,
  TierAppearanceConfig,
} from '../../shared/types.ts';
import {
  AVATAR_FRAME_OPTIONS,
  BADGE_STYLE_OPTIONS,
  BG_THEME_OPTIONS,
  CROWN_DESIGN_OPTIONS,
  DEFEAT_EFFECT_OPTIONS,
  DRAGON_AVATAR_OPTIONS,
  GAMEPLAY_EFFECT_OPTIONS,
  getAllowedTitles,
  getDefaultAppearanceForTier,
  getTierDisplayLabel,
  INTRO_ANIMATION_OPTIONS,
  isTierUnlocked,
  NAME_FONT_OPTIONS,
  NAME_STYLE_OPTIONS,
  PROFILE_BACKGROUND_OPTIONS,
  PROFILE_BORDER_OPTIONS,
  sanitizeAppearanceForTier,
  saveTierAppearance,
  SOUND_PACK_OPTIONS,
  VICTORY_EFFECT_OPTIONS,
  type TierOption,
} from '../utils/tierIdentity.ts';
import { soundEngine } from '../utils/sound.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TierBadge, TierChatChip, TierCrownMark } from './TierIdentityBadges.tsx';
import { TierShowcaseCard, TierVersusOverlay } from './TierShowcaseOverlay.tsx';

type AppearanceCategoryId =
  | 'intro'
  | 'profile'
  | 'name'
  | 'avatar'
  | 'entrance'
  | 'gameplay'
  | 'victory'
  | 'background'
  | 'sound';

const CATEGORIES: Array<{ id: AppearanceCategoryId; label: string; icon: typeof Sparkles }> = [
  { id: 'intro', label: 'Intro Animations', icon: Crown },
  { id: 'profile', label: 'Profile Animations', icon: User },
  { id: 'name', label: 'Name Effects', icon: Type },
  { id: 'avatar', label: 'Avatar Effects', icon: Flame },
  { id: 'entrance', label: 'Game Entrance', icon: Swords },
  { id: 'gameplay', label: 'Gameplay Effects', icon: Wand2 },
  { id: 'victory', label: 'Victory Animations', icon: Trophy },
  { id: 'background', label: 'Background Themes', icon: Palette },
  { id: 'sound', label: 'Sound Effects', icon: Volume2 },
];

interface EffectsAppearanceViewProps {
  profile: PlayerProfile;
  effectiveTier: IdentityTier;
  appearance: TierAppearanceConfig;
  animationsEnabled?: boolean;
  graphicsQuality?: GraphicsQuality;
  soundEnabled?: boolean;
  onSaveAppearance: (next: TierAppearanceConfig) => void;
  onBack?: () => void;
}

function tierPillText(minTier: IdentityTier): string {
  if (minTier === 'founder') return 'Founder';
  if (minTier === 'vip') return 'VIP+';
  return 'All';
}

function OptionGrid({
  title,
  options,
  selectedId,
  effectiveTier,
  onSelect,
  renderIcon,
}: {
  title?: string;
  options: TierOption[];
  selectedId: string;
  effectiveTier: IdentityTier;
  onSelect: (id: string) => void;
  renderIcon?: (opt: TierOption) => React.ReactNode;
}) {
  return (
    <div className="space-y-2.5">
      {title && (
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">{title}</h3>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {options.map((opt) => {
          const unlocked = isTierUnlocked(opt.minTier, effectiveTier);
          const selected = selectedId === opt.id && unlocked;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={!unlocked}
              onClick={() => {
                if (!unlocked) return;
                soundEngine.playOptionSelect();
                onSelect(opt.id);
              }}
              aria-pressed={selected}
              className={`relative rounded-xl border p-3 text-left transition min-h-[58px] flex items-start gap-2.5 ${
                selected
                  ? opt.minTier === 'founder'
                    ? 'border-[#DC2626] bg-[#FEF2F2]/90 shadow-[0_0_14px_rgba(220,38,38,0.18)] cursor-pointer'
                    : opt.minTier === 'vip'
                      ? 'border-[#D97706] bg-[#FEF3C7]/85 shadow-[0_0_12px_rgba(217,119,6,0.18)] cursor-pointer'
                      : 'border-[#4F46E5] bg-[#EEF2FF]/90 shadow-[0_0_12px_rgba(79,70,229,0.16)] cursor-pointer'
                  : unlocked
                    ? 'border-[#1E242B]/16 bg-[#FFFDF9]/72 hover:bg-[#FFFDF9] cursor-pointer'
                    : 'border-[#1E242B]/12 bg-slate-100/65 opacity-70 cursor-not-allowed'
              }`}
            >
              {renderIcon ? (
                <div className="shrink-0 mt-0.5">{renderIcon(opt)}</div>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-1 h-3 w-3 shrink-0 rounded-full border border-black/20"
                  style={{
                    backgroundColor:
                      opt.accent ||
                      (opt.minTier === 'founder'
                        ? '#DC2626'
                        : opt.minTier === 'vip'
                          ? '#D97706'
                          : '#4F46E5'),
                  }}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E242B] truncate">{opt.label}</span>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${
                      !unlocked
                        ? 'bg-slate-200 text-slate-600'
                        : opt.minTier === 'founder'
                          ? 'bg-[#7F1D1D] text-[#FEE2E2]'
                          : opt.minTier === 'vip'
                            ? 'bg-[#6D28D9] text-[#FEF3C7]'
                            : 'bg-[#E0E7FF] text-[#3730A3]'
                    }`}
                  >
                    {!unlocked && <Lock className="w-2.5 h-2.5" />}
                    {selected && <Check className="w-2.5 h-2.5" />}
                    <span>{tierPillText(opt.minTier)}</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#4F5965] mt-0.5 leading-snug">{opt.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function EffectsAppearanceView({
  profile,
  effectiveTier,
  appearance,
  animationsEnabled = true,
  graphicsQuality = 'medium',
  soundEnabled = true,
  onSaveAppearance,
  onBack,
}: EffectsAppearanceViewProps) {
  const [activeCategory, setActiveCategory] = useState<AppearanceCategoryId>('intro');
  const [draft, setDraft] = useState<TierAppearanceConfig>(() =>
    sanitizeAppearanceForTier(appearance, effectiveTier)
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const allowedTitles = getAllowedTitles(effectiveTier);

  const patchDraft = (patch: Partial<TierAppearanceConfig>) => {
    setDraft((prev) => sanitizeAppearanceForTier({ ...prev, ...patch }, effectiveTier));
  };

  const handleSave = () => {
    const clean = saveTierAppearance(draft, effectiveTier);
    setDraft(clean);
    onSaveAppearance(clean);
    soundEngine.playTierEvent(effectiveTier, 'profile');
    setSavedBanner('Appearance saved for your verified tier.');
    window.setTimeout(() => setSavedBanner(null), 2600);
  };

  const handleResetTierDefaults = () => {
    const defaults = getDefaultAppearanceForTier(effectiveTier);
    const clean = saveTierAppearance(defaults, effectiveTier);
    setDraft(clean);
    onSaveAppearance(clean);
    soundEngine.playConfirm();
    setSavedBanner('Reset to default styles for your tier.');
    window.setTimeout(() => setSavedBanner(null), 2400);
  };

  const previewPlayer = {
    id: profile.id,
    name: profile.name,
    avatarUrl: profile.avatarUrl || draft.dragonAvatar,
    avatarColor: profile.avatarColor,
    profileAccentColor: profile.profileAccentColor,
    isFounder: effectiveTier === 'founder',
    founderBadge: profile.founderBadge,
    isVip: effectiveTier === 'vip' || effectiveTier === 'founder',
    vipBadge: profile.vipBadge,
    appearance: draft,
  };

  const headerTheme =
    effectiveTier === 'founder'
      ? 'from-[#180A0D] via-[#3A0B12] to-[#1A120A] border-[#DC2626]/70 text-white'
      : effectiveTier === 'vip'
        ? 'from-[#2E1065] via-[#4C1D95] to-[#78350F] border-[#F59E0B]/70 text-white'
        : 'from-[#EEF2FF] via-[#F5F3FF] to-[#E0E7FF] border-[#6366F1]/45 text-[#1E242B]';

  const subtitleInk = effectiveTier === 'player' ? 'text-[#4F5965]' : 'text-white/80';

  return (
    <div className="space-y-6 animate-paper-settle">
      <section className="paper-card p-5 sm:p-7 space-y-6">
        {/* Header Banner */}
        <div className={`rounded-2xl border-2 bg-gradient-to-br p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${headerTheme}`}>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playBackNav();
                    onBack();
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold border cursor-pointer ${
                    effectiveTier === 'player'
                      ? 'bg-white/75 border-[#1E242B]/20 text-[#1E242B]'
                      : 'bg-black/30 border-white/25 text-white hover:bg-white/10'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              )}
              <TierBadge
                tier={effectiveTier}
                label={effectiveTier === 'founder' ? profile.founderBadge : profile.vipBadge}
                size="sm"
              />
            </div>
            <h1 className="font-crest text-2xl sm:text-3xl font-extrabold tracking-wide">
              Effects &amp; Appearance Studio
            </h1>
            <p className={`text-xs sm:text-sm ${subtitleInk}`}>
              Active Tier: <strong>{getTierDisplayLabel(effectiveTier)}</strong>. Higher-tier cosmetics stay strictly locked until verified server/VIP credentials are active.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                setPreviewOpen(true);
              }}
              className="paper-btn px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Preview Intro</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="paper-btn px-4 py-2.5 bg-[#1E7F6B] hover:bg-[#176455] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
            >
              <Check className="w-4 h-4" />
              <span>Save Style</span>
            </button>
          </div>
        </div>

        {/* Live Identity Preview Card + Chat Chip */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4 items-center">
          <TierShowcaseCard
            player={previewPlayer}
            animationsEnabled={animationsEnabled}
            quality={graphicsQuality}
          />
          <div className="paper-card-soft p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">
                Live Multiplayer &amp; Chat Identity
              </span>
              <ShieldCheck className="w-4 h-4 text-[#1E7F6B]" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TierChatChip
                tier={effectiveTier}
                name={profile.name}
                accountId={profile.id}
              />
            </div>
            <p className="text-xs text-[#4F5965] leading-relaxed">
              In online and Direct P2P matches, opponents see your verified tier badge, avatar, animated frame, name style, title, and public account ID on the Versus screen—never your email, password, or private tokens. Cosmetics grant zero gameplay advantages.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E242B]/12">
              <button
                type="button"
                onClick={handleResetTierDefaults}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#4F5965] hover:text-[#1E242B] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Tier Defaults</span>
              </button>
              {savedBanner && (
                <span className="text-xs font-bold text-[#1E7F6B]">{savedBanner}</span>
              )}
            </div>
          </div>
        </div>

        {/* 9-Category Tabs */}
        <div
          className="flex flex-wrap gap-1.5 pb-3 border-b border-[#1E242B]/14"
          role="tablist"
          aria-label="Appearance Effect Categories"
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  soundEngine.playTabSwitch();
                  setActiveCategory(cat.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition cursor-pointer min-h-[38px] ${
                  active
                    ? 'bg-[#1D63B8] border-[#1D63B8] text-white shadow-sm'
                    : 'bg-[#FFFDF9]/70 border-[#1E242B]/16 text-[#3B4452] hover:bg-[#FFFDF9]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Category Panels */}
        <div className="space-y-5">
          {activeCategory === 'intro' && (
            <OptionGrid
              title="1. Intro Animations (Founder: 10 Exclusive Dragon Reveals · VIP: 3 Royal · Player: 2 Magical)"
              options={INTRO_ANIMATION_OPTIONS}
              selectedId={draft.introAnimation}
              effectiveTier={effectiveTier}
              onSelect={(id) => patchDraft({ introAnimation: id })}
            />
          )}

          {activeCategory === 'profile' && (
            <div className="space-y-5">
              <OptionGrid
                title="Profile Frames"
                options={AVATAR_FRAME_OPTIONS}
                selectedId={draft.avatarFrame}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ avatarFrame: id })}
              />
              <OptionGrid
                title="Profile Card Backgrounds"
                options={PROFILE_BACKGROUND_OPTIONS}
                selectedId={draft.profileBackground}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ profileBackground: id })}
              />
              <OptionGrid
                title="Animated Profile Borders"
                options={PROFILE_BORDER_OPTIONS}
                selectedId={draft.profileBorder}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ profileBorder: id })}
              />
              <OptionGrid
                title="Crown Designs"
                options={CROWN_DESIGN_OPTIONS}
                selectedId={draft.crownDesign}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ crownDesign: id })}
                renderIcon={(opt) => <TierCrownMark designId={opt.id} className="w-6 h-5" />}
              />
              <OptionGrid
                title="Tier Badge Styles"
                options={BADGE_STYLE_OPTIONS}
                selectedId={draft.badgeStyle}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ badgeStyle: id })}
              />
            </div>
          )}

          {activeCategory === 'name' && (
            <div className="space-y-5">
              <OptionGrid
                title="Name Colours &amp; Metallic Gradients"
                options={NAME_STYLE_OPTIONS}
                selectedId={draft.nameStyle}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ nameStyle: id })}
              />
              <OptionGrid
                title="Name Fonts"
                options={NAME_FONT_OPTIONS}
                selectedId={draft.nameFont}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ nameFont: id as TierAppearanceConfig['nameFont'] })}
              />
              <div className="paper-card-soft p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#1E242B]">
                    <span>Safe Name Size</span>
                    <span className="tabular-nums">{draft.nameSizeScale.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={90}
                    max={125}
                    aria-label="Safe Name Size"
                    value={Math.round(draft.nameSizeScale * 100)}
                    onChange={(e) =>
                      patchDraft({ nameSizeScale: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-[#1D63B8]"
                  />
                  <p className="text-[11px] text-[#5B6472]">
                    Clamped between 0.90× and 1.25× so names never overflow mobile screens.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="tier-title-select"
                    className="text-xs font-bold text-[#1E242B] block"
                  >
                    Display Title Below Name
                  </label>
                  <select
                    id="tier-title-select"
                    value={draft.titleLabel}
                    onChange={(e) => patchDraft({ titleLabel: e.target.value })}
                    className="w-full rounded-xl border border-[#1E242B]/25 bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-[#1E242B]"
                  >
                    {allowedTitles.map((title) => (
                      <option key={title} value={title}>
                        {title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'avatar' && (
            <OptionGrid
              title="Fantasy &amp; Dragon Avatars"
              options={DRAGON_AVATAR_OPTIONS}
              selectedId={draft.dragonAvatar}
              effectiveTier={effectiveTier}
              onSelect={(id) => patchDraft({ dragonAvatar: id })}
              renderIcon={(opt) => (
                <PlayerAvatar
                  name={opt.label}
                  avatarUrl={opt.id}
                  isFounder={opt.minTier === 'founder'}
                  isVip={opt.minTier === 'vip'}
                  size="sm"
                />
              )}
            />
          )}

          {activeCategory === 'entrance' && (
            <div className="space-y-4">
              <OptionGrid
                title="Match Versus Screen Entrance"
                options={INTRO_ANIMATION_OPTIONS}
                selectedId={draft.introAnimation}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ introAnimation: id })}
              />
              <div className="paper-card-soft p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#4F5965] max-w-lg">
                  Your selected entrance plays on the multiplayer Versus screen when you join a match so opponents clearly recognize your verified identity.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    setPreviewOpen(true);
                  }}
                  className="paper-btn px-4 py-2 bg-[#6D28D9] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Preview Versus Screen</span>
                </button>
              </div>
            </div>
          )}

          {activeCategory === 'gameplay' && (
            <OptionGrid
              title="In-Game Cosmetic Move &amp; Aura Effects (Zero Gameplay Advantage)"
              options={GAMEPLAY_EFFECT_OPTIONS}
              selectedId={draft.gameplayEffect}
              effectiveTier={effectiveTier}
              onSelect={(id) => patchDraft({ gameplayEffect: id })}
            />
          )}

          {activeCategory === 'victory' && (
            <div className="space-y-5">
              <OptionGrid
                title="Victory Celebrations"
                options={VICTORY_EFFECT_OPTIONS}
                selectedId={draft.victoryEffect}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ victoryEffect: id })}
              />
              <OptionGrid
                title="Defeat &amp; Rematch Transitions"
                options={DEFEAT_EFFECT_OPTIONS}
                selectedId={draft.defeatEffect}
                effectiveTier={effectiveTier}
                onSelect={(id) => patchDraft({ defeatEffect: id })}
              />
            </div>
          )}

          {activeCategory === 'background' && (
            <OptionGrid
              title="Fantasy Background Themes"
              options={BG_THEME_OPTIONS}
              selectedId={draft.bgTheme}
              effectiveTier={effectiveTier}
              onSelect={(id) => patchDraft({ bgTheme: id })}
            />
          )}

          {activeCategory === 'sound' && (
            <div className="space-y-5">
              <OptionGrid
                title="Tier Audio Suites"
                options={SOUND_PACK_OPTIONS}
                selectedId={draft.soundPack}
                effectiveTier={effectiveTier}
                onSelect={(id) =>
                  patchDraft({ soundPack: id as TierAppearanceConfig['soundPack'] })
                }
              />
              <div className="paper-card-soft p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">
                  Preview Unlocked Sound Cues
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!soundEnabled}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playPlayerEntrance();
                    }}
                    className="paper-btn px-3 py-2 bg-[#EEF2FF] text-[#3730A3] text-xs font-bold disabled:opacity-45 cursor-pointer"
                  >
                    Player Entrance
                  </button>
                  <button
                    type="button"
                    disabled={!soundEnabled}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playPlayerVictory();
                    }}
                    className="paper-btn px-3 py-2 bg-[#EEF2FF] text-[#3730A3] text-xs font-bold disabled:opacity-45 cursor-pointer"
                  >
                    Player Victory
                  </button>
                  <button
                    type="button"
                    disabled={!soundEnabled || !isTierUnlocked('vip', effectiveTier)}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playVipEntrance();
                    }}
                    className="paper-btn px-3 py-2 bg-[#FEF3C7] text-[#92400E] text-xs font-bold disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                  >
                    {!isTierUnlocked('vip', effectiveTier) && <Lock className="w-3 h-3" />}
                    <Gem className="w-3 h-3" />
                    <span>VIP Entrance</span>
                  </button>
                  <button
                    type="button"
                    disabled={!soundEnabled || !isTierUnlocked('vip', effectiveTier)}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playVipVictory();
                    }}
                    className="paper-btn px-3 py-2 bg-[#FEF3C7] text-[#92400E] text-xs font-bold disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                  >
                    {!isTierUnlocked('vip', effectiveTier) && <Lock className="w-3 h-3" />}
                    <span>VIP Victory</span>
                  </button>
                  <button
                    type="button"
                    disabled={!soundEnabled || !isTierUnlocked('founder', effectiveTier)}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playFounderEntrance();
                    }}
                    className="paper-btn px-3 py-2 bg-[#7F1D1D] text-[#FEE2E2] text-xs font-bold disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                  >
                    {!isTierUnlocked('founder', effectiveTier) && <Lock className="w-3 h-3" />}
                    <Crown className="w-3 h-3 text-[#FBBF24]" />
                    <span>Founder Entrance</span>
                  </button>
                  <button
                    type="button"
                    disabled={!soundEnabled || !isTierUnlocked('founder', effectiveTier)}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playCrownActivate();
                    }}
                    className="paper-btn px-3 py-2 bg-[#7F1D1D] text-[#FEE2E2] text-xs font-bold disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                  >
                    {!isTierUnlocked('founder', effectiveTier) && <Lock className="w-3 h-3" />}
                    <span>Crown Activate</span>
                  </button>
                  <button
                    type="button"
                    disabled={!soundEnabled || !isTierUnlocked('founder', effectiveTier)}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playFounderVictory();
                    }}
                    className="paper-btn px-3 py-2 bg-[#7F1D1D] text-[#FEE2E2] text-xs font-bold disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                  >
                    {!isTierUnlocked('founder', effectiveTier) && <Lock className="w-3 h-3" />}
                    <span>Founder Victory</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {previewOpen && (
        <TierVersusOverlay
          player1={previewPlayer}
          gameTitle="LIVE INTRO PREVIEW"
          animationsEnabled={animationsEnabled}
          quality={graphicsQuality}
          autoDismissMs={0}
          previewLabel={`PREVIEWING · ${getTierDisplayLabel(effectiveTier)}`}
          onDismiss={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
