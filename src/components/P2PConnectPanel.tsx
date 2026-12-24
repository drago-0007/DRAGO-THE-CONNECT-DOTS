import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Globe,
  Info,
  Loader2,
  QrCode,
  RefreshCw,
  ScanLine,
  Share2,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react';
import { GAME_CATALOG, type DotsSize, type GameId, type RoomOptions } from '../../shared/types.ts';
import type { P2PIceDiagnostics, P2PNetworkMode } from '../utils/p2pIce.ts';
import {
  decodeOfferCode,
  generateP2PRoomCode,
  generateReconnectKey,
  type P2POfferPayload,
  type P2PPeerInfo,
} from '../utils/p2pSignal.ts';
import type { P2PConnectionState } from '../utils/p2pTransport.ts';
import { soundEngine } from '../utils/sound.ts';
import { QrScannerModal } from './QrScannerModal.tsx';

export function formatP2PConnectionLabel(state: P2PConnectionState): string {
  switch (state) {
    case 'gathering':
      return 'Creating Room';
    case 'waiting-answer':
      return 'Waiting for Player';
    case 'connecting':
      return 'Connecting';
    case 'connected':
      return 'Connected';
    case 'reconnecting':
      return 'Reconnecting';
    case 'failed':
    case 'disconnected':
      return 'Connection Failed';
    default:
      return 'Ready — Create or Join Room';
  }
}

export interface P2PHostOfferRequest {
  gameId: GameId;
  roomCode: string;
  reconnectKey: string;
  mode: P2PNetworkMode;
  options: RoomOptions;
  isReconnect?: boolean;
}

export interface P2PConnectPanelProps {
  localPeer: P2PPeerInfo;
  connectionState: P2PConnectionState;
  connectionDetail: string | null;
  diagnostics: P2PIceDiagnostics | null;
  defaultGameId?: GameId;
  initialRole?: 'host' | 'join';
  reconnectContext?: {
    role: 'host' | 'join';
    roomCode: string;
    reconnectKey: string;
    gameId: GameId;
    mode: P2PNetworkMode;
    options: RoomOptions;
  } | null;
  onCreateOffer: (
    req: P2PHostOfferRequest
  ) => Promise<{ ok: true; code: string; diagnostics: P2PIceDiagnostics } | { ok: false; error: string }>;
  onApplyAnswer: (answerCode: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onAcceptOffer: (
    offerCode: string
  ) => Promise<
    | { ok: true; code: string; offer: P2POfferPayload; diagnostics: P2PIceDiagnostics }
    | { ok: false; error: string }
  >;
  onCancel?: () => void;
  onClose?: () => void;
}

const MAX_QR_SAFE_CHARS = 2650;

export const P2PConnectPanel: React.FC<P2PConnectPanelProps> = ({
  connectionState,
  connectionDetail,
  diagnostics,
  defaultGameId = 'dotsandboxes',
  initialRole,
  reconnectContext = null,
  onCreateOffer,
  onApplyAnswer,
  onAcceptOffer,
  onCancel,
  onClose,
}) => {
  const [role, setRole] = useState<'host' | 'join'>(reconnectContext?.role ?? initialRole ?? 'host');
  const [gameId, setGameId] = useState<GameId>(reconnectContext?.gameId ?? defaultGameId);
  const [dotsSize, setDotsSize] = useState<DotsSize>(reconnectContext?.options.dotsSize ?? 50);
  const [memorySize, setMemorySize] = useState<16 | 24>(reconnectContext?.options.memorySize ?? 16);
  const [mode, setMode] = useState<P2PNetworkMode>(reconnectContext?.mode ?? 'internet');

  const [roomCode, setRoomCode] = useState<string>(reconnectContext?.roomCode ?? '');
  const [offerCode, setOfferCode] = useState('');
  const [offerQrUrl, setOfferQrUrl] = useState<string | null>(null);
  const [offerQrTooLarge, setOfferQrTooLarge] = useState(false);

  const [answerInput, setAnswerInput] = useState('');
  const [joinOfferInput, setJoinOfferInput] = useState('');
  const [acceptedOfferMeta, setAcceptedOfferMeta] = useState<P2POfferPayload | null>(null);
  const [replyAnswerCode, setReplyAnswerCode] = useState('');
  const [replyQrUrl, setReplyQrUrl] = useState<string | null>(null);
  const [replyQrTooLarge, setReplyQrTooLarge] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'offer' | 'answer' | 'roomCode' | null>(null);
  const [guestCodeInput, setGuestCodeInput] = useState('');
  const [guestCodeNotice, setGuestCodeNotice] = useState<string | null>(null);
  const [scannerTarget, setScannerTarget] = useState<'offer' | 'answer' | null>(null);
  const [showNetworkOptions, setShowNetworkOptions] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isReconnect = Boolean(reconnectContext);

  useEffect(() => {
    if (!reconnectContext && defaultGameId) {
      setGameId(defaultGameId);
    }
  }, [defaultGameId, reconnectContext]);

  useEffect(() => {
    if (
      diagnostics?.natType === 'symmetric-suspected' ||
      diagnostics?.natType === 'stun-blocked'
    ) {
      setShowNetworkOptions(true);
    }
  }, [diagnostics?.natType]);

  const renderQr = useCallback(async (text: string): Promise<{ url: string | null; tooLarge: boolean }> => {
    if (!text) return { url: null, tooLarge: false };
    if (text.length > MAX_QR_SAFE_CHARS) {
      return { url: null, tooLarge: true };
    }
    try {
      const url = await QRCode.toDataURL(text, {
        errorCorrectionLevel: 'L',
        margin: 2,
        width: 320,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      return { url, tooLarge: false };
    } catch {
      return { url: null, tooLarge: true };
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!offerCode) {
      setOfferQrUrl(null);
      setOfferQrTooLarge(false);
      return;
    }
    void renderQr(offerCode).then((res) => {
      if (!active) return;
      setOfferQrUrl(res.url);
      setOfferQrTooLarge(res.tooLarge);
    });
    return () => {
      active = false;
    };
  }, [offerCode, renderQr]);

  useEffect(() => {
    let active = true;
    if (!replyAnswerCode) {
      setReplyQrUrl(null);
      setReplyQrTooLarge(false);
      return;
    }
    void renderQr(replyAnswerCode).then((res) => {
      if (!active) return;
      setReplyQrUrl(res.url);
      setReplyQrTooLarge(res.tooLarge);
    });
    return () => {
      active = false;
    };
  }, [replyAnswerCode, renderQr]);

  const handleCopy = async (value: string, field: 'offer' | 'answer' | 'roomCode') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      soundEngine.playUiClick();
      setCopiedField(field);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setError('Clipboard access blocked. Long-press/select the code box to copy manually.');
    }
  };

  const handleShare = async (value: string, label: string, field: 'offer' | 'answer' | 'roomCode' = 'offer') => {
    if (!value) return;
    soundEngine.playUiClick();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `THE CONNECT DOTS — ${label}`,
          text: value,
        });
        return;
      } catch {
        // User canceled share sheet; ignore
        return;
      }
    }
    await handleCopy(value, field);
  };

  const handleGenerateOffer = async () => {
    soundEngine.playUiClick();
    setError(null);
    setBusy(true);
    setAnswerInput('');
    try {
      const nextRoomCode = reconnectContext?.roomCode || generateP2PRoomCode();
      const nextKey = reconnectContext?.reconnectKey || generateReconnectKey();
      const opts: RoomOptions = {
        dotsSize,
        memorySize,
        vsBot: false,
      };
      const res = await onCreateOffer({
        gameId: reconnectContext?.gameId ?? gameId,
        roomCode: nextRoomCode,
        reconnectKey: nextKey,
        mode,
        options: opts,
        isReconnect,
      });
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
        return;
      }
      setRoomCode(nextRoomCode);
      setOfferCode(res.code);
      soundEngine.playSuccess();
    } catch (err) {
      soundEngine.playError();
      setError(err instanceof Error ? err.message : 'Failed to generate Invite Offer.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectAnswer = async (codeOverride?: string) => {
    const raw = (codeOverride ?? answerInput).trim();
    if (!raw) {
      setError('Paste or scan your friend’s DCA1: Reply Answer code first.');
      return;
    }
    soundEngine.playUiClick();
    setError(null);
    setBusy(true);
    try {
      const res = await onApplyAnswer(raw);
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
        return;
      }
      soundEngine.playNotification();
    } catch (err) {
      soundEngine.playError();
      setError(err instanceof Error ? err.message : 'Failed to apply Reply Answer code.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptOffer = async (codeOverride?: string) => {
    const raw = (codeOverride ?? joinOfferInput).trim();
    if (!raw) {
      setError('Paste or scan the Host’s DCO1: Invite Offer code first.');
      return;
    }
    const preview = decodeOfferCode(raw);
    if (!preview.ok) {
      soundEngine.playError();
      setError(preview.error);
      return;
    }
    soundEngine.playUiClick();
    setError(null);
    setBusy(true);
    try {
      const res = await onAcceptOffer(raw);
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
        return;
      }
      setAcceptedOfferMeta(res.offer);
      setRoomCode(res.offer.r);
      setReplyAnswerCode(res.code);
      soundEngine.playSuccess();
    } catch (err) {
      soundEngine.playError();
      setError(err instanceof Error ? err.message : 'Failed to generate Reply Answer code.');
    } finally {
      setBusy(false);
    }
  };

  const selectedGame = GAME_CATALOG.find((g) => g.id === (reconnectContext?.gameId ?? gameId));

  const statusTone =
    connectionState === 'connected'
      ? 'border-emerald-400/50 bg-emerald-950/90 text-emerald-100'
      : connectionState === 'failed' || connectionState === 'disconnected'
        ? 'border-rose-400/55 bg-rose-950/90 text-rose-100'
        : connectionState === 'connecting' ||
            connectionState === 'gathering' ||
            connectionState === 'reconnecting'
          ? 'border-amber-400/55 bg-amber-950/90 text-amber-100'
          : 'border-sky-400/45 bg-sky-950/85 text-sky-100';

  const statusLabel = formatP2PConnectionLabel(connectionState);

  const renderDiagnosticsBanner = (diag: P2PIceDiagnostics | null) => {
    if (!diag) return null;
    const isWarn = diag.natType === 'symmetric-suspected' || diag.natType === 'stun-blocked';
    return (
      <div
        className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
          isWarn
            ? 'border-amber-400/55 bg-amber-950/90 text-amber-100'
            : 'border-emerald-400/45 bg-emerald-950/85 text-emerald-100'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isWarn ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          )}
          <div className="space-y-1">
            <p className="font-semibold text-white">{diag.summary}</p>
            {diag.warning && <p className="text-[11px] text-slate-200">{diag.warning}</p>}
            {diag.recommendation && (
              <p className="text-[11px] font-medium text-amber-200">{diag.recommendation}</p>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-white/15 bg-[#0B1220]/[0.96] p-4 text-slate-100 shadow-[0_24px_70px_rgba(2,6,23,0.82)] sm:p-6">
      {/* Subtle inner top specular rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/40 to-transparent"
      />

      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-950/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              Zero Server · No TURN · Direct WebRTC
            </span>
            {roomCode && (
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/45 bg-sky-950/90 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-200">
                Room {roomCode}
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white">
            {isReconnect ? 'Reconnect Direct P2P Match' : 'Direct P2P Multiplayer'}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
            {isReconnect
              ? 'Exchange a fresh QR or copy code to resume your exact live board and scores.'
              : 'Connect two phones or browsers directly over Wi-Fi LAN or the internet using QR codes or copyable codes.'}
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playBackNav();
              onClose();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#1B2742] text-slate-100 transition hover:bg-[#26375A] cursor-pointer"
            aria-label="Close P2P panel"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Live status strip */}
      <div className={`mb-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${statusTone}`}>
        {connectionState === 'gathering' ||
        connectionState === 'connecting' ||
        connectionState === 'reconnecting' ? (
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
        ) : connectionState === 'failed' || connectionState === 'disconnected' ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <QrCode className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-white">
            {statusLabel}
            {role === 'host' && connectionState === 'connected' ? ' — Guest Joined' : ''}
          </div>
          {connectionDetail && <p className="mt-0.5 text-[11px] text-slate-200">{connectionDetail}</p>}
        </div>
      </div>

      {/* Create Room / Join Room switcher (roles are assigned automatically) */}
      {!isReconnect && (
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-white/15 bg-[#070B14] p-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTabSwitch();
              setError(null);
              setRole('host');
            }}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-bold transition cursor-pointer ${
              role === 'host'
                ? 'border border-sky-400/60 bg-gradient-to-r from-[#2563EB] to-[#6D28D9] text-white shadow-[0_6px_18px_rgba(37,99,235,0.4)]'
                : 'border border-transparent bg-[#111A2E] text-slate-300 hover:bg-[#192642] hover:text-white'
            }`}
          >
            Create Room
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTabSwitch();
              setError(null);
              setRole('join');
            }}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-bold transition cursor-pointer ${
              role === 'join'
                ? 'border border-emerald-400/60 bg-gradient-to-r from-[#059669] to-[#0D9488] text-white shadow-[0_6px_18px_rgba(5,150,105,0.4)]'
                : 'border border-transparent bg-[#111A2E] text-slate-300 hover:bg-[#192642] hover:text-white'
            }`}
          >
            Join Room
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/60 bg-rose-950/90 p-3 text-xs text-rose-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <p className="leading-relaxed">{error}</p>
        </div>
      )}

      {role === 'host' ? (
        <div className="space-y-4">
          {!isReconnect && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Game
                </span>
                <select
                  value={gameId}
                  onChange={(e) => {
                    soundEngine.playUiClick();
                    setGameId(e.target.value as GameId);
                    setOfferCode('');
                    setAnswerInput('');
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#141E33] px-3 py-2.5 text-sm font-semibold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                >
                  {GAME_CATALOG.map((g) => (
                    <option key={g.id} value={g.id} className="bg-[#0F172A] text-white">
                      {g.title}
                    </option>
                  ))}
                </select>
              </label>

              {gameId === 'dotsandboxes' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                    Grid Size
                  </span>
                  <select
                    value={dotsSize}
                    onChange={(e) => {
                      soundEngine.playUiClick();
                      setDotsSize(Number(e.target.value) as DotsSize);
                      setOfferCode('');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#141E33] px-3 py-2.5 text-sm font-semibold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                  >
                    <option value={50} className="bg-[#0F172A] text-white">
                      50 Dots (10×5)
                    </option>
                    <option value={100} className="bg-[#0F172A] text-white">
                      100 Dots (10×10)
                    </option>
                    <option value={150} className="bg-[#0F172A] text-white">
                      150 Dots (15×10)
                    </option>
                    <option value={200} className="bg-[#0F172A] text-white">
                      200 Dots (20×10)
                    </option>
                    <option value={250} className="bg-[#0F172A] text-white">
                      250 Dots (25×10)
                    </option>
                    <option value={300} className="bg-[#0F172A] text-white">
                      300 Dots (20×15)
                    </option>
                  </select>
                </label>
              )}

              {gameId === 'memory' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                    Card Count
                  </span>
                  <select
                    value={memorySize}
                    onChange={(e) => {
                      soundEngine.playUiClick();
                      setMemorySize(Number(e.target.value) as 16 | 24);
                      setOfferCode('');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#141E33] px-3 py-2.5 text-sm font-semibold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                  >
                    <option value={16} className="bg-[#0F172A] text-white">
                      16 Cards (8 pairs)
                    </option>
                    <option value={24} className="bg-[#0F172A] text-white">
                      24 Cards (12 pairs)
                    </option>
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Collapsible optional network mode (keeps main UX simple) */}
          <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#10192B]">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowNetworkOptions((v) => !v);
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-[#16223A] cursor-pointer"
            >
              <span className="inline-flex min-w-0 items-center gap-2 text-left">
                {mode === 'lan' ? (
                  <Wifi className="h-4 w-4 shrink-0 text-emerald-300" />
                ) : (
                  <Globe className="h-4 w-4 shrink-0 text-sky-300" />
                )}
                <span className="truncate">
                  Network: {mode === 'lan' ? 'Same Wi-Fi / Hotspot' : 'Automatic (Internet P2P)'}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-[#1B2742] px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                Change
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showNetworkOptions ? 'rotate-180' : ''}`}
                />
              </span>
            </button>

            {showNetworkOptions && (
              <div className="grid gap-2.5 border-t border-white/15 bg-[#0C1322] p-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setMode('internet');
                    setOfferCode('');
                  }}
                  className={`flex min-h-[60px] items-start gap-2.5 rounded-2xl border p-3 text-left transition cursor-pointer ${
                    mode === 'internet'
                      ? 'border-sky-400/75 bg-sky-950/90 shadow-md'
                      : 'border-white/15 bg-[#141E33] hover:bg-[#1C2A45]'
                  }`}
                >
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                  <div>
                    <div className="text-sm font-bold text-white">Internet P2P</div>
                    <div className="text-[11px] leading-snug text-slate-300">
                      Direct over internet · No server or TURN relay
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setMode('lan');
                    setOfferCode('');
                  }}
                  className={`flex min-h-[60px] items-start gap-2.5 rounded-2xl border p-3 text-left transition cursor-pointer ${
                    mode === 'lan'
                      ? 'border-emerald-400/75 bg-emerald-950/90 shadow-md'
                      : 'border-white/15 bg-[#141E33] hover:bg-[#1C2A45]'
                  }`}
                >
                  <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <div>
                    <div className="text-sm font-bold text-white">Wi-Fi LAN / Hotspot</div>
                    <div className="text-[11px] leading-snug text-slate-300">
                      Same Wi-Fi or hotspot · Zero external traffic
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerateOffer()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-sky-300/45 bg-gradient-to-r from-[#2563EB] to-[#6D28D9] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_22px_rgba(37,99,235,0.38)] transition hover:from-[#3B82F6] hover:to-[#7C3AED] disabled:opacity-60 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : offerCode ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <QrCode className="h-4 w-4" />
            )}
            <span>
              {offerCode
                ? 'Regenerate Invite QR & Code'
                : `Generate Invite QR & Code (${selectedGame?.title ?? gameId})`}
            </span>
          </button>

          {diagnostics && renderDiagnosticsBanner(diagnostics)}

          {offerCode && (
            <div className="space-y-4 rounded-2xl border border-white/15 bg-[#111A2E] p-3.5 sm:p-4">
              {/* Unique 6-Digit Room Code Card */}
              {roomCode && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-sky-400/40 bg-[#0A1326] px-3.5 py-2.5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      6-Digit Room Code
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-[0.22em] text-white">
                      {roomCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(roomCode, 'roomCode')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2742] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
                    >
                      {copiedField === 'roomCode' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedField === 'roomCode' ? 'Copied' : 'Copy Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleShare(
                          `Room Code: ${roomCode} (Direct P2P match — also scan QR or paste DCO1 invite code)`,
                          `Room ${roomCode}`,
                          'roomCode'
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2742] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share Code
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-sky-200">
                    Step 1 — Share Invite with Friend
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(offerCode, 'offer')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2742] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
                    >
                      {copiedField === 'offer' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedField === 'offer' ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShare(offerCode, 'Invite Offer', 'offer')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2742] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                  </div>
                </div>

                {offerQrUrl ? (
                  <div className="mx-auto mb-3 w-fit rounded-2xl border-2 border-white/90 bg-white p-3 shadow-xl">
                    <img
                      src={offerQrUrl}
                      alt="P2P Host Invite QR Code"
                      decoding="async"
                      className="h-48 w-48 object-contain sm:h-60 sm:w-60"
                    />
                  </div>
                ) : offerQrTooLarge ? (
                  <div className="mb-3 rounded-xl border border-amber-400/55 bg-amber-950/90 p-3 text-xs text-amber-100">
                    This network produced a very large SDP ({offerCode.length} chars) that exceeds a single QR code. Use <strong>Copy</strong> or <strong>Share</strong> to send it via WhatsApp/Bluetooth/SMS.
                  </div>
                ) : null}

                <textarea
                  readOnly
                  value={offerCode}
                  rows={2}
                  aria-label="Invite Offer code"
                  className="w-full rounded-xl border border-white/20 bg-[#070B14] p-2.5 font-mono text-[11px] leading-relaxed text-sky-100 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="border-t border-white/15 pt-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-200">
                    Step 2 — Scan or Paste Friend’s Reply Answer
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setScannerTarget('answer');
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-950/90 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-900 cursor-pointer"
                  >
                    <ScanLine className="h-3.5 w-3.5 text-sky-300" />
                    Scan Answer QR
                  </button>
                </div>

                <textarea
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="Paste reply code starting with DCA1:..."
                  rows={2}
                  aria-label="Guest Reply Answer code"
                  className="mb-2.5 w-full rounded-xl border border-white/20 bg-[#070B14] p-2.5 font-mono text-[11px] leading-relaxed text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/25"
                />

                <button
                  type="button"
                  disabled={busy || !answerInput.trim()}
                  onClick={() => void handleConnectAnswer()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/55 bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-emerald-500 disabled:bg-emerald-950/60 disabled:text-emerald-200/60 disabled:opacity-70 cursor-pointer"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Connect Directly
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Honest 6-digit code lookup checker (never fakes server rendezvous) */}
          <div className="rounded-2xl border border-white/15 bg-[#0C1426] p-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-200">
              Have a 6-Digit Room Code?
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={guestCodeInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setGuestCodeInput(digits);
                  setGuestCodeNotice(null);
                }}
                placeholder="100000–999999"
                aria-label="6-digit room code check"
                className="flex-1 rounded-xl border border-white/20 bg-[#070B14] px-3 py-2 font-mono text-sm font-bold tracking-[0.18em] text-white placeholder:tracking-normal placeholder:text-slate-400 focus:border-amber-400 focus:outline-none min-h-[42px]"
              />
              <button
                type="button"
                onClick={() => {
                  const valid = /^[1-9]\d{5}$/.test(guestCodeInput);
                  if (!valid) {
                    soundEngine.playSoftFail();
                    setGuestCodeNotice('Enter a valid 6-digit room code between 100000 and 999999.');
                  } else {
                    soundEngine.playUiClick();
                    setGuestCodeNotice(
                      `Room ${guestCodeInput} format is valid. Because this app runs in serverless P2P mode with no signalling server, ask the Host to share their QR code or DCO1: invite code below to establish a real WebRTC connection.`
                    );
                  }
                }}
                className="rounded-xl border border-amber-400/50 bg-amber-950/90 hover:bg-amber-900 px-3.5 py-2 text-xs font-bold text-amber-100 cursor-pointer min-h-[42px]"
              >
                Check Code
              </button>
            </div>
            {guestCodeNotice && (
              <p className="text-[11px] leading-relaxed text-amber-200">{guestCodeNotice}</p>
            )}
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#111A2E] p-3.5 sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-emerald-200">
                Step 1 — Scan or Paste Host’s Invite Code
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setScannerTarget('offer');
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-950/90 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-900 cursor-pointer"
              >
                <ScanLine className="h-3.5 w-3.5 text-sky-300" />
                Scan Invite QR
              </button>
            </div>

            <textarea
              value={joinOfferInput}
              onChange={(e) => setJoinOfferInput(e.target.value)}
              placeholder="Paste invite code starting with DCO1:..."
              rows={3}
              aria-label="Host Invite Offer code"
              className="mb-3 w-full rounded-xl border border-white/20 bg-[#070B14] p-2.5 font-mono text-[11px] leading-relaxed text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/25"
            />

            <button
              type="button"
              disabled={busy || !joinOfferInput.trim()}
              onClick={() => void handleAcceptOffer()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/55 bg-gradient-to-r from-[#059669] to-[#0D9488] px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:from-[#10B981] hover:to-[#14B8A6] disabled:from-slate-800 disabled:to-slate-800 disabled:border-white/15 disabled:text-slate-400 cursor-pointer"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              Generate Reply Answer QR & Code
            </button>
          </div>

          {diagnostics && renderDiagnosticsBanner(diagnostics)}

          {replyAnswerCode && acceptedOfferMeta && (
            <div className="rounded-2xl border border-emerald-400/50 bg-[#0D211D] p-3.5 sm:p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wide text-emerald-200">
                    Step 2 — Show / Send Reply to {acceptedOfferMeta.p.name}
                  </div>
                  <div className="text-[11px] text-slate-200">
                    Game: {GAME_CATALOG.find((g) => g.id === acceptedOfferMeta.g)?.title ?? acceptedOfferMeta.g} ·{' '}
                    {acceptedOfferMeta.m === 'lan' ? 'Wi-Fi LAN / Hotspot' : 'Internet P2P (STUN)'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(replyAnswerCode, 'answer')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2742] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
                  >
                    {copiedField === 'answer' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedField === 'answer' ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare(replyAnswerCode, 'Reply Answer', 'answer')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2742] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </button>
                </div>
              </div>

              {replyQrUrl ? (
                <div className="mx-auto mb-3 w-fit rounded-2xl border-2 border-white/90 bg-white p-3 shadow-xl">
                  <img
                    src={replyQrUrl}
                    alt="P2P Guest Reply QR Code"
                    decoding="async"
                    className="h-48 w-48 object-contain sm:h-60 sm:w-60"
                  />
                </div>
              ) : replyQrTooLarge ? (
                <div className="mb-3 rounded-xl border border-amber-400/55 bg-amber-950/90 p-3 text-xs text-amber-100">
                  Reply SDP is too large for a single QR ({replyAnswerCode.length} chars). Tap <strong>Copy</strong> or <strong>Share</strong> to send it to the Host.
                </div>
              ) : null}

              <textarea
                readOnly
                value={replyAnswerCode}
                rows={2}
                aria-label="Reply Answer code"
                className="w-full rounded-xl border border-white/20 bg-[#070B14] p-2.5 font-mono text-[11px] leading-relaxed text-emerald-100 focus:border-emerald-400 focus:outline-none"
              />
              <p className="mt-2.5 text-center text-[11px] font-medium text-emerald-200">
                Once the Host scans/pastes this Reply Answer, your match starts automatically!
              </p>
            </div>
          )}
        </div>
      )}

      {/* Honest Serverless, 6-Digit Limitation, STUN & LAN Disclosures */}
      <div className="mt-4 space-y-2 rounded-2xl border border-white/15 bg-[#090F1D] p-3.5 text-[11px] leading-relaxed text-slate-300">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <p>
            <strong className="text-white">Why no 6-digit internet room code?</strong> A short 6-digit code alone cannot locate another phone across the internet without a live signalling/rendezvous server. In serverless mode, use the <strong className="text-sky-200">QR code</strong> or <strong className="text-sky-200">Copy / Share Invite</strong> (<code className="text-sky-100">DCO1:</code> / <code className="text-emerald-100">DCA1:</code>).
          </p>
        </div>
        <div className="flex items-start gap-2.5 border-t border-white/10 pt-2">
          <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
          <p>
            <strong className="text-white">STUN Helpers &amp; NAT Reality:</strong> Internet P2P uses public STUN servers (<span className="font-mono text-slate-200">stun.l.google.com</span>, <span className="font-mono text-slate-200">stun.cloudflare.com</span>) strictly as network address helpers — not game servers — with <strong>zero TURN relays</strong>. Strict corporate Wi-Fi or Symmetric NATs may block direct connections.
          </p>
        </div>
        <div className="flex items-start gap-2.5 border-t border-white/10 pt-2">
          <Wifi className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <p>
            <strong className="text-white">Wi-Fi LAN / Hotspot:</strong> Select LAN mode when both phones share the same Wi-Fi or mobile hotspot (zero external traffic; disable AP/client isolation if blocked). Automatic LAN discovery (mDNS/NSD) is not active; share via QR or Copy/Share. Android requires standard <span className="font-mono text-slate-200">INTERNET</span> &amp; <span className="font-mono text-slate-200">ACCESS_NETWORK_STATE</span> permissions (camera optional for QR scanning).
          </p>
        </div>
      </div>

      {onCancel && (connectionState === 'waiting-answer' || connectionState === 'connecting' || connectionState === 'gathering') && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => {
              soundEngine.playBackNav();
              onCancel();
            }}
            className="min-h-[40px] rounded-xl border border-white/20 bg-[#1B2742] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
          >
            Cancel Handshake
          </button>
        </div>
      )}

      <QrScannerModal
        open={scannerTarget !== null}
        title={scannerTarget === 'offer' ? 'Scan Host Invite QR' : 'Scan Guest Answer QR'}
        hint={
          scannerTarget === 'offer'
            ? 'Point camera at the Host’s DCO1 Invite QR code'
            : 'Point camera at the Guest’s DCA1 Reply QR code'
        }
        onClose={() => setScannerTarget(null)}
        onScan={(text) => {
          const target = scannerTarget;
          setScannerTarget(null);
          if (target === 'offer') {
            setJoinOfferInput(text);
            void handleAcceptOffer(text);
          } else if (target === 'answer') {
            setAnswerInput(text);
            void handleConnectAnswer(text);
          }
        }}
      />
    </div>
  );
};
