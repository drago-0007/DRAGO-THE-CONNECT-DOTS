import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  analyzeGatheredCandidates,
  buildRtcConfiguration,
  explainConnectionFailure,
  PUBLIC_STUN_SERVERS,
} from '../src/utils/p2pIce.ts';
import {
  decodeAnswerCode,
  decodeOfferCode,
  encodeAnswerCode,
  encodeOfferCode,
  isValidP2PMessage,
} from '../src/utils/p2pSignal.ts';
import { P2PHostEngine } from '../src/utils/p2pHostEngine.ts';
import { OfflineGameSession } from '../src/utils/offlineGameEngine.ts';
import { P2PConnectPanel } from '../src/components/P2PConnectPanel.tsx';
import { GameSetupModal } from '../src/components/GameSetupModal.tsx';
import { DashboardView } from '../src/components/DashboardView.tsx';
import { RoomsView } from '../src/components/RoomsView.tsx';
import { SettingsView } from '../src/components/SettingsView.tsx';
import { GameArena } from '../src/components/GameArena.tsx';
import { GAME_CATALOG, type GameId, type MatchRecord, type RoomViewState, type UserSettings } from '../shared/types.ts';

const SAMPLE_SDP_OFFER = [
  'v=0',
  'o=- 123456789 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=ice-ufrag:abcd',
  'a=ice-pwd:abcdefghijklmnopqrstuvwx',
  'a=fingerprint:sha-256 00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF',
  'a=candidate:1 1 UDP 2122260223 192.168.1.10 54321 typ host',
  'a=candidate:2 1 UDP 1686052607 203.0.113.5 41000 typ srflx raddr 192.168.1.10 rport 54321',
  '',
].join('\r\n');

const SAMPLE_SDP_ANSWER = SAMPLE_SDP_OFFER.replace('54321', '55555').replace('41000', '42000');

describe('P2P ICE & NAT diagnostics (zero TURN / zero backend)', () => {
  it('uses empty iceServers in LAN mode (zero external requests)', () => {
    const cfg = buildRtcConfiguration('lan');
    expect(cfg.iceServers).toEqual([]);
  });

  it('uses only credential-free public STUN servers in internet mode (no TURN)', () => {
    const cfg = buildRtcConfiguration('internet');
    expect(cfg.iceServers?.length).toBeGreaterThan(0);
    for (const server of cfg.iceServers ?? []) {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
      for (const u of urls) {
        expect(u.startsWith('stun:')).toBe(true);
        expect(u.startsWith('turn:')).toBe(false);
        expect(u.startsWith('turns:')).toBe(false);
      }
      expect(server.credential).toBeUndefined();
      expect(server.username).toBeUndefined();
    }
    expect(PUBLIC_STUN_SERVERS.length).toBeGreaterThan(0);
  });

  it('classifies LAN-only mode accurately', () => {
    const diag = analyzeGatheredCandidates(
      ['a=candidate:1 1 UDP 2122260223 192.168.1.15 51000 typ host'],
      'lan'
    );
    expect(diag.natType).toBe('lan-only');
    expect(diag.hostCount).toBe(1);
    expect(diag.warning).toBeNull();
  });

  it('detects open/cone NAT when STUN yields a single mapped port per local socket', () => {
    const diag = analyzeGatheredCandidates(
      [
        'a=candidate:1 1 UDP 2122260223 192.168.1.15 51000 typ host',
        'a=candidate:2 1 UDP 1686052607 198.51.100.7 61000 typ srflx raddr 192.168.1.15 rport 51000',
        'a=candidate:3 1 UDP 1686052607 198.51.100.7 61000 typ srflx raddr 192.168.1.15 rport 51000',
      ],
      'internet'
    );
    expect(diag.natType).toBe('open-or-cone');
    expect(diag.srflxCount).toBe(2);
    expect(diag.uniqueSrflxPorts).toBe(1);
  });

  it('detects suspected Symmetric NAT when one local socket maps to multiple public ports', () => {
    const diag = analyzeGatheredCandidates(
      [
        'a=candidate:1 1 UDP 2122260223 10.0.0.4 51000 typ host',
        'a=candidate:2 1 UDP 1686052607 198.51.100.7 61000 typ srflx raddr 10.0.0.4 rport 51000',
        'a=candidate:3 1 UDP 1686052607 198.51.100.7 61999 typ srflx raddr 10.0.0.4 rport 51000',
      ],
      'internet'
    );
    expect(diag.natType).toBe('symmetric-suspected');
    expect(diag.warning).toMatch(/TURN/i);
    expect(diag.recommendation).toMatch(/Wi-Fi|hotspot/i);
    expect(explainConnectionFailure(diag, 'internet')).toMatch(/Symmetric NAT/i);
  });

  it('detects blocked STUN when zero srflx candidates arrive in internet mode', () => {
    const diag = analyzeGatheredCandidates(
      ['a=candidate:1 1 UDP 2122260223 192.168.1.15 51000 typ host'],
      'internet'
    );
    expect(diag.natType).toBe('stun-blocked');
    expect(explainConnectionFailure(diag, 'internet')).toMatch(/STUN/i);
  });
});

describe('P2P QR/Copy-Code signaling codecs', () => {
  it('round-trips compressed Offer and Answer codes cleanly', () => {
    const offerCode = encodeOfferCode({
      v: 1,
      t: 'offer',
      s: SAMPLE_SDP_OFFER,
      r: 'AB12CD',
      k: 'KeyAbc123456',
      g: 'dotsandboxes',
      m: 'internet',
      o: { dotsSize: 100 },
      p: { id: 'host-1', name: 'DRAGO', avatarColor: '#1D63B8' },
      ts: 1700000000000,
    });
    expect(offerCode.startsWith('DCO1:')).toBe(true);
    const decodedOffer = decodeOfferCode(offerCode);
    expect(decodedOffer.ok).toBe(true);
    if (decodedOffer.ok) {
      expect(decodedOffer.payload.r).toBe('AB12CD');
      expect(decodedOffer.payload.g).toBe('dotsandboxes');
      expect(decodedOffer.payload.o?.dotsSize).toBe(100);
      expect(decodedOffer.payload.p.name).toBe('DRAGO');
      expect(decodedOffer.payload.s).toContain('v=0');
    }

    const answerCode = encodeAnswerCode({
      v: 1,
      t: 'answer',
      s: SAMPLE_SDP_ANSWER,
      r: 'AB12CD',
      k: 'KeyAbc123456',
      p: { id: 'guest-2', name: 'Friend', avatarColor: '#BE123C' },
      ts: 1700000001000,
    });
    expect(answerCode.startsWith('DCA1:')).toBe(true);
    const decodedAnswer = decodeAnswerCode(answerCode, {
      roomCode: 'AB12CD',
      reconnectKey: 'KeyAbc123456',
    });
    expect(decodedAnswer.ok).toBe(true);
  });

  it('rejects malformed, wrong-type, mismatched room, and invalid session key codes', () => {
    expect(decodeOfferCode('').ok).toBe(false);
    expect(decodeOfferCode('GARBAGE').ok).toBe(false);
    expect(decodeOfferCode('DCO1:not-valid-lz').ok).toBe(false);

    const answerCode = encodeAnswerCode({
      v: 1,
      t: 'answer',
      s: SAMPLE_SDP_ANSWER,
      r: 'ZZ99YY',
      k: 'KeyAbc123456',
      p: { id: 'guest-2', name: 'Guest', avatarColor: '#BE123C' },
      ts: 1,
    });
    expect(decodeOfferCode(answerCode).ok).toBe(false);
    const mismatchRoom = decodeAnswerCode(answerCode, { roomCode: 'AB12CD' });
    expect(mismatchRoom.ok).toBe(false);
    const mismatchKey = decodeAnswerCode(answerCode, {
      roomCode: 'ZZ99YY',
      reconnectKey: 'OtherKey999',
    });
    expect(mismatchKey.ok).toBe(false);
  });

  it('validates DataChannel protocol messages including optional actionId', () => {
    expect(
      isValidP2PMessage({
        type: 'action',
        actionType: 'move',
        data: { cellIndex: 4 },
        actionId: 'act-123-abc',
      })
    ).toBe(true);
    expect(
      isValidP2PMessage({
        type: 'action',
        actionType: 'move',
        data: { cellIndex: 4 },
      })
    ).toBe(true);
    expect(isValidP2PMessage({ type: 'rematch' })).toBe(true);
    expect(isValidP2PMessage({ type: 'bogus' })).toBe(false);
    expect(isValidP2PMessage({ type: 'action', actionType: 'move', data: [] })).toBe(false);
    expect(
      isValidP2PMessage({
        type: 'action',
        actionType: 'move',
        data: { cellIndex: 4 },
        actionId: 999,
      })
    ).toBe(false);
    expect(
      isValidP2PMessage({
        type: 'action',
        actionType: 'move',
        data: { cellIndex: 4 },
        actionId: 'x'.repeat(65),
      })
    ).toBe(false);
  });
});

describe('P2PHostEngine — host-authoritative across all 8 games', () => {
  const host = { id: 'host-1', name: 'Host', avatarColor: '#1D63B8', isFounder: true, founderBadge: '👑 DEMON CASTLE FOUNDER' };
  const guest = { id: 'guest-2', name: 'Guest', avatarColor: '#BE123C' };

  function makeEngine(gameId: MatchRecord['gameId']) {
    let lastHost: RoomViewState | null = null;
    let lastGuest: RoomViewState | null = null;
    let finishedRecord: MatchRecord | null = null;
    const engine = new P2PHostEngine({
      gameId,
      roomCode: 'P2P123',
      reconnectKey: 'ReconnectKey1',
      hostPlayer: host,
      guestPlayer: guest,
      onStateChange: (h, g) => {
        lastHost = h;
        lastGuest = g;
      },
      onMatchFinished: (rec) => {
        finishedRecord = rec;
      },
    });
    engine.start();
    return {
      engine,
      getHost: () => lastHost!,
      getGuest: () => lastGuest!,
      getFinished: () => finishedRecord,
    };
  }

  it('runs Tic-Tac-Toe with turn enforcement, win detection, and rematch reset', () => {
    const { engine, getHost, getFinished } = makeEngine('tictactoe');
    expect(engine.applyAction(1, 'move', { cellIndex: 0 }).ok).toBe(false); // out of turn
    expect(engine.applyAction(0, 'move', { cellIndex: 0 }).ok).toBe(true);
    expect(engine.applyAction(1, 'move', { cellIndex: 3 }).ok).toBe(true);
    expect(engine.applyAction(0, 'move', { cellIndex: 1 }).ok).toBe(true);
    expect(engine.applyAction(1, 'move', { cellIndex: 4 }).ok).toBe(true);
    expect(engine.applyAction(0, 'move', { cellIndex: 2 }).ok).toBe(true);
    expect(getHost().status).toBe('finished');
    expect(getFinished()?.winnerId).toBe('host-1');
    engine.voteRematch(0);
    expect(getHost().status).toBe('finished');
    engine.voteRematch(1);
    expect(getHost().status).toBe('playing');
    engine.dispose();
  });

  it('keeps Six-Digit secrets zero-leak until match finishes', () => {
    const { engine, getHost, getGuest } = makeEngine('sixdigit');
    expect(engine.applyAction(0, 'setSecret', { secret: '123456' }).ok).toBe(true);
    expect(engine.applyAction(1, 'setSecret', { secret: '654321' }).ok).toBe(true);
    const hGame = getHost().game;
    const gGame = getGuest().game;
    if (hGame?.gameId !== 'sixdigit' || gGame?.gameId !== 'sixdigit') throw new Error('bad type');
    expect(hGame.data.mySecret).toBe('123456');
    expect(hGame.data.revealedSecrets).toEqual([null, null]);
    expect(gGame.data.mySecret).toBe('654321');
    expect(gGame.data.revealedSecrets).toEqual([null, null]);

    expect(engine.applyAction(0, 'guess', { guess: '654321' }).ok).toBe(true);
    const endGame = getGuest().game;
    if (endGame?.gameId !== 'sixdigit') throw new Error('bad type');
    expect(endGame.data.phase).toBe('finished');
    expect(endGame.data.revealedSecrets).toEqual(['123456', '654321']);
    engine.dispose();
  });

  it('keeps RPS choices hidden until both players lock in', () => {
    const { engine, getGuest } = makeEngine('rps');
    expect(engine.applyAction(0, 'choose', { choice: 'rock' }).ok).toBe(true);
    const gBefore = getGuest().game;
    if (gBefore?.gameId !== 'rps') throw new Error('bad type');
    expect(gBefore.data.opponentLocked).toBe(true);
    expect(gBefore.data.myChoice).toBeNull();
    expect(gBefore.data.lastReveal).toBeNull();

    expect(engine.applyAction(1, 'choose', { choice: 'scissors' }).ok).toBe(true);
    const gAfter = getGuest().game;
    if (gAfter?.gameId !== 'rps') throw new Error('bad type');
    expect(gAfter.data.scores).toEqual([1, 0]);
    expect(gAfter.data.lastReveal?.choices).toEqual(['rock', 'scissors']);
    engine.dispose();
  });

  it('initializes Memory, 2048, Dots & Boxes, Kollywood Movies, and Bingo cleanly', () => {
    const mem = makeEngine('memory');
    expect(mem.engine.applyAction(0, 'flip', { cardIndex: 0 }).ok).toBe(true);
    mem.engine.dispose();

    const g2048 = makeEngine('2048');
    const view2048 = g2048.getHost().game;
    if (view2048?.gameId !== '2048') throw new Error('bad type');
    expect(view2048.data.players[0].grid).toEqual(view2048.data.players[1].grid);
    expect(g2048.engine.applyAction(0, 'swipe', { direction: 'left' }).ok).toBe(true);
    g2048.engine.dispose();

    const dots = makeEngine('dotsandboxes');
    expect(dots.engine.applyAction(0, 'drawEdge', { edgeType: 'h', index: 0 }).ok).toBe(true);
    dots.engine.dispose();

    const movies = makeEngine('movies');
    const mv = movies.getHost().game;
    if (mv?.gameId !== 'movies') throw new Error('bad type');
    expect(mv.data.currentRound.totalRounds).toBe(5);
    expect(movies.engine.applyAction(0, 'guess', { guess: 'wrong guess' }).ok).toBe(true);
    movies.engine.dispose();

    const bingo = makeEngine('bingo');
    expect(bingo.engine.applyAction(0, 'claimBingo', {}).ok).toBe(true);
    const bv = bingo.getHost().game;
    if (bv?.gameId !== 'bingo') throw new Error('bad type');
    expect(bv.data.winnerSeat).toBeNull(); // false claim rejected with cooldown
    expect(bv.data.falseClaimMessage).toMatch(/cooldown/i);
    bingo.engine.dispose();
  });

  it('never allows a remote P2P guest to claim founder status', () => {
    const { engine, getHost } = makeEngine('tictactoe');
    engine.attachGuest({
      id: 'guest-spoof',
      name: 'Spoofer',
      avatarColor: '#000000',
    });
    expect(getHost().players[1].isFounder).toBe(false);
    expect(getHost().players[1].founderBadge).toBeNull();
    engine.dispose();
  });

  it('prevents duplicate moves via actionId and rejects malformed payloads', () => {
    const { engine, getHost } = makeEngine('tictactoe');
    expect(engine.applyAction(0, 'move', { cellIndex: 'abc' }).ok).toBe(false);
    expect(engine.applyAction(0, 'move', { cellIndex: 1.5 }).ok).toBe(false);
    expect(engine.applyAction(0, 'move', { cellIndex: 0 }, 'dup-1').ok).toBe(true);
    const seqAfterFirst = engine.getStateSeq();
    // Replayed duplicate actionId should be silently ignored without advancing state or failing turn
    const dupRes = engine.applyAction(0, 'move', { cellIndex: 0 }, 'dup-1');
    expect(dupRes.ok).toBe(true);
    expect(engine.getStateSeq()).toBe(seqAfterFirst);
    // Out-of-turn guest action on another cell must still be rejected
    expect(engine.applyAction(0, 'move', { cellIndex: 2 }, 'other-2').ok).toBe(false);
    const game = getHost().game;
    if (game?.gameId !== 'tictactoe') throw new Error('bad type');
    expect(game.data.board[0]).toBe('X');
    expect(game.data.turnSeat).toBe(1);
    engine.dispose();
  });
});

describe('OfflineGameSession — all 8 games work completely offline', () => {
  const allGames: Array<{ gameId: GameId; actionType: string; data: Record<string, unknown> }> = [
    { gameId: 'tictactoe', actionType: 'move', data: { cellIndex: 0 } },
    { gameId: 'sixdigit', actionType: 'setSecret', data: { secret: '123456' } },
    { gameId: 'memory', actionType: 'flip', data: { cardIndex: 0 } },
    { gameId: '2048', actionType: 'swipe', data: { direction: 'left' } },
    { gameId: 'rps', actionType: 'choose', data: { choice: 'rock' } },
    { gameId: 'dotsandboxes', actionType: 'drawEdge', data: { edgeType: 'h', index: 0 } },
    { gameId: 'movies', actionType: 'guess', data: { guess: 'wrong guess' } },
    { gameId: 'bingo', actionType: 'claimBingo', data: {} },
  ];

  it('starts and accepts a human action in Robot mode for every game without any server', () => {
    for (const entry of allGames) {
      let latest: RoomViewState | null = null;
      const session = new OfflineGameSession({
        gameId: entry.gameId,
        playerId: 'local-p1',
        playerName: 'DRAGO',
        options: { playMode: 'robot' },
        onStateChange: (room) => {
          latest = room;
        },
      });
      const initial = session.start();
      expect(initial.code).toBe('ROBOT');
      expect(initial.gameId).toBe(entry.gameId);
      expect(initial.status).toBe('playing');
      expect(initial.players.length).toBe(2);
      expect(initial.players[1].isBot).toBe(true);
      const res = session.applyHumanAction(entry.actionType, entry.data);
      expect(res.ok).toBe(true);
      expect(latest).not.toBeNull();
      session.dispose();
    }
  });

  it('starts and accepts a human action in Offline Pass & Play / Solo mode for every game', () => {
    for (const entry of allGames) {
      const session = new OfflineGameSession({
        gameId: entry.gameId,
        playerId: 'local-p1',
        playerName: 'DRAGO',
        options: { playMode: 'offline' },
      });
      const initial = session.start();
      expect(initial.code).toBe('LOCAL');
      expect(initial.gameId).toBe(entry.gameId);
      expect(initial.status).toBe('playing');
      const res = session.applyHumanAction(entry.actionType, entry.data);
      expect(res.ok).toBe(true);
      session.dispose();
    }
  });

  it('supports 2, 3, and 4 players and 50–300 dot boards in Dots & Boxes offline and robot modes', () => {
    for (const count of [2, 3, 4] as const) {
      for (const dotCount of [50, 150, 250, 300] as const) {
        const offline = new OfflineGameSession({
          gameId: 'dotsandboxes',
          playerId: 'local-p1',
          playerName: 'DRAGO',
          options: { playMode: 'offline', dotsSize: dotCount, playerCount: count },
        });
        const r = offline.start();
        expect(r.players.length).toBe(count);
        expect(r.game?.gameId).toBe('dotsandboxes');
        if (r.game?.gameId === 'dotsandboxes') {
          expect(r.game.data.dotCount).toBe(dotCount);
          expect(r.game.data.scores.length).toBe(count);
        }
        offline.dispose();

        const robot = new OfflineGameSession({
          gameId: 'dotsandboxes',
          playerId: 'local-p1',
          playerName: 'DRAGO',
          options: { playMode: 'robot', dotsSize: dotCount, playerCount: count, botDifficulty: 'normal' },
        });
        const rr = robot.start();
        expect(rr.players.length).toBe(count);
        expect(rr.players.filter((p) => p.isBot).length).toBe(count - 1);
        robot.dispose();
      }
    }
  });
});

describe('P2PConnectPanel & UX Audit SSR checks', () => {
  const sampleSettings: UserSettings = {
    soundEnabled: true,
    soundVolume: 0.7,
    animationsEnabled: true,
    pencilSoundEnabled: true,
    dotsPaperTheme: 'cream',
  };

  it('renders automatic Create Room / Join Room workflow and honest NAT note', () => {
    const html = renderToStaticMarkup(
      React.createElement(P2PConnectPanel, {
        localPeer: { id: 'p1', name: 'DRAGO', avatarColor: '#1D63B8' },
        connectionState: 'idle',
        connectionDetail: null,
        diagnostics: null,
        onCreateOffer: async () => ({ ok: false as const, error: 'noop' }),
        onApplyAnswer: async () => ({ ok: false as const, error: 'noop' }),
        onAcceptOffer: async () => ({ ok: false as const, error: 'noop' }),
      })
    );
    expect(html).toContain('Create Room');
    expect(html).toContain('Join Room');
    expect(html).not.toContain('Host Match');
    expect(html).toContain('Zero Server');
    expect(html).toContain('No TURN');
    expect(html).toContain('Network:');
    expect(html).toContain('Generate Invite QR &amp; Code');
    expect(html).toContain('Symmetric NAT');
    expect(html).toContain('150 Dots');
    expect(html).toContain('250 Dots');
    expect(html).toContain('300 Dots');
  });

  it('scopes GameSetupModal options per game and shows all 3 standardized modes on every game', () => {
    for (const game of GAME_CATALOG) {
      const html = renderToStaticMarkup(
        React.createElement(GameSetupModal, {
          game,
          initialDotsSize: 50,
          initialDifficulty: 'normal',
          onClose: () => {},
          onStartMode: () => {},
        })
      );
      expect(html).toContain('Play Offline');
      expect(html).toContain('Play With Robot');
      expect(html).toContain('Play Multiplayer');

      if (game.id === 'dotsandboxes') {
        expect(html).toContain('50 Dots');
        expect(html).toContain('150 Dots');
        expect(html).toContain('250 Dots');
        expect(html).toContain('300 Dots');
        expect(html).toContain('3 Players');
        expect(html).toContain('4 Players');
      } else {
        expect(html).not.toContain('3 Players');
        expect(html).not.toContain('4 Players');
        expect(html).not.toContain('300 Dots');
      }

      if (game.id === 'memory') {
        expect(html).toContain('16 Cards');
        expect(html).toContain('24 Cards');
      }
    }
  });

  it('removes obsolete server-based multiplayer UI and fake offline/robot codes', () => {
    const dashHtml = renderToStaticMarkup(
      React.createElement(DashboardView, {
        profile: null,
        recentMatches: [],
        onSelectGame: () => {},
        onOpenP2P: () => {},
        onOpenAbout: () => {},
      })
    );
    expect(dashHtml).not.toContain('Online vs DotBot');
    expect(dashHtml).not.toContain('Create Friend Room');
    expect(dashHtml).not.toContain('Retry Server');
    expect(dashHtml).not.toContain('Server Lobby');

    const roomsHtml = renderToStaticMarkup(
      React.createElement(RoomsView, {
        p2p: {
          localPeer: { id: 'p1', name: 'DRAGO', avatarColor: '#1D63B8' },
          connectionState: 'idle',
          connectionDetail: null,
          diagnostics: null,
          onCreateOffer: async () => ({ ok: false as const, error: 'noop' }),
          onApplyAnswer: async () => ({ ok: false as const, error: 'noop' }),
          onAcceptOffer: async () => ({ ok: false as const, error: 'noop' }),
        },
      })
    );
    expect(roomsHtml).not.toContain('Server Lobby');
    expect(roomsHtml).not.toContain('Find Opponent');
    expect(roomsHtml).not.toContain('Open Public Tables');

    const settingsHtml = renderToStaticMarkup(
      React.createElement(SettingsView, {
        settings: sampleSettings,
        onChange: () => {},
      })
    );
    expect(settingsHtml).not.toContain('Multiplayer Server Connection');
    expect(settingsHtml).not.toContain('Save &amp; Reconnect');

    const offlineSession = new OfflineGameSession({
      gameId: 'tictactoe',
      playerId: 'p1',
      playerName: 'DRAGO',
      options: { playMode: 'offline' },
    });
    const offlineRoom = offlineSession.start();
    const arenaOfflineHtml = renderToStaticMarkup(
      React.createElement(GameArena, {
        room: offlineRoom,
        playerId: 'p1',
        settings: sampleSettings,
        onUpdateSettings: () => {},
        onAction: () => {},
        onRematch: () => {},
        onLeave: () => {},
      })
    );
    expect(arenaOfflineHtml).toContain('Offline');
    expect(arenaOfflineHtml).not.toContain('Live Match');
    expect(arenaOfflineHtml).not.toContain('LOCAL');
    offlineSession.dispose();

    const robotSession = new OfflineGameSession({
      gameId: 'tictactoe',
      playerId: 'p1',
      playerName: 'DRAGO',
      options: { playMode: 'robot' },
    });
    const robotRoom = robotSession.start();
    const arenaRobotHtml = renderToStaticMarkup(
      React.createElement(GameArena, {
        room: robotRoom,
        playerId: 'p1',
        settings: sampleSettings,
        onUpdateSettings: () => {},
        onAction: () => {},
        onRematch: () => {},
        onLeave: () => {},
      })
    );
    expect(arenaRobotHtml).toContain('vs Robot');
    expect(arenaRobotHtml).not.toContain('Live Match');
    expect(arenaRobotHtml).not.toContain('ROBOT');
    robotSession.dispose();
  });
});
