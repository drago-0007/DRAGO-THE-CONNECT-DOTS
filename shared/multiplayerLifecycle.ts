import type { GameId } from './types.ts';

export type MultiplayerLifecycleState =
  | 'IDLE'
  | 'CREATING_ROOM'
  | 'WAITING_FOR_PLAYERS'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'IN_GAME'
  | 'RECONNECTING'
  | 'HOST_LEFT'
  | 'PLAYER_LEFT'
  | 'DISCONNECTED'
  | 'ROOM_CLOSED'
  | 'SESSION_EXPIRED'
  | 'ERROR';

export type RoomClosedReason = 'host_left' | 'room_closed' | 'expired' | 'player_left';

export const ALLOWED_LIFECYCLE_TRANSITIONS: Record<
  MultiplayerLifecycleState,
  readonly MultiplayerLifecycleState[]
> = {
  IDLE: ['CREATING_ROOM', 'CONNECTING', 'CONNECTED', 'WAITING_FOR_PLAYERS', 'IN_GAME', 'DISCONNECTED', 'ERROR'],
  CREATING_ROOM: ['WAITING_FOR_PLAYERS', 'IN_GAME', 'CONNECTED', 'IDLE', 'ERROR', 'DISCONNECTED'],
  WAITING_FOR_PLAYERS: ['IN_GAME', 'HOST_LEFT', 'PLAYER_LEFT', 'ROOM_CLOSED', 'SESSION_EXPIRED', 'RECONNECTING', 'DISCONNECTED', 'IDLE', 'ERROR'],
  CONNECTING: ['CONNECTED', 'WAITING_FOR_PLAYERS', 'IN_GAME', 'RECONNECTING', 'DISCONNECTED', 'ROOM_CLOSED', 'SESSION_EXPIRED', 'HOST_LEFT', 'IDLE', 'ERROR'],
  CONNECTED: ['CREATING_ROOM', 'CONNECTING', 'WAITING_FOR_PLAYERS', 'IN_GAME', 'RECONNECTING', 'DISCONNECTED', 'IDLE', 'ERROR'],
  IN_GAME: ['HOST_LEFT', 'PLAYER_LEFT', 'ROOM_CLOSED', 'SESSION_EXPIRED', 'RECONNECTING', 'DISCONNECTED', 'WAITING_FOR_PLAYERS', 'CONNECTED', 'IDLE', 'ERROR'],
  RECONNECTING: ['CONNECTED', 'WAITING_FOR_PLAYERS', 'IN_GAME', 'HOST_LEFT', 'ROOM_CLOSED', 'SESSION_EXPIRED', 'DISCONNECTED', 'IDLE', 'ERROR'],
  HOST_LEFT: ['IDLE', 'CONNECTED', 'CREATING_ROOM', 'CONNECTING'],
  PLAYER_LEFT: ['IDLE', 'CONNECTED', 'CREATING_ROOM', 'CONNECTING', 'IN_GAME', 'WAITING_FOR_PLAYERS'],
  DISCONNECTED: ['RECONNECTING', 'CONNECTING', 'CONNECTED', 'IDLE', 'ERROR'],
  ROOM_CLOSED: ['IDLE', 'CONNECTED', 'CREATING_ROOM', 'CONNECTING'],
  SESSION_EXPIRED: ['IDLE', 'CONNECTED', 'CREATING_ROOM', 'CONNECTING'],
  ERROR: ['IDLE', 'CONNECTED', 'CONNECTING', 'CREATING_ROOM', 'RECONNECTING'],
};

export function canTransitionLifecycle(
  from: MultiplayerLifecycleState,
  to: MultiplayerLifecycleState
): boolean {
  if (from === to) return true;
  return ALLOWED_LIFECYCLE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function transitionLifecycle(
  current: MultiplayerLifecycleState,
  next: MultiplayerLifecycleState
): MultiplayerLifecycleState {
  if (!canTransitionLifecycle(current, next)) {
    return current;
  }
  return next;
}

export function isTerminalRoomState(state: MultiplayerLifecycleState): boolean {
  return (
    state === 'HOST_LEFT' ||
    state === 'ROOM_CLOSED' ||
    state === 'SESSION_EXPIRED'
  );
}

export function isEventForActiveSession(
  activeSessionId: string | null | undefined,
  eventSessionId: string | null | undefined
): boolean {
  if (!activeSessionId) return false;
  if (!eventSessionId) return true;
  return activeSessionId === eventSessionId;
}

export interface RoomHostLeftPayload {
  code: string;
  sessionId: string;
  gameId: GameId;
  reason: 'host_left';
  message: string;
}

export interface RoomPlayerLeftPayload {
  code: string;
  sessionId: string;
  gameId: GameId;
  playerId: string;
  playerName: string;
  seat: number;
  wasHost: boolean;
  matchContinues: boolean;
}

export interface RoomClosedPayload {
  code: string;
  sessionId?: string;
  gameId?: GameId;
  reason: RoomClosedReason;
  message: string;
}
