import { io, type Socket } from 'socket.io-client';
import type {
  GameId,
  OnlinePlayerSummary,
  RoomInvitePayload,
  RoomOptions,
  RoomSummary,
  RoomViewState,
  TierAppearanceConfig,
} from '../../shared/types.ts';
import { getServerBaseUrl } from './networkConfig.ts';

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
  | { ok: false; error: string };

export interface SocketClientCallbacks {
  onConnectionState?: (state: SocketConnectionState, detail?: string | null) => void;
  onRoomState?: (room: RoomViewState) => void;
  onRoomExpired?: (payload: { code: string; reason: string }) => void;
  onLobbyRooms?: (rooms: RoomSummary[]) => void;
  onLobbyOnline?: (players: OnlinePlayerSummary[]) => void;
  onMatched?: (payload: { code: string; gameId: GameId }) => void;
  onInvite?: (invite: RoomInvitePayload) => void;
}

export const ACTIVE_ROOM_SESSION_KEY = 'drago_active_room_v1';
const ACTIVE_ROOM_MAX_AGE_MS = 15 * 60_000;

export function saveActiveRoomCode(code: string): void {
  if (typeof sessionStorage === 'undefined' || !/^\d{6}$/.test(code)) return;
  try {
    sessionStorage.setItem(
      ACTIVE_ROOM_SESSION_KEY,
      JSON.stringify({ code, savedAt: Date.now() })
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

export class DragoSocketClient {
  private socket: Socket | null = null;
  private socketBaseUrl: string | null = null;
  private callbacks: SocketClientCallbacks = {};
  private lastIdentity: SocketRegisterIdentity | null = null;
  private connState: SocketConnectionState = 'idle';
  private connDetail: string | null = null;
  private connectFailures = 0;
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

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  public getActiveServerUrl(): string {
    return getServerBaseUrl();
  }

  private setState(state: SocketConnectionState, detail: string | null = null) {
    this.connState = state;
    this.connDetail = detail;
    this.callbacks.onConnectionState?.(state, detail);
  }

  public ensureConnected(): Socket | null {
    if (typeof window === 'undefined') return null;
    const baseUrl = getServerBaseUrl();

    // If the user changed the configured server URL, recreate the socket cleanly
    if (this.socket && this.socketBaseUrl !== baseUrl) {
      this.socket.io.removeAllListeners();
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.socketBaseUrl = null;
    }

    if (this.socket) {
      if (!this.socket.connected && !this.socket.active) {
        this.setState('connecting', 'Connecting to Demon Castle server...');
        this.socket.connect();
      }
      return this.socket;
    }

    const target = baseUrl || undefined; // undefined connects to same origin in browser
    this.socketBaseUrl = baseUrl;
    this.connectFailures = 0;

    this.setState('connecting', 'Connecting to Demon Castle server...');

    const socket = io(target, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 6000,
      timeout: 12_000,
    });

    socket.on('connect', () => {
      this.connectFailures = 0;
      this.setState('connected', null);
      if (this.lastIdentity) {
        void this.registerIdentity(this.lastIdentity);
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        this.setState('disconnected', null);
      } else {
        this.setState('reconnecting', 'Connection lost. Reconnecting to server...');
      }
    });

    socket.io.on('reconnect_attempt', () => {
      this.setState('reconnecting', 'Reconnecting to server...');
    });

    socket.io.on('reconnect_failed', () => {
      this.setState('failed', 'Unable to reconnect to the multiplayer server.');
    });

    socket.on('connect_error', (err) => {
      this.connectFailures += 1;
      const reason = err?.message ? ` (${err.message})` : '';
      if (this.connectFailures >= 3) {
        this.setState(
          'failed',
          baseUrl
            ? `Could not reach ${baseUrl}${reason}. Check your internet connection or server address.`
            : `Live room server unreachable${reason}. You can still play Offline, vs DotBot, or Direct P2P.`
        );
      } else {
        this.setState(
          'offline',
          baseUrl
            ? 'Could not reach the multiplayer server. Retrying...'
            : 'Live room server is offline. You can still play Offline, vs DotBot, or Direct P2P.'
        );
      }
    });

    socket.on('room:state', (room: RoomViewState) => {
      if (room?.code && /^\d{6}$/.test(room.code)) {
        saveActiveRoomCode(room.code);
      }
      this.callbacks.onRoomState?.(room);
    });

    socket.on('room:expired', (payload: { code: string; reason: string }) => {
      clearActiveRoomCode();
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
        saveActiveRoomCode(payload.code);
      }
      this.callbacks.onMatched?.(payload);
    });

    socket.on('room:invite', (invite: RoomInvitePayload) => {
      this.callbacks.onInvite?.(invite);
    });

    this.socket = socket;
    return socket;
  }

  public reconnectWithCurrentUrl(): Socket | null {
    if (this.socket) {
      this.socket.io.removeAllListeners();
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.socketBaseUrl = null;
    }
    this.connectFailures = 0;
    return this.ensureConnected();
  }

  private emitWithAck<T>(event: string, payload?: unknown, timeoutMs = 10_000): Promise<SocketAck<T>> {
    const socket = this.ensureConnected();
    if (!socket) {
      return Promise.resolve({ ok: false, error: 'Live multiplayer is unavailable in this environment.' });
    }

    return new Promise<SocketAck<T>>((resolve) => {
      let settled = false;

      const onDisconnect = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, error: 'Connection lost before server responded. Reconnecting...' });
      };

      const cleanup = () => {
        clearTimeout(timer);
        socket.off('disconnect', onDisconnect);
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({ ok: false, error: 'Server did not respond in time. Please check your connection and try again.' });
      }, timeoutMs);

      socket.once('disconnect', onDisconnect);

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
    });
  }

  public async registerIdentity(
    identity: SocketRegisterIdentity
  ): Promise<SocketAck<{ profile?: unknown; activeRoom?: RoomViewState | null }>> {
    this.lastIdentity = { ...identity };
    const key = `${identity.playerId}|${identity.name}|${identity.avatarColor}|${identity.authToken ?? ''}`;
    if (this.pendingRegister && this.pendingRegister.key === key) {
      return this.pendingRegister.promise;
    }

    const promise = (async () => {
      const res = await this.emitWithAck<{ profile?: unknown; activeRoom?: RoomViewState | null }>(
        'auth:register',
        identity
      );
      if (res.ok) {
        if (res.activeRoom) {
          saveActiveRoomCode(res.activeRoom.code);
          this.callbacks.onRoomState?.(res.activeRoom);
        } else {
          // Attempt graceful resume from temporary session pointer after app reopen/network switch
          const savedCode = loadActiveRoomCode();
          if (savedCode) {
            const rejoin = await this.joinRoom(savedCode);
            if (loadActiveRoomCode() !== savedCode) {
              // User left or switched room while auto-rejoin was in flight
              return res;
            }
            if (!rejoin.ok) {
              clearActiveRoomCode();
            } else if (rejoin.room) {
              this.callbacks.onRoomState?.(rejoin.room);
            }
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
    const res = await this.emitWithAck<{ code?: string; room?: RoomViewState }>('room:create', {
      gameId,
      options,
    });
    if (!res.ok) return res;
    const code = res.room?.code ?? res.code ?? '';
    if (code) saveActiveRoomCode(code);
    return { ...res, code };
  }

  public async joinRoom(rawCode: string): Promise<SocketAck<{ code: string; room?: RoomViewState }>> {
    const code = rawCode.trim();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: 'Enter a valid 6-digit numeric room code.' };
    }
    const res = await this.emitWithAck<{ code?: string; room?: RoomViewState }>('room:join', {
      code,
    });
    if (!res.ok) return res;
    const resolvedCode = res.room?.code ?? res.code ?? code;
    if (resolvedCode) saveActiveRoomCode(resolvedCode);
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

  public async leaveRoom(): Promise<SocketAck> {
    clearActiveRoomCode();
    if (!this.socket?.connected) {
      return { ok: true };
    }
    return this.emitWithAck('room:leave', undefined, 5000);
  }

  public async joinMatchmaking(
    gameId: GameId,
    options: RoomOptions = {}
  ): Promise<SocketAck<{ matched?: boolean; code?: string }>> {
    return this.emitWithAck('matchmaking:join', { gameId, options });
  }

  public async leaveMatchmaking(): Promise<SocketAck> {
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
      },
      8000
    );
  }

  public async requestRematch(): Promise<SocketAck> {
    return this.emitWithAck('game:rematch', undefined, 6000);
  }

  public async sendInvite(targetPlayerId: string, roomCode: string): Promise<SocketAck> {
    return this.emitWithAck('room:invite', { targetPlayerId, roomCode });
  }

  public dispose() {
    this.pendingRegister = null;
    if (this.socket) {
      this.socket.io.removeAllListeners();
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.socketBaseUrl = null;
    }
    this.setState('idle', null);
  }
}

export const socketClient = new DragoSocketClient();
