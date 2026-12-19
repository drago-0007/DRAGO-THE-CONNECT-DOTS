import type { MatchRecord, PlayerProfile } from '../../shared/types.ts';

const OFFLINE_MATCHES_KEY = 'connect_dots_offline_matches_v1';
const OFFLINE_STATS_KEY = 'connect_dots_offline_stats_v1';
const MAX_OFFLINE_MATCHES = 80;

export interface LocalPlayerStats {
  wins: number;
  losses: number;
  draws: number;
  matchesPlayed: number;
  createdAt: number;
}

const DEFAULT_LOCAL_STATS: LocalPlayerStats = {
  wins: 0,
  losses: 0,
  draws: 0,
  matchesPlayed: 0,
  createdAt: Date.now(),
};

export function loadLocalStats(): LocalPlayerStats {
  try {
    const raw = localStorage.getItem(OFFLINE_STATS_KEY);
    if (!raw) {
      const initial = { ...DEFAULT_LOCAL_STATS, createdAt: Date.now() };
      localStorage.setItem(OFFLINE_STATS_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalPlayerStats>;
    return {
      wins: Number(parsed.wins || 0),
      losses: Number(parsed.losses || 0),
      draws: Number(parsed.draws || 0),
      matchesPlayed: Number(parsed.matchesPlayed || 0),
      createdAt: Number(parsed.createdAt || Date.now()),
    };
  } catch {
    return { ...DEFAULT_LOCAL_STATS, createdAt: Date.now() };
  }
}

export function loadLocalMatches(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(OFFLINE_MATCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordLocalMatch(
  match: MatchRecord,
  humanPlayerId: string
): { stats: LocalPlayerStats; matches: MatchRecord[] } {
  const currentStats = loadLocalStats();
  const isWin = !match.isDraw && match.winnerId === humanPlayerId;
  const isLoss = !match.isDraw && match.winnerId !== null && match.winnerId !== humanPlayerId;
  const nextStats: LocalPlayerStats = {
    wins: currentStats.wins + (isWin ? 1 : 0),
    losses: currentStats.losses + (isLoss ? 1 : 0),
    draws: currentStats.draws + (match.isDraw ? 1 : 0),
    matchesPlayed: currentStats.matchesPlayed + 1,
    createdAt: currentStats.createdAt,
  };

  const existing = loadLocalMatches().filter((m) => m.id !== match.id);
  const nextMatches = [match, ...existing].slice(0, MAX_OFFLINE_MATCHES);

  try {
    localStorage.setItem(OFFLINE_STATS_KEY, JSON.stringify(nextStats));
    localStorage.setItem(OFFLINE_MATCHES_KEY, JSON.stringify(nextMatches));
  } catch {
    // Ignore storage quota errors
  }

  return { stats: nextStats, matches: nextMatches };
}

export function buildEffectiveProfile(
  serverProfile: PlayerProfile | null,
  playerId: string,
  playerName: string,
  localStats: LocalPlayerStats
): PlayerProfile {
  if (serverProfile) {
    const resolvedName = serverProfile.isGuest ? playerName || serverProfile.name : serverProfile.name;
    return {
      ...serverProfile,
      name: resolvedName,
      displayName: serverProfile.displayName || resolvedName,
      wins: serverProfile.wins + localStats.wins,
      losses: serverProfile.losses + localStats.losses,
      draws: serverProfile.draws + localStats.draws,
      matchesPlayed: serverProfile.matchesPlayed + localStats.matchesPlayed,
    };
  }

  return {
    id: playerId,
    userId: playerId,
    name: playerName,
    displayName: playerName,
    avatarColor: '#1D63B8',
    wins: localStats.wins,
    losses: localStats.losses,
    draws: localStats.draws,
    matchesPlayed: localStats.matchesPlayed,
    createdAt: localStats.createdAt,
    isGuest: true,
    authProvider: 'guest',
    accountRole: 'player',
    isFounder: false,
    founderBadge: null,
  };
}

export function mergeMatches(serverMatches: MatchRecord[], localMatches: MatchRecord[]): MatchRecord[] {
  const byId = new Map<string, MatchRecord>();
  for (const m of serverMatches) {
    byId.set(m.id, m);
  }
  for (const m of localMatches) {
    byId.set(m.id, m);
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
}
