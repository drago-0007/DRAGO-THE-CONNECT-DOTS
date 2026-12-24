import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createServerBundle } from '../server.ts';
import { io as ioClient } from 'socket.io-client';
import type { AddressInfo } from 'node:net';

describe('Socket.IO Reconnection & Proxy-Safe Transport Fixes', () => {
  it('uses websocket-first transport with tryAllTransports fallback on client and server', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const clientSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/socketClient.ts'), 'utf8');

    expect(serverSrc).toContain("transports: ['websocket', 'polling']");
    expect(clientSrc).toContain("transports: ['websocket', 'polling']");
    expect(clientSrc).toContain('tryAllTransports: true');
    expect(clientSrc).toContain('timeout: 20_000');
  });

  it('shows real connection errors on every retry and falls back cleanly from failing same-origin to Render', () => {
    const clientSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/socketClient.ts'), 'utf8');
    expect(clientSrc).toContain('const maxSilentRetries = 5;');
    expect(clientSrc).toContain('formatSocketError(err)');
    expect(clientSrc).toContain('(${formattedError}). Retrying');
    expect(clientSrc).toContain('openSocketTo(DEFAULT_PUBLIC_SERVER_URL)');
    expect(clientSrc).toContain('this.pendingRegister = null;');
    expect(clientSrc).not.toContain("this.setState(\n          'offline',");
  });

  it('wires Retry button to reconnectWithCurrentUrl and reads health storage field', () => {
    const panelSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ServerRoomsPanel.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(panelSrc).toContain('onClick={handleRetryConnect}');
    expect(panelSrc).toContain('socketClient.reconnectWithCurrentUrl()');
    expect(panelSrc).toContain('data.storage || data.database');
    expect(appSrc).toContain('handleRetryServer');
    expect(appSrc).toContain('onRetry: handleRetryServer');
  });

  it('waits for connect before sending emitWithAck when socket is not yet connected', () => {
    const clientSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/socketClient.ts'), 'utf8');
    expect(clientSrc).toContain("if (socket.connected) {");
    expect(clientSrc).toContain("socket.once('connect', onConnect);");
    expect(clientSrc).toContain("if (settled || !sent) return;");
  });

  it('connects over polling-first transport, registers identity, creates/leaves room, and accepts direct websocket', async () => {
    const { httpServer, io, roomManager } = await createServerBundle({ skipFrontend: true });
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const { port } = httpServer.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    const pollingClient = ioClient(baseUrl, {
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      forceNew: true,
    });
    const wsClient = ioClient(baseUrl, {
      path: '/socket.io',
      transports: ['websocket'],
      forceNew: true,
    });

    try {
      await Promise.all([
        new Promise<void>((resolve, reject) => {
          pollingClient.once('connect', () => resolve());
          pollingClient.once('connect_error', reject);
        }),
        new Promise<void>((resolve, reject) => {
          wsClient.once('connect', () => resolve());
          wsClient.once('connect_error', reject);
        }),
      ]);

      const reg = await new Promise<{ ok: boolean; profile?: { id: string } }>((resolve) => {
        pollingClient.emit(
          'auth:register',
          { playerId: 'plr_reconnect_test_1', name: 'Reconnect Tester', avatarColor: '#1D63B8' },
          resolve
        );
      });
      expect(reg.ok).toBe(true);

      const created = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        pollingClient.emit('room:create', { gameId: 'tictactoe', options: { playMode: 'multiplayer' } }, resolve);
      });
      expect(created.ok).toBe(true);
      expect(created.code).toMatch(/^\d{6}$/);

      const left = await new Promise<{ ok: boolean }>((resolve) => {
        pollingClient.emit('room:leave', { code: created.code }, resolve);
      });
      expect(left.ok).toBe(true);

      // Verify /api/health returns storage mode
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.ok).toBe(true);
      const health = (await healthRes.json()) as { ok: boolean; storage?: string };
      expect(health.ok).toBe(true);
      expect(typeof health.storage).toBe('string');
      expect(health.storage!.length).toBeGreaterThan(0);
    } finally {
      pollingClient.disconnect();
      wsClient.disconnect();
      roomManager.dispose();
      await new Promise<void>((resolve) => io.close(() => resolve()));
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
