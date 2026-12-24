import { createClient, type Client, type InStatement, type InValue } from '@libsql/client';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { GameId, MatchRecord, PlayerProfile, PublicFounderProfile } from '../shared/types.ts';
import {
  hashPassword,
  isFounderEmailMatch,
  normalizeEmail,
  parseSafeAvatarDataUrl,
  sanitizeAvatarUrl,
  sanitizeInstagramHandle,
  sanitizeInstagramUrl,
  SERVER_FOUNDER_BADGE,
  SERVER_FOUNDER_BRAND,
  SERVER_FOUNDER_DEFAULT_INSTAGRAM,
  SERVER_FOUNDER_DEFAULT_INSTAGRAM_URL,
  SERVER_FOUNDER_DEFAULT_NAME,
  verifyPassword,
} from './auth.ts';

export type StorageMode = 'turso-libsql' | 'local-sqlite';

const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
const tursoAuthToken = (process.env.TURSO_AUTH_TOKEN || '').trim() || undefined;
const storageMode: StorageMode = tursoUrl ? 'turso-libsql' : 'local-sqlite';

let tursoClient: Client | null = null;
let localDb: Database.Database | null = null;
let initPromise: Promise<void> | null = null;

function getTursoClient(): Client {
  if (!tursoClient) {
    tursoClient = createClient({
      url: tursoUrl,
      authToken: tursoAuthToken,
    });
  }
  return tursoClient;
}

function getLocalDb(): Database.Database {
  if (!localDb) {
    const dataDir = path.resolve(process.cwd(), 'data');
    const dbPath = process.env.SQLITE_DB_PATH || path.join(dataDir, 'connect_dots.sqlite');
    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    localDb = new Database(dbPath);
    localDb.pragma('journal_mode = WAL');
    localDb.pragma('foreign_keys = ON');
  }
  return localDb;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#06B6D4',
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    matches_played INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL,
    game_id TEXT NOT NULL,
    player1_id TEXT NOT NULL,
    player1_name TEXT NOT NULL,
    player2_id TEXT NOT NULL,
    player2_name TEXT NOT NULL,
    player1_score INTEGER NOT NULL DEFAULT 0,
    player2_score INTEGER NOT NULL DEFAULT 0,
    winner_id TEXT,
    winner_name TEXT,
    is_draw INTEGER NOT NULL DEFAULT 0,
    is_bot_match INTEGER NOT NULL DEFAULT 0,
    player1_is_founder INTEGER NOT NULL DEFAULT 0,
    player2_is_founder INTEGER NOT NULL DEFAULT 0,
    summary TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_matches_created_at ON matches (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_player1 ON matches (player1_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_player2 ON matches (player2_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_game_created ON matches (game_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_players_leaderboard ON players (matches_played, wins DESC)`,
  `CREATE TABLE IF NOT EXISTS friendships (
    id TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    friend_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_outgoing',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(player_id, friend_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_friendships_player ON friendships (player_id, status)`,
  `CREATE TABLE IF NOT EXISTS player_game_stats (
    player_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    matches_played INTEGER NOT NULL DEFAULT 0,
    best_score INTEGER NOT NULL DEFAULT 0,
    last_played_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, game_id)
  )`,
];

const PLAYER_COLUMN_ADDITIONS: Array<[string, string]> = [
  ['user_id', 'TEXT'],
  ['username', 'TEXT'],
  ['display_name', 'TEXT'],
  ['avatar_url', 'TEXT'],
  ['avatar_data', 'TEXT'],
  ['avatar_version', 'INTEGER NOT NULL DEFAULT 0'],
  ['verified_email', 'TEXT'],
  ['password_hash', 'TEXT'],
  ['auth_provider', `TEXT NOT NULL DEFAULT 'guest'`],
  ['is_guest', 'INTEGER NOT NULL DEFAULT 1'],
  ['account_role', `TEXT NOT NULL DEFAULT 'player'`],
  ['is_founder', 'INTEGER NOT NULL DEFAULT 0'],
  ['founder_badge', 'TEXT'],
  ['founder_assigned_at', 'INTEGER'],
  ['instagram_username', 'TEXT'],
  ['instagram_url', 'TEXT'],
  ['instagram_visible', 'INTEGER NOT NULL DEFAULT 1'],
  ['updated_at', 'INTEGER'],
];

const MATCH_COLUMN_ADDITIONS: Array<[string, string]> = [
  ['player1_is_founder', 'INTEGER NOT NULL DEFAULT 0'],
  ['player2_is_founder', 'INTEGER NOT NULL DEFAULT 0'],
];

const POST_MIGRATION_STATEMENTS = [
  `UPDATE players SET user_id = id WHERE user_id IS NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username ON players (username) WHERE username IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_players_user_id ON players (user_id) WHERE user_id IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_players_verified_email ON players (verified_email) WHERE verified_email IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_players_single_founder ON players (is_founder) WHERE is_founder = 1`,
];

async function initializeSchema(): Promise<void> {
  if (storageMode === 'turso-libsql') {
    const client = getTursoClient();
    for (const stmt of SCHEMA_STATEMENTS) {
      await client.execute(stmt);
    }
    const pragmaRes = await client.execute(`PRAGMA table_info(players)`);
    const existingCols = new Set(pragmaRes.rows.map((r) => String(r.name ?? '')));
    for (const [col, def] of PLAYER_COLUMN_ADDITIONS) {
      if (!existingCols.has(col)) {
        await client.execute(`ALTER TABLE players ADD COLUMN ${col} ${def}`);
      }
    }
    const matchPragma = await client.execute(`PRAGMA table_info(matches)`);
    const existingMatchCols = new Set(matchPragma.rows.map((r) => String(r.name ?? '')));
    for (const [col, def] of MATCH_COLUMN_ADDITIONS) {
      if (!existingMatchCols.has(col)) {
        await client.execute(`ALTER TABLE matches ADD COLUMN ${col} ${def}`);
      }
    }
    for (const stmt of POST_MIGRATION_STATEMENTS) {
      await client.execute(stmt);
    }
    return;
  }

  const db = getLocalDb();
  for (const stmt of SCHEMA_STATEMENTS) {
    db.exec(stmt);
  }
  const existingCols = new Set(
    (db.prepare(`PRAGMA table_info(players)`).all() as Array<{ name: string }>).map((c) => c.name)
  );
  for (const [col, def] of PLAYER_COLUMN_ADDITIONS) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE players ADD COLUMN ${col} ${def}`);
    }
  }
  const existingMatchCols = new Set(
    (db.prepare(`PRAGMA table_info(matches)`).all() as Array<{ name: string }>).map((c) => c.name)
  );
  for (const [col, def] of MATCH_COLUMN_ADDITIONS) {
    if (!existingMatchCols.has(col)) {
      db.exec(`ALTER TABLE matches ADD COLUMN ${col} ${def}`);
    }
  }
  for (const stmt of POST_MIGRATION_STATEMENTS) {
    db.exec(stmt);
  }
}

export function getStorageMode(): StorageMode {
  return storageMode;
}

export async function initDb(): Promise<void> {
  if (!initPromise) {
    initPromise = initializeSchema().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function pingDb(): Promise<boolean> {
  try {
    await initDb();
    if (storageMode === 'turso-libsql') {
      await getTursoClient().execute('SELECT 1');
    } else {
      getLocalDb().prepare('SELECT 1').get();
    }
    return true;
  } catch {
    return false;
  }
}

async function queryOne<T = Record<string, unknown>>(
  sql: string,
  args: InValue[] = []
): Promise<T | undefined> {
  await initDb();
  if (storageMode === 'turso-libsql') {
    const res = await getTursoClient().execute({ sql, args });
    const row = res.rows[0];
    return row ? (Object.fromEntries(Object.entries(row)) as unknown as T) : undefined;
  }
  return getLocalDb().prepare(sql).get(...args) as T | undefined;
}

async function queryAll<T = Record<string, unknown>>(
  sql: string,
  args: InValue[] = []
): Promise<T[]> {
  await initDb();
  if (storageMode === 'turso-libsql') {
    const res = await getTursoClient().execute({ sql, args });
    return res.rows.map((row) => Object.fromEntries(Object.entries(row)) as unknown as T);
  }
  return getLocalDb().prepare(sql).all(...args) as T[];
}

async function runWrite(sql: string, args: InValue[] = []): Promise<void> {
  await initDb();
  if (storageMode === 'turso-libsql') {
    await getTursoClient().execute({ sql, args });
    return;
  }
  getLocalDb().prepare(sql).run(...args);
}

async function runBatch(statements: InStatement[]): Promise<void> {
  await initDb();
  if (storageMode === 'turso-libsql') {
    await getTursoClient().batch(statements, 'write');
    return;
  }
  const db = getLocalDb();
  const tx = db.transaction((items: InStatement[]) => {
    for (const item of items) {
      if (typeof item === 'string') {
        db.prepare(item).run();
      } else {
        const args = Array.isArray(item.args) ? item.args : [];
        db.prepare(item.sql).run(...args);
      }
    }
  });
  tx(statements);
}

const AVATAR_COLORS = ['#1D63B8', '#BE123C', '#1E7F6B', '#6D28D9', '#B4690E', '#06B6D4'];

export function sanitizePlayerName(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 24);
  return cleaned || 'Player';
}

export function sanitizeAvatarColor(raw?: string): string {
  if (raw && /^#[0-9A-Fa-f]{6}$/.test(raw)) {
    return raw;
  }
  return AVATAR_COLORS[0];
}

const PLAYER_SELECT_FIELDS = `
  id,
  COALESCE(user_id, id) as userId,
  name,
  avatar_color as avatarColor,
  wins,
  losses,
  draws,
  matches_played as matchesPlayed,
  created_at as createdAt,
  username,
  display_name as displayName,
  avatar_url as avatarUrl,
  COALESCE(avatar_version, 0) as avatarVersion,
  verified_email as verifiedEmail,
  auth_provider as authProvider,
  is_guest as isGuestInt,
  account_role as accountRole,
  is_founder as isFounderInt,
  founder_badge as founderBadge,
  founder_assigned_at as founderAssignedAt,
  instagram_username as instagramUsername,
  instagram_url as instagramUrl,
  instagram_visible as instagramVisibleInt,
  updated_at as updatedAt
`;

type RawPlayerRow = Omit<PlayerProfile, 'isGuest' | 'isFounder' | 'instagramVisible'> & {
  isGuestInt?: number | null;
  isFounderInt?: number | null;
  instagramVisibleInt?: number | null;
  passwordHash?: string | null;
};

function normalizePlayerRow(row: RawPlayerRow): PlayerProfile {
  const isFounder = Boolean(row.isFounderInt) && row.accountRole === 'founder';
  return {
    id: String(row.id),
    userId: String(row.userId || row.id),
    name: String(row.name),
    avatarColor: String(row.avatarColor),
    wins: Number(row.wins || 0),
    losses: Number(row.losses || 0),
    draws: Number(row.draws || 0),
    matchesPlayed: Number(row.matchesPlayed || 0),
    createdAt: Number(row.createdAt || 0),
    username: row.username ? String(row.username) : null,
    displayName: row.displayName ? String(row.displayName) : String(row.name),
    avatarUrl: row.avatarUrl ? String(row.avatarUrl) : null,
    avatarVersion: Number(row.avatarVersion || 0),
    verifiedEmail: row.verifiedEmail ? String(row.verifiedEmail) : null,
    authProvider: (row.authProvider as PlayerProfile['authProvider']) ?? 'guest',
    isGuest: row.isGuestInt === undefined || row.isGuestInt === null ? true : Boolean(row.isGuestInt),
    accountRole: isFounder ? 'founder' : 'player',
    isFounder,
    founderBadge: isFounder ? String(row.founderBadge || SERVER_FOUNDER_BADGE) : null,
    founderAssignedAt: row.founderAssignedAt ? Number(row.founderAssignedAt) : null,
    instagramUsername: row.instagramUsername ? String(row.instagramUsername) : null,
    instagramUrl: row.instagramUrl ? String(row.instagramUrl) : null,
    instagramVisible:
      row.instagramVisibleInt === undefined || row.instagramVisibleInt === null
        ? true
        : Boolean(row.instagramVisibleInt),
    updatedAt: row.updatedAt ? Number(row.updatedAt) : Number(row.createdAt || 0),
  };
}

export async function getPlayerById(id: string): Promise<PlayerProfile | null> {
  const row = await queryOne<RawPlayerRow>(
    `SELECT ${PLAYER_SELECT_FIELDS} FROM players WHERE id = ? OR user_id = ? LIMIT 1`,
    [id, id]
  );
  if (!row) return null;
  return normalizePlayerRow(row);
}

export async function getOrCreatePlayer(
  id: string,
  name?: string,
  avatarColor?: string,
  options?: { allowAuthenticated?: boolean }
): Promise<PlayerProfile> {
  const existing = await queryOne<RawPlayerRow>(
    `SELECT ${PLAYER_SELECT_FIELDS} FROM players WHERE id = ? OR user_id = ? LIMIT 1`,
    [id, id]
  );

  if (existing) {
    const normalized = normalizePlayerRow(existing);
    if (!normalized.isGuest && !options?.allowAuthenticated) {
      throw new Error('AUTH_REQUIRED');
    }

    if (name !== undefined || avatarColor !== undefined) {
      const nextName = name !== undefined ? sanitizePlayerName(name) : normalized.name;
      const nextColor = avatarColor !== undefined ? sanitizeAvatarColor(avatarColor) : normalized.avatarColor;
      const now = Date.now();
      await runWrite(
        `UPDATE players SET name = ?, display_name = ?, avatar_color = ?, updated_at = ? WHERE id = ?`,
        [nextName, nextName, nextColor, now, normalized.id]
      );
      return {
        ...normalized,
        name: nextName,
        displayName: nextName,
        avatarColor: nextColor,
        updatedAt: now,
      };
    }
    return normalized;
  }

  const now = Date.now();
  const safeName = sanitizePlayerName(name || `Player-${id.slice(0, 4).toUpperCase()}`);
  const safeColor = sanitizeAvatarColor(avatarColor);
  await runWrite(
    `INSERT INTO players (
      id, user_id, name, display_name, avatar_color, wins, losses, draws, matches_played,
      auth_provider, is_guest, account_role, is_founder, founder_badge, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 'guest', 1, 'player', 0, NULL, ?, ?)`,
    [id, id, safeName, safeName, safeColor, now, now]
  );

  return {
    id,
    userId: id,
    name: safeName,
    displayName: safeName,
    avatarColor: safeColor,
    username: null,
    avatarUrl: null,
    verifiedEmail: null,
    authProvider: 'guest',
    isGuest: true,
    accountRole: 'player',
    isFounder: false,
    founderBadge: null,
    founderAssignedAt: null,
    instagramUsername: null,
    instagramUrl: null,
    instagramVisible: true,
    wins: 0,
    losses: 0,
    draws: 0,
    matchesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function isFounderAccountClaimed(): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM players WHERE is_founder = 1 LIMIT 1`
  );
  return Boolean(row);
}

export async function claimFounderAccount(input: {
  email: string;
  password: string;
  displayName?: string;
  linkPlayerId?: string;
}): Promise<{ ok: true; profile: PlayerProfile } | { ok: false; status: number; error: string }> {
  const normalized = normalizeEmail(input.email);
  if (!isFounderEmailMatch(normalized)) {
    return { ok: false, status: 403, error: 'Provided email is not authorized for founder verification.' };
  }

  const alreadyClaimed = await isFounderAccountClaimed();
  if (alreadyClaimed) {
    return {
      ok: false,
      status: 409,
      error: 'Founder account is already verified and locked. Please sign in with your password.',
    };
  }

  const existingByEmail = await queryOne<{ id: string }>(
    `SELECT id FROM players WHERE verified_email = ? LIMIT 1`,
    [normalized]
  );
  if (existingByEmail) {
    return { ok: false, status: 409, error: 'An account with this email already exists.' };
  }

  const now = Date.now();
  const pwHash = hashPassword(input.password);
  const safeDisplay = sanitizePlayerName(input.displayName || SERVER_FOUNDER_DEFAULT_NAME);

  let targetId = `usr-founder-${crypto.randomUUID().slice(0, 12)}`;
  if (input.linkPlayerId && /^[a-zA-Z0-9_-]{6,64}$/.test(input.linkPlayerId)) {
    const guest = await queryOne<{ id: string; isGuestInt: number; passwordHash: string | null }>(
      `SELECT id, is_guest as isGuestInt, password_hash as passwordHash FROM players WHERE id = ? LIMIT 1`,
      [input.linkPlayerId]
    );
    if (guest && guest.isGuestInt === 1 && !guest.passwordHash) {
      targetId = guest.id;
    }
  }

  try {
    await runBatch([
      {
        sql: `INSERT INTO players (
          id, user_id, name, display_name, avatar_color, avatar_url,
          verified_email, password_hash, auth_provider, is_guest,
          account_role, is_founder, founder_badge, founder_assigned_at,
          instagram_username, instagram_url, instagram_visible,
          wins, losses, draws, matches_played, created_at, updated_at
        ) VALUES (?, ?, ?, ?, '#6D28D9', 'preset:crown-gold', ?, ?, 'email', 0, 'founder', 1, ?, ?, ?, ?, 1, 0, 0, 0, 0, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          user_id = COALESCE(players.user_id, excluded.user_id),
          name = excluded.name,
          display_name = excluded.display_name,
          avatar_color = excluded.avatar_color,
          avatar_url = COALESCE(players.avatar_url, excluded.avatar_url),
          verified_email = excluded.verified_email,
          password_hash = excluded.password_hash,
          auth_provider = 'email',
          is_guest = 0,
          account_role = 'founder',
          is_founder = 1,
          founder_badge = excluded.founder_badge,
          founder_assigned_at = COALESCE(players.founder_assigned_at, excluded.founder_assigned_at),
          instagram_username = excluded.instagram_username,
          instagram_url = excluded.instagram_url,
          instagram_visible = 1,
          updated_at = excluded.updated_at
        WHERE players.is_guest = 1`,
        args: [
          targetId,
          targetId,
          safeDisplay,
          safeDisplay,
          normalized,
          pwHash,
          SERVER_FOUNDER_BADGE,
          now,
          SERVER_FOUNDER_DEFAULT_INSTAGRAM,
          SERVER_FOUNDER_DEFAULT_INSTAGRAM_URL,
          now,
          now,
        ],
      },
    ]);
  } catch {
    return {
      ok: false,
      status: 409,
      error: 'Founder account has already been verified and claimed.',
    };
  }

  const saved = await getPlayerById(targetId);
  if (!saved || !saved.isFounder) {
    return { ok: false, status: 409, error: 'Unable to claim founder verification.' };
  }
  return { ok: true, profile: saved };
}

export async function registerStandardAccount(input: {
  email: string;
  password: string;
  displayName?: string;
  linkPlayerId?: string;
}): Promise<{ ok: true; profile: PlayerProfile } | { ok: false; status: number; error: string }> {
  const normalized = normalizeEmail(input.email);
  if (isFounderEmailMatch(normalized)) {
    const claimed = await isFounderAccountClaimed();
    return {
      ok: false,
      status: claimed ? 409 : 403,
      error: claimed
        ? 'This verified founder account already exists. Please sign in.'
        : 'This email is reserved for verified founder claim.',
    };
  }

  const existingByEmail = await queryOne<{ id: string }>(
    `SELECT id FROM players WHERE verified_email = ? LIMIT 1`,
    [normalized]
  );
  if (existingByEmail) {
    return { ok: false, status: 409, error: 'An account with this email already exists.' };
  }

  const now = Date.now();
  const pwHash = hashPassword(input.password);
  const safeDisplay = sanitizePlayerName(input.displayName || normalized.split('@')[0] || 'Player');

  let targetId = `usr-${crypto.randomUUID().slice(0, 12)}`;
  if (input.linkPlayerId && /^[a-zA-Z0-9_-]{6,64}$/.test(input.linkPlayerId)) {
    const guest = await queryOne<{ id: string; isGuestInt: number; passwordHash: string | null }>(
      `SELECT id, is_guest as isGuestInt, password_hash as passwordHash FROM players WHERE id = ? LIMIT 1`,
      [input.linkPlayerId]
    );
    if (guest && guest.isGuestInt === 1 && !guest.passwordHash) {
      targetId = guest.id;
    }
  }

  await runWrite(
    `INSERT INTO players (
      id, user_id, name, display_name, avatar_color,
      verified_email, password_hash, auth_provider, is_guest,
      account_role, is_founder, founder_badge, founder_assigned_at,
      instagram_visible, wins, losses, draws, matches_played, created_at, updated_at
    ) VALUES (?, ?, ?, ?, '#1D63B8', ?, ?, 'email', 0, 'player', 0, NULL, NULL, 1, 0, 0, 0, 0, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      user_id = COALESCE(players.user_id, excluded.user_id),
      name = excluded.name,
      display_name = excluded.display_name,
      verified_email = excluded.verified_email,
      password_hash = excluded.password_hash,
      auth_provider = 'email',
      is_guest = 0,
      account_role = 'player',
      is_founder = 0,
      founder_badge = NULL,
      founder_assigned_at = NULL,
      updated_at = excluded.updated_at
    WHERE players.is_guest = 1`,
    [targetId, targetId, safeDisplay, safeDisplay, normalized, pwHash, now, now]
  );

  const saved = await getPlayerById(targetId);
  if (!saved) {
    return { ok: false, status: 500, error: 'Failed to create account.' };
  }
  return { ok: true, profile: saved };
}

export async function authenticateEmailAccount(
  email: string,
  password: string
): Promise<PlayerProfile | null> {
  const normalized = normalizeEmail(email);
  const row = await queryOne<RawPlayerRow>(
    `SELECT ${PLAYER_SELECT_FIELDS}, password_hash as passwordHash
     FROM players WHERE verified_email = ? AND is_guest = 0 LIMIT 1`,
    [normalized]
  );
  if (!row || !verifyPassword(password, row.passwordHash)) {
    return null;
  }
  return normalizePlayerRow(row);
}

export async function updateAuthenticatedAccountProfile(
  playerId: string,
  patch: {
    displayName?: unknown;
    avatarColor?: unknown;
    avatarUrl?: unknown;
    instagramUsername?: unknown;
    instagramUrl?: unknown;
    instagramVisible?: unknown;
  }
): Promise<PlayerProfile | null> {
  const existing = await getPlayerById(playerId);
  if (!existing) return null;

  const now = Date.now();
  const nextDisplay =
    typeof patch.displayName === 'string' && patch.displayName.trim().length >= 2
      ? sanitizePlayerName(patch.displayName)
      : existing.name;
  const nextColor =
    typeof patch.avatarColor === 'string'
      ? sanitizeAvatarColor(patch.avatarColor)
      : existing.avatarColor;
  const nextAvatarUrl =
    patch.avatarUrl !== undefined ? sanitizeAvatarUrl(patch.avatarUrl) : existing.avatarUrl ?? null;
  const avatarChanged = patch.avatarUrl !== undefined && nextAvatarUrl !== (existing.avatarUrl ?? null);
  const nextAvatarVersion = avatarChanged
    ? Number(existing.avatarVersion || 0) + 1
    : Number(existing.avatarVersion || 0);

  const nextIgHandle =
    patch.instagramUsername !== undefined
      ? sanitizeInstagramHandle(patch.instagramUsername)
      : existing.instagramUsername ?? null;

  const nextIgUrl =
    patch.instagramUrl !== undefined
      ? sanitizeInstagramUrl(patch.instagramUrl, nextIgHandle)
      : patch.instagramUsername !== undefined
        ? sanitizeInstagramUrl('', nextIgHandle)
        : existing.instagramUrl ?? null;

  const nextIgVisible =
    typeof patch.instagramVisible === 'boolean'
      ? patch.instagramVisible
      : existing.instagramVisible ?? true;

  await runWrite(
    `UPDATE players
     SET name = ?, display_name = ?, avatar_color = ?, avatar_url = ?, avatar_version = ?,
         avatar_data = CASE WHEN ? = 1 THEN NULL ELSE avatar_data END,
         instagram_username = ?, instagram_url = ?, instagram_visible = ?, updated_at = ?
     WHERE id = ?`,
    [
      nextDisplay,
      nextDisplay,
      nextColor,
      nextAvatarUrl,
      nextAvatarVersion,
      avatarChanged && (!nextAvatarUrl || !nextAvatarUrl.startsWith('/api/avatars/')) ? 1 : 0,
      nextIgHandle,
      nextIgUrl,
      nextIgVisible ? 1 : 0,
      now,
      existing.id,
    ]
  );

  if (avatarChanged && (!nextAvatarUrl || !nextAvatarUrl.startsWith('/api/avatars/'))) {
    avatarCache.delete(existing.id);
  }

  return getPlayerById(existing.id);
}

interface CachedAvatarEntry {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  buffer: Buffer;
  version: number;
  cachedAt: number;
}

const AVATAR_CACHE_MAX_ENTRIES = 120;
const AVATAR_CACHE_TTL_MS = 5 * 60_000;
const avatarCache = new Map<string, CachedAvatarEntry>();

function cacheAvatarEntry(playerId: string, entry: CachedAvatarEntry): void {
  avatarCache.set(playerId, entry);
  if (avatarCache.size > AVATAR_CACHE_MAX_ENTRIES) {
    const oldest = avatarCache.keys().next().value;
    if (oldest) avatarCache.delete(oldest);
  }
}

export async function setPlayerAvatarFromInput(
  playerId: string,
  rawAvatar: unknown
): Promise<{ ok: true; playerId: string; avatarUrl: string | null; avatarVersion: number } | { ok: false; error: string }> {
  const existing = await getPlayerById(playerId);
  if (!existing) {
    return { ok: false, error: 'Player not found.' };
  }
  const nextVersion = Number(existing.avatarVersion || 0) + 1;
  const now = Date.now();

  if (rawAvatar === null || rawAvatar === '') {
    await runWrite(
      `UPDATE players SET avatar_url = NULL, avatar_data = NULL, avatar_version = ?, updated_at = ? WHERE id = ?`,
      [nextVersion, now, existing.id]
    );
    avatarCache.delete(existing.id);
    return { ok: true, playerId: existing.id, avatarUrl: null, avatarVersion: nextVersion };
  }

  if (typeof rawAvatar === 'string' && rawAvatar.trim().startsWith('data:')) {
    const parsed = parseSafeAvatarDataUrl(rawAvatar);
    if (!parsed) {
      return { ok: false, error: 'Invalid avatar image. Use compressed JPEG, PNG, or WebP under 40 KB.' };
    }
    const avatarUrl = `/api/avatars/${encodeURIComponent(existing.id)}?v=${nextVersion}`;
    await runWrite(
      `UPDATE players SET avatar_url = ?, avatar_data = ?, avatar_version = ?, updated_at = ? WHERE id = ?`,
      [avatarUrl, parsed.dataUrl, nextVersion, now, existing.id]
    );
    cacheAvatarEntry(existing.id, {
      mimeType: parsed.mimeType,
      buffer: parsed.buffer,
      version: nextVersion,
      cachedAt: now,
    });
    return { ok: true, playerId: existing.id, avatarUrl, avatarVersion: nextVersion };
  }

  const safeUrl = sanitizeAvatarUrl(rawAvatar);
  if (!safeUrl) {
    return { ok: false, error: 'Unsupported avatar format. Choose a preset, gallery photo, or HTTPS image URL.' };
  }
  // If client sends back its own existing internal URL without changing bytes, keep current avatar_data
  if (safeUrl.startsWith(`/api/avatars/${encodeURIComponent(existing.id)}`)) {
    return {
      ok: true,
      playerId: existing.id,
      avatarUrl: existing.avatarUrl ?? safeUrl,
      avatarVersion: Number(existing.avatarVersion || 0),
    };
  }
  await runWrite(
    `UPDATE players SET avatar_url = ?, avatar_data = NULL, avatar_version = ?, updated_at = ? WHERE id = ?`,
    [safeUrl, nextVersion, now, existing.id]
  );
  avatarCache.delete(existing.id);
  return { ok: true, playerId: existing.id, avatarUrl: safeUrl, avatarVersion: nextVersion };
}

export async function getPlayerAvatarBinary(
  playerId: string
): Promise<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; buffer: Buffer; version: number } | null> {
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(playerId)) return null;
  const cached = avatarCache.get(playerId);
  if (cached && Date.now() - cached.cachedAt < AVATAR_CACHE_TTL_MS) {
    return { mimeType: cached.mimeType, buffer: cached.buffer, version: cached.version };
  }
  const row = await queryOne<{ id: string; avatarData: string | null; avatarVersion: number | null }>(
    `SELECT id, avatar_data as avatarData, COALESCE(avatar_version, 0) as avatarVersion
     FROM players WHERE id = ? OR user_id = ? LIMIT 1`,
    [playerId, playerId]
  );
  if (!row || !row.avatarData) return null;
  const parsed = parseSafeAvatarDataUrl(row.avatarData);
  if (!parsed) return null;
  const entry: CachedAvatarEntry = {
    mimeType: parsed.mimeType,
    buffer: parsed.buffer,
    version: Number(row.avatarVersion || 0),
    cachedAt: Date.now(),
  };
  cacheAvatarEntry(String(row.id), entry);
  return { mimeType: entry.mimeType, buffer: entry.buffer, version: entry.version };
}

export async function getPublicFounderProfile(): Promise<PublicFounderProfile | null> {
  const row = await queryOne<RawPlayerRow>(
    `SELECT ${PLAYER_SELECT_FIELDS}
     FROM players
     WHERE is_founder = 1 AND account_role = 'founder' AND is_guest = 0
     LIMIT 1`
  );
  if (!row) return null;
  const p = normalizePlayerRow(row);
  if (!p.isFounder) return null;

  const visible = p.instagramVisible !== false;
  return {
    userId: p.userId || p.id,
    displayName: p.displayName || p.name,
    avatarColor: p.avatarColor,
    avatarUrl: p.avatarUrl ?? null,
    accountRole: 'founder',
    isFounder: true,
    founderBadge: p.founderBadge || SERVER_FOUNDER_BADGE,
    founderAssignedAt: p.founderAssignedAt || p.createdAt,
    brand: SERVER_FOUNDER_BRAND,
    wins: p.wins,
    losses: p.losses,
    draws: p.draws,
    matchesPlayed: p.matchesPlayed,
    instagramUsername: visible ? p.instagramUsername ?? null : null,
    instagramUrl: visible ? p.instagramUrl ?? null : null,
    instagramVisible: visible,
  };
}

export async function recordCompletedMatch(input: {
  id: string;
  roomCode: string;
  gameId: GameId;
  player1Id: string;
  player1Name: string;
  player2Id: string;
  player2Name: string;
  player1Score: number;
  player2Score: number;
  winnerId: string | null;
  winnerName: string | null;
  isDraw: boolean;
  isBotMatch: boolean;
  player1IsFounder?: boolean;
  player2IsFounder?: boolean;
  playerCount?: number;
  participants?: Array<{
    id: string;
    name: string;
    seat: 0 | 1 | 2 | 3;
    score: number;
    isWinner: boolean;
    isBot?: boolean;
    isFounder?: boolean;
  }>;
  summary: string;
}): Promise<MatchRecord> {
  const now = Date.now();
  const p1Founder = Boolean(input.player1IsFounder);
  const p2Founder = Boolean(input.player2IsFounder);

  const statements: InStatement[] = [
    {
      sql: `INSERT INTO matches (
        id, room_code, game_id, player1_id, player1_name, player2_id, player2_name,
        player1_score, player2_score, winner_id, winner_name, is_draw, is_bot_match,
        player1_is_founder, player2_is_founder, summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        input.id,
        input.roomCode,
        input.gameId,
        input.player1Id,
        input.player1Name,
        input.player2Id,
        input.player2Name,
        input.player1Score,
        input.player2Score,
        input.winnerId,
        input.winnerName,
        input.isDraw ? 1 : 0,
        input.isBotMatch ? 1 : 0,
        p1Founder ? 1 : 0,
        p2Founder ? 1 : 0,
        input.summary,
        now,
      ],
    },
  ];

  const appendPlayerStats = (playerId: string, playerScore: number, isBot: boolean, won: boolean) => {
    if (isBot || playerId.startsWith('bot-')) return;
    const isWin = !input.isDraw && won ? 1 : 0;
    const isLoss = !input.isDraw && !won ? 1 : 0;
    const isDraw = input.isDraw ? 1 : 0;

    statements.push({
      sql: `UPDATE players SET wins = wins + ?, losses = losses + ?, draws = draws + ?, matches_played = matches_played + 1, updated_at = ? WHERE id = ?`,
      args: [isWin, isLoss, isDraw, now, playerId],
    });

    statements.push({
      sql: `INSERT INTO player_game_stats (player_id, game_id, wins, losses, draws, matches_played, best_score, last_played_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(player_id, game_id) DO UPDATE SET
         wins = wins + excluded.wins,
         losses = losses + excluded.losses,
         draws = draws + excluded.draws,
         matches_played = matches_played + 1,
         best_score = MAX(best_score, excluded.best_score),
         last_played_at = excluded.last_played_at`,
      args: [playerId, input.gameId, isWin, isLoss, isDraw, playerScore, now],
    });
  };

  if (input.participants && input.participants.length > 0) {
    const seen = new Set<string>();
    for (const p of input.participants) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      appendPlayerStats(p.id, p.score, Boolean(p.isBot), p.isWinner);
    }
  } else {
    appendPlayerStats(input.player1Id, input.player1Score, false, input.winnerId === input.player1Id);
    appendPlayerStats(
      input.player2Id,
      input.player2Score,
      input.isBotMatch,
      input.winnerId === input.player2Id
    );
  }

  await runBatch(statements);

  return {
    id: input.id,
    roomCode: input.roomCode,
    gameId: input.gameId,
    player1Id: input.player1Id,
    player1Name: input.player1Name,
    player2Id: input.player2Id,
    player2Name: input.player2Name,
    player1Score: input.player1Score,
    player2Score: input.player2Score,
    winnerId: input.winnerId,
    winnerName: input.winnerName,
    isDraw: input.isDraw,
    isBotMatch: input.isBotMatch,
    player1IsFounder: p1Founder,
    player2IsFounder: p2Founder,
    playerCount: input.playerCount ?? input.participants?.length ?? 2,
    participants: input.participants?.map(({ isBot: _b, ...rest }) => rest),
    summary: input.summary,
    createdAt: now,
  };
}

export async function getRecentMatches(
  limit = 40,
  playerId?: string,
  gameId?: GameId
): Promise<MatchRecord[]> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);
  const clauses: string[] = [];
  const params: InValue[] = [];

  if (playerId) {
    clauses.push('(player1_id = ? OR player2_id = ?)');
    params.push(playerId, playerId);
  }
  if (gameId) {
    clauses.push('game_id = ?');
    params.push(gameId);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await queryAll<
    Omit<MatchRecord, 'isDraw' | 'isBotMatch' | 'player1IsFounder' | 'player2IsFounder'> & {
      isDrawInt: number;
      isBotMatchInt: number;
      player1IsFounderInt: number;
      player2IsFounderInt: number;
    }
  >(
    `SELECT
      m.id,
      m.room_code as roomCode,
      m.game_id as gameId,
      m.player1_id as player1Id,
      m.player1_name as player1Name,
      m.player2_id as player2Id,
      m.player2_name as player2Name,
      m.player1_score as player1Score,
      m.player2_score as player2Score,
      m.winner_id as winnerId,
      m.winner_name as winnerName,
      m.is_draw as isDrawInt,
      m.is_bot_match as isBotMatchInt,
      COALESCE(p1.is_founder, m.player1_is_founder, 0) as player1IsFounderInt,
      COALESCE(p2.is_founder, m.player2_is_founder, 0) as player2IsFounderInt,
      m.summary,
      m.created_at as createdAt
    FROM matches m
    LEFT JOIN players p1 ON p1.id = m.player1_id
    LEFT JOIN players p2 ON p2.id = m.player2_id
    ${where}
    ORDER BY m.created_at DESC
    LIMIT ?`,
    [...params, safeLimit]
  );

  return rows.map((r) => ({
    id: String(r.id),
    roomCode: String(r.roomCode),
    gameId: r.gameId as GameId,
    player1Id: String(r.player1Id),
    player1Name: String(r.player1Name),
    player2Id: String(r.player2Id),
    player2Name: String(r.player2Name),
    player1Score: Number(r.player1Score || 0),
    player2Score: Number(r.player2Score || 0),
    winnerId: r.winnerId ? String(r.winnerId) : null,
    winnerName: r.winnerName ? String(r.winnerName) : null,
    isDraw: Boolean(r.isDrawInt),
    isBotMatch: Boolean(r.isBotMatchInt),
    player1IsFounder: Boolean(r.player1IsFounderInt),
    player2IsFounder: Boolean(r.player2IsFounderInt),
    summary: String(r.summary || ''),
    createdAt: Number(r.createdAt || 0),
  }));
}

export async function getLeaderboard(limit = 15): Promise<PlayerProfile[]> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 50);
  const rows = await queryAll<RawPlayerRow>(
    `SELECT ${PLAYER_SELECT_FIELDS}
     FROM players
     WHERE matches_played > 0
     ORDER BY wins DESC, matches_played ASC
     LIMIT ?`,
    [safeLimit]
  );
  return rows.map((r) => ({
    ...normalizePlayerRow(r),
    verifiedEmail: null,
  }));
}
