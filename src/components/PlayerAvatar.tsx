import { BookOpen, Crown, Leaf, Pencil, Shield, Star, User } from 'lucide-react';

export const AVATAR_PRESET_OPTIONS: Array<{
  id: string;
  label: string;
  bg: string;
  fg: string;
}> = [
  { id: 'preset:crown-gold', label: 'Royal Crown', bg: 'bg-[#EDE9FE]', fg: 'text-[#6D28D9]' },
  { id: 'preset:pencil-cobalt', label: 'Graphite Pencil', bg: 'bg-[#DBEAFE]', fg: 'text-[#1D63B8]' },
  { id: 'preset:crimson-shield', label: 'Castle Shield', bg: 'bg-[#FCE7F3]', fg: 'text-[#BE123C]' },
  { id: 'preset:emerald-leaf', label: 'Notebook Leaf', bg: 'bg-[#ECFDF5]', fg: 'text-[#1E7F6B]' },
  { id: 'preset:violet-star', label: 'Spark Star', bg: 'bg-[#FEF3C7]', fg: 'text-[#B4690E]' },
  { id: 'preset:paper-owl', label: 'Paper Ledger', bg: 'bg-[#F1E8D5]', fg: 'text-[#1E242B]' },
];

interface PlayerAvatarProps {
  name: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  isFounder?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function PlayerAvatar({
  name,
  avatarUrl,
  isFounder = false,
  size = 'md',
  className = '',
}: PlayerAvatarProps) {
  const sizeBox =
    size === 'xs'
      ? 'w-7 h-7 rounded-lg text-xs'
      : size === 'sm'
        ? 'w-9 h-9 rounded-xl text-sm'
        : size === 'lg'
          ? 'w-16 h-16 rounded-2xl text-xl'
          : 'w-12 h-12 rounded-xl text-base';

  const iconSize =
    size === 'xs' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  const borderClass = isFounder
    ? 'border-2 border-[#D97706] shadow-[0_0_12px_rgba(245,158,11,0.35)]'
    : 'border-2 border-[#1E242B]';

  if (avatarUrl && avatarUrl.startsWith('https://')) {
    return (
      <img
        src={avatarUrl}
        alt={`${name} avatar`}
        className={`${sizeBox} ${borderClass} object-cover shrink-0 bg-[#FFFDF9] ${className}`}
      />
    );
  }

  const preset = AVATAR_PRESET_OPTIONS.find((p) => p.id === avatarUrl);
  const bg = preset ? preset.bg : isFounder ? 'bg-[#EDE9FE]' : 'bg-[#DBEAFE]';
  const fg = preset ? preset.fg : isFounder ? 'text-[#6D28D9]' : 'text-[#1D63B8]';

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
      default:
        return isFounder ? (
          <Crown className={`${iconSize} text-[#B45309] fill-[#FBBF24]`} />
        ) : (
          <User className={iconSize} />
        );
    }
  };

  return (
    <div
      className={`${sizeBox} ${bg} ${fg} ${borderClass} flex items-center justify-center shrink-0 font-display font-bold ${className}`}
      aria-label={`${name} avatar`}
    >
      {renderPresetIcon()}
    </div>
  );
}
