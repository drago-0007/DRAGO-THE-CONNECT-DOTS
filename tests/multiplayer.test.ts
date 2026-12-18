import http from 'node:http';
import { Server } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RoomViewState } from '../shared/types.ts';
import { RoomManager } from '../server/roomManager.ts';

describe('Socket.IO Multiplayer Room & Anti-Cheat Integration', () => {
  let httpServer: http.Server;
  let port = 0;
  const clients: ClientSocket[] = [];

  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        httpServer = http.createServer();
        const io = new Server(httpServer);
        const manager = new RoomManager(io);
        io.on('connection', (socket) => manager.registerSocket(socket));
        httpServer.listen(0, '127.0.0.1', () => {
          const addr = httpServer.address();
          port = typeof addr === 'object' && addr ? addr.port : 0;
          resolve();
        });
      })
  );

  afterAll(
    () =>
      new Promise<void>((resolve) => {
        clients.forEach((c) => c.disconnect());
        httpServer.close(() => resolve());
      })
  );

  function connectClient(playerId: string, name: string): Promise<ClientSocket> {
    return new Promise((resolve) => {
      const sock = ioClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
      clients.push(sock);
      sock.on('connect', () => {
        sock.emit('auth:register', { playerId, name }, () => resolve(sock));
      });
    });
  }

  it('creates room, joins by code, enforces server-authoritative turns, and restores on reconnect', async () => {
    const p1 = await connectClient('test_p1_alpha', 'Alice');
    const p2 = await connectClient('test_p2_beta', 'Bob');

    const created: { ok: boolean; room?: RoomViewState } = await new Promise((resolve) => {
      p1.emit('room:create', { gameId: 'tictactoe', options: {} }, resolve);
    });
    expect(created.ok).toBe(true);
    const code = created.room!.code;

    const joined: { ok: boolean; room?: RoomViewState } = await new Promise((resolve) => {
      p2.emit('room:join', { code }, resolve);
    });
    expect(joined.ok).toBe(true);
    expect(joined.room?.status).toBe('playing');

    // Anti-cheat: Player 2 cannot play on Player 1's turn
    const illegalMove: { ok: boolean; error?: string } = await new Promise((resolve) => {
      p2.emit('game:action', { type: 'move', data: { cellIndex: 0 } }, resolve);
    });
    expect(illegalMove.ok).toBe(false);

    // Legal move by Player 1
    const legalMove: { ok: boolean } = await new Promise((resolve) => {
      p1.emit('game:action', { type: 'move', data: { cellIndex: 4 } }, resolve);
    });
    expect(legalMove.ok).toBe(true);

    // Disconnect Player 1 and reconnect with same playerId -> restores activeRoom!
    p1.disconnect();
    await new Promise((r) => setTimeout(r, 60));

    const p1Reconnected = ioClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
    clients.push(p1Reconnected);
    const restored: { ok: boolean; activeRoom?: RoomViewState | null } = await new Promise(
      (resolve) => {
        p1Reconnected.on('connect', () => {
          p1Reconnected.emit('auth:register', { playerId: 'test_p1_alpha', name: 'Alice' }, resolve);
        });
      }
    );
    expect(restored.ok).toBe(true);
    expect(restored.activeRoom?.code).toBe(code);
    if (restored.activeRoom?.game?.gameId === 'tictactoe') {
      expect(restored.activeRoom.game.data.board[4]).toBe('X');
    } else {
      throw new Error('Expected restored Tic-Tac-Toe game state');
    }
  });
});
