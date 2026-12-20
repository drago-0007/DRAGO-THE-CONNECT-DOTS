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

export type SocketConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';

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

export function extractRoomCodeFromScan(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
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
  private callbacks: SocketClientCallbacks = {};
  private lastIdentity: SocketRegisterIdentity | null = null;
  private connState: SocketConnectionState = 'idle';
  private connDetail: string | null = null;

  public setCallbacks(callbacks: SocketClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getConnectionState(): { state: SocketConnectionState; detail: string | null } {
    return { state: this.connState, detail: this.connDetail };
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  private setState(state: SocketConnectionState, detail: string | null = null) {
    this.connState = state;
    this.connDetail = detail;
    this.callbacks.onConnectionState?.(state, detail);
  }

  public ensureConnected(): Socket | null {
    if (typeof window === 'undefined') return null;
    if (this.socket) {
      if (!this.socket.connected && !this.socket.active) {
        this.setState('connecting', 'Connecting to Demon Castle server...');
        this.socket.connect();
      }
      return this.socket;
    }

    const baseUrl = getServerBaseUrl();
    const target = baseUrl || undefined; // undefined connects to same origin in browser

    this.setState('connecting', 'Connecting to Demon Castle server...');

    const socket = io(target, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 6000,
      timeout: 12_000,
    });

    socket.on('connect', () => {
      this.setState('connected', null);
      if (this.lastIdentity) {
        void this.registerIdentity(this.lastIdentity);
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        this.setState('idle', null);
      } else {
        this.setState('reconnecting', 'Reconnecting to server...');
      }
    });

    socket.io.on('reconnect_attempt', () => {
      this.setState('reconnecting', 'Reconnecting to server...');
    });

    socket.on('connect_error', () => {
      this.setState(
        'offline',
        baseUrl
          ? 'Could not reach the multiplayer server. Check your internet connection.'
          : 'Live room server is offline. You can still play Offline, vs DotBot, or Direct P2P.'
      );
    });

    socket.on('room:state', (room: RoomViewState) => {
      this.callbacks.onRoomState?.(room);
    });

    socket.on('room:expired', (payload: { code: string; reason: string }) => {
      this.callbacks.onRoomExpired?.(payload);
    });

    socket.on('lobby:rooms', (rooms: RoomSummary[]) => {
      this.callbacks.onLobbyRooms?.(Array.isArray(rooms) ? rooms : []);
    });

    socket.on('lobby:online', (players: OnlinePlayerSummary[]) => {
      this.callbacks.onLobbyOnline?.(Array.isArray(players) ? players : []);
    });

    socket.on('matchmaking:matched', (payload: { code: string; gameId: GameId }) => {
      this.callbacks.onMatched?.(payload);
    });

    socket.on('room:invite', (invite: RoomInvitePayload) => {
      this.callbacks.onInvite?.(invite);
    });

    this.socket = socket;
    return socket;
  }

  private emitWithAck<T>(event: string, payload?: unknown, timeoutMs = 10_000): Promise<SocketAck<T>> {
    const socket = this.ensureConnected();
    if (!socket) {
      return Promise.resolve({ ok: false, error: 'Live multiplayer is unavailable in this environment.' });
    }

    return new Promise<SocketAck<T>>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'Server did not respond in time. Please check your connection and try again.' });
      }, timeoutMs);

      const handleAck = (res: SocketAck<T>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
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
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: 'Could not send request to multiplayer server.' });
        }
      }
    });
  }

  public async registerIdentity(identity: SocketRegisterIdentity): Promise<SocketAck<{ player?: unknown }>> {
    this.lastIdentity = { ...identity };
    return this.emitWithAck('auth:register', identity);
  }

  public async createRoom(
    gameId: GameId,
    options: RoomOptions = {}
  ): Promise<SocketAck<{ code: string; room?: RoomViewState }>> {
    return this.emitWithAck('room:create', { gameId, options });
  }

  public async joinRoom(rawCode: string): Promise<SocketAck<{ code: string; room?: RoomViewState }>> {
    const code = rawCode.trim();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: 'Enter a valid 6-digit numeric room code.' };
    }
    return this.emitWithAck('room:join', { code });
  }

  public async startRoom(): Promise<SocketAck<{ code: string }>> {
    return this.emitWithAck('room:start');
  }

  public async leaveRoom(): Promise<SocketAck> {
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
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.setState('idle', null);
  }
}

export const socketClient = new DragoSocketClient();
