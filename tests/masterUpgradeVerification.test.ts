import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RoomAvatarUpdatedPayload, RoomViewState } from '../shared/types.ts';
import { parseSafeAvatarDataUrl, sanitizeAvatarUrl } from '../server/auth.ts';
import { computeCounterRank, CounterIdCard } from '../src/components/CounterIdCard.tsx';

// Valid 1x1 transparent PNG
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

// Valid minimal JPEG header + EOI bytes
const TINY_JPEG_DATA_URL = `data:image/jpeg;base64,${Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]).toString('base64')}`;

// Valid minimal WebP header (RIFF....WEBP)
const TINY_WEBP_DATA_URL = `data:image/webp;base64,${Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x0c, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]).toString('base64')}`;

describe('Avatar Security Validation & Sanitization', () => {
  it('accepts genuine PNG, JPEG, and WebP data URLs with matching magic bytes', () => {
    const png = parseSafeAvatarDataUrl(TINY_PNG_DATA_URL);
    expect(png?.mimeType).toBe('image/png');
    expect(png?.buffer.byteLength).toBeGreaterThan(20);

    const jpg = parseSafeAvatarDataUrl(TINY_JPEG_DATA_URL);
    expect(jpg?.mimeType).toBe('image/jpeg');

    const webp = parseSafeAvatarDataUrl(TINY_WEBP_DATA_URL);
    expect(webp?.mimeType).toBe('image/webp');
  });

  it('rejects SVG, HTML, spoofed MIME headers, and oversized images', () => {
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64')}`;
    expect(parseSafeAvatarDataUrl(svg)).toBeNull();

    const spoofedPng = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
    expect(parseSafeAvatarDataUrl(spoofedPng)).toBeNull();

    const spoofedJpg = `data:image/jpeg;base64,${Buffer.from('<html>not a jpeg</html>').toString('base64')}`;
    expect(parseSafeAvatarDataUrl(spoofedJpg)).toBeNull();

    const huge = `data:image/png;base64,${Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(42_000, 1),
    ]).toString('base64')}`;
    expect(parseSafeAvatarDataUrl(huge)).toBeNull();
  });

  it('sanitizes avatar URLs strictly', () => {
    expect(sanitizeAvatarUrl('/api/avatars/player_123?v=2')).toBe('/api/avatars/player_123?v=2');
    expect(sanitizeAvatarUrl('preset:dragon-crimson')).toBe('preset:dragon-crimson');
    expect(sanitizeAvatarUrl('preset:not-a-real-preset')).toBeNull();
    expect(sanitizeAvatarUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(sanitizeAvatarUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeAvatarUrl('http://insecure.example.com/a.png')).toBeNull();
    expect(sanitizeAvatarUrl(TINY_PNG_DATA_URL)).toBeNull();
  });
});

describe('Counter ID Card Redesign & Rank Math', () => {
  it('computes real XP, level, and rank title from match stats', () => {
    expect(computeCounterRank({ wins: 0, losses: 0, draws: 0 })).toMatchObject({
      level: 1,
      title: 'Initiate',
      xp: 0,
      progressPct: 0,
    });
    expect(computeCounterRank({ wins: 5, losses: 2, draws: 1 })).toMatchObject({
      level: 3, // 200 + 20 + 20 = 240 XP
      title: 'Notebook Challenger',
      xp: 240,
      progressPct: 40,
    });
  });

  it('renders CounterIdCard with flame borders, reduced-motion pause, and strict Founder gating', () => {
    const baseProfile = {
      id: 'player_abc123',
      name: 'ShadowKnight',
      avatarUrl: 'preset:shield',
      avatarColor: '#1D63B8',
      wins: 6,
      losses: 2,
      draws: 1,
      matchesPlayed: 9,
      isFounder: true,
      accountRole: 'player' as const, // Must NOT show Founder badge without role === 'founder'
      isVip: false,
    };

    const html = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: baseProfile,
        isOnline: true,
        animationsEnabled: false,
      })
    );

    expect(html).toContain('counter-flame-rect');
    expect(html).toContain('counter-id-sharp-content');
    expect(html).not.toContain('data-black-fire-tier=');
    expect(html).not.toContain('bf-perimeter-svg');
    expect(html).toContain('DEMON CASTLE');
    expect(html).toContain('THE CONNECT DOTS');
    expect(html).toContain('ShadowKnight');
    expect(html).toContain('player_abc123');
    expect(html).toContain('Online');
    expect(html).toContain('LV.3');
    expect(html).not.toContain('FOUNDER');

    const imgHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: { ...baseProfile, avatarUrl: '/api/avatars/player_abc123?v=1' },
        isOnline: true,
        animationsEnabled: true,
      })
    );
    expect(imgHtml).toContain('loading="eager"');
    expect(imgHtml).toContain('decoding="sync"');

    const pausedFounderHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: { ...baseProfile, accountRole: 'founder', founderBadge: 'FOUNDER' },
        isOnline: false,
        animationsEnabled: false,
      })
    );
    expect(pausedFounderHtml).toContain('data-black-fire-tier="normal"');
    expect(pausedFounderHtml).toContain('bf-perimeter-svg');
    expect(pausedFounderHtml).toContain('bf-paused');

    const founderHtml = renderToStaticMarkup(
      createElement(CounterIdCard, {
        profile: { ...baseProfile, accountRole: 'founder', founderBadge: 'FOUNDER' },
        isOnline: false,
        animationsEnabled: true,
      })
    );
    expect(founderHtml).toContain('Offline');
    expect(founderHtml).toContain('FOUNDER');
    expect(founderHtml).toContain('data-black-fire-tier="normal"');
    expect(founderHtml).toContain('data-black-fire-photo-frame="normal"');
    expect(founderHtml).not.toContain('bf-paused');

    // Confirm CounterIdCard sits outside .animate-paper-settle and .paper-card in ProfileView
    const profileViewSrc = fs.readFileSync(path.resolve('src/components/ProfileView.tsx'), 'utf8');
    const cardIdx = profileViewSrc.indexOf('<CounterIdCard');
    const settleIdx = profileViewSrc.indexOf('<div className="space-y-6 animate-paper-settle">');
    const sheetIdx = profileViewSrc.indexOf('<section className="paper-card bg-notebook-sheet');
    expect(cardIdx).toBeGreaterThan(-1);
    expect(settleIdx).toBeGreaterThan(cardIdx);
    expect(sheetIdx).toBeGreaterThan(cardIdx);
  });
});

describe('Real-Time Multiplayer Avatar Sync, Monotonic Seq & RTT Ping', () => {
  const tempDbPath = path.join(
    os.tmpdir(),
    `connect_dots_master_upgrade_${crypto.randomUUID()}.sqlite`
  );
  let baseUrl = '';
  let closeServer: (() => Promise<void>) | null = null;
  const sockets: ClientSocket[] = [];

  const connectSocket = async (): Promise<ClientSocket> => {
    const s = ioClient(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    sockets.push(s);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('socket connect timeout')), 5000);
      s.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      s.once('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    return s;
  };

  const emitAck = <T,>(socket: ClientSocket, event: string, payload?: unknown): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${event} ack timeout`)), 6000);
      socket.emit(event, payload, (res: T) => {
        clearTimeout(timer);
        resolve(res);
      });
    });

  beforeAll(async () => {
    process.env.SQLITE_DB_PATH = tempDbPath;
    const { createServerBundle } = await import('../server.ts');
    const bundle = await createServerBundle({ skipFrontend: true });
    await new Promise<void>((resolve) => {
      bundle.httpServer.listen(0, '127.0.0.1', () => {
        const addr = bundle.httpServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
    closeServer = async () => {
      bundle.roomManager.dispose();
      await new Promise<void>((r) => bundle.io.close(() => r()));
      await new Promise<void>((r) => bundle.httpServer.close(() => r()));
    };
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    if (closeServer) await closeServer();
    try {
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    } catch {
      // ignore temp cleanup failure
    }
  });

  it('syncs uploaded avatar in real time without base64 bloat, persists on reconnect, enforces security, bumps seq, and answers ping:rtt', async () => {
    const a = await connectSocket();
    const b = await connectSocket();

    const idA = `p_avatar_a_${crypto.randomUUID().slice(0, 8)}`;
    const idB = `p_avatar_b_${crypto.randomUUID().slice(0, 8)}`;

    const regA = await emitAck<{ ok: boolean; profile?: { id: string } }>(a, 'auth:register', {
      playerId: idA,
      name: 'Alpha',
      avatarColor: '#1D63B8',
    });
    const regB = await emitAck<{ ok: boolean; profile?: { id: string } }>(b, 'auth:register', {
      playerId: idB,
      name: 'Beta',
      avatarColor: '#BE123C',
    });
    expect(regA.ok).toBe(true);
    expect(regB.ok).toBe(true);

    // ping:rtt contract
    const t0 = Date.now();
    const pingRes = await emitAck<{ ok: boolean; t: number; st: number }>(a, 'ping:rtt', t0);
    expect(pingRes.ok).toBe(true);
    expect(pingRes.t).toBe(t0);
    expect(typeof pingRes.st).toBe('number');

    // Create & join room
    const created = await emitAck<{ ok: boolean; code: string; room: RoomViewState }>(a, 'room:create', {
      gameId: 'tictactoe',
      options: { playMode: 'multiplayer', vsBot: false },
    });
    expect(created.ok).toBe(true);
    const seq1 = created.room.seq ?? 0;

    const joined = await emitAck<{ ok: boolean; code: string; room: RoomViewState }>(b, 'room:join', {
      code: created.code,
    });
    expect(joined.ok).toBe(true);
    const seq2 = joined.room.seq ?? 0;
    expect(seq2).toBeGreaterThan(seq1);

    // Invalid SVG avatar must be rejected
    const badRes = await emitAck<{ ok: boolean; error?: string }>(a, 'profile:avatar', {
      avatarUrl: `data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`,
    });
    expect(badRes.ok).toBe(false);

    // Player A uploads valid PNG; Player B must receive targeted room:avatar_updated + clean room:state
    const avatarEventPromise = new Promise<RoomAvatarUpdatedPayload>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('room:avatar_updated timeout')), 5000);
      b.once('room:avatar_updated', (ev: RoomAvatarUpdatedPayload) => {
        clearTimeout(timer);
        resolve(ev);
      });
    });

    const uploadRes = await emitAck<{
      ok: boolean;
      avatarUrl?: string | null;
      avatarVersion?: number;
    }>(a, 'profile:avatar', { avatarUrl: TINY_PNG_DATA_URL });
    expect(uploadRes.ok).toBe(true);
    expect(uploadRes.avatarUrl).toMatch(new RegExp(`^/api/avatars/${idA}\\?v=\\d+$`));
    expect(uploadRes.avatarUrl).not.toContain('data:image/');

    const ev = await avatarEventPromise;
    expect(ev.code).toBe(created.code);
    expect(ev.playerId).toBe(idA);
    expect(ev.avatarUrl).toBe(uploadRes.avatarUrl);
    expect(ev.avatarVersion).toBe(uploadRes.avatarVersion);

    // Binary endpoint serves exact image/png with nosniff
    const imgResp = await fetch(`${baseUrl}${uploadRes.avatarUrl}`);
    expect(imgResp.status).toBe(200);
    expect(imgResp.headers.get('content-type')).toBe('image/png');
    expect(imgResp.headers.get('x-content-type-options')).toBe('nosniff');
    const imgBuf = Buffer.from(await imgResp.arrayBuffer());
    expect(imgBuf.equals(Buffer.from(TINY_PNG_BASE64, 'base64'))).toBe(true);

    // Reconnect persistence check
    a.disconnect();
    const a2 = await connectSocket();
    const reReg = await emitAck<{
      ok: boolean;
      profile?: { id: string; avatarUrl?: string | null; avatarVersion?: number };
    }>(a2, 'auth:register', {
      playerId: idA,
      name: 'Alpha',
      avatarColor: '#1D63B8',
    });
    expect(reReg.ok).toBe(true);
    expect(reReg.profile?.avatarUrl).toBe(uploadRes.avatarUrl);
    expect(reReg.profile?.avatarVersion).toBe(uploadRes.avatarVersion);
  });
});
