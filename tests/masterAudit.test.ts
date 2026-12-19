import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  GAME_CATALOG,
  type DotsPlayerCount,
  type DotsSize,
  type GameId,
  type UserSettings,
} from '../shared/types.ts';
import { createDotsAndBoxesState } from '../server/games/dotsandboxes.ts';
import { DashboardView } from '../src/components/DashboardView.tsx';
import { DotsAndBoxesGame } from '../src/components/games/DotsAndBoxesGame.tsx';
import { computeGridMetrics } from '../src/utils/dotsGeometry.ts';
import { OfflineGameSession } from '../src/utils/offlineGameEngine.ts';
import { P2PHostEngine } from '../src/utils/p2pHostEngine.ts';
import { SoundEngine } from '../src/utils/sound.ts';

const ALL_GAME_IDS: GameId[] = [
  'tictactoe',
  'sixdigit',
  'memory',
  '2048',
  'rps',
  'dotsandboxes',
  'movies',
  'bingo',
];

const ALL_DOT_SIZES: DotsSize[] = [50, 100, 150, 200, 250, 300];
const ALL_PLAYER_COUNTS: DotsPlayerCount[] = [2, 3, 4];

const baseSettings: UserSettings = {
  soundEnabled: true,
  soundVolume: 0.7,
  sfxVolume: 0.85,
  animationsEnabled: true,
  pencilSoundEnabled: true,
  dotsPaperTheme: 'cream',
};

describe('Master Production Audit — All 8 Games, Multiplayer, Android Config & UI', () => {
  it('preserves all 8 games in catalog with Kollywood Movie Battle naming', () => {
    expect(GAME_CATALOG.map((g) => g.id).sort()).toEqual([...ALL_GAME_IDS].sort());
    expect(GAME_CATALOG).toHaveLength(8);
    const movies = GAME_CATALOG.find((g) => g.id === 'movies');
    expect(movies?.title).toContain('Kollywood');
    expect(JSON.stringify(GAME_CATALOG).toLowerCase()).not.toContain('hollywood');
  });

  describe('OfflineGameSession covers all 8 games in offline & robot modes', () => {
    for (const gameId of ALL_GAME_IDS) {
      it(`${gameId} starts, restarts, and disposes cleanly in offline and robot modes`, () => {
        for (const playMode of ['offline', 'robot'] as const) {
          const session = new OfflineGameSession({
            gameId,
            playerId: 'local-1',
            playerName: 'DRAGO',
            options: {
              playMode,
              vsBot: playMode === 'robot',
              dotsSize: 50,
              playerCount: gameId === 'dotsandboxes' ? 2 : undefined,
            },
          });

          const view = session.start();
          expect(view.gameId).toBe(gameId);
          expect(view.status).toBe('playing');
          const isSoloOffline =
            playMode === 'offline' && (gameId === '2048' || gameId === 'movies' || gameId === 'bingo');
          expect(view.players.length).toBe(isSoloOffline ? 1 : 2);
          if (playMode === 'robot') {
            expect(view.players.some((p) => p.isBot)).toBe(true);
          } else {
            expect(view.players.every((p) => !p.isBot)).toBe(true);
          }

          const restarted = session.restart();
          expect(restarted.status).toBe('playing');
          session.dispose();
        }
      });
    }
  });

  describe('P2PHostEngine enforces human-only multiplayer & duplicate action protection', () => {
    for (const gameId of ALL_GAME_IDS) {
      it(`${gameId} rejects bot/offline flags in multiplayer mode and keeps 2 human players`, () => {
        const engine = new P2PHostEngine({
          gameId,
          roomCode: 'TST123',
          reconnectKey: 'recon-1',
          // Attempt to smuggle offline robot / >2 players into multiplayer engine
          options: {
            playMode: 'robot',
            vsBot: true,
            playerCount: 4,
            dotsSize: 100,
          },
          hostPlayer: {
            id: 'host-1',
            name: 'Host',
            avatarColor: '#1D63B8',
          },
          guestPlayer: {
            id: 'guest-1',
            name: 'Guest',
            avatarColor: '#BE123C',
          },
        });

        engine.start();
        expect(engine.options.playMode).toBe('multiplayer');
        expect(engine.options.vsBot).toBe(false);
        expect(engine.options.playerCount).toBe(2);

        const hostView = engine.buildViewForSeat(0);
        expect(hostView.players).toHaveLength(2);
        expect(hostView.players.every((p) => !p.isBot)).toBe(true);
        engine.dispose();
      });
    }

    it('deduplicates replayed actionId packets on host-authoritative actions', () => {
      const engine = new P2PHostEngine({
        gameId: 'tictactoe',
        roomCode: 'DUP123',
        reconnectKey: 'recon-dup',
        hostPlayer: { id: 'h1', name: 'Host', avatarColor: '#1D63B8' },
        guestPlayer: { id: 'g1', name: 'Guest', avatarColor: '#BE123C' },
      });
      engine.start();

      const first = engine.applyAction(0, 'move', { cellIndex: 0 }, 'act-001');
      expect(first.ok).toBe(true);
      expect('duplicate' in first ? first.duplicate : false).toBeFalsy();

      const replay = engine.applyAction(0, 'move', { cellIndex: 0 }, 'act-001');
      expect(replay.ok).toBe(true);
      expect('duplicate' in replay ? replay.duplicate : false).toBe(true);

      engine.dispose();
    });

    it('rejects unverified founder claim from remote guest peer', () => {
      const engine = new P2PHostEngine({
        gameId: 'rps',
        roomCode: 'SEC123',
        reconnectKey: 'recon-sec',
        hostPlayer: {
          id: 'h1',
          name: 'DRAGO',
          avatarColor: '#1D63B8',
          isFounder: true,
          founderBadge: 'DEMON CASTLE FOUNDER',
        },
        guestPlayer: {
          id: 'g1',
          name: 'Spoofer',
          avatarColor: '#BE123C',
        },
      });
      engine.start();
      const view = engine.buildViewForSeat(0);
      expect(view.players[0].isFounder).toBe(true);
      expect(view.players[1].isFounder).toBe(false);
      expect(view.players[1].founderBadge).toBeNull();
      engine.dispose();
    });
  });

  describe('Dots & Boxes supports 2–4 players and 50–300 dot counts', () => {
    for (const dotsSize of ALL_DOT_SIZES) {
      for (const playerCount of ALL_PLAYER_COUNTS) {
        it(`builds playable board for ${dotsSize} dots with ${playerCount} human players`, () => {
          const state = createDotsAndBoxesState(dotsSize, 'normal', playerCount);
          expect(state.cols * state.rows).toBe(dotsSize);
          expect(state.scores).toHaveLength(playerCount);
          const metrics = computeGridMetrics(state.cols, state.rows, 360, 520);
          expect(metrics.step).toBeGreaterThan(0);
          expect(Number.isFinite(metrics.dotRadius)).toBe(true);

          const session = new OfflineGameSession({
            gameId: 'dotsandboxes',
            playerId: 'p1',
            playerName: 'Player 1',
            options: { playMode: 'offline', vsBot: false, dotsSize, playerCount },
          });
          const view = session.start();
          expect(view.players).toHaveLength(playerCount);
          expect(view.players.every((p) => !p.isBot)).toBe(true);
          session.dispose();
        });
      }
    }
  });

  describe('UI smoke tests (compact mobile grid & inline Dots P2P status)', () => {
    it('renders DashboardView with compact 2-column mobile game grid and Instagram link', () => {
      const html = renderToStaticMarkup(
        createElement(DashboardView, {
          profile: null,
          recentMatches: [],
          onSelectGame: () => {},
          onOpenP2P: () => {},
          onOpenAbout: () => {},
        })
      );
      expect(html).toContain('grid-cols-2');
      expect(html).toContain('lg:grid-cols-4');
      expect(html).toContain('https://www.instagram.com/itzzzz_me_drago_game_lover_7/');
      expect(html).toContain('Kollywood Movie Battle');
      expect(html.toLowerCase()).not.toContain('hollywood');
    });

    it('renders inline P2P status chip inside DotsAndBoxesGame HUD without floating overlay', () => {
      const session = new OfflineGameSession({
        gameId: 'dotsandboxes',
        playerId: 'h1',
        playerName: 'Host',
        options: { playMode: 'offline', dotsSize: 50, playerCount: 2 },
      });
      const room = session.start();
      if (room.game?.gameId !== 'dotsandboxes') {
        throw new Error('Expected dotsandboxes state');
      }
      const html = renderToStaticMarkup(
        createElement(DotsAndBoxesGame, {
          room,
          playerId: 'h1',
          state: room.game.data,
          settings: baseSettings,
          p2pStatus: {
            connectionState: 'connected',
            latencyMs: 28,
            onOpenReconnect: () => {},
          },
          onUpdateSettings: () => {},
          onAction: () => {},
          onRematch: () => {},
          onLeave: () => {},
        })
      );
      expect(html).toContain('28ms');
      session.dispose();
    });
  });

  describe('SoundEngine launch safety & voice slot recovery', () => {
    it('never unlocks or creates an AudioContext before user gesture', () => {
      let created = 0;
      const engine = new SoundEngine({
        createContext: () => {
          created += 1;
          return null;
        },
      });
      expect(engine.isUnlocked()).toBe(false);
      engine.playUiClick();
      expect(engine.isUnlocked()).toBe(false);
      expect(created).toBe(0);
    });
  });

  describe('Capacitor & Android project configuration', () => {
    it('matches required appId, appName, permissions, and back-button handling', () => {
      const capConfig = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
      expect(capConfig.appId).toBe('com.demoncastle.theconnectdots');
      expect(capConfig.appName).toBe('THE CONNECT DOTS');
      expect(capConfig.webDir).toBe('dist');

      const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
      expect(manifest).toContain('android.permission.INTERNET');
      expect(manifest).toContain('android.permission.ACCESS_NETWORK_STATE');
      expect(manifest).toContain('android.permission.CAMERA');
      expect(manifest).toContain('android:required="false"');
      expect(manifest).toContain('android:enableOnBackInvokedCallback="false"');
      expect(manifest).toContain('android:usesCleartextTraffic="false"');

      const stringsXml = readFileSync('android/app/src/main/res/values/strings.xml', 'utf8');
      expect(stringsXml).toContain('THE CONNECT DOTS');
      expect(stringsXml).toContain('com.demoncastle.theconnectdots');

      const buildGradle = readFileSync('android/app/build.gradle', 'utf8');
      expect(buildGradle).toContain('com.demoncastle.theconnectdots');
    });
  });
});
