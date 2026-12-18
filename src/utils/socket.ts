import { io, type Socket } from 'socket.io-client';
import type {
  GameId,
  OnlinePlayerSummary,
  PlayerProfile,
  RoomInvitePayload,
  RoomOptions,
  RoomSummary,
  RoomViewState,
} from '../../shared/types.ts';

const PLAYER_ID_KEY = 'tcd_player_id';
const PLAYER_NAME_KEY = 'tcd_player_name';
const PLAYER_COLOR_KEY = 'tcd_player_color';

export function getStoredIdentity(): { id: string; name: string; avatarColor: string } {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id || !/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
    id = `plr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  const name = localStorage.getItem(PLAYER_NAME_KEY) || `Player-${id.slice(4, 8).toUpperCase()}`;
  const avatarColor = localStorage.getItem(PLAYER_COLOR_KEY) || '#06B6D4';
  return { id, name, avatarColor };
}

export function saveStoredIdentity(name: string, avatarColor: string): void {
  localStorage.setItem(PLAYER_NAME_KEY, name);
  localStorage.setItem(PLAYER_COLOR_KEY, avatarColor);
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000,
    });
  }
  return socketInstance;
}

export function registerWithServer(
  socket: Socket,
  identity: { playerId: string; name?: string; avatarColor?: string }
): Promise<{ ok: boolean; profile?: PlayerProfile; activeRoom?: RoomViewState | null }> {
  return new Promise((resolve) => {
    socket.emit('auth:register', identity, (res: { ok: boolean; profile?: PlayerProfile; activeRoom?: RoomViewState | null }) => {
      resolve(res || { ok: false });
    });
  });
}

export function emitCreateRoom(
  socket: Socket,
  gameId: GameId,
  options: RoomOptions
): Promise<{ ok: boolean; room?: RoomViewState; error?: string }> {
  return new Promise((resolve) => {
    socket.emit('room:create', { gameId, options }, (res: { ok: boolean; room?: RoomViewState; error?: string }) => {
      resolve(res || { ok: false, error: 'Connection error' });
    });
  });
}

export function emitJoinRoom(
  socket: Socket,
  code: string
): Promise<{ ok: boolean; room?: RoomViewState; error?: string }> {
  return new Promise((resolve) => {
    socket.emit('room:join', { code }, (res: { ok: boolean; room?: RoomViewState; error?: string }) => {
      resolve(res || { ok: false, error: 'Connection error' });
    });
  });
}

export function emitLeaveRoom(socket: Socket): Promise<void> {
  return new Promise((resolve) => {
    socket.emit('room:leave', {}, () => resolve());
  });
}

export function emitJoinQueue(
  socket: Socket,
  gameId: GameId | 'any'
): Promise<{ ok: boolean; status?: 'queued' | 'matched'; room?: RoomViewState; error?: string }> {
  return new Promise((resolve) => {
    socket.emit('matchmaking:join', { gameId }, (res: { ok: boolean; status?: 'queued' | 'matched'; room?: RoomViewState; error?: string }) => {
      resolve(res || { ok: false, error: 'Matchmaking unavailable' });
    });
  });
}

export function emitLeaveQueue(socket: Socket): Promise<void> {
  return new Promise((resolve) => {
    socket.emit('matchmaking:leave', {}, () => resolve());
  });
}

export function emitInvitePlayer(
  socket: Socket,
  targetPlayerId: string,
  roomCode: string
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    socket.emit('room:invite', { targetPlayerId, roomCode }, (res: { ok: boolean; error?: string }) => {
      resolve(res || { ok: false, error: 'Invite failed' });
    });
  });
}

export function emitGameAction(
  socket: Socket,
  type: string,
  data: Record<string, unknown> = {}
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    socket.emit('game:action', { type, data }, (res: { ok: boolean; error?: string }) => {
      resolve(res || { ok: false, error: 'Action failed' });
    });
  });
}

export function emitRematch(socket: Socket): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    socket.emit('game:rematch', {}, (res: { ok: boolean; error?: string }) => {
      resolve(res || { ok: false });
    });
  });
}

export type SocketEvents = {
  'room:state': RoomViewState;
  'lobby:rooms': RoomSummary[];
  'lobby:online': OnlinePlayerSummary[];
  'room:invite': RoomInvitePayload;
  'matchmaking:matched': RoomViewState;
};
