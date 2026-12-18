import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import type { GameId } from './shared/types.ts';
import { GAME_CATALOG } from './shared/types.ts';
import {
  getLeaderboard,
  getOrCreatePlayer,
  getPlayerById,
  getRecentMatches,
  getStorageMode,
  initDb,
  pingDb,
} from './server/db.ts';
import { RoomManager } from './server/roomManager.ts';

async function startServer() {
  await initDb();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : null;

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const isCapacitorOrigin =
        origin === 'https://localhost' ||
        origin === 'http://localhost' ||
        origin === 'capacitor://localhost';
      if (!allowedOrigins || allowedOrigins.includes(origin) || isCapacitorOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      }
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: true,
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
    return res.json({ ok: true, storage, timestamp: Date.now() });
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

  app.post('/api/profile', async (req, res) => {
    const body = req.body ?? {};
    const id = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(body.id) ? body.id : null;
    if (!id) {
      return res.status(400).json({ error: 'Valid player id required.' });
    }
    try {
      const profile = await getOrCreatePlayer(
        id,
        typeof body.name === 'string' ? body.name : undefined,
        typeof body.avatarColor === 'string' ? body.avatarColor : undefined
      );
      return res.json({ profile });
    } catch (err) {
      console.error('Error in POST /api/profile:', err);
      return res.status(500).json({ error: 'Failed to save player profile.' });
    }
  });

  app.get('/api/profile/:id', async (req, res) => {
    try {
      const profile = await getPlayerById(req.params.id);
      if (!profile) return res.status(404).json({ error: 'Player not found.' });
      return res.json({ profile });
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

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`THE CONNECT DOTS server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
