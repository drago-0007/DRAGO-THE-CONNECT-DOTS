import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Crown,
  ExternalLink,
  Gem,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  VIP_BADGE_LABEL,
  type PlayerProfile,
  type PublicFounderProfile,
} from '../../shared/types.ts';
import { authFetchJson } from '../utils/authClient.ts';
import { soundEngine } from '../utils/sound.ts';
import {
  clearActiveVipSession,
  loadActiveVipSession,
  loadConfiguredVipPasses,
  registerLocalVipPass,
  removeLocalVipPass,
  verifyLocalVipClaim,
  type StoredVipCredential,
  type StoredVipSession,
} from '../utils/vipAuth.ts';
import { FounderBadge } from './FounderBadge.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { FLOATING_INSTAGRAM_URL, FLOATING_INSTAGRAM_USERNAME } from './LivingNotebookBackground.tsx';

interface FounderVipViewProps {
  authToken: string | null;
  profile: PlayerProfile | null;
  publicFounder: PublicFounderProfile | null;
  onGoToProfile: () => void;
  onOpenAppearance?: () => void;
  onVipSessionChange?: (session: StoredVipSession | null) => void;
}

type LoungeTab = 'founder' | 'vip';

interface VerificationState {
  status: 'idle' | 'checking' | 'verified' | 'denied';
  account: PlayerProfile | null;
  error: string | null;
}

export function FounderVipView({
  authToken,
  profile,
  publicFounder,
  onGoToProfile,
  onOpenAppearance,
  onVipSessionChange,
}: FounderVipViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<LoungeTab>('founder');
  const [verification, setVerification] = useState<VerificationState>({
    status: authToken ? 'checking' : 'denied',
    account: null,
    error: authToken ? null : 'Sign in with a verified Founder account to unlock this chamber.',
  });

  // VIP Claim state (separate VIP page/tab)
  const [vipSession, setVipSession] = useState<StoredVipSession | null>(() => loadActiveVipSession());
  const [vipIdInput, setVipIdInput] = useState('');
  const [vipPasswordInput, setVipPasswordInput] = useState('');
  const [vipBusy, setVipBusy] = useState(false);
  const [vipMessage, setVipMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Founder-only VIP pass issuer state (salted PBKDF2-SHA256 — zero plaintext stored)
  const [configuredPasses, setConfiguredPasses] = useState<StoredVipCredential[]>(() =>
    loadConfiguredVipPasses()
  );
  const [newPassId, setNewPassId] = useState('');
  const [newPassPw, setNewPassPw] = useState('');
  const [newPassLabel, setNewPassLabel] = useState('');
  const [issuerMsg, setIssuerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!authToken) {
      setVerification({
        status: 'denied',
        account: null,
        error: 'Sign in required. Ordinary guest sessions cannot access private Founder chambers.',
      });
      return;
    }

    setVerification({ status: 'checking', account: null, error: null });
    void authFetchJson<{ account?: PlayerProfile }>('/api/auth/me', {
      bearerToken: authToken,
    }).then((res) => {
      if (cancelled) return;
      if (!res.ok || !res.data?.account) {
        setVerification({
          status: 'denied',
          account: null,
          error: res.ok
            ? 'Server did not return a verified account.'
            : res.error || 'Session verification failed.',
        });
        return;
      }
      setVerification({
        status: 'verified',
        account: res.data.account,
        error: null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const verifiedAccount = verification.status === 'verified' ? verification.account : null;
  const isServerVerifiedFounder = Boolean(
    verifiedAccount &&
      verifiedAccount.isFounder === true &&
      verifiedAccount.accountRole === 'founder'
  );
  const hasVipAccess = isServerVerifiedFounder || Boolean(vipSession);

  const handleVipClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vipBusy) return;
    setVipBusy(true);
    setVipMessage(null);
    try {
      const res = await verifyLocalVipClaim({
        vipId: vipIdInput,
        vipPassword: vipPasswordInput,
      });
      if (!res.ok) {
        soundEngine.playSoftFail();
        setVipMessage({ type: 'err', text: res.error });
        return;
      }
      setVipSession(res.session);
      setVipPasswordInput('');
      onVipSessionChange?.(res.session);
      soundEngine.playSuccess();
      setVipMessage({
        type: 'ok',
        text: `VIP ID ${res.session.vipId} verified! ${VIP_BADGE_LABEL} unlocked on this device.`,
      });
    } catch {
      soundEngine.playSoftFail();
      setVipMessage({ type: 'err', text: 'Could not verify VIP credentials. Please try again.' });
    } finally {
      setVipBusy(false);
    }
  };

  const handleSignOutVip = () => {
    clearActiveVipSession();
    setVipSession(null);
    onVipSessionChange?.(null);
    soundEngine.playMenuClose();
    setVipMessage(null);
  };

  const handleIssueVipPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isServerVerifiedFounder) return;
    setIssuerMsg(null);
    const res = await registerLocalVipPass({
      vipId: newPassId,
      vipPassword: newPassPw,
      label: newPassLabel,
    });
    if (!res.ok) {
      soundEngine.playSoftFail();
      setIssuerMsg({ type: 'err', text: res.error });
      return;
    }
    setConfiguredPasses(loadConfiguredVipPasses());
    setNewPassId('');
    setNewPassPw('');
    setNewPassLabel('');
    soundEngine.playSuccess();
    setIssuerMsg({
      type: 'ok',
      text: 'VIP pass hashed (PBKDF2-SHA256) and stored locally without saving the password.',
    });
  };

  const handleDeleteVipPass = (vipId: string) => {
    if (!isServerVerifiedFounder) return;
    const next = removeLocalVipPass(vipId);
    setConfiguredPasses(next);
    if (vipSession?.vipId === vipId) {
      clearActiveVipSession();
      setVipSession(null);
      onVipSessionChange?.(null);
    }
    soundEngine.playOptionSelect();
  };

  return (
    <div className="space-y-6 animate-paper-settle">
      <section className="paper-card fantasy-glow-border p-5 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F59E0B]/25 via-[#6D28D9]/25 to-[#BE123C]/20 border border-[#B4690E]/50 shadow-[0_0_18px_rgba(245,158,11,0.22)]">
              <Crown className="w-6 h-6 text-[#6D28D9]" />
            </span>
            <div>
              <h1 className="font-crest text-2xl sm:text-3xl font-bold text-[#1E242B] tracking-wider">
                Demon Castle Vault
              </h1>
              <p className="text-xs sm:text-sm text-[#4F5965]">
                Private Founder Chamber &amp; Separate VIP Claim Sanctuary.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#1E242B]/15 bg-[#FFFDF9]/30 p-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playTabSwitch();
                setActiveSubTab('founder');
              }}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeSubTab === 'founder'
                  ? 'bg-[#6D28D9] text-[#FFFDF9] shadow-sm'
                  : 'text-[#3B4452] hover:bg-[#FFFDF9]/45'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Private Founder</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTabSwitch();
                setActiveSubTab('vip');
              }}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeSubTab === 'vip'
                  ? 'bg-[#B4690E] text-[#FFFDF9] shadow-sm'
                  : 'text-[#3B4452] hover:bg-[#FFFDF9]/45'
              }`}
            >
              <Gem className="w-3.5 h-3.5" />
              <span>VIP Claim</span>
            </button>
          </div>
        </div>

        {activeSubTab === 'founder' ? (
          verification.status === 'checking' ? (
            <div className="paper-card-soft p-8 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#6D28D9]" />
              <p className="text-sm font-semibold text-[#1E242B]">
                Verifying account authorization with server…
              </p>
            </div>
          ) : isServerVerifiedFounder && verifiedAccount ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#D97706]/55 bg-gradient-to-br from-[#FEF3C7]/45 via-[#EDE9FE]/45 to-[#FFFDF9]/55 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <PlayerAvatar
                      name={verifiedAccount.name}
                      avatarUrl={profile?.avatarUrl || verifiedAccount.avatarUrl}
                      avatarColor={verifiedAccount.avatarColor}
                      profileAccentColor={profile?.profileAccentColor}
                      isFounder
                      eager
                      size="md"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-crest text-xl sm:text-2xl font-bold text-[#1E242B]">
                          {verifiedAccount.name}
                        </h2>
                        <FounderBadge label={verifiedAccount.founderBadge} size="md" />
                      </div>
                      <p className="text-xs font-mono text-[#4C1D95] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Server-Verified Founder · Role: {verifiedAccount.accountRole}</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="paper-card-soft p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                      Permanent User ID
                    </div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-[#1E242B] mt-1 break-all">
                      {verifiedAccount.userId || verifiedAccount.id}
                    </div>
                  </div>
                  <div className="paper-card-soft p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                      Founder Verified On
                    </div>
                    <div className="text-sm font-bold text-[#1E242B] mt-1">
                      {verifiedAccount.founderAssignedAt
                        ? new Date(verifiedAccount.founderAssignedAt).toLocaleDateString()
                        : 'Verified'}
                    </div>
                  </div>
                  <div className="paper-card-soft p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                      Lifetime Record
                    </div>
                    <div className="font-display text-xl font-bold text-[#1E7F6B] tabular-nums mt-0.5">
                      {verifiedAccount.wins}W · {verifiedAccount.losses}L · {verifiedAccount.draws}D
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E242B]/12">
                  <a
                    href={verifiedAccount.instagramUrl || FLOATING_INSTAGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#BE123C] hover:underline"
                  >
                    <span>@{verifiedAccount.instagramUsername || FLOATING_INSTAGRAM_USERNAME}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenAppearance && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playMenuOpen();
                          onOpenAppearance();
                        }}
                        className="paper-btn px-4 py-2 bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Effects &amp; Appearance</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onGoToProfile();
                      }}
                      className="paper-btn px-4 py-2 bg-[#6D28D9] text-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Manage Founder Profile</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Founder-Only VIP Pass Issuer */}
              <div className="paper-card-soft p-5 space-y-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#1E242B]">
                    Configure Local VIP Pass Credentials
                  </h3>
                  <p className="text-xs text-[#4F5965]">
                    No default VIP passwords are hardcoded in public source. Issue numeric VIP credentials here — each password is stored strictly as a salted PBKDF2-SHA256 hash.
                  </p>
                </div>

                <form onSubmit={handleIssueVipPass} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={9}
                    required
                    value={newPassId}
                    onChange={(e) => setNewPassId(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="DEMO-ID (1–9 digits)"
                    aria-label="New VIP ID"
                    className="px-3 py-2.5 rounded-xl bg-[#FFFDF9]/75 border border-[#1E242B]/35 font-mono text-sm text-[#1E242B]"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    required
                    value={newPassPw}
                    onChange={(e) => setNewPassPw(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="DEMO-PIN (1–8 digits)"
                    aria-label="New VIP Password"
                    className="px-3 py-2.5 rounded-xl bg-[#FFFDF9]/75 border border-[#1E242B]/35 font-mono text-sm text-[#1E242B]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={24}
                      value={newPassLabel}
                      onChange={(e) => setNewPassLabel(e.target.value)}
                      placeholder="Label (optional)"
                      aria-label="VIP Label"
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#FFFDF9]/75 border border-[#1E242B]/35 text-sm text-[#1E242B]"
                    />
                    <button
                      type="submit"
                      className="paper-btn px-3.5 py-2.5 bg-[#B4690E] text-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add</span>
                    </button>
                  </div>
                </form>

                {issuerMsg && (
                  <p
                    className={`text-xs font-semibold ${
                      issuerMsg.type === 'ok' ? 'text-[#1E7F6B]' : 'text-[#BE123C]'
                    }`}
                  >
                    {issuerMsg.text}
                  </p>
                )}

                {configuredPasses.length > 0 && (
                  <div className="divide-y divide-[#1E242B]/12 border-t border-[#1E242B]/12 pt-2">
                    {configuredPasses.map((pass) => (
                      <div key={pass.vipId} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="font-mono font-bold text-[#1E242B]">
                          VIP #{pass.vipId}{' '}
                          {pass.label && <span className="font-sans font-normal text-[#5B6472]">· {pass.label}</span>}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteVipPass(pass.vipId)}
                          className="text-[#BE123C] hover:underline inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#BE123C]/35 bg-[#FFFDF9]/50 p-6 sm:p-8 text-center space-y-4">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCE7F3] border border-[#BE123C]/40 text-[#BE123C]">
                <Lock className="w-6 h-6" />
              </span>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-crest text-xl font-bold text-[#1E242B]">
                  Founder Chamber Locked
                </h2>
                <p className="text-xs sm:text-sm text-[#4F5965] leading-relaxed">
                  This private page is restricted to the single server-verified{' '}
                  <strong>DEMON CASTLE FOUNDER</strong> account.{' '}
                  {verification.error || 'Ordinary players cannot access or self-assign Founder privileges.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onGoToProfile();
                }}
                className="paper-btn inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-bold cursor-pointer min-h-[44px]"
              >
                <span>Open Account Sign-In</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )
        ) : hasVipAccess ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#B4690E]/55 bg-gradient-to-br from-[#FEF3C7]/55 via-[#FFFDF9]/60 to-[#EDE9FE]/40 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-[#B4690E]" />
                  <h2 className="font-crest text-xl sm:text-2xl font-bold text-[#1E242B]">
                    Demon Castle VIP Sanctuary
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#B4690E]/55 bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-bold text-[#92400E]">
                  {VIP_BADGE_LABEL}
                </span>
              </div>
              <p className="text-sm text-[#3B4452] leading-relaxed">
                {isServerVerifiedFounder && verifiedAccount
                  ? `Founder-verified VIP access granted for ${verifiedAccount.name}.`
                  : `VIP pass #${vipSession?.vipId} verified on this device. Your VIP badge and profile accent sync to opponents in Direct P2P matches.`}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#3B4452]">
                <div className="paper-card-soft p-3.5 space-y-1">
                  <div className="font-bold text-[#1E242B]">Royal Emblem Identity</div>
                  <p>Exclusive VIP badge, custom gallery photo, and accent ring synced safely over P2P.</p>
                </div>
                <div className="paper-card-soft p-3.5 space-y-1">
                  <div className="font-bold text-[#1E242B]">Zero Credential Sharing</div>
                  <p>Only safe public profile flags are shared in matches — never IDs or passwords.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                {onOpenAppearance && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playMenuOpen();
                      onOpenAppearance();
                    }}
                    className="paper-btn px-4 py-2 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Customize VIP Effects</span>
                  </button>
                )}
                {vipSession && !isServerVerifiedFounder && (
                  <button
                    type="button"
                    onClick={handleSignOutVip}
                    className="paper-btn px-4 py-2 bg-[#FFFDF9]/60 hover:bg-[#FCE7F3] text-[#BE123C] text-xs font-bold cursor-pointer"
                  >
                    Sign Out VIP Pass
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#B4690E]/45 bg-[#FFFDF9]/65 p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FEF3C7] border border-[#B4690E]/45 text-[#B4690E]">
                  <Gem className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="font-crest text-xl font-bold text-[#1E242B]">
                    Claim VIP Membership
                  </h2>
                  <p className="text-xs sm:text-sm text-[#4F5965] leading-relaxed">
                    Enter your numeric <strong>VIP ID (1–9 digits)</strong> and{' '}
                    <strong>VIP Password (1–8 digits)</strong> to verify and unlock VIP identity.
                  </p>
                </div>
              </div>

              <form onSubmit={handleVipClaimSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                    VIP ID (1–9 digits)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={9}
                    required
                    disabled={vipBusy}
                    value={vipIdInput}
                    onChange={(e) => setVipIdInput(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="DEMO-ID (1–9 digits)"
                    aria-label="VIP ID"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#1E242B]/40 font-mono text-sm text-[#1E242B] focus:outline-none focus:border-[#B4690E]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#5B6472] block mb-1">
                    VIP Password (1–8 digits)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#B4690E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      required
                      disabled={vipBusy}
                      value={vipPasswordInput}
                      onChange={(e) =>
                        setVipPasswordInput(e.target.value.replace(/\D/g, '').slice(0, 8))
                      }
                      placeholder="DEMO-PIN (1–8 digits)"
                      aria-label="VIP Password"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#1E242B]/40 font-mono text-sm text-[#1E242B] focus:outline-none focus:border-[#B4690E]"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                  {vipMessage ? (
                    <span
                      role={vipMessage.type === 'err' ? 'alert' : 'status'}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${
                        vipMessage.type === 'ok'
                          ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                          : 'bg-[#FCE7F3] border-[#BE123C] text-[#BE123C]'
                      }`}
                    >
                      {vipMessage.text}
                    </span>
                  ) : (
                    <span className="text-xs text-[#5B6472]">
                      Both VIP ID and VIP Password are validated before unlocking VIP.
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={vipBusy}
                    className="paper-btn inline-flex items-center gap-2 px-5 py-2.5 bg-[#B4690E] hover:bg-[#92400E] text-[#FFFDF9] text-sm font-bold cursor-pointer min-h-[44px]"
                  >
                    {vipBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Claim VIP</span>
                  </button>
                </div>
              </form>

              <div className="flex items-start gap-2.5 rounded-xl border border-amber-600/30 bg-[#FEF3C7]/45 p-3 text-[11px] leading-relaxed text-[#78350F]">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                <p>
                  <strong>Security Notice:</strong> No default VIP passwords are hardcoded in public frontend source code. In serverless offline mode, local credential checks protect casual access only and cannot enforce strong cross-device security without a trusted backend server.
                </p>
              </div>
              {publicFounder && (
                <p className="text-xs text-[#6D28D9] font-semibold">
                  Realm Founder: {publicFounder.displayName} ({publicFounder.founderBadge})
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
