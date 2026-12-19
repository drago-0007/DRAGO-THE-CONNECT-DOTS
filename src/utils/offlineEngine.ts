import type {
  DotBotDifficulty,
  DotsSize,
  MatchRecord,
  RoomPlayer,
  RoomViewState,
} from '../../shared/types.ts';
import { pickDotBotMove } from '../../server/games/dotbot.ts';
import { applyDotsMove, createDotsAndBoxesState } from '../../server/games/dotsandboxes.ts';

function formatDifficultyLabel(difficulty: DotBotDifficulty): string {
  return difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
}

function createOfflineMatchId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `offline-${crypto.randomUUID()}`;
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildOfflineMatchRecord(room: RoomViewState): MatchRecord {
  const state = room.game?.gameId === 'dotsandboxes' ? room.game.data : null;
  const p1 = room.players[0];
  const p2 = room.players[1];
  const scores = state?.scores ?? [0, 0];
  const isDraw = Boolean(state?.isDraw);
  const winnerSeat = state?.winnerSeat ?? null;
  const winner = winnerSeat !== null ? room.players[winnerSeat] : null;
  const diffLabel = formatDifficultyLabel(room.options.botDifficulty ?? 'normal');

  return {
    id: createOfflineMatchId(),
    roomCode: 'OFFLINE',
    gameId: 'dotsandboxes',
    player1Id: p1?.id || 'player-1',
    player1Name: p1?.name || 'Player 1',
    player2Id: p2?.id || 'bot-dotbot',
    player2Name: p2?.name || `DotBot (${diffLabel})`,
    player1Score: scores[0],
    player2Score: scores[1],
    winnerId: winner ? winner.id : null,
    winnerName: winner ? winner.name : null,
    isDraw,
    isBotMatch: true,
    player1IsFounder: Boolean(p1?.isFounder),
    player2IsFounder: false,
    summary: `Offline Dots & Boxes (${diffLabel}, ${state?.dotCount ?? 50} dots): ${scores[0]}–${scores[1]}`,
    createdAt: Date.now(),
  };
}

export function createOfflineDotsRoom(
  playerId: string,
  playerName: string,
  dotsSize: DotsSize = 50,
  botDifficulty: DotBotDifficulty = 'normal',
  playerExtras?: {
    avatarUrl?: string | null;
    isFounder?: boolean;
    founderBadge?: string | null;
  }
): RoomViewState {
  const state = createDotsAndBoxesState(dotsSize, botDifficulty);
  const diffLabel = formatDifficultyLabel(botDifficulty);

  const players: RoomPlayer[] = [
    {
      id: playerId,
      name: playerName || 'Player 1',
      avatarColor: playerExtras?.isFounder ? '#6D28D9' : '#1D63B8',
      avatarUrl: playerExtras?.avatarUrl ?? null,
      isBot: false,
      connected: true,
      seat: 0,
      isFounder: Boolean(playerExtras?.isFounder),
      founderBadge: playerExtras?.isFounder ? playerExtras.founderBadge ?? null : null,
    },
    {
      id: 'bot-dotbot',
      name: `DotBot (${diffLabel})`,
      avatarColor: '#BE123C',
      isBot: true,
      connected: true,
      seat: 1,
      isFounder: false,
      founderBadge: null,
    },
  ];

  return {
    code: 'OFFLINE',
    gameId: 'dotsandboxes',
    status: 'playing',
    options: {
      vsBot: true,
      botDifficulty,
      dotsSize,
    },
    players,
    mySeat: 0,
    rematchVotes: [false, false],
    game: {
      gameId: 'dotsandboxes',
      data: state,
    },
  };
}

export function applyOfflineHumanMove(
  room: RoomViewState,
  edgeType: 'h' | 'v',
  edgeIndex: number
):
  | { ok: true; room: RoomViewState; finished: boolean; matchRecord?: MatchRecord }
  | { ok: false; error: string } {
  if (room.status !== 'playing' || room.game?.gameId !== 'dotsandboxes') {
    return { ok: false, error: 'Offline match is not active.' };
  }

  const res = applyDotsMove(room.game.data, 0, edgeType, edgeIndex);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  const nextRoom: RoomViewState = {
    ...room,
    status: res.finished ? 'finished' : 'playing',
    game: {
      gameId: 'dotsandboxes',
      data: res.state,
    },
  };

  return {
    ok: true,
    room: nextRoom,
    finished: res.finished,
    matchRecord: res.finished ? buildOfflineMatchRecord(nextRoom) : undefined,
  };
}

export function applyOfflineBotTurn(room: RoomViewState): {
  ok: boolean;
  room: RoomViewState;
  finished: boolean;
  extraTurn: boolean;
  matchRecord?: MatchRecord;
} {
  if (room.status !== 'playing' || room.game?.gameId !== 'dotsandboxes') {
    return { ok: false, room, finished: false, extraTurn: false };
  }

  const state = room.game.data;
  if (state.turnSeat !== 1) {
    return { ok: false, room, finished: false, extraTurn: false };
  }

  const difficulty: DotBotDifficulty = state.botDifficulty ?? room.options.botDifficulty ?? 'normal';
  const decision = pickDotBotMove(state, difficulty);
  if (!decision) {
    return { ok: false, room, finished: false, extraTurn: false };
  }

  const res = applyDotsMove(state, 1, decision.edge.type, decision.edge.index, {
    mood: decision.mood,
    message: decision.message,
  });

  if (!res.ok) {
    return { ok: false, room, finished: false, extraTurn: false };
  }

  const nextRoom: RoomViewState = {
    ...room,
    status: res.finished ? 'finished' : 'playing',
    game: {
      gameId: 'dotsandboxes',
      data: res.state,
    },
  };

  return {
    ok: true,
    room: nextRoom,
    finished: res.finished,
    extraTurn: res.extraTurn,
    matchRecord: res.finished ? buildOfflineMatchRecord(nextRoom) : undefined,
  };
}
