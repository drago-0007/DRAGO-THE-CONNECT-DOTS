import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Loader2,
  LogOut,
  Play,
  QrCode,
  Radio,
  Search,
  Server,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  GAME_CATALOG,
  type DotsPlayerCount,
  type DotsSize,
  type GameId,
  type OnlinePlayerSummary,
  type RoomOptions,
  type RoomSummary,
  type RoomViewState,
} from '../../shared/types.ts';
import { DOTS_SIZE_OPTIONS } from './GameSetupModal.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { QrScannerModal } from './QrScannerModal.tsx';
import { FounderBadge } from './FounderBadge.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from './BlackFireBorder.tsx';
import { TierBadge } from './TierIdentityBadges.tsx';
import {
  extractRoomCodeFromScan,
  socketClient,
  type SocketConnectionState,
} from '../utils/socketClient.ts';
import {
  apiUrl,
  getCustomServerUrl,
  getServerBaseUrl,
  setCustomServerUrl,
} from '../utils/networkConfig.ts';
import { soundEngine } from '../utils/sound.ts';

interface ServerRoomsPanelProps {
  connectionState: SocketConnectionState;
  connectionDetail: string | null;
  activeRoom: RoomViewState | null;
  openRooms: RoomSummary[];
  onlinePlayers: OnlinePlayerSummary[];
  myPlayerId: string;
  defaultGameId?: GameId;
  defaultPlayerCount?: DotsPlayerCount;
  defaultDotsSize?: DotsSize;
  onConnect: () => void;
  onRetry?: () => void;
  onCreateRoom: (gameId: GameId, options: RoomOptions) => Promise<{ ok: true; code: string } | { ok: false; error: string }>;
  onJoinRoom: (code: string) => Promise<{ ok: true; code: string } | { ok: false; error: string }>;
  onToggleReady?: (ready?: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
  onStartRoom: () => Promise<{ ok: true } | { ok: false; error: string }>;
  onLeaveRoom: () => void;
  onQuickMatch: (gameId: GameId, options: RoomOptions) => Promise<{ ok: true; waiting?: boolean } | { ok: false; error: string }>;
  onCancelMatchmaking: () => void;
  matchmakingActive: boolean;
}

export function ServerRoomsPanel({
  connectionState,
  connectionDetail,
  activeRoom,
  openRooms,
  onlinePlayers,
  myPlayerId,
  defaultGameId = 'dotsandboxes',
  defaultPlayerCount = 2,
  defaultDotsSize = 100,
  onConnect,
  onRetry,
  onCreateRoom,
  onJoinRoom,
  onToggleReady,
  onStartRoom,
  onLeaveRoom,
  onQuickMatch,
  onCancelMatchmaking,
  matchmakingActive,
}: ServerRoomsPanelProps) {
  const [selectedGame, setSelectedGame] = useState<GameId>(defaultGameId);
  const [playerCount, setPlayerCount] = useState<DotsPlayerCount>(
    defaultGameId === 'dotsandboxes' ? defaultPlayerCount : 2
  );
  const [dotsSize, setDotsSize] = useState<DotsSize>(defaultDotsSize);
  const [memorySize, setMemorySize] = useState<16 | 24>(16);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [serverInput, setServerInput] = useState(() => getCustomServerUrl());
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const [healthResult, setHealthResult] = useState<string | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const [pingBusy, setPingBusy] = useState(false);
  const [pingRttMs, setPingRttMs] = useState<number | null>(null);

  const didAutoConnectRef = useRef(false);
  useEffect(() => {
    if (didAutoConnectRef.current) return;
    didAutoConnectRef.current = true;
    onConnect();
  }, [onConnect]);

  const handleRetryConnect = () => {
    setError(null);
    if (onRetry) {
      onRetry();
      return;
    }
    socketClient.reconnectWithCurrentUrl();
  };

  useEffect(() => {
    setSelectedGame(defaultGameId);
    if (defaultGameId === 'dotsandboxes') {
      setPlayerCount(defaultPlayerCount);
    } else {
      setPlayerCount(2);
    }
  }, [defaultGameId, defaultPlayerCount]);

  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'waiting' || !/^\d{6}$/.test(activeRoom.code)) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(`DRAGO-ROOM:${activeRoom.code}`, {
      width: 220,
      margin: 2,
      color: {
        dark: '#0B0814',
        light: '#F8FAFC',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRoom?.code, activeRoom?.status]);

  const gameMeta = GAME_CATALOG.find((g) => g.id === selectedGame) ?? GAME_CATALOG[0];
  const supports4P = gameMeta.maxPlayers === 4;

  const buildOptions = (): RoomOptions => {
    const opts: RoomOptions = {
      playMode: 'multiplayer',
      vsBot: false,
    };
    if (selectedGame === 'dotsandboxes') {
      opts.dotsSize = dotsSize;
      opts.playerCount = playerCount;
    } else if (selectedGame === 'memory') {
      opts.memorySize = memorySize;
    }
    return opts;
  };

  const handleCreate = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await onCreateRoom(selectedGame, buildOptions());
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
      } else {
        soundEngine.playSuccess();
        setNotice(`Room ${res.code} created! Share the 6-digit code or QR code with friends.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (raw: string) => {
    const cleaned = extractRoomCodeFromScan(raw) ?? raw.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      soundEngine.playError();
      setError('Enter a valid 6-digit numeric room code (e.g. 482910).');
      return;
    }
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await onJoinRoom(cleaned);
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
      } else {
        soundEngine.playRoomJoin();
        setJoinCode('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await onStartRoom();
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
      } else {
        soundEngine.playConfirm();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleQuickMatch = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await onQuickMatch(selectedGame, buildOptions());
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
      } else if (res.waiting) {
        soundEngine.playConfirm();
        setNotice('Searching for a real human opponent...');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      soundEngine.playSuccess();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice(`Room code: ${code}`);
    }
  };

  const handleSaveServerUrl = () => {
    setServerMsg(null);
    const saved = setCustomServerUrl(serverInput);
    if (saved.error) {
      soundEngine.playError();
      setServerMsg(saved.error);
      return;
    }
    soundEngine.playConfirm();
    setServerInput(saved.url);
    setServerMsg(
      saved.url
        ? `Saved server address: ${saved.url}. Reconnecting...`
        : 'Cleared custom address. Using default server.'
    );
    socketClient.reconnectWithCurrentUrl();
    onConnect();
  };

  const handleTestHealth = async () => {
    setHealthBusy(true);
    setHealthResult(null);
    const startedAt = Date.now();
    try {
      const resp = await fetch(apiUrl('/api/health'), { method: 'GET' });
      const latency = Date.now() - startedAt;
      if (!resp.ok) {
        setHealthResult(`Server returned HTTP ${resp.status} (${latency}ms).`);
        return;
      }
      const data = (await resp.json()) as {
        status?: string;
        storage?: string;
        database?: string;
        activeRooms?: number;
        onlinePlayers?: number;
      };
      setHealthResult(
        `Reachable (${latency}ms) · DB: ${data.storage || data.database || 'unknown'} · Rooms: ${data.activeRooms ?? 0} · Online: ${data.onlinePlayers ?? 0}`
      );
      soundEngine.playSuccess();
    } catch {
      setHealthResult('Unreachable — check network connection or HTTPS server address.');
      soundEngine.playError();
    } finally {
      setHealthBusy(false);
    }
  };

  const handlePingRtt = async () => {
    setPingBusy(true);
    try {
      const rtt = await socketClient.pingRtt(4000);
      if (typeof rtt === 'number') {
        setPingRttMs(rtt);
        soundEngine.playOptionSelect();
      } else {
        soundEngine.playError();
      }
    } finally {
      setPingBusy(false);
    }
  };

  const handleToggleReadyClick = async (nextReady: boolean) => {
    if (!onToggleReady) return;
    setError(null);
    setBusy(true);
    try {
      const res = await onToggleReady(nextReady);
      if (!res.ok) {
        soundEngine.playError();
        setError(res.error);
      } else {
        soundEngine.playToggle(nextReady);
      }
    } finally {
      setBusy(false);
    }
  };

  const statusChip = (() => {
    switch (connectionState) {
      case 'connected':
        return {
          label: 'Connected',
          cls: 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200',
          icon: <Wifi className="w-3.5 h-3.5 text-emerald-300" />,
        };
      case 'connecting':
        return {
          label: 'Connecting...',
          cls: 'border-amber-400/40 bg-amber-950/60 text-amber-200',
          icon: <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />,
        };
      case 'reconnecting':
        return {
          label: 'Reconnecting...',
          cls: 'border-amber-400/40 bg-amber-950/60 text-amber-200',
          icon: <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />,
        };
      case 'failed':
        return {
          label: 'Connection Failed',
          cls: 'border-rose-400/50 bg-rose-950/75 text-rose-100',
          icon: <WifiOff className="w-3.5 h-3.5 text-rose-300" />,
        };
      case 'disconnected':
        return {
          label: 'Disconnected',
          cls: 'border-slate-400/40 bg-slate-900/70 text-slate-200',
          icon: <WifiOff className="w-3.5 h-3.5 text-slate-300" />,
        };
      default:
        return {
          label: 'Offline',
          cls: 'border-rose-400/40 bg-rose-950/60 text-rose-200',
          icon: <WifiOff className="w-3.5 h-3.5 text-rose-300" />,
        };
    }
  })();

  // Waiting Lobby View
  if (activeRoom && activeRoom.status === 'waiting') {
    const roomMeta = GAME_CATALOG.find((g) => g.id === activeRoom.gameId);
    const maxPlayers = activeRoom.maxPlayers ?? activeRoom.options.playerCount ?? 2;
    const isHost = activeRoom.hostPlayerId
      ? activeRoom.hostPlayerId === myPlayerId
      : activeRoom.mySeat === 0;
    const canStart = isHost && activeRoom.players.length >= 2;
    const minutesLeft = activeRoom.expiresAt
      ? Math.max(1, Math.ceil((activeRoom.expiresAt - Date.now()) / 60_000))
      : 15;

    return (
      <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#0B0714] via-[#130C22] to-[#1A0912] p-5 sm:p-6 text-slate-100 shadow-[0_24px_60px_rgba(0,0,0,0.65)] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Waiting Lobby · {roomMeta?.title || activeRoom.gameId}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="font-mono text-3xl sm:text-4xl font-black tracking-[0.2em] text-white">
                {activeRoom.code}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode(activeRoom.code)}
                className="min-h-[40px] px-3 rounded-xl border border-amber-300/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-300">
              {activeRoom.players.length} / {maxPlayers} players seated · Auto-expires in ~{minutesLeft} min if idle
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${statusChip.cls}`}>
            {statusChip.icon}
            <span>{statusChip.label}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_190px] gap-4 items-start">
          {/* Seated players list */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              Connected Players ({activeRoom.players.length}/{maxPlayers})
            </div>
            <div className="space-y-2">
              {Array.from({ length: maxPlayers }).map((_, slotIdx) => {
                const p = activeRoom.players.find((pl) => pl.seat === slotIdx);
                if (!p) {
                  return (
                    <div
                      key={`empty-${slotIdx}`}
                      className="rounded-2xl border border-dashed border-white/20 bg-white/[0.03] px-3.5 py-3 flex items-center gap-3 text-slate-400 text-xs"
                    >
                      <div className="w-9 h-9 rounded-full border border-dashed border-white/25 flex items-center justify-center font-bold">
                        {slotIdx + 1}
                      </div>
                      <span>Waiting for player {slotIdx + 1} to join with code or QR...</span>
                    </div>
                  );
                }
                const playerIsHost = activeRoom.hostPlayerId
                  ? p.id === activeRoom.hostPlayerId
                  : p.seat === 0;
                const isReady = Boolean(p.ready || playerIsHost);
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 ${
                      p.isFounder
                        ? 'bf-frame bf-frame-premium bg-[#0B0608] text-white'
                        : 'border border-purple-400/30 bg-white/[0.06]'
                    }`}
                  >
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      {p.isFounder ? (
                        <BlackFirePhotoFrame
                          name={p.name}
                          avatarUrl={p.avatarUrl}
                          avatarColor={p.avatarColor}
                          isFounder
                          tier={resolveFounderBorderTier(p) ?? 'premium'}
                          size="sm"
                          eager
                        />
                      ) : (
                        <PlayerAvatar
                          name={p.name}
                          avatarUrl={p.avatarUrl}
                          avatarColor={p.avatarColor}
                          isFounder={false}
                          isVip={p.isVip}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-white break-words">
                            {p.name} {p.id === myPlayerId ? '(You)' : ''}
                          </span>
                          {playerIsHost && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                              <Crown className="w-2.5 h-2.5" />
                              HOST
                            </span>
                          )}
                          {p.isFounder ? (
                            <FounderBadge label={p.founderBadge} size="xs" compact />
                          ) : p.isVip ? (
                            <TierBadge tier="vip" size="xs" compact />
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Seat {p.seat + 1} · {p.connected ? 'Connected' : 'Reconnecting...'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${
                          isReady
                            ? 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200'
                            : 'border-slate-500/40 bg-slate-900/60 text-slate-300'
                        }`}
                      >
                        {isReady ? 'Ready' : 'Not Ready'}
                      </span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          p.connected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-amber-400 animate-pulse'
                        }`}
                        aria-label={p.connected ? 'Online' : 'Reconnecting'}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* QR Share card */}
          <div className="rounded-2xl border border-white/15 bg-black/40 p-3 flex flex-col items-center text-center gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 inline-flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5 text-amber-300" />
              <span>Scan to Join</span>
            </div>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Room ${activeRoom.code} QR code`}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-36 h-36 rounded-xl border border-white/20 bg-white p-1"
              />
            ) : (
              <div className="w-36 h-36 rounded-xl border border-white/15 bg-white/5 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-amber-300" />
              </div>
            )}
            <p className="text-[10px] text-slate-400 leading-snug">
              Any friend on Android or web can scan this QR or type {activeRoom.code}.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/50 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-100 font-semibold">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[44px] px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-rose-950/60 hover:border-rose-400/40 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Leave Room</span>
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={!canStart || busy}
              onClick={() => void handleStart()}
              className="min-h-[44px] px-5 rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-500 via-rose-600 to-purple-700 hover:brightness-110 disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg transition"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {busy
                  ? 'Starting...'
                  : canStart
                    ? `Start Match (${activeRoom.players.length}P)`
                    : 'Need 2+ Players'}
              </span>
            </button>
          ) : (() => {
            const me = activeRoom.players.find((pl) => pl.id === myPlayerId);
            const iAmReady = Boolean(me?.ready);
            return (
              <div className="flex flex-wrap items-center gap-2.5">
                {onToggleReady && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleReadyClick(!iAmReady)}
                    className={`min-h-[44px] px-4 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                      iAmReady
                        ? 'border-emerald-400/55 bg-emerald-700/80 hover:bg-emerald-700 text-white'
                        : 'border-amber-400/55 bg-amber-500/20 hover:bg-amber-500/35 text-amber-100'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{iAmReady ? 'Ready' : 'Mark Ready'}</span>
                  </button>
                )}
                <div className="text-xs text-amber-200 font-semibold inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Waiting for host...</span>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header status card */}
      <div className="rounded-3xl border border-purple-400/30 bg-gradient-to-br from-[#0A0612] via-[#120A1E] to-[#1A0810] p-5 text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.6)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Demon Castle Live Server Rooms</span>
            </div>
            <h2 className="font-crest text-2xl font-bold tracking-wide text-white mt-0.5">
              Online Multiplayer (2–4 Players)
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Host a 6-digit room with QR sharing. <strong className="text-amber-200">Dots &amp; Boxes supports 2–4 real players</strong>; the other 7 duel games are 2-player.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold ${statusChip.cls}`}>
              {statusChip.icon}
              <span>{statusChip.label}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-white/15 bg-white/5 text-xs font-semibold text-slate-200">
              <Users className="w-3.5 h-3.5 text-purple-300" />
              <span>{onlinePlayers.length}</span>
            </span>
          </div>
        </div>

        {connectionState !== 'connected' &&
          connectionState !== 'idle' &&
          (connectionDetail ||
            connectionState === 'failed' ||
            connectionState === 'offline' ||
            connectionState === 'disconnected') && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
                connectionState === 'failed' || connectionState === 'offline'
                  ? 'border-rose-400/45 bg-rose-950/50 text-rose-100'
                  : 'border-amber-400/35 bg-amber-950/40 text-amber-100'
              }`}
            >
              <span>
                {connectionDetail ||
                  (connectionState === 'failed'
                    ? 'Could not connect to the multiplayer server. Tap Retry to reconnect.'
                    : connectionState === 'disconnected'
                      ? 'Disconnected from the multiplayer server.'
                      : 'Connecting to Demon Castle server...')}
              </span>
              {connectionState !== 'connecting' && (
                <button
                  type="button"
                  onClick={handleRetryConnect}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer shrink-0 ${
                    connectionState === 'failed' || connectionState === 'offline'
                      ? 'bg-rose-500/30 hover:bg-rose-500/45 text-rose-50'
                      : 'bg-amber-500/25 hover:bg-amber-500/40 text-amber-100'
                  }`}
                >
                  Retry
                </button>
              )}
            </div>
          )}

        {/* Create Room Config */}
        <div className="rounded-2xl border border-white/12 bg-black/35 p-4 space-y-3.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-200">
            1. Host a New Server Room
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">Game</span>
              <select
                value={selectedGame}
                onChange={(e) => {
                  const id = e.target.value as GameId;
                  setSelectedGame(id);
                  if (id !== 'dotsandboxes') setPlayerCount(2);
                }}
                className="w-full min-h-[44px] rounded-xl border border-white/20 bg-[#130C22] px-3 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
              >
                {GAME_CATALOG.map((g) => (
                  <option key={g.id} value={g.id} className="bg-[#130C22] text-white">
                    {g.title} ({g.maxPlayers === 4 ? '2–4P' : '2P'})
                  </option>
                ))}
              </select>
            </label>

            {supports4P ? (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Human Players</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([2, 3, 4] as DotsPlayerCount[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPlayerCount(c)}
                      className={`min-h-[44px] rounded-xl border text-xs font-extrabold cursor-pointer transition ${
                        playerCount === c
                          ? 'border-amber-400 bg-amber-500/25 text-white shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {c}P
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Match Format</span>
                <div className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 flex items-center text-xs font-semibold text-slate-300">
                  2-Player Head-to-Head Duel
                </div>
              </div>
            )}
          </div>

          {selectedGame === 'dotsandboxes' && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-300">Board Size (50–300 Dots)</span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {DOTS_SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDotsSize(opt.value)}
                    className={`min-h-[38px] rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                      dotsSize === opt.value
                        ? 'border-rose-400 bg-rose-600/35 text-white'
                        : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {opt.value}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedGame === 'memory' && (
            <div className="grid grid-cols-2 gap-2">
              {([16, 24] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setMemorySize(sz)}
                  className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer transition ${
                    memorySize === sz
                      ? 'border-purple-400 bg-purple-600/35 text-white'
                      : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {sz} Cards ({sz / 2} Pairs)
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={busy || connectionState !== 'connected'}
              onClick={() => void handleCreate()}
              className="flex-1 min-w-[160px] min-h-[46px] px-4 rounded-xl border border-amber-300/50 bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#6D28D9] hover:brightness-110 disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg transition"
            >
              <Crown className="w-4 h-4 text-amber-300" />
              <span>Create 6-Digit Room</span>
            </button>

            {matchmakingActive ? (
              <button
                type="button"
                onClick={onCancelMatchmaking}
                className="min-h-[46px] px-4 rounded-xl border border-amber-400/50 bg-amber-950/60 hover:bg-amber-900/60 text-amber-100 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Cancel Search</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || connectionState !== 'connected'}
                onClick={() => void handleQuickMatch()}
                className="min-h-[46px] px-4 rounded-xl border border-purple-400/40 bg-purple-900/50 hover:bg-purple-800/60 disabled:opacity-45 text-purple-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Zap className="w-4 h-4 text-amber-300" />
                <span>Quick Match</span>
              </button>
            )}
          </div>
        </div>

        {/* Join Room by Code or QR */}
        <div className="rounded-2xl border border-white/12 bg-black/35 p-4 space-y-3">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-200">
            2. Join with 6-Digit Code or QR
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit code"
              aria-label="6-digit room code"
              className="flex-1 min-w-[150px] min-h-[46px] rounded-xl border border-white/20 bg-[#130C22] px-3.5 font-mono text-base font-bold tracking-[0.2em] text-white placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || joinCode.length !== 6 || connectionState !== 'connected'}
              onClick={() => void handleJoin(joinCode)}
              className="min-h-[46px] px-4 rounded-xl border border-emerald-400/45 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Search className="w-4 h-4" />
              <span>Join</span>
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[46px] px-4 rounded-xl border border-amber-400/45 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <QrCode className="w-4 h-4" />
              <span>Scan QR</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/50 bg-rose-950/65 px-3.5 py-2.5 text-xs text-rose-100 font-semibold">
            {error}
          </div>
        )}
        {notice && !error && (
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-100 font-semibold">
            {notice}
          </div>
        )}
      </div>

      {/* Open Waiting Rooms List */}
      <div className="rounded-3xl border border-white/15 bg-[#0D0916]/92 p-5 text-slate-100 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-crest text-lg font-bold text-white">Open Rooms</h3>
          <span className="text-xs text-slate-400">{openRooms.length} waiting</span>
        </div>

        {openRooms.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No open server rooms right now. Create one above and share the code or QR with your friends!
          </p>
        ) : (
          <div className="space-y-2">
            {openRooms.map((r) => {
              const meta = GAME_CATALOG.find((g) => g.id === r.gameId);
              const maxP = r.maxPlayers ?? r.options.playerCount ?? 2;
              const isFull = r.playerCount >= maxP;
              return (
                <div
                  key={r.code}
                  className="rounded-2xl border border-white/12 bg-white/[0.04] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black tracking-wider text-amber-300">
                        {r.code}
                      </span>
                      <span className="text-sm font-bold text-white truncate">
                        {meta?.title || r.gameId}
                      </span>
                      {r.hostIsFounder && <FounderBadge label={r.hostFounderBadge} size="xs" compact />}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Host: {r.hostName} · {r.playerCount}/{maxP} players
                      {r.gameId === 'dotsandboxes' && r.options.dotsSize
                        ? ` · ${r.options.dotsSize} dots`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || isFull || connectionState !== 'connected'}
                    onClick={() => void handleJoin(r.code)}
                    className="min-h-[40px] px-4 rounded-xl border border-amber-300/45 bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-40 text-amber-100 text-xs font-extrabold cursor-pointer transition"
                  >
                    {isFull ? 'Full' : 'Join'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Server Connection & Health Diagnostics */}
      <div className="rounded-2xl border border-white/12 bg-[#0A0612]/90 text-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setServerSettingsOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold hover:bg-white/[0.04] cursor-pointer transition"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Server className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">
              Server: {socketClient.getActiveServerUrl() || 'Same Origin (Web)'}
            </span>
          </span>
          {serverSettingsOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {serverSettingsOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-white/10 space-y-3">
            <p className="text-[11px] text-slate-400 leading-relaxed">
              On Android or when connecting to a separate host, set your deployed HTTPS server URL below (leave blank to use the default).
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder="https://drago-the-connect-dots-1.onrender.com"
                aria-label="Custom HTTPS server URL"
                className="flex-1 min-w-[190px] min-h-[40px] rounded-xl border border-white/18 bg-[#130C22] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveServerUrl}
                className="min-h-[40px] px-3.5 rounded-xl border border-amber-400/45 bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 text-xs font-bold cursor-pointer transition"
              >
                Save &amp; Reconnect
              </button>
              <button
                type="button"
                disabled={healthBusy}
                onClick={() => void handleTestHealth()}
                className="min-h-[40px] px-3.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-50 text-cyan-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                {healthBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
                <span>Test Health</span>
              </button>
              <button
                type="button"
                disabled={pingBusy || connectionState !== 'connected'}
                onClick={() => void handlePingRtt()}
                className="min-h-[40px] px-3.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                {pingBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                <span>Ping</span>
              </button>
            </div>
            {serverMsg && (
              <div className="text-[11px] text-amber-200 font-semibold">{serverMsg}</div>
            )}
            {healthResult && (
              <div className="text-[11px] text-cyan-200 font-mono bg-black/40 border border-white/10 rounded-lg px-2.5 py-2">
                {healthResult}
              </div>
            )}
            {(() => {
              const diag = socketClient.getDiagnostics();
              const liveRtt = pingRttMs ?? diag.rttMs;
              return (
                <div className="text-[11px] text-slate-300 font-mono bg-black/35 border border-white/10 rounded-lg px-2.5 py-2 flex flex-wrap gap-x-3 gap-y-1">
                  <span>State: {diag.state}</span>
                  <span>Transport: {diag.transport || '—'}</span>
                  <span>RTT: {liveRtt !== null && liveRtt !== undefined ? `${liveRtt} ms` : '—'}</span>
                  <span>Retries: {diag.failures}</span>
                  {diag.socketId && <span>Socket: {diag.socketId.slice(0, 8)}</span>}
                  {diag.lastError && <span className="text-rose-300">Err: {diag.lastError}</span>}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      <QrScannerModal
        open={scannerOpen}
        title="Scan Room QR Code"
        hint="Point your camera at a friend's Demon Castle room QR code or upload a screenshot."
        onScan={(decoded) => {
          setScannerOpen(false);
          const extracted = extractRoomCodeFromScan(decoded);
          if (!extracted) {
            soundEngine.playError();
            setError('That QR code does not contain a valid 6-digit Demon Castle room code.');
            return;
          }
          setJoinCode(extracted);
          void handleJoin(extracted);
        }}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
