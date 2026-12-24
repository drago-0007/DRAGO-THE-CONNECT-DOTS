import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  Crown,
  Flame,
  ImagePlus,
  Instagram,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Palette,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  GAME_CATALOG,
  VIP_BADGE_LABEL,
  type MatchRecord,
  type PlayerProfile,
  type PublicFounderProfile,
  type TierAppearanceConfig,
} from '../../shared/types.ts';
import {
  compressAvatarImageFile,
  loadProfileMedia,
  PROFILE_ACCENT_SWATCHES,
  saveProfileMedia,
} from '../utils/profileMedia.ts';
import { normalizeHex } from '../utils/gameColors.ts';
import { soundEngine } from '../utils/sound.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { FounderProfileCard } from './FounderProfileCard.tsx';
import { AVATAR_PRESET_OPTIONS, PlayerAvatar } from './PlayerAvatar.tsx';
import { TierChatChip } from './TierIdentityBadges.tsx';
import { TierShowcaseCard } from './TierShowcaseOverlay.tsx';
import { CounterIdCard } from './CounterIdCard.tsx';
import { resolveEffectiveTier } from '../utils/tierIdentity.ts';

export interface AccountProfilePatch {
  displayName?: string;
  avatarUrl?: string | null;
  profileAccentColor?: string | null;
  instagramUsername?: string | null;
  instagramUrl?: string | null;
  instagramVisible?: boolean;
}

interface ProfileViewProps {
  profile: PlayerProfile | null;
  recentMatches: MatchRecord[];
  isAuthenticated?: boolean;
  isLocalOnlyAccount?: boolean;
  publicFounder?: PublicFounderProfile | null;
  founderBootstrap?: { founderClaimed: boolean; requiresClaimSecret: boolean };
  onUpdateName: (name: string) => void;
  onUpdateAccountProfile?: (
    patch: AccountProfilePatch
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onLogin?: (input: { email: string; password: string }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onRegisterAccount?: (input: {
    email: string;
    password: string;
    displayName: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onClaimFounder?: (input: {
    email: string;
    password: string;
    displayName: string;
    claimSecret?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onLogout?: () => void;
  onOpenVault?: () => void;
  tierAppearance?: TierAppearanceConfig;
  onOpenAppearance?: () => void;
  isOnline?: boolean;
  animationsEnabled?: boolean;
}

export function ProfileView({
  profile,
  recentMatches,
  isAuthenticated = false,
  isLocalOnlyAccount = false,
  publicFounder = null,
  founderBootstrap = { founderClaimed: false, requiresClaimSecret: false },
  onUpdateName,
  onUpdateAccountProfile,
  onLogin,
  onRegisterAccount,
  onClaimFounder,
  onLogout,
  onOpenVault,
  tierAppearance,
  onOpenAppearance,
  isOnline = false,
  animationsEnabled = true,
}: ProfileViewProps) {
  const [nameInput, setNameInput] = useState(profile?.name || '');
  const [avatarUrlInput, setAvatarUrlInput] = useState(
    () => profile?.avatarUrl || loadProfileMedia().avatarUrl || ''
  );
  const [accentColorInput, setAccentColorInput] = useState(
    () => profile?.profileAccentColor || loadProfileMedia().profileAccentColor
  );
  const [photoBusy, setPhotoBusy] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [igHandleInput, setIgHandleInput] = useState(profile?.instagramUsername || '');
  const [igUrlInput, setIgUrlInput] = useState(profile?.instagramUrl || '');
  const [igVisibleInput, setIgVisibleInput] = useState(profile?.instagramVisible !== false);

  const [savedNotice, setSavedNotice] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [authTab, setAuthTab] = useState<'login' | 'register' | 'claim'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authClaimSecret, setAuthClaimSecret] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const mountedRef = useRef(true);
  const authInFlightRef = useRef(false);
  const savingInFlightRef = useRef(false);
  const savedNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (profile?.name) setNameInput(profile.name);
    if (profile?.avatarUrl !== undefined) {
      setAvatarUrlInput(profile.avatarUrl || loadProfileMedia().avatarUrl || '');
    }
    if (profile?.profileAccentColor) {
      setAccentColorInput(profile.profileAccentColor);
    }
    setIgHandleInput(profile?.instagramUsername || '');
    setIgUrlInput(profile?.instagramUrl || '');
    setIgVisibleInput(profile?.instagramVisible !== false);
  }, [
    profile?.avatarUrl,
    profile?.instagramUrl,
    profile?.instagramUsername,
    profile?.instagramVisible,
    profile?.name,
    profile?.profileAccentColor,
  ]);

  const handleGalleryPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setMediaNotice(null);
    const res = await compressAvatarImageFile(file);
    if (!mountedRef.current) return;
    setPhotoBusy(false);
    if (!res.ok) {
      soundEngine.playSoftFail();
      setMediaNotice({ type: 'err', text: res.error });
      return;
    }
    setAvatarUrlInput(res.dataUrl);
    soundEngine.playConfirm();
    setMediaNotice({
      type: 'ok',
      text: `Photo ready (${Math.round(res.byteLength / 1024)} KB compressed). Tap Save Photo & Colour to apply.`,
    });
  };

  const handleSaveLocalMedia = async () => {
    const safeAccent = normalizeHex(accentColorInput, '#1D63B8');
    setAccentColorInput(safeAccent);
    const saved = saveProfileMedia({
      avatarUrl: avatarUrlInput || null,
      profileAccentColor: safeAccent,
    });
    if (onUpdateAccountProfile) {
      const res = await onUpdateAccountProfile({
        avatarUrl: saved.avatarUrl,
        profileAccentColor: saved.profileAccentColor,
      });
      if (!mountedRef.current) return;
      if (!res.ok) {
        soundEngine.playSoftFail();
        setMediaNotice({ type: 'err', text: res.error });
        return;
      }
    }
    soundEngine.playSuccess();
    setMediaNotice({
      type: 'ok',
      text: isOnline
        ? 'Profile photo and accent colour saved and synced to live multiplayer.'
        : 'Profile photo and accent colour saved on this device (syncs automatically when online).',
    });
  };

  const handleRemovePhoto = () => {
    setAvatarUrlInput('');
    saveProfileMedia({ avatarUrl: null });
    if (onUpdateAccountProfile) {
      void onUpdateAccountProfile({ avatarUrl: null });
    }
    soundEngine.playOptionSelect();
    setMediaNotice({ type: 'ok', text: 'Profile photo removed.' });
  };

  useEffect(() => {
    if (founderBootstrap.founderClaimed && authTab === 'claim') {
      setAuthTab('login');
    }
  }, [authTab, founderBootstrap.founderClaimed]);

  const showSavedFlash = () => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    setSavedNotice(true);
    savedNoticeTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setSavedNotice(false);
      savedNoticeTimerRef.current = null;
    }, 1800);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingInFlightRef.current) return;
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      soundEngine.playSoftFail();
      return;
    }

    if (isAuthenticated && onUpdateAccountProfile) {
      savingInFlightRef.current = true;
      setProfileSaving(true);
      setProfileMsg(null);
      try {
        const res = await onUpdateAccountProfile({ displayName: trimmed });
        if (!mountedRef.current) return;
        if (res.ok) {
          soundEngine.playConfirm();
          showSavedFlash();
        } else {
          soundEngine.playSoftFail();
          setProfileMsg({ type: 'err', text: res.error });
        }
      } catch {
        if (mountedRef.current) {
          soundEngine.playSoftFail();
          setProfileMsg({ type: 'err', text: 'Failed to save display name. Please try again.' });
        }
      } finally {
        savingInFlightRef.current = false;
        if (mountedRef.current) setProfileSaving(false);
      }
      return;
    }

    soundEngine.playConfirm();
    onUpdateName(trimmed);
    showSavedFlash();
  };

  const handleSaveAuthenticatedCustomization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !onUpdateAccountProfile || savingInFlightRef.current) return;
    savingInFlightRef.current = true;
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const res = await onUpdateAccountProfile({
        displayName: nameInput.trim() || undefined,
        avatarUrl: avatarUrlInput.trim() || null,
        instagramUsername: igHandleInput.trim() || null,
        instagramUrl: igUrlInput.trim() || null,
        instagramVisible: igVisibleInput,
      });
      if (!mountedRef.current) return;
      if (res.ok) {
        soundEngine.playConfirm();
        setProfileMsg({ type: 'ok', text: 'Account profile settings saved.' });
      } else {
        soundEngine.playSoftFail();
        setProfileMsg({ type: 'err', text: res.error });
      }
    } catch {
      if (mountedRef.current) {
        soundEngine.playSoftFail();
        setProfileMsg({ type: 'err', text: 'Failed to save account settings. Please try again.' });
      }
    } finally {
      savingInFlightRef.current = false;
      if (mountedRef.current) setProfileSaving(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Synchronous ref guard prevents duplicate rapid clicks or double Enter presses
    if (authInFlightRef.current) return;

    const cleanEmail = authEmail.trim();
    if (!cleanEmail || !authPassword) {
      setAuthStatus({ type: 'err', text: 'Enter both your email address and password.' });
      soundEngine.playSoftFail();
      return;
    }

    authInFlightRef.current = true;
    setAuthBusy(true);
    setAuthStatus(null);
    try {
      let result: { ok: true } | { ok: false; error: string } = {
        ok: false,
        error: 'Account actions unavailable.',
      };
      if (authTab === 'login' && onLogin) {
        result = await onLogin({ email: cleanEmail, password: authPassword });
      } else if (authTab === 'register' && onRegisterAccount) {
        result = await onRegisterAccount({
          email: cleanEmail,
          password: authPassword,
          displayName: authDisplayName.trim() || nameInput.trim(),
        });
      } else if (authTab === 'claim' && onClaimFounder) {
        result = await onClaimFounder({
          email: cleanEmail,
          password: authPassword,
          displayName: authDisplayName.trim() || 'DRAGO',
          claimSecret: authClaimSecret.trim() || undefined,
        });
      }

      if (!mountedRef.current) return;
      if (result.ok) {
        soundEngine.playSuccess();
        setAuthPassword('');
        setAuthClaimSecret('');
        setAuthStatus({
          type: 'ok',
          text:
            authTab === 'claim'
              ? 'Founder ownership verified and permanent badge assigned.'
              : 'Account ready — signed in.',
        });
      } else {
        soundEngine.playSoftFail();
        setAuthStatus({ type: 'err', text: result.error });
      }
    } catch {
      if (mountedRef.current) {
        soundEngine.playSoftFail();
        setAuthStatus({
          type: 'err',
          text: 'Verification could not complete due to a network or server error. Please try again.',
        });
      }
    } finally {
      authInFlightRef.current = false;
      if (mountedRef.current) {
        setAuthBusy(false);
      }
    }
  };

  if (!profile) {
    return (
      <div className="paper-card p-8 text-center text-sm text-[#4F5965]">
        Loading your notebook profile...
      </div>
    );
  }

  const total = profile.wins + profile.losses + profile.draws;
  const winRate = total > 0 ? Math.round((profile.wins / total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Rendered OUTSIDE .paper-card (backdrop-filter) and .animate-paper-settle (transform) for permanent razor sharpness */}
      <CounterIdCard
        profile={{
          ...profile,
          avatarUrl: avatarUrlInput || profile.avatarUrl,
          profileAccentColor: accentColorInput || profile.profileAccentColor,
        }}
        isOnline={isOnline}
        isVerifiedAccount={isAuthenticated && !isLocalOnlyAccount}
        animationsEnabled={animationsEnabled}
      />

      <div className="space-y-6 animate-paper-settle">
      {/* Main Player Profile Sheet */}
      <section className="paper-card bg-notebook-sheet p-6 sm:p-8">
        <div className="pl-4 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
            <div className="flex items-center gap-3.5 min-w-0">
              <PlayerAvatar
                name={profile.name}
                avatarUrl={avatarUrlInput || profile.avatarUrl}
                avatarColor={profile.avatarColor}
                profileAccentColor={accentColorInput}
                isFounder={Boolean(profile.isFounder)}
                isVip={Boolean(profile.isVip)}
                size="md"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    className="font-display text-3xl font-bold break-words"
                    style={{ color: normalizeHex(accentColorInput, '#1E242B') }}
                  >
                    {profile.name}
                  </h1>
                  {profile.isFounder && (
                    <FounderBadge label={profile.founderBadge} size="md" />
                  )}
                  {profile.isVip && !profile.isFounder && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#B4690E]/55 bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#92400E]">
                      {profile.vipBadge || VIP_BADGE_LABEL}
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-[#5B6472] flex flex-wrap items-center gap-2">
                  <span className="break-all">User ID · {profile.userId || profile.id}</span>
                  <span>·</span>
                  <span className={profile.isFounder ? 'text-[#6D28D9] font-bold' : isLocalOnlyAccount ? 'text-[#B4690E] font-bold' : ''}>
                    {profile.isFounder
                      ? 'Verified Founder Account'
                      : isLocalOnlyAccount
                        ? 'Local-Only Account (This Device Only)'
                        : isAuthenticated
                          ? 'Verified Player Account'
                          : 'Guest Session'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleSaveName} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  aria-label="Display Name"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/28 border border-[#1E242B]/50 text-sm font-semibold text-[#1E242B] focus:outline-none focus:border-[#1D63B8] min-h-[44px]"
                />
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="paper-btn inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  {savedNotice ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                  <span>{savedNotice ? 'Saved' : 'Rename'}</span>
                </button>
              </form>

              {isAuthenticated && onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuClose();
                    onLogout();
                  }}
                  className="paper-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#FFFDF9]/28 hover:bg-[#FCE7F3] text-[#BE123C] text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              )}

              {onOpenVault && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuOpen();
                    onOpenVault();
                  }}
                  className="paper-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#EDE9FE]/80 hover:bg-[#DDD6FE] text-[#4C1D95] text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  <Crown className="w-4 h-4" />
                  <span>Founder &amp; VIP</span>
                </button>
              )}

              {onOpenAppearance && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuOpen();
                    onOpenAppearance();
                  }}
                  className="paper-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#1E1B4B] hover:bg-[#312E81] text-[#FEF3C7] text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                  <span>Effects &amp; Style</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Wins</div>
              <div className="font-display text-3xl font-bold text-[#1E7F6B] tabular-nums mt-1">{profile.wins}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Losses</div>
              <div className="font-display text-3xl font-bold text-[#BE123C] tabular-nums mt-1">{profile.losses}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Draws</div>
              <div className="font-display text-3xl font-bold text-[#1E242B] tabular-nums mt-1">{profile.draws}</div>
            </div>
            <div className="paper-card-soft p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">Win Rate</div>
              <div className="font-display text-3xl font-bold text-[#1D63B8] tabular-nums mt-1">{winRate}%</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1 text-sm text-[#4F5965]">
            <div className="inline-flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#B4690E]" />
              <span>
                Matches Played: <strong className="text-[#1E242B] tabular-nums">{profile.matchesPlayed}</strong>
              </span>
            </div>
            <div className="inline-flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1D63B8]" />
              <span>
                Member Since:{' '}
                <strong className="text-[#1E242B]">{new Date(profile.createdAt).toLocaleDateString()}</strong>
              </span>
            </div>
            {isAuthenticated && profile.verifiedEmail && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E7F6B]">
                <ShieldCheck className="w-4 h-4" />
                <span>Verified Email: {profile.verifiedEmail}</span>
              </div>
            )}
          </div>

          {/* Live Three-Tier Identity Card Preview */}
          <div className="pt-4 border-t border-[#1E242B]/12 grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-4 items-center">
            <TierShowcaseCard
              player={{
                id: profile.id,
                name: profile.name,
                avatarUrl: avatarUrlInput || profile.avatarUrl,
                avatarColor: profile.avatarColor,
                profileAccentColor: accentColorInput || profile.profileAccentColor,
                isFounder: Boolean(profile.isFounder && profile.accountRole === 'founder'),
                founderBadge: profile.founderBadge,
                isVip: Boolean(profile.isVip),
                vipBadge: profile.vipBadge,
                appearance: tierAppearance,
              }}
              compact
            />
            <div className="paper-card-soft p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                In-Match Chat &amp; Identity Chip
              </div>
              <TierChatChip
                tier={resolveEffectiveTier({
                  isFounder: Boolean(profile.isFounder),
                  accountRole: profile.accountRole,
                  isVip: Boolean(profile.isVip),
                  requireFounderRole: true,
                })}
                name={profile.name}
                accountId={profile.id}
              />
              <p className="text-[11px] text-[#5B6472] leading-snug">
                Public Account ID: <span className="font-mono font-bold text-[#1E242B]">{profile.id}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Profile Photo Upload & Profile Accent Colour Customization */}
      <section className="paper-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1E242B]/15">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1E242B] flex items-center gap-2">
              <Palette className="w-5 h-5 text-[#6D28D9]" />
              <span>Profile Photo &amp; Accent Colour</span>
            </h2>
            <p className="text-xs text-[#4F5965]">
              Choose a photo from your gallery (auto-compressed &amp; synced securely across live rooms and P2P matches) and pick your profile accent colour. Your display name stays separate from verified Founder/VIP badges.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl border border-[#1E242B]/15 bg-[#FFFDF9]/55 p-4">
          <PlayerAvatar
            name={profile.name}
            avatarUrl={avatarUrlInput || profile.avatarUrl}
            profileAccentColor={accentColorInput}
            isFounder={Boolean(profile.isFounder)}
            isVip={Boolean(profile.isVip)}
            size="lg"
          />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-display text-xl font-bold break-words"
                style={{ color: normalizeHex(accentColorInput, '#1E242B') }}
              >
                {nameInput || profile.name}
              </span>
              {profile.isFounder && <FounderBadge label={profile.founderBadge} size="xs" />}
              {profile.isVip && !profile.isFounder && (
                <span className="inline-flex items-center rounded-md border border-[#B4690E]/55 bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                  {VIP_BADGE_LABEL}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleGalleryPhotoSelect}
                className="hidden"
                aria-label="Choose profile photo from gallery"
              />
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => fileInputRef.current?.click()}
                className="paper-btn inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs font-bold cursor-pointer min-h-[40px]"
              >
                {photoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                <span>{avatarUrlInput ? 'Change Photo' : 'Choose Photo from Gallery'}</span>
              </button>
              {avatarUrlInput && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="paper-btn inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FFFDF9] hover:bg-[#FCE7F3] text-[#BE123C] text-xs font-bold cursor-pointer min-h-[40px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">
              Profile Accent Colour
            </span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Custom profile accent colour"
                value={normalizeHex(accentColorInput, '#1D63B8')}
                onChange={(e) => setAccentColorInput(e.target.value.toUpperCase())}
                className="h-8 w-8 rounded-md border border-[#1E242B]/25 cursor-pointer bg-transparent"
              />
              <input
                type="text"
                aria-label="Profile accent colour hex"
                maxLength={7}
                value={accentColorInput}
                onChange={(e) => {
                  const raw = e.target.value.toUpperCase();
                  setAccentColorInput(raw.startsWith('#') ? raw : `#${raw}`);
                }}
                onBlur={() => setAccentColorInput(normalizeHex(accentColorInput, '#1D63B8'))}
                className="w-[82px] rounded-lg border border-[#1E242B]/25 bg-[#FFFDF9] px-2 py-1 font-mono text-xs font-bold text-[#1E242B]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {PROFILE_ACCENT_SWATCHES.map((swatch) => {
              const active = normalizeHex(accentColorInput, '#1D63B8') === swatch.hex;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  title={swatch.label}
                  onClick={() => {
                    soundEngine.playOptionSelect();
                    setAccentColorInput(swatch.hex);
                  }}
                  style={{ backgroundColor: swatch.hex }}
                  className={`h-8 w-8 rounded-full border-2 cursor-pointer transition-transform ${
                    active ? 'scale-110 border-[#1E242B] ring-2 ring-white' : 'border-white/80'
                  }`}
                  aria-label={`Select ${swatch.label}`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E242B]/12">
          {mediaNotice ? (
            <span
              className={`text-xs font-semibold ${
                mediaNotice.type === 'ok' ? 'text-[#1E7F6B]' : 'text-[#BE123C]'
              }`}
            >
              {mediaNotice.text}
            </span>
          ) : (
            <span className="text-xs text-[#5B6472]">
              Only safe public profile info (compressed photo, accent colour, badge) is synced across live rooms and P2P matches.
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleSaveLocalMedia()}
            className="paper-btn inline-flex items-center gap-1.5 px-4 py-2 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#FFFDF9] text-xs font-bold cursor-pointer min-h-[42px]"
          >
            <Check className="w-4 h-4" />
            <span>Save Photo &amp; Colour</span>
          </button>
        </div>
      </section>

      {/* Authenticated Account Customization OR Sign-In / Claim Panel */}
      {isAuthenticated ? (
        <section className="paper-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1E242B]/15">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1E242B]">
                Account Avatar &amp; Social Sharing
              </h2>
              <p className="text-xs text-[#4F5965]">
                {isLocalOnlyAccount
                  ? 'Local-Only Mode: Your password is stored as a salted PBKDF2-SHA256 hash on this device only. Local accounts cannot verify your identity across other devices without a trusted authentication server.'
                  : 'Changes sync across devices. Your role and exclusive badge stay bound to your permanent User ID.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveAuthenticatedCustomization} className="space-y-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472] mb-2">
                Profile Emblem Preset
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {AVATAR_PRESET_OPTIONS.map((preset) => {
                  const selected = avatarUrlInput === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playOptionSelect();
                        setAvatarUrlInput(preset.id);
                      }}
                      className={`paper-btn p-2.5 flex items-center gap-2 text-xs font-semibold cursor-pointer ${
                        selected
                          ? 'bg-[#EDE9FE] border-[#6D28D9] text-[#4C1D95]'
                          : 'bg-[#FFFDF9]/30 text-[#1E242B]'
                      }`}
                    >
                      <PlayerAvatar
                        name={profile.name}
                        avatarUrl={preset.id}
                        isFounder={Boolean(profile.isFounder)}
                        size="xs"
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                  Or Custom Avatar HTTPS URL
                </label>
                <input
                  type="url"
                  value={avatarUrlInput.startsWith('preset:') ? '' : avatarUrlInput}
                  onChange={(e) => setAvatarUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#1D63B8]"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                  Instagram Handle
                </label>
                <div className="relative">
                  <Instagram className="w-4 h-4 text-[#BE123C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={40}
                    value={igHandleInput}
                    onChange={(e) => setIgHandleInput(e.target.value)}
                    placeholder="@demo_handle_x9"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#1D63B8]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                  Instagram Profile Link (https://www.instagram.com/...)
                </label>
                <input
                  type="url"
                  value={igUrlInput}
                  onChange={(e) => setIgUrlInput(e.target.value)}
                  placeholder="https://www.instagram.com/demo_profile_x9/"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#1D63B8]"
                />
              </div>

              <label className="paper-card-soft px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm font-semibold text-[#1E242B]">
                  Show Instagram on Public Profile
                </span>
                <input
                  type="checkbox"
                  checked={igVisibleInput}
                  onChange={(e) => {
                    soundEngine.playToggle(e.target.checked);
                    setIgVisibleInput(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#6D28D9] cursor-pointer"
                />
              </label>
            </div>

            {profileMsg && (
              <div
                className={`text-xs font-semibold px-3.5 py-2 rounded-lg border ${
                  profileMsg.type === 'ok'
                    ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                    : 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="paper-btn px-5 py-2.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              {profileSaving ? 'Saving...' : 'Save Account Customization'}
            </button>
          </form>
        </section>
      ) : (
        <section className="paper-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E242B]/15">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1E242B]">
                Account Sign-In &amp; Founder Verification
              </h2>
              <p className="text-xs text-[#4F5965]">
                Sign in with an existing account or create a player account. When no authentication server is reachable, accounts are saved securely in local-only mode on this device using PBKDF2-SHA256 hashing (no plaintext passwords; cannot sync across devices).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => {
                  soundEngine.playOptionSelect();
                  setAuthTab('login');
                  setAuthStatus(null);
                }}
                className={`paper-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  authTab === 'login' ? 'bg-[#1D63B8] text-[#FFFDF9]' : 'bg-[#FFFDF9]/30 text-[#1E242B]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => {
                  soundEngine.playOptionSelect();
                  setAuthTab('register');
                  setAuthStatus(null);
                }}
                className={`paper-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  authTab === 'register' ? 'bg-[#1E7F6B] text-[#FFFDF9]' : 'bg-[#FFFDF9]/30 text-[#1E242B]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
              {!founderBootstrap.founderClaimed && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    soundEngine.playOptionSelect();
                    setAuthTab('claim');
                    setAuthStatus(null);
                  }}
                  className={`paper-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    authTab === 'claim' ? 'bg-[#6D28D9] text-[#FFFDF9]' : 'bg-[#FFFDF9]/30 text-[#4C1D95]'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Verify Founder</span>
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} aria-busy={authBusy} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                {authTab === 'claim' ? 'Authorized Founder Email' : 'Email Address'}
              </label>
              <input
                type="email"
                required
                disabled={authBusy}
                autoComplete="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="DEMO-7XQ9-KP42@example.invalid"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#1D63B8] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                {authTab === 'login' ? 'Password' : 'Password (8+ characters)'}
              </label>
              <input
                type="password"
                required
                disabled={authBusy}
                minLength={authTab === 'login' ? 1 : 8}
                maxLength={128}
                autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="EXAMPLE-NOT-A-REAL-PASSWORD"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#1D63B8] disabled:opacity-60"
              />
            </div>

            {(authTab === 'register' || authTab === 'claim') && (
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  maxLength={40}
                  disabled={authBusy}
                  value={authDisplayName}
                  onChange={(e) => setAuthDisplayName(e.target.value)}
                  placeholder={authTab === 'claim' ? 'DEMO-FOUNDER-00' : 'DEMO-HERO-42'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#1D63B8] disabled:opacity-60"
                />
              </div>
            )}

            {authTab === 'claim' && founderBootstrap.requiresClaimSecret && (
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                  Server Verification Key
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#6D28D9] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    disabled={authBusy}
                    value={authClaimSecret}
                    onChange={(e) => setAuthClaimSecret(e.target.value)}
                    placeholder="DEMO-KEY-9QX2"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FFFDF9]/30 border border-[#1E242B]/45 text-sm text-[#1E242B] focus:outline-none focus:border-[#6D28D9] disabled:opacity-60"
                  />
                </div>
              </div>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
              {authStatus ? (
                <span
                  role={authStatus.type === 'err' ? 'alert' : 'status'}
                  aria-live="polite"
                  className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${
                    authStatus.type === 'ok'
                      ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                      : 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
                  }`}
                >
                  {authStatus.text}
                </span>
              ) : (
                <span className="text-xs text-[#5B6472]">
                  {authTab === 'claim'
                    ? 'One-time server check assigns the permanent DEMON CASTLE FOUNDER role.'
                    : 'Your guest stats and badges stay strictly isolated by role.'}
                </span>
              )}

              <button
                type="submit"
                disabled={authBusy}
                aria-busy={authBusy}
                className={`paper-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px] disabled:opacity-75 disabled:cursor-not-allowed ${
                  authTab === 'claim'
                    ? 'bg-[#6D28D9] hover:bg-[#5B21B6]'
                    : authTab === 'register'
                      ? 'bg-[#1E7F6B] hover:bg-[#176455]'
                      : 'bg-[#1D63B8] hover:bg-[#175197]'
                }`}
              >
                {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {authBusy
                    ? 'Verifying...'
                    : authTab === 'claim'
                      ? 'Verify & Claim Founder Account'
                      : authTab === 'register'
                        ? 'Create Player Account'
                        : 'Sign In'}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Public Founder Profile Showcase rendered outside animate-paper-settle below for maximum sharpness */}

      {/* Latest Games Played */}
      <section className="paper-card p-6">
        <h2 className="font-display text-2xl font-bold text-[#1E242B] pb-3 border-b border-[#1E242B]/15">
          Latest Games Played
        </h2>
        {recentMatches.length === 0 ? (
          <p className="text-sm text-[#5B6472] py-6">No completed matches yet.</p>
        ) : (
          <div className="divide-y divide-[#1E242B]/12 mt-2">
            {recentMatches.slice(0, 6).map((m) => {
              const title = GAME_CATALOG.find((g) => g.id === m.gameId)?.title || m.gameId;
              const isOpponentFounder =
                m.player1Id === profile.id ? m.player2IsFounder : m.player1IsFounder;
              return (
                <div key={m.id} className="py-3 flex items-center justify-between text-sm gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#1E242B]">{title}</span>
                    <span className="text-[#5B6472]">
                      vs {m.player1Id === profile.id ? m.player2Name : m.player1Name}
                    </span>
                    {isOpponentFounder && <FounderBadge size="xs" compact />}
                  </div>
                  <div className="font-display text-lg font-bold tabular-nums text-[#1E242B]">
                    {m.player1Score} – {m.player2Score}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>

      {/* Public Founder Profile Showcase rendered outside transform/blur containers */}
      <FounderProfileCard founder={publicFounder} animationsEnabled={animationsEnabled} />
    </div>
  );
}
