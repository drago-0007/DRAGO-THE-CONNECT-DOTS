import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { AlertCircle, Bell, Check, RefreshCw, WifiOff, X } from 'lucide-react';
import type {
  GameId,
  MatchRecord,
  OnlinePlayerSummary,
  PlayerProfile,
  RoomInvitePayload,
  RoomOptions,
  RoomSummary,
  RoomViewState,
  UserSettings,
} from '../shared/types.ts';
import { GAME_CATALOG } from '../shared/types.ts';
import { TopBar, type NavTab } from './components/TopBar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { RoomsView } from './components/RoomsView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AboutView } from './components/AboutView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { GameArena } from './components/GameArena.tsx';
import { PaperDoodleBackdrop } from './components/PaperDoodleBackdrop.tsx';
import { CreatorIntro } from './components/CreatorIntro.tsx';
import { soundEngine } from './utils/sound.ts';
import {
  initAndroidAppShell,
  setImmersiveGameplay,
  subscribeNetworkStatus,
} from './utils/nativeAndroid.ts';
import { apiUrl, getSocketUrl } from './utils/networkConfig.ts';

const PLAYER_ID_KEY = 'connect_dots_player_id';
const PLAYER_NAME_KEY = 'connect_dots_player_name';
const SETTINGS_KEY = 'connect_dots_settings';
const INTRO_SEEN_SESSION_KEY = 'connect_dots_intro_seen_session';

const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  soundVolume: 0.7,
  animationsEnabled: true,
  pencilSoundEnabled: true,
  dotsPaperTheme: 'cream',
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

function getOrCreatePlayerName(): string {
  const existing = localStorage.getItem(PLAYER_NAME_KEY);
  if (existing && existing.trim().length >= 2) return existing;
  const created = `Player ${Math.floor(100 + Math.random() * 900)}`;
  localStorage.setItem(PLAYER_NAME_KEY, created);
  return created;
}

function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [playerName, setPlayerName] = useState<string>(() => getOrCreatePlayerName());
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INTRO_SEEN_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerSummary[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchRecord[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomViewState | null>(null);
  const [queueStatus, setQueueStatus] = useState<{ inQueue: boolean; gameId?: GameId | 'any' }>({ inQueue: false });
  const [incomingInvite, setIncomingInvite] = useState<RoomInvitePayload | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const [isNetworkOnline, setIsNetworkOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [socketState, setSocketState] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected'>('connecting');
  const [serverEpoch, setServerEpoch] = useState(0);

  const socketRef = useRef<Socket | null>(null);
  const playerNameRef = useRef(playerName);
  const backStateRef = useRef({
    showIntro,
    activeRoom,
    activeTab,
    lastExitPressAt: 0,
  });

  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  useEffect(() => {
    backStateRef.current.showIntro = showIntro;
    backStateRef.current.activeRoom = activeRoom;
    backStateRef.current.activeTab = activeTab;
  }, [showIntro, activeRoom, activeTab]);

  const showToast = useCallback((msg: string, isError = true) => {
    setToastError(msg);
    if (isError) {
      soundEngine.playError();
    }
    setTimeout(() => setToastError((cur) => (cur === msg ? null : cur)), 3400);
  }, []);

  useEffect(() => {
    soundEngine.updateSettings(settings);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    document.documentElement.classList.toggle('reduced-motion', !settings.animationsEnabled);
  }, [settings]);

  const refreshHistory = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/matches?limit=50'));
      if (res.ok) {
        const data = await res.json();
        setRecentMatches(data.matches || []);
      }
    } catch {
      // Ignore transient fetch errors
    }
  }, []);

  const refreshLobby = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/rooms'));
      if (res.ok) {
        const data = await res.json();
        setPublicRooms(data.rooms || []);
        setOnlinePlayers(data.online || []);
      }
    } catch {
      // Ignore transient fetch errors
    }
  }, []);

  const handleFinishIntro = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setShowIntro(false);
  }, []);

  const handleLeaveRoom = useCallback(() => {
    socketRef.current?.emit('room:leave', {}, () => {
      setActiveRoom(null);
      refreshHistory();
      refreshLobby();
    });
    setActiveRoom(null);
  }, [refreshHistory, refreshLobby]);

  // Native Android lifecycle: status bar, splash screen, hardware back button, network events
  useEffect(() => {
    let cleanupShell: (() => void) | undefined;
    let cleanupNet: (() => void) | undefined;

    void initAndroidAppShell({
      onHardwareBack: () => {
        const state = backStateRef.current;
        if (state.showIntro) {
          handleFinishIntro();
          return true;
        }
        if (state.activeRoom) {
          handleLeaveRoom();
          return true;
        }
        if (state.activeTab !== 'dashboard') {
          setActiveTab('dashboard');
          return true;
        }
        const now = Date.now();
        if (now - state.lastExitPressAt < 2200) {
          return false;
        }
        state.lastExitPressAt = now;
        showToast('Press back again to exit THE CONNECT DOTS', false);
        return true;
      },
    }).then((fn) => {
      cleanupShell = fn;
    });

    void subscribeNetworkStatus((connected) => {
      setIsNetworkOnline(connected);
      if (connected && socketRef.current && !socketRef.current.connected) {
        setSocketState('reconnecting');
        socketRef.current.connect();
      } else if (!connected) {
        setSocketState('disconnected');
      }
    }).then((fn) => {
      cleanupNet = fn;
    });

    return () => {
      cleanupShell?.();
      cleanupNet?.();
    };
  }, [handleFinishIntro, handleLeaveRoom, showToast]);

  useEffect(() => {
    refreshHistory();
    refreshLobby();

    const socketUrl = getSocketUrl();
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 700,
      reconnectionDelayMax: 4500,
      timeout: 8000,
    });
    socketRef.current = socket;
    setSocketState('connecting');

    const registerPlayer = () => {
      socket.emit(
        'auth:register',
        { playerId, name: playerNameRef.current, avatarColor: '#1D63B8' },
        (res?: { ok?: boolean; profile?: PlayerProfile; activeRoom?: RoomViewState | null }) => {
          if (res?.ok && res.profile) {
            setProfile(res.profile);
            setPlayerName(res.profile.name);
            localStorage.setItem(PLAYER_NAME_KEY, res.profile.name);
          }
          if (res?.activeRoom) {
            setActiveRoom(res.activeRoom);
          }
        }
      );
    };

    socket.on('connect', () => {
      setSocketState('connected');
      registerPlayer();
      refreshLobby();
    });

    socket.io.on('reconnect_attempt', () => {
      setSocketState('reconnecting');
    });

    socket.on('connect_error', () => {
      setSocketState((prev) => (prev === 'connected' ? 'reconnecting' : 'disconnected'));
    });

    socket.on('disconnect', () => {
      setSocketState('reconnecting');
    });

    socket.on('lobby:rooms', (list: RoomSummary[]) => {
      setPublicRooms(list);
    });

    socket.on('lobby:online', (list: OnlinePlayerSummary[]) => {
      setOnlinePlayers(list);
    });

    socket.on('room:state', (nextRoom: RoomViewState) => {
      setActiveRoom((prev) => {
        if (prev && prev.status !== 'finished' && nextRoom.status === 'finished') {
          soundEngine.playVictory();
          refreshHistory();
        }
        return nextRoom;
      });
    });

    socket.on('matchmaking:matched', (matchedRoom: RoomViewState) => {
      setQueueStatus({ inQueue: false });
      setActiveRoom(matchedRoom);
      soundEngine.playReveal();
    });

    socket.on('room:invite', (invite: RoomInvitePayload) => {
      setIncomingInvite(invite);
      soundEngine.playReveal();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [playerId, refreshHistory, refreshLobby, serverEpoch]);

  const handleManualReconnect = () => {
    setSocketState('reconnecting');
    if (socketRef.current) {
      if (!socketRef.current.connected) {
        socketRef.current.connect();
      } else {
        refreshLobby();
        refreshHistory();
        setSocketState('connected');
      }
    } else {
      setServerEpoch((v) => v + 1);
    }
  };

  const handlePlayGame = (gameId: GameId, options?: RoomOptions) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      showToast('Connecting to multiplayer server...');
      handleManualReconnect();
      return;
    }
    socket.emit(
      'room:create',
      { gameId, options },
      (res?: { ok?: boolean; room?: RoomViewState; error?: string }) => {
        if (res?.ok && res.room) {
          setActiveRoom(res.room);
          setQueueStatus({ inQueue: false });
        } else if (res?.error) {
          showToast(res.error);
        }
      }
    );
  };

  const handleJoinCode = (code: string) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      showToast('Offline — waiting for server reconnection.');
      return;
    }
    socket.emit(
      'room:join',
      { code },
      (res?: { ok?: boolean; room?: RoomViewState; error?: string }) => {
        if (res?.ok && res.room) {
          setActiveRoom(res.room);
          setQueueStatus({ inQueue: false });
        } else if (res?.error) {
          showToast(res.error);
        }
      }
    );
  };

  const handleToggleQueue = (gameId: GameId) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      showToast('Connect to multiplayer server before queuing.');
      return;
    }
    if (queueStatus.inQueue) {
      socket.emit('matchmaking:leave', {}, () => {
        setQueueStatus({ inQueue: false });
      });
    } else {
      socket.emit(
        'matchmaking:join',
        { gameId },
        (res?: { ok?: boolean; status?: string; room?: RoomViewState; error?: string }) => {
          if (res?.ok && res.status === 'matched' && res.room) {
            setQueueStatus({ inQueue: false });
            setActiveRoom(res.room);
          } else if (res?.ok && res.status === 'queued') {
            setQueueStatus({ inQueue: true, gameId });
          } else if (res?.error) {
            showToast(res.error);
          }
        }
      );
    }
  };

  const handleUpdateName = (nextName: string) => {
    setPlayerName(nextName);
    localStorage.setItem(PLAYER_NAME_KEY, nextName);
    socketRef.current?.emit(
      'auth:register',
      { playerId, name: nextName, avatarColor: '#1D63B8' },
      (res?: { ok?: boolean; profile?: PlayerProfile }) => {
        if (res?.ok && res.profile) {
          setProfile(res.profile);
        }
      }
    );
  };

  const handleAction = (type: string, data?: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (!socket || !activeRoom) return;
    socket.emit('game:action', { type, data }, (res?: { ok?: boolean; error?: string }) => {
      if (res && !res.ok && res.error) {
        showToast(res.error);
      }
    });
  };

  const handleRematch = () => {
    socketRef.current?.emit('game:rematch', {}, (res?: { ok?: boolean; error?: string }) => {
      if (res && !res.ok && res.error) {
        showToast(res.error);
      }
    });
  };

  const handleQuickMatch = () => {
    if (activeRoom) {
      handleLeaveRoom();
    }
    setActiveTab('rooms');
  };

  const isDotsFullscreenActive =
    activeRoom?.gameId === 'dotsandboxes' &&
    activeRoom.status !== 'waiting' &&
    activeRoom.game?.gameId === 'dotsandboxes';

  useEffect(() => {
    void setImmersiveGameplay(isDotsFullscreenActive);
  }, [isDotsFullscreenActive]);

  const showReconnectBanner = !isNetworkOnline || socketState === 'disconnected' || socketState === 'reconnecting';

  if (isDotsFullscreenActive && activeRoom) {
    return (
      <div className="h-[100dvh] w-[100dvw] overflow-hidden bg-[#FBF6EC] text-[#1E242B]">
        {toastError && (
          <div className="fixed top-4 right-4 z-[90] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#FCE7F3] border-2 border-[#BE123C] text-[#1E242B] text-sm shadow-lg max-w-sm">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#BE123C]" />
            <span>{toastError}</span>
          </div>
        )}
        {showReconnectBanner && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[90] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FEF3C7] border-2 border-[#1E242B] text-xs font-bold text-[#1E242B] shadow-md">
            <WifiOff className="w-3.5 h-3.5 text-[#BE123C]" />
            <span>{!isNetworkOnline ? 'Offline — Reconnecting...' : 'Reconnecting match...'}</span>
          </div>
        )}
        <GameArena
          room={activeRoom}
          playerId={playerId}
          settings={settings}
          onUpdateSettings={setSettings}
          onAction={handleAction}
          onRematch={handleRematch}
          onLeave={handleLeaveRoom}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper-canvas paper-grain text-[#1E242B] pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12 relative">
      <PaperDoodleBackdrop />

      {showIntro && !activeRoom && (
        <CreatorIntro
          animationsEnabled={settings.animationsEnabled}
          onFinish={handleFinishIntro}
        />
      )}

      <div className="relative z-10">
        <TopBar
          activeTab={activeTab}
          inActiveMatch={Boolean(activeRoom)}
          onSelectTab={(tab) => {
            if (activeRoom) {
              handleLeaveRoom();
            }
            setActiveTab(tab);
          }}
          onQuickMatch={handleQuickMatch}
        />

        {showReconnectBanner && (
          <div className="bg-[#FEF3C7] border-b-2 border-[#1E242B]/80 px-4 py-2 text-xs sm:text-sm font-semibold text-[#1E242B]">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-[#BE123C] shrink-0" />
                <span>
                  {!isNetworkOnline
                    ? 'No internet connection detected. Reconnecting automatically when online.'
                    : 'Reconnecting to multiplayer game server...'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleManualReconnect}
                className="paper-btn px-3 py-1 bg-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#1D63B8]" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        {toastError && (
          <div className="fixed top-20 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#FCE7F3] border-2 border-[#BE123C] text-[#1E242B] text-sm shadow-[3px_4px_0px_rgba(30,36,43,0.16)] max-w-sm">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#BE123C]" />
            <span>{toastError}</span>
          </div>
        )}

        {incomingInvite && (
          <div className="fixed bottom-24 md:bottom-6 right-4 z-50 w-80 p-4 paper-card">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#1D63B8] text-xs font-bold uppercase tracking-wider">
                <Bell className="w-3.5 h-3.5" />
                <span>Paper Note Invite</span>
              </div>
              <button
                type="button"
                onClick={() => setIncomingInvite(null)}
                className="text-[#5B6472] hover:text-[#1E242B] cursor-pointer"
                aria-label="Dismiss challenge"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#1E242B] mt-2">
              <strong>{incomingInvite.fromPlayerName}</strong> challenges you to{' '}
              <span className="text-[#1D63B8] font-semibold">
                {GAME_CATALOG.find((g) => g.id === incomingInvite.gameId)?.title || incomingInvite.gameId}
              </span>
            </p>
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => {
                  handleJoinCode(incomingInvite.roomCode);
                  setIncomingInvite(null);
                }}
                className="paper-btn flex-1 py-2 bg-[#1D63B8] text-[#FFFDF9] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Accept</span>
              </button>
              <button
                type="button"
                onClick={() => setIncomingInvite(null)}
                className="paper-btn px-3 py-2 bg-[#F7F0E1] text-[#1E242B] text-xs font-semibold cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        <main
          key={activeRoom ? `room-${activeRoom.code}` : activeTab}
          className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
        >
          {activeRoom ? (
            <GameArena
              room={activeRoom}
              playerId={playerId}
              settings={settings}
              onUpdateSettings={setSettings}
              onAction={handleAction}
              onRematch={handleRematch}
              onLeave={handleLeaveRoom}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              profile={profile}
              recentMatches={recentMatches}
              onPlayGame={handlePlayGame}
              onJoinCode={handleJoinCode}
              onOpenRooms={() => setActiveTab('rooms')}
              onOpenAbout={() => setActiveTab('about')}
            />
          ) : activeTab === 'rooms' ? (
            <RoomsView
              rooms={publicRooms}
              onlinePlayers={onlinePlayers}
              currentPlayerId={playerId}
              queueStatus={queueStatus}
              onCreateRoom={handlePlayGame}
              onJoinCode={handleJoinCode}
              onToggleQueue={handleToggleQueue}
            />
          ) : activeTab === 'history' ? (
            <HistoryView profile={profile} matches={recentMatches} />
          ) : activeTab === 'profile' ? (
            <ProfileView profile={profile} recentMatches={recentMatches} onUpdateName={handleUpdateName} />
          ) : activeTab === 'about' ? (
            <AboutView onReplayIntro={() => setShowIntro(true)} />
          ) : (
            <SettingsView
              settings={settings}
              onChange={setSettings}
              onServerUrlSaved={() => setServerEpoch((v) => v + 1)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
