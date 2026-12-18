import type {
  AccountAuthProvider,
  FriendRelation,
  GameId,
  MatchRecord,
  PlayerGameStats,
  PlayerProfile,
} from '../shared/types.ts';

// Forward-compatible service contracts prepared for the future Account System phase.
// Existing guest persistence, unique Player IDs, match history, and player stats continue
// working unchanged through server/db.ts and Socket.IO auth:register.

export interface FutureAccountRegistrationPayload {
  playerId: string;
  username: string;
  displayName: string;
  authProvider: AccountAuthProvider;
  avatarUrl?: string | null;
}

export interface FutureAvatarUploadSpec {
  maxBytes: number;
  allowedMimeTypes: readonly ['image/png', 'image/jpeg', 'image/webp'];
  storageKeyPrefix: string;
}

export const AVATAR_UPLOAD_SPEC: FutureAvatarUploadSpec = {
  maxBytes: 2 * 1024 * 1024,
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  storageKeyPrefix: 'avatars/players/',
};

export interface AccountServiceBlueprint {
  getPreparedProfile(playerId: string): PlayerProfile | null;
  getPerGameStats(playerId: string): PlayerGameStats[];
  listFriends(playerId: string): FriendRelation[];
  getPlayerMatchHistory(playerId: string, limit?: number, gameId?: GameId): MatchRecord[];
}
