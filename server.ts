import 'dotenv/config';
import express, { type Request } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import type { GameId, PlayerProfile } from './shared/types.ts';
import { GAME_CATALOG } from './shared/types.ts';
import {
  findForbiddenPrivilegeField,
  getConfiguredFounderClaimSecret,
  issueSessionToken,
  isValidEmail,
  sanitizePublicProfile,
  verifyClaimSecretIfConfigured,
  verifySessionToken,
} from './server/auth.ts';
import {
  authenticateEmailAccount,
  claimFounderAccount,
  getLeaderboard,
  getOrCreatePlayer,
  getPlayerAvatarBinary,
  getPlayerById,
  getPublicFounderProfile,
  getRecentMatches,
  getStorageMode,
  initDb,
  isFounderAccountClaimed,
  pingDb,
  registerStandardAccount,
  setPlayerAvatarFromInput,
  updateAuthenticatedAccountProfile,
} from './server/db.ts';
import { RoomManager } from './server/roomManager.ts';

async function getBearerAccount(req: Request): Promise<PlayerProfile | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const decoded = verifySessionToken(authHeader);
  if (!decoded) return null;
  const profile = await getPlayerById(decoded.sub);
  if (!profile || profile.isGuest) return null;
  return profile;
}

const AUTH_RATE_WINDOW_MS = 60_000;
const AUTH_RATE_MAX_ATTEMPTS = 25;

function createAuthRateLimiter() {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: express.Response, next: express.NextFunction) => {
    const key = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
    if (recent.length >= AUTH_RATE_MAX_ATTEMPTS) {
      return res.status(429).json({
        error: 'Too many verification attempts. Please wait a minute and try again.',
      });
    }
    recent.push(now);
    buckets.set(key, recent);
    // Prune stale IP buckets opportunistically so memory stays bounded
    if (buckets.size > 500) {
      for (const [ip, hits] of buckets) {
        if (hits.every((ts) => now - ts >= AUTH_RATE_WINDOW_MS)) {
          buckets.delete(ip);
        }
      }
    }
    return next();
  };
}

export async function createServerBundle(options?: { skipFrontend?: boolean }) {
  await initDb();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const configuredOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    : [];

  const runtimePlatformOrigins = [
    process.env.RENDER_EXTERNAL_URL,
    process.env.KOYEB_PUBLIC_DOMAIN ? `https://${process.env.KOYEB_PUBLIC_DOMAIN}` : '',
    process.env.FLY_APP_NAME ? `https://${process.env.FLY_APP_NAME}.fly.dev` : '',
  ]
    .map((s) => (s || '').trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const isOriginAllowed = (origin?: string): boolean => {
    if (!origin) return true;
    const clean = origin.trim().replace(/\/+$/, '');
    const isCapacitorOrigin =
      clean === 'https://localhost' ||
      clean === 'http://localhost' ||
      clean === 'capacitor://localhost';
    if (isCapacitorOrigin || runtimePlatformOrigins.includes(clean)) {
      return true;
    }
    if (configuredOrigins.length === 0) {
      return true;
    }
    return configuredOrigins.includes(clean);
  };

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
    } else if (origin && req.method === 'OPTIONS') {
      return res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    transports: ['websocket', 'polling'],
    allowEIO3: false,
    perMessageDeflate: false,
    httpCompression: false,
    pingInterval: 20_000,
    pingTimeout: 25_000,
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
      credentials: true,
    },
  });

  const roomManager = new RoomManager(io);

  io.on('connection', (socket) => {
    roomManager.registerSocket(socket);
  });

  app.get('/api/health', async (_req, res) => {
    const dbOk = await pingDb();
    const storage = getStorageMode();
    if (!dbOk) {
      return res.status(503).json({ ok: false, storage, timestamp: Date.now() });
    }
    return res.json({
      ok: true,
      storage,
      socketPath: '/socket.io',
      activeRooms: roomManager.getActiveRoomCount(),
      onlinePlayers: roomManager.getOnlineCount(),
      timestamp: Date.now(),
    });
  });

  app.get('/api/apk/download', (_req, res) => {
    const apkPath = path.resolve(
      process.cwd(),
      'android/app/build/outputs/apk/debug/app-debug.apk'
    );
    if (!fs.existsSync(apkPath)) {
      return res.status(404).json({ error: 'Debug APK has not been built yet.' });
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    return res.download(apkPath, 'THE_CONNECT_DOTS-debug.apk');
  });

  app.get('/api/package-lock/download', (_req, res) => {
    const lockPath = path.resolve(process.cwd(), 'package-lock.json');
    if (!fs.existsSync(lockPath)) {
      return res.status(404).json({ error: 'package-lock.json not found in project root.' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.download(lockPath, 'package-lock.json');
  });

  app.get('/api/auth/bootstrap-status', async (_req, res) => {
    try {
      const founderClaimed = await isFounderAccountClaimed();
      return res.json({
        founderClaimed,
        requiresClaimSecret: Boolean(getConfiguredFounderClaimSecret()),
      });
    } catch (err) {
      console.error('Error in GET /api/auth/bootstrap-status:', err);
      return res.status(500).json({ error: 'Failed to inspect founder status.' });
    }
  });

  const authRateLimit = createAuthRateLimiter();

  app.post('/api/auth/claim-founder', authRateLimit, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const forbidden = findForbiddenPrivilegeField(body);
    if (forbidden) {
      return res.status(403).json({
        error: `Field "${forbidden}" cannot be modified by clients. Founder role is verified server-side.`,
      });
    }

    if (!isValidEmail(body.email)) {
      return res.status(400).json({ error: 'A valid founder email address is required.' });
    }
    if (!verifyClaimSecretIfConfigured(typeof body.claimSecret === 'string' ? body.claimSecret : undefined)) {
      return res.status(403).json({ error: 'Invalid founder verification key.' });
    }
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }

    try {
      const result = await claimFounderAccount({
        email: body.email,
        password: body.password,
        displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
        linkPlayerId: typeof body.linkPlayerId === 'string' ? body.linkPlayerId : undefined,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      const token = issueSessionToken(result.profile);
      return res.status(201).json({ token, account: result.profile });
    } catch {
      console.error('Error in POST /api/auth/claim-founder');
      return res.status(500).json({ error: 'Failed to verify founder account.' });
    }
  });

  app.post('/api/auth/register', authRateLimit, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const forbidden = findForbiddenPrivilegeField(body);
    if (forbidden) {
      return res.status(403).json({
        error: `Field "${forbidden}" cannot be assigned by clients.`,
      });
    }
    if (!isValidEmail(body.email)) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }

    try {
      const result = await registerStandardAccount({
        email: body.email,
        password: body.password,
        displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
        linkPlayerId: typeof body.linkPlayerId === 'string' ? body.linkPlayerId : undefined,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      const token = issueSessionToken(result.profile);
      return res.status(201).json({ token, account: result.profile });
    } catch {
      console.error('Error in POST /api/auth/register');
      return res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', authRateLimit, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (
      !isValidEmail(body.email) ||
      typeof body.password !== 'string' ||
      !body.password ||
      body.password.length > 128
    ) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    try {
      const profile = await authenticateEmailAccount(body.email, body.password);
      if (!profile) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const token = issueSessionToken(profile);
      return res.json({ token, account: profile });
    } catch {
      console.error('Error in POST /api/auth/login');
      return res.status(500).json({ error: 'Failed to sign in.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const account = await getBearerAccount(req);
      if (!account) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      return res.json({ account });
    } catch (err) {
      console.error('Error in GET /api/auth/me:', err);
      return res.status(500).json({ error: 'Failed to load account.' });
    }
  });

  const handleAccountProfileUpdate = async (req: Request, res: express.Response) => {
    const body = req.body ?? {};
    const forbidden = findForbiddenPrivilegeField(body);
    if (forbidden) {
      return res.status(403).json({
        error: `Privilege escalation blocked: "${forbidden}" is strictly server-controlled.`,
      });
    }

    try {
      const account = await getBearerAccount(req);
      if (!account) {
        return res.status(401).json({ error: 'Authentication required.' });
      }

      const updated = await updateAuthenticatedAccountProfile(account.id, {
        displayName: body.displayName,
        avatarColor: body.avatarColor,
        avatarUrl: body.avatarUrl,
        instagramUsername: body.instagramUsername,
        instagramUrl: body.instagramUrl,
        instagramVisible: body.instagramVisible,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Account not found.' });
      }
      roomManager.syncAuthenticatedPlayer(updated);
      return res.json({ account: updated });
    } catch (err) {
      console.error('Error updating authenticated account profile:', err);
      return res.status(500).json({ error: 'Failed to update profile.' });
    }
  };

  app.patch('/api/account/profile', handleAccountProfileUpdate);
  app.post('/api/account/profile', handleAccountProfileUpdate);

  app.post('/api/profile/avatar', authRateLimit, async (req, res) => {
    const body = req.body ?? {};
    try {
      const account = await getBearerAccount(req);
      if (!account) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      const result = await setPlayerAvatarFromInput(account.id, body.avatarData ?? body.avatarUrl ?? null);
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      const updated = await getPlayerById(account.id);
      if (updated) {
        roomManager.syncAuthenticatedPlayer(updated);
      }
      return res.json({
        ok: true,
        avatarUrl: result.avatarUrl,
        avatarVersion: result.avatarVersion,
        account: updated,
      });
    } catch (err) {
      console.error('Error in POST /api/profile/avatar:', err);
      return res.status(500).json({ error: 'Failed to save avatar.' });
    }
  });

  app.get('/api/avatars/:playerId', async (req, res) => {
    const playerId = String(req.params.playerId || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(playerId)) {
      return res.status(400).json({ error: 'Invalid player id.' });
    }
    try {
      const avatar = await getPlayerAvatarBinary(playerId);
      if (!avatar) {
        return res.status(404).end();
      }
      const etag = `"${playerId}-v${avatar.version}"`;
      if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
      }
      const hasVersionQuery = typeof req.query.v === 'string' && req.query.v === String(avatar.version);
      res.setHeader('Content-Type', avatar.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('ETag', etag);
      res.setHeader(
        'Cache-Control',
        hasVersionQuery ? 'public, max-age=31536000, immutable' : 'public, max-age=300'
      );
      return res.send(avatar.buffer);
    } catch (err) {
      console.error('Error in GET /api/avatars/:playerId:', err);
      return res.status(500).end();
    }
  });

  // Explicit guardrails rejecting role/badge assignment endpoints
  app.all('/api/account/role', (_req, res) => {
    return res.status(403).json({ error: 'Account roles and founder privileges are strictly managed by the server.' });
  });
  app.all('/api/founder/assign', (_req, res) => {
    return res.status(403).json({ error: 'Founder privileges cannot be assigned via this endpoint.' });
  });
  app.all('/api/badges/*', (_req, res) => {
    return res.status(403).json({ error: 'Exclusive badges cannot be self-assigned or purchased.' });
  });

  app.get('/api/founder', async (_req, res) => {
    try {
      const founder = await getPublicFounderProfile();
      return res.json({ claimed: Boolean(founder), founder });
    } catch (err) {
      console.error('Error in GET /api/founder:', err);
      return res.status(500).json({ error: 'Failed to load founder profile.' });
    }
  });

  app.post('/api/profile', async (req, res) => {
    const body = req.body ?? {};
    const forbidden = findForbiddenPrivilegeField(body);
    if (forbidden) {
      return res.status(403).json({
        error: `Field "${forbidden}" cannot be set from client requests.`,
      });
    }

    const id = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(body.id) ? body.id : null;
    if (!id) {
      return res.status(400).json({ error: 'Valid player id required.' });
    }
    try {
      const authed = await getBearerAccount(req);
      const allowAuthenticated = Boolean(authed && authed.id === id);
      const profile = await getOrCreatePlayer(
        id,
        allowAuthenticated ? undefined : typeof body.name === 'string' ? body.name : undefined,
        allowAuthenticated ? undefined : typeof body.avatarColor === 'string' ? body.avatarColor : undefined,
        { allowAuthenticated }
      );
      return res.json({ profile: sanitizePublicProfile(profile) });
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        return res.status(401).json({ error: 'Sign in required to access this registered account.' });
      }
      console.error('Error in POST /api/profile:', err);
      return res.status(500).json({ error: 'Failed to save player profile.' });
    }
  });

  app.get('/api/profile/:id', async (req, res) => {
    try {
      const profile = await getPlayerById(req.params.id);
      if (!profile) return res.status(404).json({ error: 'Player not found.' });
      return res.json({ profile: sanitizePublicProfile(profile) });
    } catch (err) {
      console.error('Error in GET /api/profile/:id:', err);
      return res.status(500).json({ error: 'Failed to load player profile.' });
    }
  });

  app.get('/api/matches', async (req, res) => {
    const limit = Number(req.query.limit ?? 40);
    const playerId = typeof req.query.playerId === 'string' ? req.query.playerId : undefined;
    const rawGame = typeof req.query.gameId === 'string' ? req.query.gameId : undefined;
    const gameId =
      rawGame && GAME_CATALOG.some((g) => g.id === rawGame) ? (rawGame as GameId) : undefined;
    try {
      const matches = await getRecentMatches(Number.isFinite(limit) ? limit : 40, playerId, gameId);
      return res.json({ matches });
    } catch (err) {
      console.error('Error in GET /api/matches:', err);
      return res.status(500).json({ error: 'Failed to load match history.' });
    }
  });

  app.get('/api/leaderboard', async (_req, res) => {
    try {
      const players = await getLeaderboard(20);
      return res.json({ players });
    } catch (err) {
      console.error('Error in GET /api/leaderboard:', err);
      return res.status(500).json({ error: 'Failed to load leaderboard.' });
    }
  });

  app.get('/api/rooms', (_req, res) => {
    return res.json({ rooms: roomManager.getOpenRooms(), online: roomManager.getOnlinePlayers() });
  });

  app.use('/api', (_req, res) => {
    return res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!options?.skipFrontend) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return { app, httpServer, io, roomManager };
}

async function startServer() {
  const { httpServer, io, roomManager } = await createServerBundle();
  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`THE CONNECT DOTS server running on http://0.0.0.0:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, cleaning up rooms and shutting down...`);
    roomManager.dispose();
    io.close(() => {
      httpServer.close(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 3000).unref?.();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

if (!process.env.VITEST) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
