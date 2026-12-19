import { memo, useEffect } from 'react';
import { ShieldCheck, Sparkles, Swords, X } from 'lucide-react';
import type { GraphicsQuality, IdentityTier, RoomPlayer, TierAppearanceConfig } from '../../shared/types.ts';
import {
  getProfileCardBgClass,
  resolveEffectiveTier,
  sanitizeAppearanceForTier,
} from '../utils/tierIdentity.ts';
import { soundEngine } from '../utils/sound.ts';
import { DragonSprite } from './DragonSystem.tsx';
import { FantasyFxOverlay } from './FantasyFxOverlay.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TierBadge, TierCrownMark, TierPlayerName } from './TierIdentityBadges.tsx';

export interface ShowcasePlayerCardData {
  id: string;
  name: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  profileAccentColor?: string | null;
  isFounder?: boolean;
  founderBadge?: string | null;
  isVip?: boolean;
  vipBadge?: string | null;
  appearance?: Partial<TierAppearanceConfig> | null;
}

export function roomPlayerToShowcase(p: RoomPlayer): ShowcasePlayerCardData {
  return {
    id: p.id,
    name: p.name,
    avatarUrl: p.avatarUrl,
    avatarColor: p.avatarColor,
    profileAccentColor: p.profileAccentColor,
    isFounder: p.isFounder,
    founderBadge: p.founderBadge,
    isVip: p.isVip,
    vipBadge: p.vipBadge,
    appearance: p.appearance,
  };
}

function getIntroAnimClass(introId: string): string {
  if (introId.includes('lightning')) return 'tier-intro-lightning';
  if (introId.includes('fire') || introId.includes('energy')) return 'tier-intro-fire';
  if (introId.startsWith('vip-')) return 'tier-intro-vip-curtain';
  if (introId.startsWith('founder-')) return 'tier-entrance-cinematic';
  return 'tier-intro-player-fade';
}

export const TierShowcaseCard = memo(function TierShowcaseCard({
  player,
  animationsEnabled = true,
  quality = 'medium',
  showAccountId = true,
  compact = false,
}: {
  player: ShowcasePlayerCardData;
  animationsEnabled?: boolean;
  quality?: GraphicsQuality;
  showAccountId?: boolean;
  compact?: boolean;
}) {
  const tier: IdentityTier = resolveEffectiveTier({
    isFounder: Boolean(player.isFounder),
    isVip: Boolean(player.isVip),
  });
  const appearance = sanitizeAppearanceForTier(player.appearance, tier);
  const bgClass = getProfileCardBgClass(appearance.profileBackground);
  const introClass = animationsEnabled ? getIntroAnimClass(appearance.introAnimation) : '';
  const showDragonBehind = tier === 'founder' && quality !== 'low';
  const showVipCompanion = tier === 'vip' && quality !== 'low';

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border-2 p-4 sm:p-5 ${bgClass} ${introClass} ${
        appearance.profileBorder === 'border-founder-flame' && tier === 'founder'
          ? 'tier-border-founder-flame'
          : appearance.profileBorder === 'border-vip-royal' && tier === 'vip'
            ? 'tier-border-vip-royal'
            : ''
      }`}
    >
      {/* Ambient smoke / dragon / lightning layers strictly scoped by tier */}
      {animationsEnabled && tier === 'founder' && (
        <>
          <span
            aria-hidden="true"
            className="drago-smoke-drift pointer-events-none absolute -top-6 -left-6 h-24 w-44 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(220,38,38,0.28) 0%, transparent 72%)',
            }}
          />
          {appearance.introAnimation === 'founder-red-lightning' && (
            <FantasyFxOverlay
              effect="lightning"
              animationsEnabled={animationsEnabled}
              quality={quality}
              className="opacity-45"
            />
          )}
          {showDragonBehind && (
            <DragonSprite
              variant={
                appearance.introAnimation === 'founder-dragon-behind-name'
                  ? 'victory-entrance'
                  : 'distant-soar'
              }
              color="#09090B"
              accent="#DC2626"
              animationsEnabled={animationsEnabled}
              className="pointer-events-none absolute top-2 right-2 w-24 h-14 opacity-45"
            />
          )}
        </>
      )}

      {animationsEnabled && showVipCompanion && (
        <DragonSprite
          variant="distant-soar"
          color="#4C1D95"
          accent="#F59E0B"
          animationsEnabled={animationsEnabled}
          className="pointer-events-none absolute top-2 right-2 w-20 h-12 opacity-40"
        />
      )}

      <div className={`relative z-10 flex items-center ${compact ? 'gap-3' : 'flex-col text-center gap-2.5'}`}>
        {/* Crown mark */}
        <div className="relative inline-flex flex-col items-center">
          <TierCrownMark
            designId={appearance.crownDesign}
            className={`${compact ? 'w-5 h-4 -mb-1' : 'w-8 h-6 -mb-1.5'} z-20 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]`}
          />
          <PlayerAvatar
            name={player.name}
            avatarUrl={player.avatarUrl || appearance.dragonAvatar}
            avatarColor={player.avatarColor}
            profileAccentColor={player.profileAccentColor}
            isFounder={tier === 'founder'}
            isVip={tier === 'vip'}
            frameId={appearance.avatarFrame}
            size={compact ? 'md' : 'xl'}
          />
        </div>

        <div className={`min-w-0 flex-1 space-y-1.5 ${compact ? '' : 'w-full'}`}>
          <div className={`flex flex-wrap items-center gap-1.5 ${compact ? '' : 'justify-center'}`}>
            <TierBadge
              tier={tier}
              label={tier === 'founder' ? player.founderBadge : player.vipBadge}
              size={compact ? 'xs' : 'sm'}
            />
          </div>

          <TierPlayerName
            name={player.name}
            tier={tier}
            appearance={appearance}
            showTitle
            className={compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl items-center'}
          />

          {/* Transparent public account ID — never shows emails, passwords, or tokens */}
          {showAccountId && (
            <div
              className={`inline-flex items-center gap-1 font-mono text-[10px] sm:text-[11px] px-2 py-0.5 rounded-md ${
                tier === 'founder'
                  ? 'bg-black/45 text-[#FCA5A5] border border-[#DC2626]/40'
                  : tier === 'vip'
                    ? 'bg-black/30 text-[#FDE68A] border border-[#F59E0B]/40'
                    : 'bg-white/60 text-[#475569] border border-[#6366F1]/30'
              }`}
            >
              {tier === 'founder' && <ShieldCheck className="w-3 h-3 shrink-0" />}
              <span className="truncate max-w-[180px]">ID: {player.id}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

interface TierVersusOverlayProps {
  player1: ShowcasePlayerCardData;
  player2?: ShowcasePlayerCardData | null;
  gameTitle: string;
  animationsEnabled?: boolean;
  quality?: GraphicsQuality;
  autoDismissMs?: number;
  previewLabel?: string;
  onDismiss: () => void;
}

/**
 * Full-impact Multiplayer Versus / Intro Preview overlay.
 * Ensures opponents immediately recognise a verified Founder (real ID, badge,
 * photo/avatar, dragon title, animated frame, and name style) with zero unfair
 * gameplay advantages.
 */
export function TierVersusOverlay({
  player1,
  player2,
  gameTitle,
  animationsEnabled = true,
  quality = 'medium',
  autoDismissMs = 4200,
  previewLabel,
  onDismiss,
}: TierVersusOverlayProps) {
  const hasFounder = Boolean(player1.isFounder || player2?.isFounder);
  const hasVip = Boolean(player1.isVip || player2?.isVip);
  const headlineTier: IdentityTier = hasFounder ? 'founder' : hasVip ? 'vip' : 'player';

  useEffect(() => {
    soundEngine.playTierEvent(headlineTier, 'entrance');
  }, [headlineTier]);

  useEffect(() => {
    if (!autoDismissMs || autoDismissMs <= 0) return;
    const t = window.setTimeout(onDismiss, autoDismissMs);
    return () => window.clearTimeout(t);
  }, [autoDismissMs, onDismiss]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={previewLabel || 'Match Versus Entrance'}
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/82 p-3 sm:p-6 backdrop-blur-[6px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div
        className={`relative w-full max-w-2xl overflow-hidden rounded-3xl border-2 p-5 sm:p-7 shadow-2xl space-y-5 ${
          hasFounder
            ? 'bg-gradient-to-br from-[#0A080C] via-[#26090F] to-[#0D0B12] border-[#DC2626]/80'
            : hasVip
              ? 'bg-gradient-to-br from-[#1E1038] via-[#3B0764] to-[#291C0B] border-[#F59E0B]/75'
              : 'bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0F172A] border-[#6366F1]/70'
        }`}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close versus entrance"
          className="absolute top-3.5 right-3.5 z-20 rounded-xl border border-white/25 bg-black/35 p-2 text-white hover:bg-white/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center space-y-1 relative z-10">
          <div
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.22em] ${
              hasFounder ? 'text-[#FCA5A5]' : hasVip ? 'text-[#FDE68A]' : 'text-[#A5B4FC]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {previewLabel ||
                (hasFounder
                  ? 'LEGENDARY FOUNDER HAS ENTERED THE ARENA'
                  : hasVip
                    ? 'ROYAL VIP CHALLENGER ARRIVED'
                    : 'MATCH ENTRANCE')}
            </span>
          </div>
          <h2 className="font-crest text-2xl sm:text-3xl font-extrabold text-white tracking-wider">
            {gameTitle}
          </h2>
        </div>

        <div className={`grid grid-cols-1 ${player2 ? 'sm:grid-cols-[1fr_auto_1fr]' : 'max-w-sm mx-auto'} gap-3 sm:gap-4 items-center relative z-10`}>
          <TierShowcaseCard
            player={player1}
            animationsEnabled={animationsEnabled}
            quality={quality}
          />
          {player2 && (
            <>
              <div className="flex flex-col items-center justify-center">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full border-2 font-crest text-lg font-black ${
                    hasFounder
                      ? 'border-[#F59E0B] bg-[#7F1D1D]/80 text-[#FDE047] shadow-[0_0_24px_rgba(220,38,38,0.65)]'
                      : hasVip
                        ? 'border-[#FBBF24] bg-[#581C87]/80 text-[#FEF08A]'
                        : 'border-[#818CF8] bg-[#1E1B4B] text-white'
                  }`}
                >
                  VS
                </span>
                <Swords className="w-4 h-4 text-white/60 mt-1 hidden sm:block" />
              </div>
              <TierShowcaseCard
                player={player2}
                animationsEnabled={animationsEnabled}
                quality={quality}
              />
            </>
          )}
        </div>

        <div className="flex justify-center pt-1 relative z-10">
          <button
            type="button"
            onClick={onDismiss}
            className={`fantasy-btn-glow rounded-xl px-6 py-2.5 text-sm font-bold text-white cursor-pointer min-h-[44px] border ${
              hasFounder
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] border-[#FCA5A5]/60'
                : hasVip
                  ? 'bg-[#B4690E] hover:bg-[#92400E] border-[#FDE047]/60'
                  : 'bg-[#4F46E5] hover:bg-[#4338CA] border-[#A5B4FC]/60'
            }`}
          >
            {previewLabel ? 'Close Preview' : 'Enter Arena'}
          </button>
        </div>
      </div>
    </div>
  );
}
