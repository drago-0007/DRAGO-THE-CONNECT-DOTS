import { io, type Socket } from 'socket.io-client';
import type {
  BlackFireFxEvent,
  GameId,
  OnlinePlayerSummary,
  RoomAvatarUpdatedPayload,
  RoomInvitePayload,
  RoomOptions,
  RoomSummary,
  RoomViewState,
  TierAppearanceConfig,
} from '../../shared/types.ts';
import {
  transitionLifecycle,
  type MultiplayerLifecycleState,
  type RoomClosedPayload,
  type RoomHostLeftPayload,
  type RoomPlayerLeftPayload,
} from '../../shared/multiplayerLifecycle.ts';
import { DEFAULT_PUBLIC_SERVER_URL, getServerBaseUrl } from './networkConfig.ts';

export type SocketConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed'
  | 'offline';

export interface SocketRegisterIdentity {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarUrl?: string | null;
  profileAccentColor?: string | null;
  authToken?: string | null;
  founderEffectsEnabled?: boolean;
  isVip?: boolean;
  vipBadge?: string | null;
  appearance?: TierAppearanceConfig | null;
}

export type SocketAck<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; code?: string };

export interface SocketClientCallbacks {
  onConnectionState?: (state: SocketConnectionState, detail?: string | null) => void;
  onLifecycleState?: (state: MultiplayerLifecycleState, detail?: string | null) => void;
  onRoomState?: (room: RoomViewState) => void;
  onAvatarUpdated?: (payload: RoomAvatarUpdatedPayload) => void;
  onFxEvent?: (event: BlackFireFxEvent) => void;
  onHostLeft?: (payload: RoomHostLeftPayload) => void;
  onPlayerLeft?: (payload: RoomPlayerLeftPayload) => void;
  onRoomClosed?: (payload: RoomClosedPayload) => void;
  onRoomExpired?: (payload: { code: string; sessionId?: string; reason: string }) => void;
  onLobbyRooms?: (rooms: RoomSummary[]) => void;
  onLobbyOnline?: (players: OnlinePlayerSummary[]) => void;
  onMatched?: (payload: { code: string; gameId: GameId }) => void;
  onInvite?: (invite: RoomInvitePayload) => void;
}

export const ACTIVE_ROOM_SESSION_KEY = 'drago_active_room_v1';
const ACTIVE_ROOM_MAX_AGE_MS = 15 * 60_000;

export function saveActiveRoomCode(code: string, sessionId?: string): void {
  if (typeof sessionStorage === 'undefined' || !/^\d{6}$/.test(code)) return;
  try {
    sessionStorage.setItem(
      ACTIVE_ROOM_SESSION_KEY,
      JSON.stringify({ code, sessionId: sessionId ?? null, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export function loadActiveRoomCode(now = Date.now()): string | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ACTIVE_ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: unknown; savedAt?: unknown };
    if (
      typeof parsed?.code === 'string' &&
      /^\d{6}$/.test(parsed.code) &&
      typeof parsed?.savedAt === 'number' &&
      now - parsed.savedAt <= ACTIVE_ROOM_MAX_AGE_MS
    ) {
      return parsed.code;
    }
    sessionStorage.removeItem(ACTIVE_ROOM_SESSION_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearActiveRoomCode(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(ACTIVE_ROOM_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function extractRoomCodeFromScan(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Never falsely match random 6-digit chunks inside Direct P2P WebRTC offer/answer codes
  if (/^(DCO1|DCA1):/i.test(trimmed)) return null;
  if (/^\d{6}$/.test(trimmed)) return trimmed;
  const prefixed = /^DRAGO-ROOM:(\d{6})$/i.exec(trimmed);
  if (prefixed) return prefixed[1];
  try {
    const url = new URL(trimmed);
    const param = url.searchParams.get('room');
    if (param && /^\d{6}$/.test(param.trim())) return param.trim();
  } catch {
    // not a URL
  }
  const embedded = /\b(\d{6})\b/.exec(trimmed);
  return embedded ? embedded[1] : null;
}

function generateActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatSocketError(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Connection error';
  const e = err as { message?: unknown; description?: unknown; type?: unknown };
  const parts: string[] = [];
  if (typeof e.message === 'string' && e.message.trim()) {
    parts.push(e.message.trim());
  }
  const desc = e.description;
  if (typeof desc === 'number') {
    parts.push(`HTTP ${desc}`);
  } else if (typeof desc === 'string' && desc.trim() && desc.trim() !== e.message) {
    parts.push(desc.trim().slice(0, 60));
  } else if (
    desc &&
    typeof desc === 'object' &&
    'status' in desc &&
    typeof (desc as { status?: unknown }).status === 'number'
  ) {
    parts.push(`HTTP ${(desc as { status: number }).status}`);
  }
  if (parts.length === 0 && typeof e.type === 'string' && e.type.trim()) {
    parts.push(e.type.trim());
  }
  return (parts.join(' · ') || 'Connection error').slice(0, 140);
}

export class DragoSocketClient {
  private socket: Socket | null = null;
  private socketBaseUrl: string | null = null;
  private usingFallbackUrl = false;
  private fallbackAttempted = false;
  private callbacks: SocketClientCallbacks = {};
  private lastIdentity: SocketRegisterIdentity | null = null;
  private connState: SocketConnectionState = 'idle';
  private connDetail: string | null = null;
  private lifecycleState: MultiplayerLifecycleState = 'IDLE';
  private activeRoomCode: string | null = null;
  private activeSessionId: string | null = null;
  private lastRoomSeq = 0;
  private lastRttMs: number | null = null;
  private suppressedSessionIds = new Set<string>();
  private suppressedRoomCodes = new Set<string>();
  private leavingInFlight = false;
  private connectFailures = 0;
  private lastError: string | null = null;
  private lastDisconnectReason: string | null = null;
  private lastConnectedAt: number | null = null;
  private pendingRegister: {
    key: string;
    promise: Promise<SocketAck<{ profile?: unknown; activeRoom?: RoomViewState | null }>>;
  } | null = null;

  public setCallbacks(callbacks: SocketClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getConnectionState(): { state: SocketConnectionState; detail: string | null } {
    return { state: this.connState, detail: this.connDetail };
  }

  public getLifecycleState(): MultiplayerLifecycleState {
    return this.lifecycleState;
  }

  public getActiveSessionId(): string | null {
    return this.activeSessionId;
  }

  public getPendingRejoinCode(): string | null {
    const code = loadActiveRoomCode();
    if (!code || this.suppressedRoomCodes.has(code)) return null;
    return code;
  }

  public isRoomSuppressed(code?: string | null, sessionId?: string | null): boolean {
    if (sessionId && this.suppressedSessionIds.has(sessionId)) return true;
    if (code && this.suppressedRoomCodes.has(code)) return true;
    return false;
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  public getActiveServerUrl(): string {
    if (this.usingFallbackUrl && this.socketBaseUrl) {
      return this.socketBaseUrl;
    }
    return getServerBaseUrl();
  }

  public getDiagnostics(): {
    serverUrl: string;
    state: SocketConnectionState;
    connected: boolean;
    socketId: string | null;
    transport: string | null;
    failures: number;
    lastError: string | null;
    lastDisconnectReason: string | null;
    lastConnectedAt: number | null;
    rttMs: number | null;
  } {
    const engine = this.socket?.io?.engine as { transport?: { name?: string } } | undefined;
    return {
      serverUrl: this.socketBaseUrl || getServerBaseUrl() || 'same-origin',
      state: this.connState,
      connected: Boolean(this.socket?.connected),
      socketId: this.socket?.connected ? this.socket.id ?? null : null,
      transport: this.socket?.connected ? engine?.transport?.name ?? null : null,
      failures: this.connectFailures,
      lastError: this.lastError,
      lastDisconnectReason: this.lastDisconnectReason,
      lastConnectedAt: this.lastConnectedAt,
      rttMs: this.lastRttMs,
    };
  }

  private setLifecycle(next: MultiplayerLifecycleState, detail: string | null = null) {
    const resolved = transitionLifecycle(this.lifecycleState, next);
    if (resolved !== this.lifecycleState || detail !== null) {
      this.lifecycleState = resolved;
      this.callbacks.onLifecycleState?.(this.lifecycleState, detail);
    }
  }

  private setState(state: SocketConnectionState, detail: string | null = null) {
    this.connState = state;
    this.connDetail = detail;
    this.callbacks.onConnectionState?.(state, detail);
    if (state === 'connecting') this.setLifecycle('CONNECTING', detail);
    else if (state === 'reconnecting') this.setLifecycle('RECONNECTING', detail);
    else if (state === 'disconnected' || state === 'offline') this.setLifecycle('DISCONNECTED', detail);
    else if (state === 'failed') this.setLifecycle('ERROR', detail);
    else if (state === 'connected' && !this.activeRoomCode) this.setLifecycle('CONNECTED', detail);
    else if (state === 'idle' && !this.activeRoomCode) this.setLifecycle('IDLE', detail);
  }

  private suppressRoom(code?: string | null, sessionId?: string | null) {
    if (sessionId) {
      this.suppressedSessionIds.add(sessionId);
      if (this.suppressedSessionIds.size > 40) {
        const oldest = this.suppressedSessionIds.values().next().value;
        if (oldest) this.suppressedSessionIds.delete(oldest);
      }
    }
    if (code) {
      this.suppressedRoomCodes.add(code);
      if (this.suppressedRoomCodes.size > 40) {
        const oldest = this.suppressedRoomCodes.values().next().value;
        if (oldest) this.suppressedRoomCodes.delete(oldest);
      }
    }
  }

  private trackIncomingRoom(room: RoomViewState): boolean {
    if (!room?.code) return false;
    // Ignore stale events for rooms the user intentionally left or that already closed
    if (this.isRoomSuppressed(room.code, room.sessionId)) {
      return false;
    }

    if (room.status === 'host_left') {
      this.suppressRoom(room.code, room.sessionId);
      this.activeRoomCode = null;
      this.activeSessionId = null;
      clearActiveRoomCode();
      this.setLifecycle('HOST_LEFT', 'The host has left the game.');
      return true;
    }

    if (room.status === 'closed') {
      this.suppressRoom(room.code, room.sessionId);
      this.activeRoomCode = null;
      this.activeSessionId = null;
      clearActiveRoomCode();
      this.setLifecycle('ROOM_CLOSED', 'This room has been closed.');
      return true;
    }

    if (room.code !== this.activeRoomCode || (room.sessionId && room.sessionId !== this.activeSessionId)) {
      this.lastRoomSeq = 0;
    } else if (typeof room.seq === 'number' && room.seq > 0) {
      if (room.seq < this.lastRoomSeq) {
        return false;
      }
      this.lastRoomSeq = room.seq;
    }

    this.activeRoomCode = room.code;
    this.activeSessionId = room.sessionId ?? this.activeSessionId;

    if (room.status === 'waiting') {
      if (/^\d{6}$/.test(room.code)) saveActiveRoomCode(room.code, room.sessionId);
      this.setLifecycle('WAITING_FOR_PLAYERS');
    } else if (room.status === 'playing') {
      if (/^\d{6}$/.test(room.code)) saveActiveRoomCode(room.code, room.sessionId);
      this.setLifecycle('IN_GAME');
    } else if (room.status === 'finished') {
      // Finished rooms should never auto-reopen on next launch
      clearActiveRoomCode();
    }

    return true;
  }

  public ensureConnected(): Socket | null {
    if (typeof window === 'undefined') return null;
    const configuredUrl = getServerBaseUrl();

    // If the user explicitly changed the configured server URL, reset fallback and recreate cleanly
    if (this.socket && !this.usingFallbackUrl && this.socketBaseUrl !== configuredUrl) {
      this.teardownSocket();
      this.fallbackAttempted = false;
    } else if (this.socket && this.usingFallbackUrl && configuredUrl !== '') {
      // User configured a custom URL while on fallback — switch to their explicit URL
      this.teardownSocket();
      this.usingFallbackUrl = false;
      this.fallbackAttempted = false;
    }

    if (this.socket) {
      if (!this.socket.connected && !this.socket.active) {
        this.setState(
          'connecting',
          `Connecting to ${this.socketBaseUrl || 'Demon Castle server'}...`
        );
        this.socket.connect();
      }
      return this.socket;
    }

    const activeUrl = this.usingFallbackUrl ? DEFAULT_PUBLIC_SERVER_URL : configuredUrl;
    return this.openSocketTo(activeUrl);
  }

  private teardownSocket(): void {
    if (this.socket) {
      this.socket.io.removeAllListeners();
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.socketBaseUrl = null;
    }
  }

  private openSocketTo(baseUrl: string): Socket {
    const target = baseUrl || undefined; // undefined connects to same origin in browser
    const displayTarget = baseUrl || 'same-origin server';
    this.socketBaseUrl = baseUrl;
    this.connectFailures = 0;

    this.setState('connecting', `Connecting to ${displayTarget}...`);

    const socket = io(target, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 6000,
      timeout: 20_000,
    });

    const maxSilentRetries = 5;

    socket.on('connect', () => {
      this.connectFailures = 0;
      this.lastError = null;
      this.lastConnectedAt = Date.now();
      this.setState('connected', null);
      if (this.lastIdentity) {
        void this.registerIdentity(this.lastIdentity);
      }
    });

    socket.on('disconnect', (reason) => {
      this.lastDisconnectReason = reason || null;
      if (reason === 'io client disconnect') {
        this.setState('disconnected', null);
      } else {
        this.setState('reconnecting', `Connection lost (${reason || 'unknown'}). Reconnecting to ${displayTarget}...`);
      }
    });

    socket.io.on('reconnect_attempt', () => {
      if (this.connectFailures < maxSilentRetries) {
        const nextAttempt = this.connectFailures + 1;
        const errHint = this.lastError ? ` — ${this.lastError}` : '';
        this.setState(
          'reconnecting',
          `Reconnecting to ${displayTarget} (${nextAttempt}/${maxSilentRetries})${errHint}`
        );
      }
    });

    socket.io.on('reconnect_failed', () => {
      const errHint = this.lastError ? ` (${this.lastError})` : '';
      this.setState('failed', `Unable to reconnect to ${displayTarget}${errHint}.`);
    });

    socket.on('connect_error', (err) => {
      this.connectFailures += 1;
      const formattedError = formatSocketError(err);
      this.lastError = formattedError;

      // On web when no custom/env server URL is set, if same-origin Socket.IO fails twice
      // (e.g., preview proxy blocking polling/WS or static hosting with no backend),
      // switch cleanly to the verified production server URL.
      if (
        !baseUrl &&
        !this.usingFallbackUrl &&
        !this.fallbackAttempted &&
        DEFAULT_PUBLIC_SERVER_URL &&
        this.connectFailures >= 2
      ) {
        this.fallbackAttempted = true;
        this.usingFallbackUrl = true;
        this.teardownSocket();
        this.lastError = `same-origin failed: ${formattedError}`;
        this.openSocketTo(DEFAULT_PUBLIC_SERVER_URL);
        return;
      }

      if (this.connectFailures >= maxSilentRetries) {
        this.setState(
          'failed',
          `Could not reach ${displayTarget} (${formattedError}). Tap Retry, or play Offline, vs DotBot, or Direct P2P.`
        );
      } else {
        this.setState(
          'reconnecting',
          `Connection to ${displayTarget} failed (${formattedError}). Retrying (${this.connectFailures}/${maxSilentRetries})...`
        );
      }
    });

    socket.on('room:state', (room: RoomViewState) => {
      if (!this.trackIncomingRoom(room)) return;
      this.callbacks.onRoomState?.(room);
    });

    socket.on('room:avatar_updated', (payload: RoomAvatarUpdatedPayload) => {
      if (!payload || !payload.playerId) return;
      this.callbacks.onAvatarUpdated?.(payload);
    });

    socket.on('room:fx_event', (event: BlackFireFxEvent) => {
      if (!event || !event.eventId || !event.kind || !event.tier) return;
      this.callbacks.onFxEvent?.(event);
    });

    socket.on('room:host_left', (payload: RoomHostLeftPayload) => {
      if (this.activeSessionId && payload.sessionId && payload.sessionId !== this.activeSessionId) {
        if (this.activeRoomCode && payload.code !== this.activeRoomCode) return;
      }
      this.suppressRoom(payload.code, payload.sessionId);
      this.activeRoomCode = null;
      this.activeSessionId = null;
      clearActiveRoomCode();
      this.setLifecycle('HOST_LEFT', payload.message || 'The host has left the game.');
      this.callbacks.onHostLeft?.(payload);
    });

    socket.on('room:player_left', (payload: RoomPlayerLeftPayload) => {
      if (this.activeSessionId && payload.sessionId && payload.sessionId !== this.activeSessionId) {
        return;
      }
      if (!payload.matchContinues) {
        this.setLifecycle('PLAYER_LEFT', `${payload.playerName} left the game.`);
      }
      this.callbacks.onPlayerLeft?.(payload);
    });

    socket.on('room:closed', (payload: RoomClosedPayload) => {
      if (this.activeSessionId && payload.sessionId && payload.sessionId !== this.activeSessionId) {
        if (this.activeRoomCode && payload.code !== this.activeRoomCode) return;
      }
      this.suppressRoom(payload.code, payload.sessionId);
      this.activeRoomCode = null;
      this.activeSessionId = null;
      clearActiveRoomCode();
      this.setLifecycle(
        payload.reason === 'expired' ? 'SESSION_EXPIRED' : 'ROOM_CLOSED',
        payload.message
      );
      this.callbacks.onRoomClosed?.(payload);
    });

    socket.on('room:expired', (payload: { code: string; sessionId?: string; reason: string }) => {
      this.suppressRoom(payload.code, payload.sessionId);
      if (!this.activeRoomCode || this.activeRoomCode === payload.code) {
        this.activeRoomCode = null;
        this.activeSessionId = null;
      }
      clearActiveRoomCode();
      this.setLifecycle('SESSION_EXPIRED', payload.reason);
      this.callbacks.onRoomExpired?.(payload);
    });

    socket.on('lobby:rooms', (rooms: RoomSummary[]) => {
      this.callbacks.onLobbyRooms?.(Array.isArray(rooms) ? rooms : []);
    });

    socket.on('lobby:online', (players: OnlinePlayerSummary[]) => {
      this.callbacks.onLobbyOnline?.(Array.isArray(players) ? players : []);
    });

    socket.on('matchmaking:matched', (payload: { code: string; gameId: GameId }) => {
      if (payload?.code && /^\d{6}$/.test(payload.code)) {
        this.suppressedRoomCodes.delete(payload.code);
        this.activeRoomCode = payload.code;
        saveActiveRoomCode(payload.code);
      }
      this.setLifecycle('IN_GAME');
      this.callbacks.onMatched?.(payload);
    });

    socket.on('room:invite', (invite: RoomInvitePayload) => {
      this.callbacks.onInvite?.(invite);
    });

    this.socket = socket;
    return socket;
  }

  public reconnectWithCurrentUrl(): Socket | null {
    this.pendingRegister = null;
    this.usingFallbackUrl = false;
    this.fallbackAttempted = false;
    this.teardownSocket();
    this.connectFailures = 0;
    this.lastError = null;
    return this.ensureConnected();
  }

  private emitWithAck<T>(event: string, payload?: unknown, timeoutMs = 10_000): Promise<SocketAck<T>> {
    const socket = this.ensureConnected();
    if (!socket) {
      return Promise.resolve({ ok: false, error: 'Live multiplayer is unavailable in this environment.' });
    }

    return new Promise<SocketAck<T>>((resolve) => {
      let settled = false;
      let sent = false;

      const onDisconnect = () => {
        if (settled || !sent) return;
        settled = true;
        cleanup();
        resolve({ ok: false, error: 'Connection lost before server responded. Reconnecting...' });
      };

      const onConnect = () => {
        if (settled || sent) return;
        sendNow();
      };

      const cleanup = () => {
        clearTimeout(timer);
        socket.off('disconnect', onDisconnect);
        socket.off('connect', onConnect);
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({ ok: false, error: 'Server did not respond in time. Please check your connection and try again.' });
      }, timeoutMs);

      const handleAck = (res: SocketAck<T>) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (!res || typeof res !== 'object') {
          resolve({ ok: false, error: 'Invalid response from server.' });
          return;
        }
        resolve(res);
      };

      const sendNow = () => {
        if (settled || sent) return;
        sent = true;
        socket.off('connect', onConnect);
        socket.once('disconnect', onDisconnect);
        try {
          if (payload !== undefined) {
            socket.emit(event, payload, handleAck);
          } else {
            socket.emit(event, handleAck);
          }
        } catch {
          cleanup();
          if (!settled) {
            settled = true;
            resolve({ ok: false, error: 'Could not send request to multiplayer server.' });
          }
        }
      };

      if (socket.connected) {
        sendNow();
      } else {
        socket.once('connect', onConnect);
      }
    });
  }

  public async registerIdentity(
    identity: SocketRegisterIdentity
  ): Promise<SocketAck<{ profile?: unknown; activeRoom?: RoomViewState | null }>> {
    this.lastIdentity = { ...identity };
    const avatarRaw = identity.avatarUrl ?? '';
    const avatarKey =
      avatarRaw.length > 64
        ? `len:${avatarRaw.length}:${avatarRaw.slice(-16)}`
        : avatarRaw;
    const key = `${identity.playerId}|${identity.name}|${identity.avatarColor}|${avatarKey}|${identity.authToken ?? ''}`;
    if (this.pendingRegister && this.pendingRegister.key === key) {
      return this.pendingRegister.promise;
    }

    const promise = (async () => {
      const res = await this.emitWithAck<{ profile?: unknown; activeRoom?: RoomViewState | null }>(
        'auth:register',
        identity
      );
      if (res.ok) {
        const room = res.activeRoom;
        if (
          room &&
          (room.status === 'waiting' || room.status === 'playing') &&
          !this.isRoomSuppressed(room.code, room.sessionId)
        ) {
          if (this.trackIncomingRoom(room)) {
            this.callbacks.onRoomState?.(room);
          }
        } else {
          // Do NOT blindly auto-rejoin old/abandoned room codes from sessionStorage.
          // If the server says this player has no active room, clear the stale local pointer.
          if (!room) {
            clearActiveRoomCode();
          }
        }
      }
      return res;
    })();

    this.pendingRegister = { key, promise };
    try {
      return await promise;
    } finally {
      if (this.pendingRegister?.promise === promise) {
        this.pendingRegister = null;
      }
    }
  }

  public async createRoom(
    gameId: GameId,
    options: RoomOptions = {}
  ): Promise<SocketAck<{ code: string; room?: RoomViewState }>> {
    this.setLifecycle('CREATING_ROOM');
    const res = await this.emitWithAck<{ code?: string; room?: RoomViewState }>('room:create', {
      gameId,
      options,
    });
    if (!res.ok) {
      this.setLifecycle('ERROR', res.error);
      return res;
    }
    const code = res.room?.code ?? res.code ?? '';
    if (code) {
      this.suppressedRoomCodes.delete(code);
      if (res.room?.sessionId) this.suppressedSessionIds.delete(res.room.sessionId);
      this.activeRoomCode = code;
      this.activeSessionId = res.room?.sessionId ?? null;
      saveActiveRoomCode(code, res.room?.sessionId);
    }
    this.setLifecycle(res.room?.status === 'playing' ? 'IN_GAME' : 'WAITING_FOR_PLAYERS');
    return { ...res, code };
  }

  public async joinRoom(rawCode: string): Promise<SocketAck<{ code: string; room?: RoomViewState }>> {
    const code = rawCode.trim();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: 'Enter a valid 6-digit numeric room code.' };
    }
    this.setLifecycle('CONNECTING');
    const res = await this.emitWithAck<{ code?: string; room?: RoomViewState }>('room:join', {
      code,
    });
    if (!res.ok) {
      if (res.code === 'HOST_LEFT') {
        this.suppressRoom(code);
        this.setLifecycle('HOST_LEFT', res.error);
      } else if (res.code === 'SESSION_EXPIRED') {
        this.suppressRoom(code);
        this.setLifecycle('SESSION_EXPIRED', res.error);
      } else if (res.code === 'ROOM_CLOSED') {
        this.suppressRoom(code);
        this.setLifecycle('ROOM_CLOSED', res.error);
      } else {
        this.setLifecycle('CONNECTED', res.error);
      }
      return res;
    }
    const resolvedCode = res.room?.code ?? res.code ?? code;
    if (resolvedCode) {
      this.suppressedRoomCodes.delete(resolvedCode);
      if (res.room?.sessionId) this.suppressedSessionIds.delete(res.room.sessionId);
      this.activeRoomCode = resolvedCode;
      this.activeSessionId = res.room?.sessionId ?? null;
      saveActiveRoomCode(resolvedCode, res.room?.sessionId);
    }
    this.setLifecycle(res.room?.status === 'playing' ? 'IN_GAME' : 'WAITING_FOR_PLAYERS');
    return { ...res, code: resolvedCode };
  }

  public async setReady(
    ready?: boolean
  ): Promise<SocketAck<{ ready: boolean; room?: RoomViewState }>> {
    return this.emitWithAck('room:ready', typeof ready === 'boolean' ? { ready } : {});
  }

  public async startRoom(): Promise<SocketAck<{ code: string }>> {
    return this.emitWithAck('room:start');
  }

  public async leaveRoom(expectedCode?: string | null, expectedSessionId?: string | null): Promise<SocketAck> {
    const codeToLeave = expectedCode ?? this.activeRoomCode;
    const sessionToLeave = expectedSessionId ?? this.activeSessionId;

    // Immediately suppress so delayed room:state events can never reopen this match
    this.suppressRoom(codeToLeave, sessionToLeave);
    this.activeRoomCode = null;
    this.activeSessionId = null;
    clearActiveRoomCode();
    this.setLifecycle(this.socket?.connected ? 'CONNECTED' : 'IDLE');

    // Idempotent guard against rapid double-taps on Leave Game
    if (this.leavingInFlight) {
      return { ok: true };
    }
    if (!this.socket?.connected) {
      return { ok: true };
    }
    this.leavingInFlight = true;
    try {
      const payload =
        codeToLeave || sessionToLeave
          ? { code: codeToLeave ?? undefined, sessionId: sessionToLeave ?? undefined }
          : undefined;
      return await this.emitWithAck('room:leave', payload, 5000);
    } finally {
      this.leavingInFlight = false;
    }
  }

  public async joinMatchmaking(
    gameId: GameId,
    options: RoomOptions = {}
  ): Promise<SocketAck<{ matched?: boolean; code?: string }>> {
    this.setLifecycle('WAITING_FOR_PLAYERS');
    return this.emitWithAck('matchmaking:join', { gameId, options });
  }

  public async leaveMatchmaking(): Promise<SocketAck> {
    if (!this.activeRoomCode) {
      this.setLifecycle(this.socket?.connected ? 'CONNECTED' : 'IDLE');
    }
    if (!this.socket?.connected) {
      return { ok: true };
    }
    return this.emitWithAck('matchmaking:leave', undefined, 4000);
  }

  public async sendAction(
    type: string,
    data: Record<string, unknown> = {},
    actionId?: string
  ): Promise<SocketAck> {
    if (!this.socket?.connected) {
      return { ok: false, error: 'Disconnected from server. Reconnecting...' };
    }
    return this.emitWithAck(
      'game:action',
      {
        type,
        data,
        actionId: actionId || generateActionId(),
        sessionId: this.activeSessionId ?? undefined,
      },
      8000
    );
  }

  public async requestRematch(): Promise<SocketAck> {
    return this.emitWithAck('game:rematch', undefined, 6000);
  }

  public async updateAvatar(
    avatarInput: string | null
  ): Promise<SocketAck<{ avatarUrl: string | null; avatarVersion: number }>> {
    if (this.lastIdentity) {
      this.lastIdentity = { ...this.lastIdentity, avatarUrl: avatarInput };
    }
    if (!this.socket?.connected) {
      return { ok: false, error: 'Not connected to multiplayer server.' };
    }
    const payload =
      typeof avatarInput === 'string' && avatarInput.startsWith('data:')
        ? { avatarData: avatarInput }
        : { avatarUrl: avatarInput };
    const res = await this.emitWithAck<{ avatarUrl: string | null; avatarVersion: number }>(
      'profile:avatar',
      payload,
      10_000
    );
    if (res.ok && this.lastIdentity) {
      this.lastIdentity = { ...this.lastIdentity, avatarUrl: res.avatarUrl };
    }
    return res;
  }

  public async pingRtt(timeoutMs = 5000): Promise<number | null> {
    if (!this.socket?.connected) return null;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const res = await this.emitWithAck<{ t: number | null; st: number }>('ping:rtt', Date.now(), timeoutMs);
    if (!res.ok) return null;
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rtt = Math.max(0, Math.round((t1 - t0) * 10) / 10);
    this.lastRttMs = rtt;
    return rtt;
  }

  public async sendFxEvent(
    kind: 'identity_reveal' | 'founder_interact'
  ): Promise<SocketAck<{ event?: BlackFireFxEvent | null }>> {
    if (!this.socket?.connected) {
      return { ok: false, error: 'Not connected to multiplayer server.' };
    }
    return this.emitWithAck('fx:event', { kind }, 4000);
  }

  public async sendInvite(targetPlayerId: string, roomCode: string): Promise<SocketAck> {
    return this.emitWithAck('room:invite', { targetPlayerId, roomCode });
  }

  public dispose() {
    this.pendingRegister = null;
    this.activeRoomCode = null;
    this.activeSessionId = null;
    this.lastRoomSeq = 0;
    this.lastRttMs = null;
    this.usingFallbackUrl = false;
    this.fallbackAttempted = false;
    this.teardownSocket();
    this.setState('idle', null);
  }
}

export const socketClient = new DragoSocketClient();
