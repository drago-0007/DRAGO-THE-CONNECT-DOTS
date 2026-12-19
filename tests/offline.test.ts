import { describe, expect, it } from 'vitest';
import type { DotBotDifficulty } from '../shared/types.ts';
import {
  applyOfflineBotTurn,
  applyOfflineHumanMove,
  createOfflineDotsRoom,
} from '../src/utils/offlineEngine.ts';

describe('Offline Dots and Boxes vs DotBot', () => {
  it('creates valid offline boards for 50, 100, and 200 dot modes without a server', () => {
    const r50 = createOfflineDotsRoom('plr-test-1', 'Drago', 50, 'easy');
    expect(r50.code).toBe('OFFLINE');
    expect(r50.status).toBe('playing');
    expect(r50.game?.gameId).toBe('dotsandboxes');
    if (r50.game?.gameId === 'dotsandboxes') {
      expect(r50.game.data.cols).toBe(10);
      expect(r50.game.data.rows).toBe(5);
      expect(r50.game.data.boxes).toHaveLength(36);
    }

    const r100 = createOfflineDotsRoom('plr-test-1', 'Drago', 100, 'normal');
    if (r100.game?.gameId === 'dotsandboxes') {
      expect(r100.game.data.boxes).toHaveLength(81);
    }

    const r200 = createOfflineDotsRoom('plr-test-1', 'Drago', 200, 'expert');
    if (r200.game?.gameId === 'dotsandboxes') {
      expect(r200.game.data.boxes).toHaveLength(171);
    }
  });

  it('plays human and DotBot moves across Easy, Normal, Hard, and Expert until completion', () => {
    const difficulties: DotBotDifficulty[] = ['easy', 'normal', 'hard', 'expert'];

    for (const diff of difficulties) {
      let room = createOfflineDotsRoom('plr-test-1', 'Drago', 50, diff);
      let safety = 0;

      while (room.status === 'playing' && safety < 200) {
        safety++;
        const game = room.game;
        if (!game || game.gameId !== 'dotsandboxes') throw new Error('Expected Dots and Boxes');

        if (game.data.turnSeat === 0) {
          const hIdx = game.data.hEdges.findIndex((v) => v === null);
          const vIdx = game.data.vEdges.findIndex((v) => v === null);
          const move =
            hIdx !== -1
              ? applyOfflineHumanMove(room, 'h', hIdx)
              : applyOfflineHumanMove(room, 'v', vIdx);
          expect(move.ok).toBe(true);
          if (move.ok) {
            room = move.room;
          }
        } else {
          const botStep = applyOfflineBotTurn(room);
          expect(botStep.ok).toBe(true);
          room = botStep.room;
        }
      }

      expect(room.status).toBe('finished');
      expect(room.game?.gameId).toBe('dotsandboxes');
      if (room.game?.gameId === 'dotsandboxes') {
        const totalScore = room.game.data.scores[0] + room.game.data.scores[1];
        expect(totalScore).toBe(36);
        expect(
          room.game.data.isDraw || room.game.data.winnerSeat === 0 || room.game.data.winnerSeat === 1
        ).toBe(true);
      }
    }
  });
});
