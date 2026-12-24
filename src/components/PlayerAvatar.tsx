import { useEffect, useState } from 'react';
import { BookOpen, Crown, Flame, Gem, Leaf, Pencil, Shield, Sparkles, Star, User } from 'lucide-react';
import { isValidAvatarDataUrl } from '../utils/profileMedia.ts';
import { apiUrl } from '../utils/networkConfig.ts';
import { getAvatarFrameClass } from '../utils/tierIdentity.ts';
import { FantasyCharacter } from './FantasyCharacters.tsx';

export const AVATAR_PRESET_OPTIONS: Array<{
  id: string;
  label: string;
  bg: string;
  fg: string;
  minTier?: 'player' | 'vip' | 'founder';
}> = [
  { id: 'preset:pencil-cobalt', label: 'Graphite Pencil', bg: 'bg-[#DBEAFE]', fg: 'text-[#1D63B8]', minTier: 'player' },
  { id: 'preset:emerald-leaf', label: 'Notebook Leaf', bg: 'bg-[#ECFDF5]', fg: 'text-[#1E7F6B]', minTier: 'player' },
  { id: 'preset:magic-knight', label: 'Starlight Knight', bg: 'bg-[#E0E7FF]', fg: 'text-[#3730A3]', minTier: 'player' },
  { id: 'preset:violet-star', label: 'Spark Star', bg: 'bg-[#FEF3C7]', fg: 'text-[#B4690E]', minTier: 'player' },
  { id: 'preset:paper-owl', label: 'Paper Ledger', bg: 'bg-[#F1E8D5]', fg: 'text-[#1E242B]', minTier: 'player' },
  { id: 'preset:crown-gold', label: 'Royal Crown', bg: 'bg-[#EDE9FE]', fg: 'text-[#6D28D9]', minTier: 'vip' },
  { id: 'preset:vip-phoenix', label: 'VIP Dragon Companion', bg: 'bg-[#F3E8FF]', fg: 'text-[#9333EA]', minTier: 'vip' },
  { id: 'preset:forest-mage', label: 'Royal Mage', bg: 'bg-[#FCE7F3]', fg: 'text-[#9D174D]', minTier: 'vip' },
  { id: 'preset:crimson-shield', label: 'Castle Shield', bg: 'bg-[#FCE7F3]', fg: 'text-[#BE123C]', minTier: 'vip' },
  { id: 'preset:dragon-crimson', label: 'Crimson Obsidian Dragon', bg: 'bg-[#1F0A0F]', fg: 'text-[#EF4444]', minTier: 'founder' },
  { id: 'preset:dragon-gold', label: 'Golden Emperor Dragon', bg: 'bg-[#291C0B]', fg: 'text-[#FBBF24]', minTier: 'founder' },
  { id: 'preset:dragon-shadow', label: 'Shadow Flame Dragon', bg: 'bg-[#111827]', fg: 'text-[#F87171]', minTier: 'founder' },
];

interface PlayerAvatarProps {
  name: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  profileAccentColor?: string | null;
  isFounder?: boolean;
  isVip?: boolean;
  frameId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  bare?: boolean;
  eager?: boolean;
  className?: string;
}

export function PlayerAvatar({
  name,
  avatarUrl,
  profileAccentColor,
  isFounder = false,
  isVip = false,
  frameId = null,
  size = 'md',
  bare = false,
  eager = false,
  className = '',
}: PlayerAvatarProps) {
  const sizeBox =
    size === 'xs'
      ? `w-7 h-7 ${bare ? 'rounded-full' : 'rounded-lg'} text-xs`
      : size === 'sm'
        ? `w-9 h-9 ${bare ? 'rounded-full' : 'rounded-xl'} text-sm`
        : size === 'xl'
          ? `w-20 h-20 sm:w-24 sm:h-24 ${bare ? 'rounded-full' : 'rounded-2xl'} text-2xl`
          : size === 'lg'
            ? `w-16 h-16 ${bare ? 'rounded-full' : 'rounded-2xl'} text-xl`
            : `w-12 h-12 ${bare ? 'rounded-full' : 'rounded-xl'} text-base`;

  const iconSize =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'xl'
          ? 'w-12 h-12'
          : size === 'lg'
            ? 'w-8 h-8'
            : 'w-6 h-6';

  const accentHex =
    profileAccentColor && /^#[0-9a-fA-F]{6}$/.test(profileAccentColor) ? profileAccentColor : null;

  const customFrameClass = !bare && frameId ? getAvatarFrameClass(frameId) : '';
  const borderClass = bare
    ? 'border-0 shadow-none'
    : customFrameClass
      ? customFrameClass
      : isFounder
        ? 'border-2 border-[#D97706] shadow-[0_0_14px_rgba(245,158,11,0.42)]'
        : isVip
          ? 'border-2 border-[#B4690E] shadow-[0_0_12px_rgba(217,119,6,0.3)]'
          : 'border-2 border-[#1E242B]';

  const accentStyle = bare
    ? undefined
    : accentHex && !isFounder && !isVip && !customFrameClass
      ? { borderColor: accentHex, boxShadow: `0 0 0 2px ${accentHex}26` }
      : accentHex && !customFrameClass
        ? { boxShadow: `0 0 14px ${accentHex}55` }
        : undefined;

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const isInternalAvatar =
    typeof avatarUrl === 'string' &&
    /^\/api\/avatars\/[a-zA-Z0-9_-]{6,64}(\?v=\d+)?$/.test(avatarUrl);
  const resolvedImgSrc = isInternalAvatar ? apiUrl(avatarUrl!) : avatarUrl;
  const canRenderImg =
    !imgFailed &&
    Boolean(resolvedImgSrc) &&
    (isInternalAvatar || avatarUrl!.startsWith('https://') || isValidAvatarDataUrl(avatarUrl));

  if (canRenderImg && resolvedImgSrc) {
    return (
      <img
        src={resolvedImgSrc}
        alt={`${name} avatar`}
        decoding={eager ? 'sync' : 'async'}
        loading={eager ? 'eager' : 'lazy'}
        onError={() => setImgFailed(true)}
        style={accentStyle}
        className={`${sizeBox} ${borderClass} aspect-square object-cover shrink-0 bg-[#111116] ${className}`}
      />
    );
  }

  const preset = AVATAR_PRESET_OPTIONS.find((p) => p.id === avatarUrl);
  const bg = preset
    ? preset.bg
    : isFounder
      ? 'bg-[#1F0A0F]'
      : isVip
        ? 'bg-[#2E1065]'
        : 'bg-[#DBEAFE]';
  const fg = preset
    ? preset.fg
    : isFounder
      ? 'text-[#EF4444]'
      : isVip
        ? 'text-[#FBBF24]'
        : 'text-[#1D63B8]';

  const renderPresetIcon = () => {
    switch (avatarUrl) {
      case 'preset:crown-gold':
        return <Crown className={`${iconSize} text-[#B45309] fill-[#FBBF24]`} />;
      case 'preset:pencil-cobalt':
        return <Pencil className={iconSize} />;
      case 'preset:crimson-shield':
        return <Shield className={iconSize} />;
      case 'preset:emerald-leaf':
        return <Leaf className={iconSize} />;
      case 'preset:violet-star':
        return <Star className={`${iconSize} fill-current`} />;
      case 'preset:paper-owl':
        return <BookOpen className={iconSize} />;
      case 'preset:magic-knight':
        return <FantasyCharacter character="knight" className={iconSize} />;
      case 'preset:forest-mage':
        return <FantasyCharacter character="princess-mage" className={iconSize} />;
      case 'preset:vip-phoenix':
        return <FantasyCharacter character="baby-dragon" className={iconSize} />;
      case 'preset:dragon-crimson':
        return (
          <svg viewBox="0 0 64 64" className={iconSize} fill="none" aria-hidden="true">
            <path d="M10 34 C14 14, 24 8, 32 16 C40 8, 50 14, 54 34 L44 30 L32 48 L20 30 Z" fill="#991B1B" stroke="#F87171" strokeWidth="2.2" strokeLinejoin="round" />
            <ellipse cx="32" cy="30" rx="13" ry="11" fill="#141418" stroke="#DC2626" strokeWidth="2" />
            <path d="M23 28 L29 31 M41 28 L35 31" stroke="#EF4444" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M24 18 L18 8 L28 16 M40 18 L46 8 L36 16" fill="#F59E0B" />
          </svg>
        );
      case 'preset:dragon-gold':
        return (
          <svg viewBox="0 0 64 64" className={iconSize} fill="none" aria-hidden="true">
            <path d="M8 34 C14 12, 24 6, 32 16 C40 6, 50 12, 56 34 L44 30 L32 50 L20 30 Z" fill="#B45309" stroke="#FDE047" strokeWidth="2" strokeLinejoin="round" />
            <ellipse cx="32" cy="30" rx="13" ry="11" fill="#1C1917" stroke="#FBBF24" strokeWidth="2" />
            <circle cx="27" cy="29" r="2.6" fill="#FDE047" />
            <circle cx="37" cy="29" r="2.6" fill="#FDE047" />
            <polygon points="24,18 32,6 40,18" fill="#F59E0B" />
          </svg>
        );
      case 'preset:dragon-shadow':
        return (
          <svg viewBox="0 0 64 64" className={iconSize} fill="none" aria-hidden="true">
            <path d="M8 38 C16 14, 24 8, 32 18 C40 8, 48 14, 56 38 L42 32 L32 48 L22 32 Z" fill="#0F172A" stroke="#DC2626" strokeWidth="2" />
            <ellipse cx="32" cy="32" rx="12" ry="10" fill="#1E1B24" stroke="#991B1B" strokeWidth="2" />
            <ellipse cx="27" cy="31" rx="2.8" ry="1.8" fill="#EF4444" />
            <ellipse cx="37" cy="31" rx="2.8" ry="1.8" fill="#EF4444" />
            <path d="M32 42 C29 39, 30 35, 32 33 C34 35, 35 39, 32 42 Z" fill="#F97316" />
          </svg>
        );
      default:
        return isFounder ? (
          <Crown className={`${iconSize} text-[#FBBF24] fill-[#F59E0B]`} />
        ) : isVip ? (
          <Gem className={`${iconSize} text-[#FBBF24]`} />
        ) : (
          <Sparkles className={iconSize} />
        );
    }
  };

  return (
    <div
      style={accentStyle}
      className={`${sizeBox} ${bg} ${fg} ${borderClass} flex items-center justify-center shrink-0 font-display font-bold overflow-hidden ${className}`}
      aria-label={`${name} avatar`}
    >
      {renderPresetIcon() || <User className={iconSize} />}
    </div>
  );
}
