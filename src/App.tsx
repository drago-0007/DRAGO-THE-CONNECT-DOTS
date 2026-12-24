import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Crown, Home, Users, X } from 'lucide-react';
import type {
  DotsPlayerCount,
  DotsSize,
  GameId,
  MatchRecord,
  OnlinePlayerSummary,
  PlayMode,
  PlayerProfile,
  PublicFounderProfile,
  RoomOptions,
  RoomSummary,
  RoomViewState,
  TierAppearanceConfig,
  UserSettings,
} from '../shared/types.ts';
import { GAME_CATALOG } from '../shared/types.ts';
import { TopBar, type NavTab } from './components/TopBar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { RoomsView } from './components/RoomsView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { ProfileView, type AccountProfilePatch } from './components/ProfileView.tsx';
import { FounderVipView } from './components/FounderVipView.tsx';
import { AboutView } from './components/AboutView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { EffectsAppearanceView } from './components/EffectsAppearanceView.tsx';
import { GameArena, type ArenaP2PStatus } from './components/GameArena.tsx';
import { GameSetupModal } from './components/GameSetupModal.tsx';
import { P2PConnectPanel, type P2PHostOfferRequest } from './components/P2PConnectPanel.tsx';
import {
  FloatingInstagramBadge,
  LivingNotebookBackground,
} from './components/LivingNotebookBackground.tsx';
import { CreatorIntro } from './components/CreatorIntro.tsx';
import { GlobalGlassCrackOverlay } from './components/GlassCrackOverlay.tsx';
import { shouldEnableGlassCracks } from './utils/glassSurfacePolicy.ts';
import { ExitConfirmModal } from './components/ExitConfirmModal.tsx';
import { FounderProfileCard } from './components/FounderProfileCard.tsx';
import { soundEngine } from './utils/sound.ts';
import { setAppLifecycleActive } from './utils/animationController.ts';
import {
  clearActiveRoomCode,
  socketClient,
  type SocketConnectionState,
} from './utils/socketClient.ts';
import { getServerBaseUrl } from './utils/networkConfig.ts';
import {
  clearLegacyPlayerName,
  getOrCreateGuestName,
  resolveEffectiveAvatarUrl,
  saveGuestName,
} from './utils/guestIsolation.ts';
import {
  detectMatchKind,
  isMatchInProgress,
  resolveBackAction,
  type ExitDialogRequest,
} from './utils/exitManager.ts';
import {
  enableWebBackGuard,
  exitNativeApp,
  initAndroidAppShell,
  setImmersiveGameplay,
  subscribeAppLifecycle,
  type WebBackGuardHandle,
} from './utils/nativeAndroid.ts';
import { loadProfileMedia, saveProfileMedia, type StoredProfileMedia } from './utils/profileMedia.ts';
import { clearActiveVipSession, loadActiveVipSession, type StoredVipSession } from './utils/vipAuth.ts';
import {
  loadTierAppearance,
  resolveEffectiveTier,
  sanitizeAppearanceForTier,
} from './utils/tierIdentity.ts';
import { Capacitor } from '@capacitor/core';
import {
  authFetchJson,
  createInFlightGuard,
  META_REQUEST_TIMEOUT_MS,
  validateAuthSessionPayload,
} from './utils/authClient.ts';
import { OfflineGameSession } from './utils/offlineGameEngine.ts';
import {
  buildEffectiveProfile,
  loadLocalMatches,
  loadLocalStats,
  mergeMatches,
  recordLocalMatch,
  type LocalPlayerStats,
} from './utils/offlineStore.ts';
import type { IceCandidateType, P2PIceDiagnostics, P2PNetworkMode } from './utils/p2pIce.ts';
import type { P2POfferPayload, P2PPeerInfo } from './utils/p2pSignal.ts';
import { P2PHostEngine } from './utils/p2pHostEngine.ts';
import { P2PPeerTransport, type P2PConnectionState } from './utils/p2pTransport.ts';
import { loadGameColors } from './utils/gameColors.ts';
import {
  isLocalAccountId,
  loginLocalAccount,
  registerLocalAccount,
  updateLocalAccountProfile,
} from './utils/localAuth.ts';

const PLAYER_ID_KEY = 'connect_dots_player_id';
const SETTINGS_KEY = 'connect_dots_settings';
const INTRO_SEEN_SESSION_KEY = 'connect_dots_intro_seen_session';

const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  soundVolume: 0.65,
  sfxVolume: 0.85,
  soundBoost: 1.0,
  musicEnabled: false,
  musicVolume: 0.35,
  ambienceEnabled: false,
  animationsEnabled: true,
  introEnabled: true,
  pencilSoundEnabled: true,
  dotsPaperTheme: 'cream',
  founderEffectsEnabled: true,
  graphicsQuality: 'medium',
  skyTheme: 'auto',
};

function getOrCreatePlayerId(): string {
  const existing = localStorage.getItem(PLAYER_ID_KEY);
  if (existing && existing.length >= 6) return existing;
  const created =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? `plr-${crypto.randomUUID().slice(0, 12)}`
      : `plr-${Math.random().toString(36).slice(2, 12)}`;
  localStorage.setItem(PLAYER_ID_KEY, created);
  return created;
}

function loadSettings(): UserSettings {
  const gameColors = loadGameColors();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, gameColors };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      gameColors: parsed.gameColors ?? gameColors,
    };
  } catch {
    return { ...DEFAULT_SETTINGS, gameColors };
  }
}

function isSameRoomSummaries(a: RoomSummary[], b: RoomSummary[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.code !== y.code ||
      x.gameId !== y.gameId ||
      x.status !== y.status ||
      x.playerCount !== y.playerCount ||
      x.maxPlayers !== y.maxPlayers ||
      x.hostName !== y.hostName ||
      x.hostIsFounder !== y.hostIsFounder ||
      x.hostFounderBadge !== y.hostFounderBadge
    ) {
      return false;
    }
  }
  return true;
}

function isSameOnlinePlayers(a: OnlinePlayerSummary[], b: OnlinePlayerSummary[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.name !== y.name ||
      x.avatarColor !== y.avatarColor ||
      x.avatarUrl !== y.avatarUrl ||
      x.inRoomCode !== y.inRoomCode ||
      x.isFounder !== y.isFounder ||
      x.founderBadge !== y.founderBadge
    ) {
      return false;
    }
  }
  return true;
}

function isSameRoomSnapshot(a: RoomViewState | null, b: RoomViewState): boolean {
  if (!a) return false;
  if (a === b) return true;
  if (
    a.code !== b.code ||
    a.gameId !== b.gameId ||
    a.status !== b.status ||
    a.mySeat !== b.mySeat ||
    a.players.length !== b.players.length ||
    a.rematchVotes.length !== b.rematchVotes.length ||
    a.game !== b.game
  ) {
    return false;
  }
  for (let i = 0; i < a.rematchVotes.length; i += 1) {
    if (a.rematchVotes[i] !== b.rematchVotes[i]) return false;
  }
  for (let i = 0; i < a.players.length; i += 1) {
    if (a.players[i] !== b.players[i]) return false;
  }
  return true;
}

function playRoomFinishCue(room: RoomViewState): void {
  const g = room.game;
  if (!g) {
    soundEngine.playVictory();
    return;
  }
  let winnerSeat: number | null = null;
  let isDraw = false;

  if (
    g.gameId === 'tictactoe' ||
    g.gameId === 'sixdigit' ||
    g.gameId === 'memory' ||
    g.gameId === '2048' ||
    g.gameId === 'dotsandboxes' ||
    g.gameId === 'movies'
  ) {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
  } else if (g.gameId === 'rps' || g.gameId === 'bingo') {
    winnerSeat = g.data.winnerSeat;
    isDraw = winnerSeat === null;
  }

  if (isDraw || winnerSeat === null) {
    soundEngine.playDraw();
  } else if (room.code === 'LOCAL' || room.code === 'OFFLINE') {
    soundEngine.playVictory();
  } else if (room.mySeat !== null && winnerSeat === room.mySeat) {
    soundEngine.playVictory();
  } else {
    soundEngine.playLose();
  }
}

function getRoomTurnSeat(room: RoomViewState | null): number | null {
  const g = room?.game;
  if (!g) return null;
  if (
    g.gameId === 'tictactoe' ||
    g.gameId === 'dotsandboxes' ||
    g.gameId === 'memory'
  ) {
    return typeof g.data.turnSeat === 'number' ? g.data.turnSeat : null;
  }
  return null;
}

function buildGuestP2PMatchRecord(room: RoomViewState): MatchRecord | null {
  const g = room.game;
  if (!g) return null;
  const p0 = room.players[0];
  const p1 = room.players[1];
  if (!p0 || !p1) return null;

  let winnerSeat: number | null = null;
  let isDraw = false;
  let scores: [number, number] = [0, 0];

  if (g.gameId === 'tictactoe') {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
    scores = [winnerSeat === 0 ? 1 : 0, winnerSeat === 1 ? 1 : 0];
  } else if (g.gameId === 'sixdigit') {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
    scores = [winnerSeat === 0 ? 1 : 0, winnerSeat === 1 ? 1 : 0];
  } else if (g.gameId === 'memory') {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
    scores = g.data.scores;
  } else if (g.gameId === '2048') {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
    scores = [g.data.players[0].score, g.data.players[1].score];
  } else if (g.gameId === 'rps') {
    winnerSeat = g.data.winnerSeat;
    isDraw = winnerSeat === null;
    scores = g.data.scores;
  } else if (g.gameId === 'dotsandboxes') {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
    scores = [g.data.scores[0] ?? 0, g.data.scores[1] ?? 0];
  } else if (g.gameId === 'movies') {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
    scores = g.data.scores;
  } else if (g.gameId === 'bingo') {
    winnerSeat = g.data.winnerSeat;
    isDraw = winnerSeat === null;
    scores = [winnerSeat === 0 ? 1 : 0, winnerSeat === 1 ? 1 : 0];
  }

  const winner = winnerSeat !== null ? room.players[winnerSeat] : null;
  const title = GAME_CATALOG.find((c) => c.id === room.gameId)?.title ?? room.gameId;
  return {
    id: `p2p-guest-${room.code}-${Date.now()}`,
    roomCode: room.code,
    gameId: room.gameId,
    player1Id: p0.id,
    player1Name: p0.name,
    player2Id: p1.id,
    player2Name: p1.name,
    player1Score: scores[0],
    player2Score: scores[1],
    winnerId: isDraw || !winner ? null : winner.id,
    winnerName: isDraw || !winner ? null : winner.name,
    isDraw,
    isBotMatch: false,
    summary: `${title}: ${scores[0]}–${scores[1]} (Direct P2P)`,
    createdAt: Date.now(),
  };
}

export default function App() {
  const [guestPlayerId] = useState<string>(() => getOrCreatePlayerId());
  const [playerName, setPlayerName] = useState<string>(() => getOrCreateGuestName());
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());

  // Authenticated session token & account live strictly in JS/React memory (never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authAccount, setAuthAccount] = useState<PlayerProfile | null>(null);
  const [publicFounder, setPublicFounder] = useState<PublicFounderProfile | null>(null);
  const [publicFounderOpen, setPublicFounderOpen] = useState(false);
  const [founderBootstrap, setFounderBootstrap] = useState<{
    founderClaimed: boolean;
    requiresClaimSecret: boolean;
  }>({ founderClaimed: false, requiresClaimSecret: false });

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      const initialSettings = loadSettings();
      if (initialSettings.introEnabled === false) return false;
      return sessionStorage.getItem(INTRO_SEEN_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const introMarkedRef = useRef(false);
  const [fxBurstToken, setFxBurstToken] = useState(0);

  useEffect(() => {
    if (!showIntro || introMarkedRef.current) return;
    introMarkedRef.current = true;
    try {
      sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, [showIntro]);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [localStats, setLocalStats] = useState<LocalPlayerStats>(() => loadLocalStats());
  const [localMatches, setLocalMatches] = useState<MatchRecord[]>(() => loadLocalMatches());
  const [recentMatches, setRecentMatches] = useState<MatchRecord[]>([]);
  const [offlineRoom, setOfflineRoom] = useState<RoomViewState | null>(null);

  // Per-game standardized 3-mode setup modal
  const [setupGameId, setSetupGameId] = useState<GameId | null>(null);

  // True Serverless WebRTC P2P Multiplayer State
  const [p2pRoom, setP2pRoom] = useState<RoomViewState | null>(null);
  const [p2pRole, setP2pRole] = useState<'host' | 'guest' | null>(null);
  const [p2pState, setP2pState] = useState<P2PConnectionState>('idle');
  const [p2pDetail, setP2pDetail] = useState<string | null>(null);
  const [p2pDiagnostics, setP2pDiagnostics] = useState<P2PIceDiagnostics | null>(null);
  const [p2pLatencyMs, setP2pLatencyMs] = useState<number | null>(null);
  const [p2pCandidateType, setP2pCandidateType] = useState<IceCandidateType | null>(null);
  const [p2pReconnectOpen, setP2pReconnectOpen] = useState(false);
  const [p2pSetupOpen, setP2pSetupOpen] = useState(false);
  const [p2pPreferredGame, setP2pPreferredGame] = useState<GameId>('dotsandboxes');
  const [serverPreferredPlayerCount, setServerPreferredPlayerCount] = useState<DotsPlayerCount>(2);
  const [serverPreferredDotsSize, setServerPreferredDotsSize] = useState<DotsSize>(100);

  // Live Socket.IO Server Multiplayer State (2-4P for Dots & Boxes, 2P for duels)
  const [socketState, setSocketState] = useState<SocketConnectionState>('idle');
  const [socketDetail, setSocketDetail] = useState<string | null>(null);
  const [serverRoom, setServerRoom] = useState<RoomViewState | null>(null);
  const [openRooms, setOpenRooms] = useState<RoomSummary[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerSummary[]>([]);
  const [matchmakingActive, setMatchmakingActive] = useState(false);

  const [toastError, setToastError] = useState<string | null>(null);
  const [toastIsError, setToastIsError] = useState(true);
  const toastTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const authGuardRef = useRef(createInFlightGuard());
  const authAbortRef = useRef<AbortController | null>(null);
  const [appActive, setAppActive] = useState(true);

  // Global Exit / Leave-Game Confirmation Dialog State
  const [exitDialog, setExitDialog] = useState<ExitDialogRequest | null>(null);
  const [exitPulseKey, setExitPulseKey] = useState(0);

  // Host-Left Termination Notice (server rooms & Direct P2P guest)
  const [hostLeftNotice, setHostLeftNotice] = useState<{
    code: string;
    gameId: GameId;
    gameTitle: string;
    message: string;
  } | null>(null);

  const serverRoomRef = useRef<RoomViewState | null>(null);
  const p2pRoomRef = useRef<RoomViewState | null>(null);
  const offlineRoomRef = useRef<RoomViewState | null>(null);
  const leavingGuardRef = useRef(false);

  const playerId = authAccount ? authAccount.id : guestPlayerId;
  const activeServerMatch =
    serverRoom && serverRoom.status !== 'waiting' && serverRoom.status !== 'host_left' && serverRoom.status !== 'closed'
      ? serverRoom
      : null;
  const displayedRoom = activeServerMatch ?? p2pRoom ?? offlineRoom;
  const inMatchRef = useRef(Boolean(displayedRoom));
  const pendingLobbyRef = useRef<{
    rooms: RoomSummary[] | null;
    players: OnlinePlayerSummary[] | null;
  }>({ rooms: null, players: null });

  useEffect(() => {
    serverRoomRef.current = serverRoom;
  }, [serverRoom]);

  useEffect(() => {
    p2pRoomRef.current = p2pRoom;
  }, [p2pRoom]);

  useEffect(() => {
    offlineRoomRef.current = offlineRoom;
  }, [offlineRoom]);
  const isLocalOnlyAccount = isLocalAccountId(authAccount?.id);

  useEffect(() => {
    const inMatch = Boolean(displayedRoom);
    inMatchRef.current = inMatch;
    if (!inMatch) {
      const pendingRooms = pendingLobbyRef.current.rooms;
      const pendingPlayers = pendingLobbyRef.current.players;
      pendingLobbyRef.current.rooms = null;
      pendingLobbyRef.current.players = null;
      if (pendingRooms) {
        setOpenRooms((prev) => (isSameRoomSummaries(prev, pendingRooms) ? prev : pendingRooms));
      }
      if (pendingPlayers) {
        setOnlinePlayers((prev) => (isSameOnlinePlayers(prev, pendingPlayers) ? prev : pendingPlayers));
      }
    }
  }, [displayedRoom]);

  const [profileMedia, setProfileMedia] = useState<StoredProfileMedia>(() => loadProfileMedia());
  const [vipSession, setVipSession] = useState<StoredVipSession | null>(() => loadActiveVipSession());

  const effectiveProfile = useMemo(() => {
    const base = buildEffectiveProfile(authAccount ?? profile, playerId, playerName, localStats);
    const avatarUrl = resolveEffectiveAvatarUrl({
      isAuthenticated: Boolean(authAccount),
      accountAvatarUrl: base.avatarUrl,
      guestAvatarUrl: profileMedia.avatarUrl,
    });
    return {
      ...base,
      avatarUrl,
      profileAccentColor: authAccount
        ? base.profileAccentColor || profileMedia.profileAccentColor || '#1D63B8'
        : profileMedia.profileAccentColor || base.profileAccentColor || '#1D63B8',
      isVip: Boolean(base.isFounder || vipSession),
      vipId: vipSession?.vipId ?? base.vipId ?? null,
      vipBadge: vipSession?.badge ?? base.vipBadge ?? null,
      founderEffectsEnabled: base.isFounder ? settings.founderEffectsEnabled !== false : false,
    };
  }, [authAccount, profile, playerId, playerName, localStats, profileMedia, vipSession, settings.founderEffectsEnabled]);

  const effectiveTier = useMemo(
    () =>
      resolveEffectiveTier({
        isFounder: Boolean(effectiveProfile.isFounder),
        accountRole: effectiveProfile.accountRole,
        isVip: Boolean(effectiveProfile.isVip),
        requireFounderRole: true,
      }),
    [effectiveProfile.isFounder, effectiveProfile.accountRole, effectiveProfile.isVip]
  );

  const [tierAppearance, setTierAppearance] = useState<TierAppearanceConfig>(() =>
    loadTierAppearance('player')
  );

  useEffect(() => {
    setTierAppearance(loadTierAppearance(effectiveTier));
  }, [effectiveTier]);

  const sanitizedAppearance = useMemo(
    () => sanitizeAppearanceForTier(tierAppearance, effectiveTier),
    [tierAppearance, effectiveTier]
  );

  const localP2PPeer: P2PPeerInfo = useMemo(
    () => ({
      id: playerId,
      name: effectiveProfile.name,
      avatarColor: effectiveProfile.avatarColor || '#1D63B8',
      avatarUrl: effectiveProfile.avatarUrl ?? null,
      profileAccentColor: effectiveProfile.profileAccentColor ?? null,
      isVip: Boolean(effectiveProfile.isVip),
      vipBadge: effectiveProfile.vipBadge ?? null,
      founderEffectsEnabled: Boolean(effectiveProfile.isFounder && settings.founderEffectsEnabled !== false),
      appearance: sanitizedAppearance,
    }),
    [
      playerId,
      effectiveProfile.name,
      effectiveProfile.avatarColor,
      effectiveProfile.avatarUrl,
      effectiveProfile.profileAccentColor,
      effectiveProfile.isVip,
      effectiveProfile.vipBadge,
      effectiveProfile.isFounder,
      settings.founderEffectsEnabled,
      sanitizedAppearance,
    ]
  );

  const effectiveMatches = useMemo(
    () => mergeMatches(recentMatches, localMatches),
    [recentMatches, localMatches]
  );

  const p2pTransportRef = useRef<P2PPeerTransport | null>(null);
  const p2pHostEngineRef = useRef<P2PHostEngine | null>(null);
  const offlineSessionRef = useRef<OfflineGameSession | null>(null);
  const p2pLastSeqRef = useRef<number>(0);
  const p2pSessionRef = useRef<{
    role: 'host' | 'guest';
    roomCode: string;
    reconnectKey: string;
    gameId: GameId;
    mode: P2PNetworkMode;
    options: RoomOptions;
    guestPeer: P2PPeerInfo | null;
  } | null>(null);
  const p2pLocalPeerRef = useRef(localP2PPeer);
  const p2pHostFounderRef = useRef<{
    isFounder: boolean;
    founderBadge: string | null;
    founderEffectsEnabled: boolean;
  }>({
    isFounder: Boolean(effectiveProfile.isFounder),
    founderBadge: effectiveProfile.founderBadge ?? null,
    founderEffectsEnabled: settings.founderEffectsEnabled !== false,
  });
  const backStateRef = useRef({
    showIntro,
    activeRoom: displayedRoom,
    activeTab,
    modalOpen: false,
    exitDialogOpen: false,
    isExiting: false,
  });
  const webBackGuardRef = useRef<WebBackGuardHandle | null>(null);
  const backHandlersRef = useRef({
    finishIntro: () => {},
    closeModals: () => {},
    leaveRoomNow: () => {},
    openExitDialog: (_req: ExitDialogRequest) => {},
    pulseExitDialog: () => {},
    navigateHome: () => {},
  });

  useEffect(() => {
    p2pLocalPeerRef.current = localP2PPeer;
  }, [localP2PPeer]);

  useEffect(() => {
    p2pHostFounderRef.current = {
      isFounder: Boolean(effectiveProfile.isFounder),
      founderBadge: effectiveProfile.founderBadge ?? null,
      founderEffectsEnabled: settings.founderEffectsEnabled !== false,
    };
  }, [effectiveProfile.isFounder, effectiveProfile.founderBadge, settings.founderEffectsEnabled]);

  const isAnyModalOpen =
    Boolean(setupGameId) ||
    p2pSetupOpen ||
    publicFounderOpen ||
    (p2pReconnectOpen && Boolean(p2pRoom && p2pRole)) ||
    Boolean(exitDialog) ||
    Boolean(hostLeftNotice);

  useEffect(() => {
    backStateRef.current.showIntro = showIntro;
    backStateRef.current.activeRoom = displayedRoom;
    backStateRef.current.activeTab = activeTab;
    backStateRef.current.modalOpen =
      Boolean(setupGameId) ||
      p2pSetupOpen ||
      publicFounderOpen ||
      Boolean(hostLeftNotice) ||
      (p2pReconnectOpen && Boolean(p2pRoom && p2pRole));
    backStateRef.current.exitDialogOpen = Boolean(exitDialog);
  }, [
    showIntro,
    displayedRoom,
    activeTab,
    setupGameId,
    p2pSetupOpen,
    publicFounderOpen,
    hostLeftNotice,
    p2pReconnectOpen,
    p2pRoom,
    p2pRole,
    exitDialog,
  ]);

  // Lock background page scroll while any modal overlay is open
  useEffect(() => {
    if (!isAnyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isAnyModalOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      authAbortRef.current?.abort();
      authAbortRef.current = null;
      authGuardRef.current.release();
      offlineSessionRef.current?.dispose();
      offlineSessionRef.current = null;
      p2pHostEngineRef.current?.dispose();
      p2pHostEngineRef.current = null;
      p2pTransportRef.current?.close();
      p2pTransportRef.current = null;
    };
  }, []);

  const showToast = useCallback((msg: string, isError = true) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastIsError(isError);
    setToastError(msg);
    if (isError) {
      soundEngine.playError();
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastError((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  useEffect(() => {
    soundEngine.updateSettings(settings);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota / disabled storage errors on restricted WebViews
    }
    document.documentElement.classList.toggle('reduced-motion', !settings.animationsEnabled);
  }, [settings]);

  useEffect(() => soundEngine.attachGestureListeners(), []);

  const refreshFounderMeta = useCallback(async () => {
    const [founderRes, statusRes] = await Promise.all([
      authFetchJson<{ founder?: PublicFounderProfile | null }>('/api/founder', {
        timeoutMs: META_REQUEST_TIMEOUT_MS,
      }),
      authFetchJson<{ founderClaimed?: boolean; requiresClaimSecret?: boolean }>(
        '/api/auth/bootstrap-status',
        { timeoutMs: META_REQUEST_TIMEOUT_MS }
      ),
    ]);
    if (founderRes.ok) {
      setPublicFounder(founderRes.data.founder ?? null);
    }
    if (statusRes.ok) {
      setFounderBootstrap({
        founderClaimed: Boolean(statusRes.data.founderClaimed),
        requiresClaimSecret: Boolean(statusRes.data.requiresClaimSecret),
      });
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    const res = await authFetchJson<{ matches?: MatchRecord[] }>('/api/matches?limit=50', {
      timeoutMs: META_REQUEST_TIMEOUT_MS,
    });
    if (res.ok) {
      setRecentMatches(res.data.matches || []);
    }
  }, []);

  useEffect(() => {
    void refreshHistory();
    void refreshFounderMeta();
  }, [refreshFounderMeta, refreshHistory]);

  const handleFinishIntro = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playConfirm();
    try {
      sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setShowIntro(false);
  }, []);

  const cleanupP2PSession = useCallback((notifyPeer = false) => {
    if (notifyPeer && p2pTransportRef.current) {
      p2pTransportRef.current.send({ type: 'leave' });
    }
    p2pHostEngineRef.current?.dispose();
    p2pHostEngineRef.current = null;
    p2pTransportRef.current?.close();
    p2pTransportRef.current = null;
    p2pSessionRef.current = null;
    p2pLastSeqRef.current = 0;
    setP2pRoom(null);
    setP2pRole(null);
    setP2pState('idle');
    setP2pDetail(null);
    setP2pDiagnostics(null);
    setP2pLatencyMs(null);
    setP2pCandidateType(null);
    setP2pReconnectOpen(false);
  }, []);

  useEffect(() => {
    socketClient.setCallbacks({
      onConnectionState: (state, detail) => {
        setSocketState((prev) => {
          if (state === 'connected' && prev !== 'connected') {
            soundEngine.playPlayerConnect();
          }
          return state;
        });
        setSocketDetail(detail ?? null);
      },
      onRoomState: (nextRoom) => {
        if (nextRoom.status === 'host_left') {
          clearActiveRoomCode();
          setMatchmakingActive(false);
          setExitDialog(null);
          serverRoomRef.current = null;
          setServerRoom(null);
          const gameTitle = GAME_CATALOG.find((g) => g.id === nextRoom.gameId)?.title ?? nextRoom.gameId;
          setHostLeftNotice({
            code: nextRoom.code,
            gameId: nextRoom.gameId,
            gameTitle,
            message: 'The host has left the game.',
          });
          soundEngine.playBackNav();
          return;
        }
        if (nextRoom.status === 'closed') {
          clearActiveRoomCode();
          setMatchmakingActive(false);
          setExitDialog(null);
          serverRoomRef.current = null;
          setServerRoom(null);
          showToast('This room has been closed.', false);
          return;
        }
        setMatchmakingActive(false);
        setServerRoom((prev) => {
          if (isSameRoomSnapshot(prev, nextRoom)) return prev;
          if (prev && prev.status !== 'finished' && nextRoom.status === 'finished') {
            playRoomFinishCue(nextRoom);
            void refreshHistory();
          } else if ((!prev || prev.status === 'waiting') && nextRoom.status === 'playing') {
            soundEngine.playGameOpen();
          } else if (prev && prev.status === 'playing' && nextRoom.status === 'playing') {
            const prevTurn = getRoomTurnSeat(prev);
            const nextTurn = getRoomTurnSeat(nextRoom);
            if (prevTurn !== null && nextTurn !== null && prevTurn !== nextTurn) {
              soundEngine.playTurnChange();
            }
          }
          serverRoomRef.current = nextRoom;
          return nextRoom;
        });
      },
      onAvatarUpdated: (payload) => {
        setServerRoom((prev) => {
          if (!prev || prev.code !== payload.code) return prev;
          let changed = false;
          const nextPlayers = prev.players.map((p) => {
            if (p.id !== payload.playerId) return p;
            if (p.avatarUrl === payload.avatarUrl && p.avatarVersion === payload.avatarVersion) return p;
            changed = true;
            return { ...p, avatarUrl: payload.avatarUrl, avatarVersion: payload.avatarVersion };
          });
          if (!changed) return prev;
          const updated = { ...prev, players: nextPlayers };
          serverRoomRef.current = updated;
          return updated;
        });
        setOnlinePlayers((prev) => {
          let changed = false;
          const next = prev.map((p) => {
            if (p.id !== payload.playerId) return p;
            if (p.avatarUrl === payload.avatarUrl && p.avatarVersion === payload.avatarVersion) return p;
            changed = true;
            return { ...p, avatarUrl: payload.avatarUrl, avatarVersion: payload.avatarVersion };
          });
          return changed ? next : prev;
        });
        setPublicFounder((prev) => {
          if (!prev || prev.userId !== payload.playerId) return prev;
          if (prev.avatarUrl === payload.avatarUrl) return prev;
          return { ...prev, avatarUrl: payload.avatarUrl };
        });
      },
      onFxEvent: (event) => {
        const active = serverRoomRef.current;
        if (!active || active.code !== event.code) return;
        setFxBurstToken((n) => n + 1);
      },
      onHostLeft: (payload) => {
        clearActiveRoomCode();
        setMatchmakingActive(false);
        setExitDialog(null);
        serverRoomRef.current = null;
        setServerRoom(null);
        const gameTitle = GAME_CATALOG.find((g) => g.id === payload.gameId)?.title ?? payload.gameId;
        setHostLeftNotice({
          code: payload.code,
          gameId: payload.gameId,
          gameTitle,
          message: payload.message || 'The host has left the game.',
        });
        soundEngine.playBackNav();
      },
      onPlayerLeft: (payload) => {
        if (payload.matchContinues) {
          showToast(`${payload.playerName} left the match.`, false);
        }
      },
      onRoomClosed: (payload) => {
        clearActiveRoomCode();
        setMatchmakingActive(false);
        setExitDialog(null);
        serverRoomRef.current = null;
        setServerRoom((cur) => (cur?.code === payload.code ? null : cur));
        showToast(payload.message || `Room ${payload.code} was closed.`, false);
      },
      onRoomExpired: (payload) => {
        clearActiveRoomCode();
        serverRoomRef.current = null;
        setServerRoom((cur) => (cur?.code === payload.code ? null : cur));
        showToast(payload.reason || `Room ${payload.code} expired.`, false);
      },
      onLobbyRooms: (rooms) => {
        if (inMatchRef.current) {
          pendingLobbyRef.current.rooms = rooms;
          return;
        }
        setOpenRooms((prev) => (isSameRoomSummaries(prev, rooms) ? prev : rooms));
      },
      onLobbyOnline: (players) => {
        if (inMatchRef.current) {
          pendingLobbyRef.current.players = players;
          return;
        }
        setOnlinePlayers((prev) => (isSameOnlinePlayers(prev, players) ? prev : players));
      },
      onMatched: () => {
        setMatchmakingActive(false);
        soundEngine.playSuccess();
      },
      onInvite: (invite) => {
        showToast(`${invite.fromPlayerName} invited you to room ${invite.roomCode}!`, false);
      },
    });
    return () => {
      socketClient.dispose();
    };
  }, [refreshHistory, showToast]);

  const registerSocketIdentity = useCallback(() => {
    void socketClient.registerIdentity({
      playerId,
      name: effectiveProfile.name,
      avatarColor: effectiveProfile.avatarColor || '#1D63B8',
      avatarUrl: effectiveProfile.avatarUrl ?? null,
      profileAccentColor: effectiveProfile.profileAccentColor ?? null,
      authToken,
      founderEffectsEnabled: Boolean(effectiveProfile.isFounder && settings.founderEffectsEnabled !== false),
      isVip: Boolean(effectiveProfile.isVip),
      vipBadge: effectiveProfile.vipBadge ?? null,
      appearance: sanitizedAppearance,
    });
  }, [
    authToken,
    effectiveProfile.avatarColor,
    effectiveProfile.avatarUrl,
    effectiveProfile.isFounder,
    effectiveProfile.isVip,
    effectiveProfile.name,
    effectiveProfile.profileAccentColor,
    effectiveProfile.vipBadge,
    playerId,
    sanitizedAppearance,
    settings.founderEffectsEnabled,
  ]);

  useEffect(() => {
    if (socketState === 'connected') {
      registerSocketIdentity();
    }
  }, [registerSocketIdentity, socketState]);

  const handleConnectServer = useCallback(() => {
    socketClient.ensureConnected();
    if (socketClient.isConnected()) {
      registerSocketIdentity();
    }
  }, [registerSocketIdentity]);

  const handleRetryServer = useCallback(() => {
    socketClient.reconnectWithCurrentUrl();
  }, []);

  const handleCreateServerRoom = useCallback(
    async (gameId: GameId, options: RoomOptions) => {
      setHostLeftNotice(null);
      handleConnectServer();
      const res = await socketClient.createRoom(gameId, options);
      if (!res.ok) return { ok: false as const, error: res.error };
      if (res.room) {
        serverRoomRef.current = res.room;
        setServerRoom(res.room);
      }
      setOfflineRoom(null);
      offlineRoomRef.current = null;
      offlineSessionRef.current?.dispose();
      offlineSessionRef.current = null;
      return { ok: true as const, code: res.code };
    },
    [handleConnectServer]
  );

  const handleJoinServerRoom = useCallback(
    async (code: string) => {
      setHostLeftNotice(null);
      handleConnectServer();
      const res = await socketClient.joinRoom(code);
      if (!res.ok) return { ok: false as const, error: res.error };
      if (res.room) {
        serverRoomRef.current = res.room;
        setServerRoom(res.room);
      }
      setOfflineRoom(null);
      offlineRoomRef.current = null;
      offlineSessionRef.current?.dispose();
      offlineSessionRef.current = null;
      return { ok: true as const, code: res.code };
    },
    [handleConnectServer]
  );

  const handleToggleReady = useCallback(async (ready?: boolean) => {
    const res = await socketClient.setReady(ready);
    if (!res.ok) return { ok: false as const, error: res.error };
    if (res.room) setServerRoom(res.room);
    return { ok: true as const };
  }, []);

  const handleStartServerRoom = useCallback(async () => {
    const res = await socketClient.startRoom();
    if (!res.ok) return { ok: false as const, error: res.error };
    return { ok: true as const };
  }, []);

  const handleQuickMatchServer = useCallback(
    async (gameId: GameId, options: RoomOptions) => {
      handleConnectServer();
      const res = await socketClient.joinMatchmaking(gameId, options);
      if (!res.ok) return { ok: false as const, error: res.error };
      if (!res.matched) {
        setMatchmakingActive(true);
        return { ok: true as const, waiting: true };
      }
      setMatchmakingActive(false);
      return { ok: true as const, waiting: false };
    },
    [handleConnectServer]
  );

  const handleCancelMatchmaking = useCallback(() => {
    setMatchmakingActive(false);
    void socketClient.leaveMatchmaking();
  }, []);

  const handleLeaveRoom = useCallback(
    (targetTab?: NavTab | null) => {
      if (leavingGuardRef.current) return;
      leavingGuardRef.current = true;
      try {
        soundEngine.playBackNav();
        setExitDialog(null);
        setHostLeftNotice(null);
        setMatchmakingActive(false);

        const activeServer = serverRoomRef.current;
        const activeP2P = p2pRoomRef.current;
        const activeOffline = offlineRoomRef.current;

        clearActiveRoomCode();

        if (activeServer) {
          serverRoomRef.current = null;
          setServerRoom(null);
          void socketClient.leaveRoom(activeServer.code, activeServer.sessionId);
        }
        if (activeP2P || p2pTransportRef.current) {
          p2pRoomRef.current = null;
          cleanupP2PSession(true);
        }
        if (activeOffline || offlineSessionRef.current) {
          offlineRoomRef.current = null;
          offlineSessionRef.current?.dispose();
          offlineSessionRef.current = null;
          setOfflineRoom(null);
        }

        if (targetTab) {
          setActiveTab(targetTab);
        }
      } finally {
        window.setTimeout(() => {
          leavingGuardRef.current = false;
        }, 120);
      }
    },
    [cleanupP2PSession]
  );

  const openLeaveOrExecute = useCallback(
    (targetTab?: NavTab | null) => {
      if (!displayedRoom) {
        if (targetTab) setActiveTab(targetTab);
        return;
      }
      if (!isMatchInProgress(displayedRoom)) {
        handleLeaveRoom(targetTab);
        return;
      }
      const gameTitle = GAME_CATALOG.find((g) => g.id === displayedRoom.gameId)?.title;
      soundEngine.playMenuOpen();
      setExitDialog({
        kind: 'leave-game',
        matchKind: detectMatchKind(displayedRoom),
        gameTitle,
        pendingTab: targetTab ?? null,
      });
    },
    [displayedRoom, handleLeaveRoom]
  );

  const handleRequestExitApp = useCallback(() => {
    const gameTitle = displayedRoom
      ? GAME_CATALOG.find((g) => g.id === displayedRoom.gameId)?.title
      : undefined;
    soundEngine.playMenuOpen();
    setExitDialog({
      kind: 'exit-app',
      matchKind: isMatchInProgress(displayedRoom) ? detectMatchKind(displayedRoom) : 'none',
      gameTitle: isMatchInProgress(displayedRoom) ? gameTitle : undefined,
      pendingTab: null,
    });
  }, [displayedRoom]);

  const handleConfirmExitDialog = useCallback(() => {
    const req = exitDialog;
    setExitDialog(null);
    if (!req) return;

    if (req.kind === 'leave-game') {
      handleLeaveRoom(req.pendingTab);
      return;
    }

    // Confirmed EXIT APP — mark exiting flag first to prevent infinite back loops
    backStateRef.current.isExiting = true;
    clearActiveRoomCode();
    setHostLeftNotice(null);
    const activeServer = serverRoomRef.current;
    if (activeServer) {
      serverRoomRef.current = null;
      void socketClient.leaveRoom(activeServer.code, activeServer.sessionId);
      setServerRoom(null);
    }
    if (p2pTransportRef.current) {
      p2pTransportRef.current.send({ type: 'leave' });
    }
    offlineRoomRef.current = null;
    offlineSessionRef.current?.dispose();
    offlineSessionRef.current = null;
    p2pRoomRef.current = null;
    p2pHostEngineRef.current?.dispose();
    p2pHostEngineRef.current = null;
    p2pTransportRef.current?.close();
    p2pTransportRef.current = null;
    p2pSessionRef.current = null;

    if (Capacitor.isNativePlatform()) {
      void exitNativeApp();
      return;
    }

    // Browser fallback: disarm guard and allow one clean back navigation; never loop
    webBackGuardRef.current?.allowExit();
    webBackGuardRef.current = null;
    showToast('You can safely close this tab now.', false);
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
    }
    exitTimerRef.current = window.setTimeout(() => {
      backStateRef.current.isExiting = false;
      exitTimerRef.current = null;
    }, 600);
  }, [exitDialog, handleLeaveRoom, serverRoom, showToast]);

  const handleCancelExitDialog = useCallback(() => {
    setExitDialog(null);
  }, []);

  // Keep latest handlers in a ref so Back listeners register strictly once on mount
  useEffect(() => {
    backHandlersRef.current = {
      finishIntro: handleFinishIntro,
      closeModals: () => {
        setSetupGameId(null);
        setP2pSetupOpen(false);
        setP2pReconnectOpen(false);
        setPublicFounderOpen(false);
        setHostLeftNotice(null);
      },
      leaveRoomNow: () => handleLeaveRoom(null),
      openExitDialog: (req) => {
        soundEngine.playMenuOpen();
        setExitDialog(req);
      },
      pulseExitDialog: () => {
        setExitPulseKey((k) => k + 1);
      },
      navigateHome: () => {
        soundEngine.playBackNav();
        setActiveTab('dashboard');
      },
    };
  }, [handleFinishIntro, handleLeaveRoom]);

  // Single mount-time registration: Android hardware/predictive back, web back guard, lifecycle health
  useEffect(() => {
    const dispatchBack = (): boolean => {
      const state = backStateRef.current;
      const decision = resolveBackAction({
        showIntro: state.showIntro,
        exitDialogOpen: state.exitDialogOpen,
        modalOpen: state.modalOpen,
        activeRoom: state.activeRoom,
        activeTab: state.activeTab,
        isExiting: state.isExiting,
      });

      const handlers = backHandlersRef.current;
      switch (decision.type) {
        case 'ignore':
          if (state.exitDialogOpen) {
            handlers.pulseExitDialog();
          }
          return true;
        case 'finish-intro':
          handlers.finishIntro();
          return true;
        case 'close-modal':
          handlers.closeModals();
          return true;
        case 'leave-finished-game':
          handlers.leaveRoomNow();
          return true;
        case 'confirm-leave-game': {
          const room = state.activeRoom;
          const gameTitle = room
            ? GAME_CATALOG.find((g) => g.id === room.gameId)?.title
            : undefined;
          handlers.openExitDialog({
            kind: 'leave-game',
            matchKind: decision.matchKind,
            gameTitle,
            pendingTab: null,
          });
          return true;
        }
        case 'navigate-home':
          handlers.navigateHome();
          return true;
        case 'confirm-exit-app':
          handlers.openExitDialog({
            kind: 'exit-app',
            matchKind: 'none',
            pendingTab: null,
          });
          return true;
      }
    };

    let cleanupShell: (() => void) | undefined;
    let cleanupLifecycle: (() => void) | undefined;

    void initAndroidAppShell({
      onHardwareBack: dispatchBack,
    }).then((fn) => {
      cleanupShell = fn;
    });

    const webGuard = enableWebBackGuard(() => {
      dispatchBack();
    });
    webBackGuardRef.current = webGuard;

    void subscribeAppLifecycle((isActive) => {
      setAppLifecycleActive(isActive);
      setAppActive(isActive);
      if (!isActive) return;
      const transport = p2pTransportRef.current;
      if (!transport) return;
      const health = transport.checkConnectionHealth();
      if (health === 'connected' && p2pSessionRef.current?.role === 'guest') {
        transport.send({
          type: 'state:request',
          lastSeq: p2pLastSeqRef.current,
        });
      }
    }).then((fn) => {
      cleanupLifecycle = fn;
    });

    return () => {
      cleanupShell?.();
      cleanupLifecycle?.();
      webGuard.dispose();
      if (webBackGuardRef.current === webGuard) {
        webBackGuardRef.current = null;
      }
    };
  }, []);

  const applyAuthenticatedSession = useCallback(
    (token: string, account: PlayerProfile) => {
      setAuthToken(token);
      setAuthAccount(account);
      setProfile(account);
      setPlayerName(account.name);
      clearLegacyPlayerName();
      void refreshFounderMeta();
      void refreshHistory();
    },
    [refreshFounderMeta, refreshHistory]
  );

  const runAuthMutation = async (
    path: string,
    payload: Record<string, unknown>,
    options?: { requireFounder?: boolean }
  ) => {
    if (!authGuardRef.current.tryAcquire()) {
      return { ok: false as const, error: 'A verification request is already in progress.' };
    }
    const controller = new AbortController();
    authAbortRef.current = controller;
    try {
      const res = await authFetchJson<{ token?: unknown; account?: unknown }>(path, {
        method: 'POST',
        body: payload,
        signal: controller.signal,
      });
      if (!res.ok) {
        if (options?.requireFounder && res.status === 409) {
          void refreshFounderMeta();
        }
        return { ok: false as const, error: res.error, status: res.status };
      }
      const validated = validateAuthSessionPayload(res.data, options);
      if (!validated.ok) {
        return { ok: false as const, error: validated.error, status: 500 };
      }
      applyAuthenticatedSession(validated.token, validated.account);
      return { ok: true as const };
    } finally {
      if (authAbortRef.current === controller) {
        authAbortRef.current = null;
      }
      authGuardRef.current.release();
    }
  };

  const shouldFallbackToLocalAuth = (status: number) => {
    return status === 0 || status === 404 || status >= 500;
  };

  const applyLocalAccountSession = (account: PlayerProfile) => {
    setAuthToken(null);
    setAuthAccount(account);
    setProfile(account);
    setPlayerName(account.name);
    clearLegacyPlayerName();
    offlineSessionRef.current?.updatePlayerIdentity({
      name: account.name,
      avatarUrl: account.avatarUrl ?? null,
      isFounder: false,
      founderBadge: null,
    });
  };

  const handleLogin = async (input: { email: string; password: string }) => {
    if (Capacitor.isNativePlatform() && !getServerBaseUrl()) {
      const localRes = await loginLocalAccount(input);
      if (localRes.ok) applyLocalAccountSession(localRes.account);
      return localRes.ok ? { ok: true as const } : { ok: false as const, error: localRes.error };
    }
    const res = await runAuthMutation('/api/auth/login', input);
    if (res.ok) return res;
    if (shouldFallbackToLocalAuth(res.status ?? 0)) {
      const localRes = await loginLocalAccount(input);
      if (localRes.ok) {
        applyLocalAccountSession(localRes.account);
        return { ok: true as const };
      }
      return { ok: false as const, error: localRes.error };
    }
    return { ok: false as const, error: res.error };
  };

  const handleRegisterAccount = async (input: {
    email: string;
    password: string;
    displayName: string;
  }) => {
    if (Capacitor.isNativePlatform() && !getServerBaseUrl()) {
      const localRes = await registerLocalAccount(input);
      if (localRes.ok) applyLocalAccountSession(localRes.account);
      return localRes.ok ? { ok: true as const } : { ok: false as const, error: localRes.error };
    }
    const res = await runAuthMutation('/api/auth/register', { ...input, linkPlayerId: guestPlayerId });
    if (res.ok) return res;
    if (shouldFallbackToLocalAuth(res.status ?? 0)) {
      const localRes = await registerLocalAccount(input);
      if (localRes.ok) {
        applyLocalAccountSession(localRes.account);
        return { ok: true as const };
      }
      return { ok: false as const, error: localRes.error };
    }
    return { ok: false as const, error: res.error };
  };

  const handleClaimFounder = async (input: {
    email: string;
    password: string;
    displayName: string;
    claimSecret?: string;
  }) => {
    const res = await runAuthMutation(
      '/api/auth/claim-founder',
      { ...input, linkPlayerId: guestPlayerId },
      { requireFounder: true }
    );
    if (!res.ok && shouldFallbackToLocalAuth(res.status ?? 0)) {
      return {
        ok: false as const,
        error:
          'Founder verification requires a live trusted authentication server. Local-only device mode cannot verify Founder ownership.',
      };
    }
    return res.ok ? { ok: true as const } : { ok: false as const, error: res.error };
  };

  const handleUpdateAccountProfile = async (patch: AccountProfilePatch) => {
    if (authAccount && isLocalAccountId(authAccount.id)) {
      const localRes = updateLocalAccountProfile(authAccount.id, patch);
      if (!localRes.ok) {
        return { ok: false as const, error: localRes.error };
      }
      if (patch.avatarUrl !== undefined || patch.profileAccentColor !== undefined) {
        setProfileMedia(
          saveProfileMedia({
            avatarUrl: patch.avatarUrl,
            profileAccentColor: patch.profileAccentColor ?? undefined,
          })
        );
      }
      applyLocalAccountSession(localRes.account);
      return { ok: true as const };
    }
    if (!authToken) {
      if (patch.avatarUrl !== undefined || patch.profileAccentColor !== undefined) {
        const savedMedia = saveProfileMedia({
          avatarUrl: patch.avatarUrl,
          profileAccentColor: patch.profileAccentColor ?? undefined,
        });
        setProfileMedia(savedMedia);
        if (patch.avatarUrl !== undefined && socketClient.isConnected()) {
          void socketClient.updateAvatar(patch.avatarUrl ?? null).then((ack) => {
            if (ack.ok && ack.avatarUrl) {
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      avatarUrl: ack.avatarUrl,
                      avatarVersion: ack.avatarVersion,
                    }
                  : prev
              );
            }
          });
        }
        return { ok: true as const };
      }
      return { ok: false as const, error: 'Sign in first to update account settings.' };
    }
    let nextPatch: AccountProfilePatch = patch;
    if (typeof patch.avatarUrl === 'string' && patch.avatarUrl.startsWith('data:')) {
      const uploadRes = await authFetchJson<{
        ok?: boolean;
        avatarUrl?: string | null;
        avatarVersion?: number;
        account?: PlayerProfile;
      }>('/api/profile/avatar', {
        method: 'POST',
        bearerToken: authToken,
        body: { avatarData: patch.avatarUrl },
      });
      if (!uploadRes.ok) {
        return { ok: false as const, error: uploadRes.error };
      }
      const { avatarUrl: _ignoredDataUrl, ...restPatch } = patch;
      if (Object.keys(restPatch).length === 0 && uploadRes.data.account) {
        const updated = uploadRes.data.account;
        setAuthAccount(updated);
        setProfile(updated);
        setPlayerName(updated.name);
        clearLegacyPlayerName();
        offlineSessionRef.current?.updatePlayerIdentity({
          name: updated.name,
          avatarUrl: updated.avatarUrl ?? null,
          isFounder: Boolean(updated.isFounder),
          founderBadge: updated.isFounder ? updated.founderBadge ?? null : null,
        });
        void refreshFounderMeta();
        return { ok: true as const };
      }
      nextPatch = { ...restPatch, avatarUrl: uploadRes.data.avatarUrl ?? null };
    }
    const res = await authFetchJson<{ account?: PlayerProfile }>('/api/account/profile', {
      method: 'PATCH',
      bearerToken: authToken,
      body: nextPatch,
    });
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    const updated = res.data.account;
    if (!updated || typeof updated.id !== 'string') {
      return { ok: false as const, error: 'Server returned an invalid updated profile.' };
    }
    setAuthAccount(updated);
    setProfile(updated);
    setPlayerName(updated.name);
    clearLegacyPlayerName();
    offlineSessionRef.current?.updatePlayerIdentity({
      name: updated.name,
      avatarUrl: updated.avatarUrl ?? null,
      isFounder: Boolean(updated.isFounder),
      founderBadge: updated.isFounder ? updated.founderBadge ?? null : null,
    });
    void refreshFounderMeta();
    return { ok: true as const };
  };

  const handleLogout = () => {
    clearActiveRoomCode();
    setHostLeftNotice(null);
    const activeServer = serverRoomRef.current;
    if (activeServer) {
      serverRoomRef.current = null;
      void socketClient.leaveRoom(activeServer.code, activeServer.sessionId);
      setServerRoom(null);
    }
    setAuthToken(null);
    setAuthAccount(null);
    setProfile(null);
    clearActiveVipSession();
    setVipSession(null);
    setTierAppearance(loadTierAppearance('player'));
    setProfileMedia(saveProfileMedia({ avatarUrl: null, profileAccentColor: '#1D63B8' }));
    setRecentMatches([]);
    clearLegacyPlayerName();
    const isolatedGuestName = getOrCreateGuestName();
    setPlayerName(isolatedGuestName);
    offlineSessionRef.current?.updatePlayerIdentity({
      name: isolatedGuestName,
      avatarUrl: null,
      isFounder: false,
      founderBadge: null,
    });
    void refreshFounderMeta();
    void refreshHistory();
  };

  const persistOfflineFinish = useCallback(
    (match?: MatchRecord) => {
      if (!match) return;
      const saved = recordLocalMatch(match, playerId);
      setLocalStats(saved.stats);
      setLocalMatches(saved.matches);
    },
    [playerId]
  );

  const handleP2PCancel = useCallback(() => {
    p2pTransportRef.current?.close();
    p2pTransportRef.current = null;
    if (!p2pRoom) {
      p2pHostEngineRef.current?.dispose();
      p2pHostEngineRef.current = null;
      p2pSessionRef.current = null;
      setP2pRole(null);
      setP2pDiagnostics(null);
    }
    setP2pState('idle');
    setP2pDetail(null);
  }, [p2pRoom]);

  const handleP2PCreateOffer = useCallback(
    async (req: P2PHostOfferRequest) => {
      const existingEngine = p2pHostEngineRef.current;
      const reusingEngine = Boolean(req.isReconnect && existingEngine);

      if (!reusingEngine) {
        p2pHostEngineRef.current?.dispose();
        p2pHostEngineRef.current = null;
      }
      p2pTransportRef.current?.close();

      p2pSessionRef.current = {
        role: 'host',
        roomCode: req.roomCode,
        reconnectKey: req.reconnectKey,
        gameId: req.gameId,
        mode: req.mode,
        options: req.options,
        guestPeer: p2pSessionRef.current?.guestPeer ?? null,
      };
      setP2pRole('host');
      setP2pLatencyMs(null);
      setP2pCandidateType(null);

      const transport = new P2PPeerTransport({
        onDiagnostics: (diag) => setP2pDiagnostics(diag),
        onLatency: (rtt, cType) => {
          setP2pLatencyMs(rtt);
          setP2pCandidateType(cType);
        },
        onStateChange: (nextState, detail) => {
          setP2pState(nextState);
          setP2pDetail(detail ?? null);
          if (nextState === 'connected') {
            offlineSessionRef.current?.dispose();
            offlineSessionRef.current = null;
            setOfflineRoom(null);
            setP2pReconnectOpen(false);
            setP2pSetupOpen(false);
            const session = p2pSessionRef.current;
            if (!session) return;
            let engine = p2pHostEngineRef.current;
            if (engine && engine.roomCode === session.roomCode) {
              engine.setPeerConnected(1, true);
              const gView = engine.buildViewForSeat(1);
              transport.send({
                type: 'state:sync',
                seq: engine.getStateSeq(),
                room: gView,
              });
              setP2pRoom(engine.buildViewForSeat(0));
            } else {
              engine = new P2PHostEngine({
                gameId: session.gameId,
                roomCode: session.roomCode,
                reconnectKey: session.reconnectKey,
                options: session.options,
                hostPlayer: {
                  ...p2pLocalPeerRef.current,
                  isFounder: p2pHostFounderRef.current.isFounder,
                  founderBadge: p2pHostFounderRef.current.founderBadge,
                  founderEffectsEnabled: p2pHostFounderRef.current.founderEffectsEnabled,
                },
                guestPlayer: session.guestPeer ?? {
                  id: 'p2p-guest',
                  name: 'Friend',
                  avatarColor: '#BE123C',
                },
                onStateChange: (hostView, guestView, seq) => {
                  setP2pRoom((prev) => {
                    if (prev && prev.status !== 'finished' && hostView.status === 'finished') {
                      playRoomFinishCue(hostView);
                    }
                    return hostView;
                  });
                  p2pTransportRef.current?.send({
                    type: 'state:sync',
                    seq,
                    room: guestView,
                  });
                },
                onMatchFinished: (record) => {
                  persistOfflineFinish(record);
                },
              });
              p2pHostEngineRef.current = engine;
              engine.start();
              soundEngine.playGameOpen();
            }
          } else if (nextState === 'disconnected' || nextState === 'failed') {
            p2pHostEngineRef.current?.setPeerConnected(1, false);
          }
        },
        onMessage: (msg) => {
          const engine = p2pHostEngineRef.current;
          if (!engine) return;
          if (msg.type === 'hello') {
            if (msg.reconnectKey !== engine.reconnectKey) {
              transport.send({ type: 'error', message: 'Reconnect key mismatch.' });
              return;
            }
            if (p2pSessionRef.current) {
              p2pSessionRef.current.guestPeer = msg.peer;
            }
            engine.attachGuest(msg.peer);
            transport.send({
              type: 'state:sync',
              seq: engine.getStateSeq(),
              room: engine.buildViewForSeat(1),
            });
          } else if (msg.type === 'action') {
            const res = engine.applyAction(1, msg.actionType, msg.data, msg.actionId);
            if (!res.ok) {
              transport.send({ type: 'error', message: res.error });
            }
          } else if (msg.type === 'rematch') {
            engine.voteRematch(1);
          } else if (msg.type === 'state:request') {
            transport.send({
              type: 'state:sync',
              seq: engine.getStateSeq(),
              room: engine.buildViewForSeat(1),
            });
          } else if (msg.type === 'leave') {
            engine.setPeerConnected(1, false);
            setP2pState('disconnected');
            setP2pDetail('Your friend left the direct P2P match.');
            showToast('Your friend left the direct P2P match.', false);
          }
        },
      });

      p2pTransportRef.current = transport;
      try {
        const res = await transport.createOffer({
          gameId: req.gameId,
          roomCode: req.roomCode,
          reconnectKey: req.reconnectKey,
          mode: req.mode,
          options: req.options,
          hostPeer: p2pLocalPeerRef.current,
          isReconnect: req.isReconnect,
        });
        return { ok: true as const, code: res.code, diagnostics: res.diagnostics };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not create WebRTC offer.';
        setP2pState('failed');
        setP2pDetail(message);
        return { ok: false as const, error: message };
      }
    },
    [persistOfflineFinish, showToast]
  );

  const handleP2PApplyAnswer = useCallback(async (answerCode: string) => {
    const transport = p2pTransportRef.current;
    if (!transport) {
      return { ok: false as const, error: 'Generate an Invite Offer first.' };
    }
    const res = await transport.applyAnswer(answerCode);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    if (p2pSessionRef.current) {
      p2pSessionRef.current.guestPeer = res.answer.p;
    }
    return { ok: true as const };
  }, []);

  const handleP2PAcceptOffer = useCallback(
    async (offerCode: string) => {
      p2pHostEngineRef.current?.dispose();
      p2pHostEngineRef.current = null;
      p2pTransportRef.current?.close();
      setP2pRole('guest');
      setP2pLatencyMs(null);
      setP2pCandidateType(null);

      const transport = new P2PPeerTransport({
        onDiagnostics: (diag) => setP2pDiagnostics(diag),
        onLatency: (rtt, cType) => {
          setP2pLatencyMs(rtt);
          setP2pCandidateType(cType);
        },
        onStateChange: (nextState, detail) => {
          setP2pState(nextState);
          setP2pDetail(detail ?? null);
          if (nextState === 'connected') {
            offlineSessionRef.current?.dispose();
            offlineSessionRef.current = null;
            setOfflineRoom(null);
            setP2pReconnectOpen(false);
            setP2pSetupOpen(false);
            const session = p2pSessionRef.current;
            if (session) {
              transport.send({
                type: 'hello',
                peer: p2pLocalPeerRef.current,
                reconnectKey: session.reconnectKey,
              });
              transport.send({
                type: 'state:request',
                lastSeq: p2pLastSeqRef.current,
              });
            }
          }
        },
        onMessage: (msg) => {
          if (msg.type === 'state:sync') {
            const incoming = msg.room;
            setP2pRoom((prev) => {
              const sameRoom = prev?.code === incoming.code;
              if (sameRoom && msg.seq < p2pLastSeqRef.current) {
                return prev;
              }
              p2pLastSeqRef.current = msg.seq;
              if (!prev) {
                soundEngine.playGameOpen();
              } else if (prev.status !== 'finished' && incoming.status === 'finished') {
                playRoomFinishCue(incoming);
                const record = buildGuestP2PMatchRecord(incoming);
                if (record) persistOfflineFinish(record);
              }
              return incoming;
            });
          } else if (msg.type === 'error') {
            showToast(msg.message);
          } else if (msg.type === 'leave') {
            const leftRoom = p2pRoomRef.current;
            const gameId = leftRoom?.gameId ?? p2pSessionRef.current?.gameId ?? 'dotsandboxes';
            const code = leftRoom?.code ?? p2pSessionRef.current?.roomCode ?? 'P2P';
            const gameTitle = GAME_CATALOG.find((g) => g.id === gameId)?.title ?? gameId;
            p2pRoomRef.current = null;
            cleanupP2PSession(false);
            setHostLeftNotice({
              code,
              gameId,
              gameTitle,
              message: 'The host has left the game.',
            });
            soundEngine.playBackNav();
          }
        },
      });

      p2pTransportRef.current = transport;
      const res = await transport.acceptOffer(offerCode, p2pLocalPeerRef.current);
      if (!res.ok) {
        return { ok: false as const, error: res.error };
      }

      const prevRoom = p2pSessionRef.current?.roomCode;
      if (prevRoom && prevRoom !== res.offer.r) {
        p2pLastSeqRef.current = 0;
      }
      p2pSessionRef.current = {
        role: 'guest',
        roomCode: res.offer.r,
        reconnectKey: res.offer.k,
        gameId: res.offer.g,
        mode: res.offer.m,
        options: res.offer.o ?? {},
        guestPeer: null,
      };
      return {
        ok: true as const,
        code: res.code,
        offer: res.offer,
        diagnostics: res.diagnostics,
      };
    },
    [cleanupP2PSession, persistOfflineFinish, showToast]
  );

  const arenaP2PStatus: ArenaP2PStatus | null = useMemo(() => {
    if (!p2pRoom || !p2pRole) return null;
    return {
      role: p2pRole,
      connectionState: p2pState,
      mode: p2pSessionRef.current?.mode ?? 'internet',
      latencyMs: p2pLatencyMs,
      candidateType: p2pCandidateType,
      diagnostics: p2pDiagnostics,
      detail: p2pDetail,
      onOpenReconnect: () => setP2pReconnectOpen(true),
    };
  }, [p2pRoom, p2pRole, p2pState, p2pLatencyMs, p2pCandidateType, p2pDiagnostics, p2pDetail]);

  const handleStartLocalSession = useCallback(
    (gameId: GameId, mode: 'offline' | 'robot', options: RoomOptions = {}) => {
      soundEngine.unlock();
      offlineSessionRef.current?.dispose();
      offlineSessionRef.current = null;
      cleanupP2PSession(false);

      const session = new OfflineGameSession({
        gameId,
        playerId,
        playerName: effectiveProfile.name,
        avatarUrl: effectiveProfile.avatarUrl,
        profileAccentColor: effectiveProfile.profileAccentColor,
        isFounder: Boolean(effectiveProfile.isFounder),
        founderBadge: effectiveProfile.founderBadge,
        founderEffectsEnabled: settings.founderEffectsEnabled !== false,
        isVip: Boolean(effectiveProfile.isVip),
        vipBadge: effectiveProfile.vipBadge,
        options: {
          ...options,
          playMode: mode,
          vsBot: mode === 'robot',
        },
        onStateChange: (nextRoom) => {
          setOfflineRoom((prev) => {
            if (prev && prev.status !== 'finished' && nextRoom.status === 'finished') {
              playRoomFinishCue(nextRoom);
            }
            return nextRoom;
          });
        },
        onMatchFinished: (record) => {
          persistOfflineFinish(record);
        },
      });
      offlineSessionRef.current = session;
      setOfflineRoom(session.start());
      soundEngine.playGameOpen();
    },
    [
      cleanupP2PSession,
      effectiveProfile.avatarUrl,
      effectiveProfile.founderBadge,
      effectiveProfile.isFounder,
      effectiveProfile.isVip,
      effectiveProfile.name,
      effectiveProfile.profileAccentColor,
      effectiveProfile.vipBadge,
      persistOfflineFinish,
      playerId,
      settings.founderEffectsEnabled,
    ]
  );

  const handleStartMode = useCallback(
    (gameId: GameId, mode: PlayMode, options: RoomOptions) => {
      setSetupGameId(null);
      if (mode === 'multiplayer') {
        setP2pPreferredGame(gameId);
        if (gameId === 'dotsandboxes') {
          if (options.playerCount) setServerPreferredPlayerCount(options.playerCount);
          if (options.dotsSize) setServerPreferredDotsSize(options.dotsSize);
        } else {
          setServerPreferredPlayerCount(2);
        }
        soundEngine.playMenuOpen();
        setActiveTab('rooms');
        handleConnectServer();
        return;
      }
      handleStartLocalSession(gameId, mode, options);
    },
    [handleConnectServer, handleStartLocalSession]
  );

  const handleUpdateName = (nextName: string) => {
    if (authToken) {
      void handleUpdateAccountProfile({ displayName: nextName });
      return;
    }
    const clean = saveGuestName(nextName);
    setPlayerName(clean);
    offlineSessionRef.current?.updatePlayerIdentity({ name: clean });
  };

  const arenaActionStateRef = useRef({
    activeServerMatch,
    p2pRoom,
    p2pRole,
    offlineRoom,
    displayedRoom,
  });
  useEffect(() => {
    arenaActionStateRef.current = {
      activeServerMatch,
      p2pRoom,
      p2pRole,
      offlineRoom,
      displayedRoom,
    };
  }, [activeServerMatch, p2pRoom, p2pRole, offlineRoom, displayedRoom]);

  const handleAction = useCallback(
    (type: string, data?: Record<string, unknown>) => {
      const { activeServerMatch: srv, p2pRoom: p2p, p2pRole: role, offlineRoom: off } =
        arenaActionStateRef.current;
      const actionId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (srv) {
        void socketClient.sendAction(type, data ?? {}, actionId).then((res) => {
          if (!res.ok) {
            showToast(res.error);
          }
        });
        return;
      }
      if (p2p && role) {
        if (role === 'host') {
          const res = p2pHostEngineRef.current?.applyAction(0, type, data ?? {}, actionId);
          if (res && !res.ok) {
            showToast(res.error);
          }
        } else {
          const sent = p2pTransportRef.current?.send({
            type: 'action',
            actionType: type,
            data: data ?? {},
            actionId,
          });
          if (!sent) {
            showToast('Direct P2P link paused — tap Reconnect to resume.', true);
          }
        }
        return;
      }

      if (off && offlineSessionRef.current) {
        const res = offlineSessionRef.current.applyHumanAction(type, data ?? {});
        if (!res.ok) {
          showToast(res.error);
        }
      }
    },
    [showToast]
  );

  const handleRematch = useCallback(() => {
    const { activeServerMatch: srv, p2pRoom: p2p, p2pRole: role, offlineRoom: off } =
      arenaActionStateRef.current;
    if (srv) {
      soundEngine.playConfirm();
      void socketClient.requestRematch().then((res) => {
        if (!res.ok) showToast(res.error);
      });
      return;
    }
    if (p2p && role) {
      soundEngine.playConfirm();
      if (role === 'host') {
        p2pHostEngineRef.current?.voteRematch(0);
      } else {
        const sent = p2pTransportRef.current?.send({ type: 'rematch' });
        if (!sent) {
          showToast('Reconnect your direct P2P link to vote for rematch.');
        }
      }
      return;
    }
    if (off && offlineSessionRef.current) {
      offlineSessionRef.current.restart();
      soundEngine.playGameOpen();
    }
  }, [showToast]);

  const handleLeaveActiveArena = useCallback(() => {
    openLeaveOrExecute(null);
  }, [openLeaveOrExecute]);

  const handleSwitchToOnlineFromArena = useCallback(() => {
    const room = arenaActionStateRef.current.displayedRoom;
    if (room) setP2pPreferredGame(room.gameId);
    openLeaveOrExecute('rooms');
    handleConnectServer();
  }, [handleConnectServer, openLeaveOrExecute]);

  const handleSwitchToOfflineFromArena = useCallback(() => {
    const room = arenaActionStateRef.current.displayedRoom;
    if (!room) return;
    handleStartLocalSession(room.gameId, 'offline', room.options);
  }, [handleStartLocalSession]);

  const handleDashboardSelectGame = useCallback((gId: GameId) => {
    setSetupGameId(gId);
  }, []);

  const handleDashboardOpenP2P = useCallback(
    (gId?: GameId) => {
      if (gId) setP2pPreferredGame(gId);
      soundEngine.playTabSwitch();
      setActiveTab('rooms');
      handleConnectServer();
    },
    [handleConnectServer]
  );

  const handleDashboardOpenAbout = useCallback(() => {
    soundEngine.playTabSwitch();
    setActiveTab('about');
  }, []);

  const handleQuickMatch = useCallback(() => {
    soundEngine.playCardSelect();
    setSetupGameId(displayedRoom?.gameId ?? 'dotsandboxes');
  }, [displayedRoom?.gameId]);

  const handleOpenPublicFounder = useCallback(() => {
    soundEngine.playMenuOpen();
    setPublicFounderOpen(true);
  }, []);

  const handleTriggerFxEvent = useCallback((kind: 'identity_reveal' | 'founder_interact') => {
    setFxBurstToken((n) => n + 1);
    const active = serverRoomRef.current;
    if (active && /^\d{6}$/.test(active.code)) {
      void socketClient.sendFxEvent(kind);
    }
  }, []);

  const handleTopBarSelectTab = useCallback(
    (tab: NavTab) => {
      if (displayedRoom) {
        openLeaveOrExecute(tab);
        return;
      }
      if (showIntro) {
        setShowIntro(false);
        try {
          sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, '1');
        } catch {
          // Ignore storage errors
        }
      }
      if (tab !== activeTab) {
        soundEngine.playTabSwitch();
      }
      setAppearanceOpen(false);
      setActiveTab(tab);
    },
    [activeTab, displayedRoom, openLeaveOrExecute, showIntro]
  );

  const isDotsFullscreenActive =
    displayedRoom?.gameId === 'dotsandboxes' &&
    displayedRoom.status !== 'waiting' &&
    displayedRoom.game?.gameId === 'dotsandboxes';

  useEffect(() => {
    void setImmersiveGameplay(isDotsFullscreenActive);
  }, [isDotsFullscreenActive]);

  const setupGameMeta = setupGameId
    ? GAME_CATALOG.find((g) => g.id === setupGameId) ?? null
    : null;

  const glassCracksEnabled = shouldEnableGlassCracks({
    animationsEnabled: settings.animationsEnabled,
    inActiveMatch: Boolean(displayedRoom),
    isDotsFullscreenActive,
    activeTab,
    showIntro,
    appearanceOpen,
  });

  return (
    <div
      data-glass-context={glassCracksEnabled ? 'external-ui' : 'gameplay'}
      className={`min-h-screen bg-paper-canvas paper-grain text-[#1E242B] relative ${
        displayedRoom
          ? 'pb-[calc(1rem+env(safe-area-inset-bottom))]'
          : 'pb-[calc(5.2rem+env(safe-area-inset-bottom))] md:pb-10'
      }`}
    >
      <div aria-hidden="true" className="paper-canvas-backdrop" />
      <GlobalGlassCrackOverlay enabled={glassCracksEnabled} />
      <LivingNotebookBackground
        animationsEnabled={settings.animationsEnabled}
        paused={!appActive || (showIntro && !displayedRoom) || isDotsFullscreenActive || isAnyModalOpen}
        quality={settings.graphicsQuality}
        skyTheme={settings.skyTheme}
      />

      {isDotsFullscreenActive && displayedRoom ? (
        <div
          data-gameplay-area="true"
          data-glass-crack-ignore="true"
          data-active-match="true"
          data-game-id={displayedRoom.gameId}
          className="fixed inset-0 z-50 h-[100dvh] w-[100dvw] overflow-hidden bg-[#FBF6EC] text-[#1E242B]"
        >
          {toastError && (
            <div
              role="status"
              aria-live="polite"
              className={`fixed top-4 right-4 z-[150] flex items-center gap-2.5 px-4 py-3 rounded-xl border-2 text-sm shadow-lg max-w-sm ${
                toastIsError
                  ? 'bg-[#FCE7F3] border-[#BE123C] text-[#1E242B]'
                  : 'bg-[#0B1220]/95 border-slate-600 text-slate-100'
              }`}
            >
              <AlertCircle
                className={`w-4 h-4 shrink-0 ${toastIsError ? 'text-[#BE123C]' : 'text-emerald-400'}`}
              />
              <span>{toastError}</span>
            </div>
          )}
          <GameArena
            room={displayedRoom}
            playerId={playerId}
            settings={settings}
            p2pStatus={arenaP2PStatus}
            fxBurstToken={fxBurstToken}
            onTriggerFxEvent={handleTriggerFxEvent}
            onUpdateSettings={setSettings}
            onAction={handleAction}
            onRematch={handleRematch}
            onLeave={handleLeaveActiveArena}
            onSwitchToOnline={handleSwitchToOnlineFromArena}
            onSwitchToOffline={handleSwitchToOfflineFromArena}
          />
        </div>
      ) : (
        <>
          {showIntro && !displayedRoom && (
            <CreatorIntro
              animationsEnabled={settings.animationsEnabled}
              introEnabled={settings.introEnabled !== false}
              quality={settings.graphicsQuality}
              soundEnabled={settings.soundEnabled}
              soundVolume={settings.soundVolume}
              onChangeQuality={(graphicsQuality) => setSettings((prev) => ({ ...prev, graphicsQuality }))}
              onToggleSound={(soundEnabled) => setSettings((prev) => ({ ...prev, soundEnabled }))}
              onChangeVolume={(soundVolume) => setSettings((prev) => ({ ...prev, soundVolume }))}
              onToggleIntroEnabled={(introEnabled) => setSettings((prev) => ({ ...prev, introEnabled }))}
              onFinish={handleFinishIntro}
            />
          )}

          {!showIntro && !displayedRoom && (
            <FloatingInstagramBadge
              animationsEnabled={settings.animationsEnabled}
              paused={!appActive || isAnyModalOpen}
            />
          )}

          <div className="relative z-10">
            <TopBar
              activeTab={activeTab}
              inActiveMatch={Boolean(displayedRoom)}
              isFounder={Boolean(effectiveProfile.isFounder)}
              founderBadge={effectiveProfile.founderBadge}
              isVip={Boolean(effectiveProfile.isVip)}
              onOpenPublicFounder={handleOpenPublicFounder}
              onSelectTab={handleTopBarSelectTab}
              onQuickMatch={handleQuickMatch}
            />

            {toastError && (
              <div
                role="status"
                aria-live="polite"
                className={`fixed top-20 right-4 z-[150] flex items-center gap-2.5 px-4 py-3 rounded-xl border-2 text-sm shadow-[3px_4px_0px_rgba(30,36,43,0.16)] max-w-sm ${
                  toastIsError
                    ? 'bg-[#FCE7F3] border-[#BE123C] text-[#1E242B]'
                    : 'bg-[#0B1220]/95 border-slate-600 text-slate-100'
                }`}
              >
                <AlertCircle
                  className={`w-4 h-4 shrink-0 ${toastIsError ? 'text-[#BE123C]' : 'text-emerald-400'}`}
                />
                <span>{toastError}</span>
              </div>
            )}

            <main
              key={displayedRoom ? `room-${displayedRoom.code}-${displayedRoom.gameId}` : activeTab}
              className={`max-w-7xl mx-auto px-3 sm:px-6 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] [contain:style] ${
                displayedRoom ? 'pt-3 sm:pt-5' : 'pt-5 sm:pt-8'
              }`}
            >
              {displayedRoom ? (
                <GameArena
                  room={displayedRoom}
                  playerId={playerId}
                  settings={settings}
                  p2pStatus={arenaP2PStatus}
                  fxBurstToken={fxBurstToken}
                  onTriggerFxEvent={handleTriggerFxEvent}
                  onUpdateSettings={setSettings}
                  onAction={handleAction}
                  onRematch={handleRematch}
                  onLeave={handleLeaveActiveArena}
                  onSwitchToOnline={handleSwitchToOnlineFromArena}
                  onSwitchToOffline={handleSwitchToOfflineFromArena}
                />
              ) : activeTab === 'dashboard' ? (
                <DashboardView
                  profile={effectiveProfile}
                  recentMatches={effectiveMatches}
                  animationsEnabled={settings.animationsEnabled}
                  graphicsQuality={settings.graphicsQuality}
                  onSelectGame={handleDashboardSelectGame}
                  onOpenP2P={handleDashboardOpenP2P}
                  onOpenAbout={handleDashboardOpenAbout}
                />
              ) : activeTab === 'rooms' ? (
                <RoomsView
                  server={{
                    connectionState: socketState,
                    connectionDetail: socketDetail,
                    activeRoom: serverRoom,
                    openRooms,
                    onlinePlayers,
                    myPlayerId: playerId,
                    defaultGameId: p2pPreferredGame,
                    defaultPlayerCount: serverPreferredPlayerCount,
                    defaultDotsSize: serverPreferredDotsSize,
                    matchmakingActive,
                    onConnect: handleConnectServer,
                    onRetry: handleRetryServer,
                    onCreateRoom: handleCreateServerRoom,
                    onJoinRoom: handleJoinServerRoom,
                    onToggleReady: handleToggleReady,
                    onStartRoom: handleStartServerRoom,
                    onLeaveRoom: () => handleLeaveRoom(null),
                    onQuickMatch: handleQuickMatchServer,
                    onCancelMatchmaking: handleCancelMatchmaking,
                  }}
                  p2p={{
                    localPeer: localP2PPeer,
                    connectionState: p2pState,
                    connectionDetail: p2pDetail,
                    diagnostics: p2pDiagnostics,
                    defaultGameId: p2pPreferredGame,
                    onCreateOffer: handleP2PCreateOffer,
                    onApplyAnswer: handleP2PApplyAnswer,
                    onAcceptOffer: handleP2PAcceptOffer,
                    onCancel: handleP2PCancel,
                  }}
                />
              ) : activeTab === 'history' ? (
                <HistoryView profile={effectiveProfile} matches={effectiveMatches} />
              ) : appearanceOpen ? (
                <EffectsAppearanceView
                  profile={effectiveProfile}
                  effectiveTier={effectiveTier}
                  appearance={sanitizedAppearance}
                  animationsEnabled={settings.animationsEnabled}
                  graphicsQuality={settings.graphicsQuality}
                  soundEnabled={settings.soundEnabled}
                  onSaveAppearance={(next) => setTierAppearance(next)}
                  onBack={() => setAppearanceOpen(false)}
                />
              ) : activeTab === 'profile' ? (
                <ProfileView
                  profile={effectiveProfile}
                  recentMatches={effectiveMatches}
                  isAuthenticated={Boolean(authAccount)}
                  isLocalOnlyAccount={isLocalOnlyAccount}
                  publicFounder={publicFounder}
                  founderBootstrap={founderBootstrap}
                  tierAppearance={sanitizedAppearance}
                  isOnline={socketState === 'connected'}
                  animationsEnabled={settings.animationsEnabled}
                  onUpdateName={handleUpdateName}
                  onUpdateAccountProfile={handleUpdateAccountProfile}
                  onLogin={handleLogin}
                  onRegisterAccount={handleRegisterAccount}
                  onClaimFounder={handleClaimFounder}
                  onLogout={handleLogout}
                  onOpenVault={() => {
                    soundEngine.playTabSwitch();
                    setActiveTab('founder');
                  }}
                  onOpenAppearance={() => setAppearanceOpen(true)}
                />
              ) : activeTab === 'founder' ? (
                <FounderVipView
                  authToken={authToken}
                  profile={effectiveProfile}
                  publicFounder={publicFounder}
                  onVipSessionChange={setVipSession}
                  onGoToProfile={() => {
                    soundEngine.playTabSwitch();
                    setActiveTab('profile');
                  }}
                  onOpenAppearance={() => setAppearanceOpen(true)}
                />
              ) : activeTab === 'about' ? (
                <AboutView
                  publicFounder={publicFounder}
                  onReplayIntro={() => {
                    soundEngine.unlock();
                    soundEngine.playMenuOpen();
                    setShowIntro(true);
                  }}
                />
              ) : (
                <SettingsView
                  settings={settings}
                  onChange={setSettings}
                  onOpenAppearance={() => setAppearanceOpen(true)}
                  onReplayIntro={() => {
                    soundEngine.unlock();
                    soundEngine.playMenuOpen();
                    setShowIntro(true);
                  }}
                  onRequestExit={handleRequestExitApp}
                />
              )}
            </main>
          </div>
        </>
      )}

      {setupGameMeta && (
        <GameSetupModal
          game={setupGameMeta}
          onClose={() => setSetupGameId(null)}
          onStartMode={handleStartMode}
        />
      )}

      {p2pSetupOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-950/80 p-3 backdrop-blur-[6px] sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Play Multiplayer — Create or Join Room"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              soundEngine.playBackNav();
              setP2pSetupOpen(false);
            }
          }}
        >
          <div className="my-auto w-full max-w-xl py-2 sm:py-0">
            <P2PConnectPanel
              localPeer={localP2PPeer}
              connectionState={p2pState}
              connectionDetail={p2pDetail}
              diagnostics={p2pDiagnostics}
              defaultGameId={p2pPreferredGame}
              onCreateOffer={handleP2PCreateOffer}
              onApplyAnswer={handleP2PApplyAnswer}
              onAcceptOffer={handleP2PAcceptOffer}
              onCancel={handleP2PCancel}
              onClose={() => setP2pSetupOpen(false)}
            />
          </div>
        </div>
      )}

      {p2pReconnectOpen && p2pRoom && p2pRole && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-950/80 p-3 backdrop-blur-[6px] sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Reconnect Direct P2P Match"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              soundEngine.playBackNav();
              setP2pReconnectOpen(false);
            }
          }}
        >
          <div className="my-auto w-full max-w-xl py-2 sm:py-0">
            <P2PConnectPanel
              localPeer={localP2PPeer}
              connectionState={p2pState}
              connectionDetail={p2pDetail}
              diagnostics={p2pDiagnostics}
              reconnectContext={{
                role: p2pRole === 'host' ? 'host' : 'join',
                roomCode: p2pRoom.code,
                reconnectKey: p2pSessionRef.current?.reconnectKey ?? 'reconnect1',
                gameId: p2pRoom.gameId,
                mode: p2pSessionRef.current?.mode ?? 'internet',
                options: p2pRoom.options,
              }}
              onCreateOffer={handleP2PCreateOffer}
              onApplyAnswer={handleP2PApplyAnswer}
              onAcceptOffer={handleP2PAcceptOffer}
              onCancel={handleP2PCancel}
              onClose={() => setP2pReconnectOpen(false)}
            />
          </div>
        </div>
      )}
      {publicFounderOpen && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-[6px] sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Public Founder Profile"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              soundEngine.playBackNav();
              setPublicFounderOpen(false);
            }
          }}
        >
          <div className="relative w-full max-w-xl">
            <button
              type="button"
              onClick={() => {
                soundEngine.playBackNav();
                setPublicFounderOpen(false);
              }}
              aria-label="Close Founder profile"
              className="absolute -top-3 -right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-amber-300/60 bg-[#140A20] text-amber-200 hover:bg-[#241238] shadow-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <FounderProfileCard founder={publicFounder} />
          </div>
        </div>
      )}

      {hostLeftNotice && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-[6px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="host-left-title"
          data-glass-surface="approved"
        >
          <div className="relative w-full max-w-md rounded-2xl border-2 border-[#3E352B] bg-[#FBF6EC] p-6 text-[#1E242B] shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#BE123C]/40 bg-[#FCE7F3] text-[#BE123C]">
              <Crown className="h-7 w-7" />
            </div>
            <h2
              id="host-left-title"
              className="text-center font-display text-2xl font-bold tracking-tight text-[#1E242B]"
            >
              {hostLeftNotice.message}
            </h2>
            <p className="mt-2 text-center text-sm text-[#4A5568]">
              {hostLeftNotice.gameTitle}
              {hostLeftNotice.code && /^\d{6}$/.test(hostLeftNotice.code)
                ? ` · Room ${hostLeftNotice.code}`
                : ''}{' '}
              has ended because the host exited the session. No further actions can be taken in this room.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="modal-button"
                onClick={() => {
                  soundEngine.playTabSwitch();
                  setHostLeftNotice(null);
                  setActiveTab('rooms');
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#1D63B8] bg-[#1D63B8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#185299] cursor-pointer"
              >
                <Users className="h-4 w-4" />
                Return to Lobby
              </button>
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="modal-button"
                onClick={() => {
                  soundEngine.playBackNav();
                  setHostLeftNotice(null);
                  setActiveTab('dashboard');
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#3E352B]/30 bg-white/80 px-4 py-3 text-sm font-semibold text-[#1E242B] transition hover:bg-white cursor-pointer"
              >
                <Home className="h-4 w-4" />
                Return Home
              </button>
            </div>
          </div>
        </div>
      )}

      {exitDialog && (
        <ExitConfirmModal
          request={exitDialog}
          pulseKey={exitPulseKey}
          onCancel={handleCancelExitDialog}
          onConfirm={handleConfirmExitDialog}
        />
      )}
    </div>
  );
}
