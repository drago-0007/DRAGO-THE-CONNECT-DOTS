import { createClient, type Client, type InStatement, type InValue } from '@libsql/client';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { GameId, MatchRecord, PlayerProfile } from '../shared/types.ts';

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
    summary TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_matches_created_at ON matches (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_player1 ON matches (player1_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_player2 ON matches (player2_id)`,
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
  ['username', 'TEXT'],
  ['display_name', 'TEXT'],
  ['avatar_url', 'TEXT'],
  ['auth_provider', `TEXT NOT NULL DEFAULT 'guest'`],
  ['is_guest', 'INTEGER NOT NULL DEFAULT 1'],
  ['updated_at', 'INTEGER'],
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
    await client.execute(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username ON players (username) WHERE username IS NOT NULL`
    );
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
  db.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username ON players (username) WHERE username IS NOT NULL`
  );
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

const AVATAR_COLORS = ['#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899', '#10B981', '#F59E0B'];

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

type RawPlayerRow = Omit<PlayerProfile, 'isGuest'> & { isGuestInt?: number | null };

function normalizePlayerRow(row: RawPlayerRow): PlayerProfile {
  return {
    id: String(row.id),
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
    authProvider: (row.authProvider as PlayerProfile['authProvider']) ?? 'guest',
    isGuest: row.isGuestInt === undefined || row.isGuestInt === null ? true : Boolean(row.isGuestInt),
    updatedAt: row.updatedAt ? Number(row.updatedAt) : Number(row.createdAt || 0),
  };
}

export async function getOrCreatePlayer(
  id: string,
  name?: string,
  avatarColor?: string
): Promise<PlayerProfile> {
  const existing = await queryOne<RawPlayerRow>(
    `SELECT id, name, avatar_color as avatarColor, wins, losses, draws, matches_played as matchesPlayed, created_at as createdAt,
            username, display_name as displayName, avatar_url as avatarUrl, auth_provider as authProvider, is_guest as isGuestInt, updated_at as updatedAt
     FROM players WHERE id = ?`,
    [id]
  );

  if (existing) {
    const normalized = normalizePlayerRow(existing);

    if (name !== undefined || avatarColor !== undefined) {
      const nextName = name !== undefined ? sanitizePlayerName(name) : normalized.name;
      const nextColor = avatarColor !== undefined ? sanitizeAvatarColor(avatarColor) : normalized.avatarColor;
      const now = Date.now();
      await runWrite(
        `UPDATE players SET name = ?, display_name = COALESCE(display_name, ?), avatar_color = ?, updated_at = ? WHERE id = ?`,
        [nextName, nextName, nextColor, now, id]
      );
      return {
        ...normalized,
        name: nextName,
        displayName: normalized.displayName || nextName,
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
    `INSERT INTO players (id, name, display_name, avatar_color, wins, losses, draws, matches_played, auth_provider, is_guest, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, 0, 0, 0, 'guest', 1, ?, ?)`,
    [id, safeName, safeName, safeColor, now, now]
  );

  return {
    id,
    name: safeName,
    displayName: safeName,
    avatarColor: safeColor,
    username: null,
    avatarUrl: null,
    authProvider: 'guest',
    isGuest: true,
    wins: 0,
    losses: 0,
    draws: 0,
    matchesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function getPlayerById(id: string): Promise<PlayerProfile | null> {
  const row = await queryOne<RawPlayerRow>(
    `SELECT id, name, avatar_color as avatarColor, wins, losses, draws, matches_played as matchesPlayed, created_at as createdAt,
            username, display_name as displayName, avatar_url as avatarUrl, auth_provider as authProvider, is_guest as isGuestInt, updated_at as updatedAt
     FROM players WHERE id = ?`,
    [id]
  );
  if (!row) return null;
  return normalizePlayerRow(row);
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
  summary: string;
}): Promise<MatchRecord> {
  const now = Date.now();
  const statements: InStatement[] = [
    {
      sql: `INSERT INTO matches (
        id, room_code, game_id, player1_id, player1_name, player2_id, player2_name,
        player1_score, player2_score, winner_id, winner_name, is_draw, is_bot_match, summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        input.summary,
        now,
      ],
    },
  ];

  const appendPlayerStats = (playerId: string, playerScore: number, isBot: boolean) => {
    if (isBot || playerId.startsWith('bot-')) return;
    const isWin = !input.isDraw && input.winnerId === playerId ? 1 : 0;
    const isLoss = !input.isDraw && input.winnerId !== playerId ? 1 : 0;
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

  appendPlayerStats(input.player1Id, input.player1Score, false);
  appendPlayerStats(input.player2Id, input.player2Score, input.isBotMatch);

  await runBatch(statements);

  return {
    ...input,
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
    Omit<MatchRecord, 'isDraw' | 'isBotMatch'> & { isDrawInt: number; isBotMatchInt: number }
  >(
    `SELECT
      id,
      room_code as roomCode,
      game_id as gameId,
      player1_id as player1Id,
      player1_name as player1Name,
      player2_id as player2Id,
      player2_name as player2Name,
      player1_score as player1Score,
      player2_score as player2Score,
      winner_id as winnerId,
      winner_name as winnerName,
      is_draw as isDrawInt,
      is_bot_match as isBotMatchInt,
      summary,
      created_at as createdAt
    FROM matches
    ${where}
    ORDER BY created_at DESC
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
    summary: String(r.summary || ''),
    createdAt: Number(r.createdAt || 0),
  }));
}

export async function getLeaderboard(limit = 15): Promise<PlayerProfile[]> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 50);
  const rows = await queryAll<RawPlayerRow>(
    `SELECT id, name, avatar_color as avatarColor, wins, losses, draws, matches_played as matchesPlayed, created_at as createdAt,
            username, display_name as displayName, avatar_url as avatarUrl, auth_provider as authProvider, is_guest as isGuestInt, updated_at as updatedAt
     FROM players
     WHERE matches_played > 0
     ORDER BY wins DESC, matches_played ASC
     LIMIT ?`,
    [safeLimit]
  );
  return rows.map(normalizePlayerRow);
}
