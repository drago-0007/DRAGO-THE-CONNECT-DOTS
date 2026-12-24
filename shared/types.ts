export type GameId =
  | 'tictactoe'
  | 'sixdigit'
  | 'memory'
  | '2048'
  | 'rps'
  | 'dotsandboxes'
  | 'movies'
  | 'bingo';

export type DotBotDifficulty = 'easy' | 'normal' | 'hard' | 'expert';
export type DotsSize = 50 | 100 | 150 | 200 | 250 | 300;
export type DotsPlayerSeat = 0 | 1 | 2 | 3;
export type DotsPlayerCount = 2 | 3 | 4;
export type PlayMode = 'offline' | 'robot' | 'multiplayer';

export type DotBotMood =
  | 'idle'
  | 'thinking'
  | 'happy'
  | 'surprised'
  | 'smug'
  | 'focused'
  | 'gg';

export interface GameMetadata {
  id: GameId;
  title: string;
  subtitle: string;
  category: string;
  rules: string[];
  supportsBot: boolean;
  minPlayers: 2;
  maxPlayers: 2 | 4;
  accent: 'cyan' | 'blue' | 'violet';
}

export const GAME_CATALOG: GameMetadata[] = [
  {
    id: 'dotsandboxes',
    title: 'Dots and Boxes',
    subtitle: 'Hand-drawn pencil strategy on 50–300 dots for 2–4 players',
    category: 'Signature Strategy',
    rules: [
      'Connect two adjacent horizontal or vertical dots on your turn.',
      'Completing the fourth side of a 1×1 box claims it and grants an extra turn.',
      'Play on 50, 100, 150, 200, 250, or 300 dot grids with 2–4 players offline, vs DotBot, in online Server Rooms, or via Direct P2P.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 4,
    accent: 'cyan',
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    subtitle: 'Classic 3x3 live tactical duel with instant rematch',
    category: 'Quick Duel',
    rules: [
      'Players alternate placing X and O marks on a 3x3 board.',
      'First player to align three marks horizontally, vertically, or diagonally wins.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'blue',
  },
  {
    id: 'sixdigit',
    title: 'Six-Digit Number Battle',
    subtitle: 'Crack your opponent’s hidden 6-digit code with zero-leak security',
    category: 'Logic Deduction',
    rules: [
      'Choose a secret 6-digit number (100000–999999). Leading zero is prohibited; repeated digits are allowed.',
      'Take turns guessing your opponent’s code with no timer pressure.',
      'Each guess reveals Correct Digits (multiset matches) and Correct Positions (exact index matches).',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'violet',
  },
  {
    id: 'memory',
    title: 'Memory Challenge',
    subtitle: 'Alternating pair-matching showdown on a synchronized grid',
    category: 'Recall',
    rules: [
      'Flip two cards on your turn to reveal matching geometric emblems.',
      'Matching a pair scores 1 point and grants another turn; mismatches return control.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'cyan',
  },
  {
    id: '2048',
    title: '2048 Battle',
    subtitle: 'Identical starting boards, separate grids, live score race',
    category: 'Tile Puzzle',
    rules: [
      'Players begin with the exact same starting board state.',
      'Slide tiles to merge equal values up to 2048. Reaching 2048 or outscoring when both finish wins.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'blue',
  },
  {
    id: 'rps',
    title: 'Rock Paper Scissors',
    subtitle: 'Hidden picks with synchronized reveal — Best of 5',
    category: 'Mind Game',
    rules: [
      'Select Rock, Paper, or Scissors secretly; choices stay hidden until both lock in.',
      'First player to win 3 rounds takes the match.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'violet',
  },
  {
    id: 'movies',
    title: 'Kollywood Movie Battle',
    subtitle: 'Race to name the film from hero, heroine, and first-letter clues',
    category: 'Cinema Trivia',
    rules: [
      'Players receive identical hero, heroine, and masked title clues simultaneously.',
      'First correct answer wins the round; ties and skips are handled cleanly across 5 rounds.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'cyan',
  },
  {
    id: 'bingo',
    title: 'Bingo',
    subtitle: 'Random 5×5 cards, synced caller, and instant line validation',
    category: 'Classic Luck',
    rules: [
      'Each player receives a unique 5×5 Bingo card with a center FREE space.',
      'Numbers are called in sync and marked automatically; tap Call Bingo as soon as you complete a line.',
    ],
    supportsBot: true,
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'blue',
  },
];

export type AccountAuthProvider = 'guest' | 'email' | 'google' | 'token';
export type AccountRole = 'player' | 'founder';
export type IdentityTier = 'founder' | 'vip' | 'player';
export type FriendRelationStatus = 'pending_incoming' | 'pending_outgoing' | 'accepted' | 'blocked';

export const FOUNDER_BADGE_LABEL = '👑 DEMON CASTLE FOUNDER';
export const VIP_BADGE_LABEL = '💎 DEMON CASTLE VIP';
export const PLAYER_BADGE_LABEL = '✦ FANTASY CHALLENGER';

export interface TierAppearanceConfig {
  introAnimation: string;
  nameStyle: string;
  nameFont: 'crest' | 'display' | 'signature' | 'sans' | 'mono';
  nameSizeScale: number;
  titleLabel: string;
  avatarFrame: string;
  profileBackground: string;
  profileBorder: string;
  crownDesign: string;
  badgeStyle: string;
  dragonAvatar: string;
  gameplayEffect: string;
  victoryEffect: string;
  defeatEffect: string;
  soundPack: 'founder' | 'vip' | 'player';
  bgTheme: string;
}

export interface PlayerProfile {
  id: string;
  userId?: string;
  name: string;
  avatarColor: string;
  profileAccentColor?: string | null;
  wins: number;
  losses: number;
  draws: number;
  matchesPlayed: number;
  createdAt: number;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  avatarVersion?: number;
  authProvider?: AccountAuthProvider;
  isGuest?: boolean;
  verifiedEmail?: string | null;
  accountRole?: AccountRole;
  isFounder?: boolean;
  founderBadge?: string | null;
  founderAssignedAt?: number | null;
  isVip?: boolean;
  vipId?: string | null;
  vipBadge?: string | null;
  founderEffectsEnabled?: boolean;
  instagramUsername?: string | null;
  instagramUrl?: string | null;
  instagramVisible?: boolean;
  appearance?: TierAppearanceConfig | null;
  updatedAt?: number;
}

export interface PublicFounderProfile {
  userId: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  accountRole: 'founder';
  isFounder: true;
  founderBadge: string;
  founderAssignedAt: number;
  brand: string;
  wins: number;
  losses: number;
  draws: number;
  matchesPlayed: number;
  instagramUsername: string | null;
  instagramUrl: string | null;
  instagramVisible: boolean;
}

export interface FriendRelation {
  id: string;
  playerId: string;
  friendId: string;
  friendUsername: string | null;
  friendDisplayName: string;
  friendAvatarColor: string;
  friendAvatarUrl: string | null;
  status: FriendRelationStatus;
  createdAt: number;
  updatedAt: number;
}

export interface PlayerGameStats {
  playerId: string;
  gameId: GameId;
  wins: number;
  losses: number;
  draws: number;
  matchesPlayed: number;
  bestScore: number;
  lastPlayedAt: number;
}

export interface MatchParticipant {
  id: string;
  name: string;
  seat: DotsPlayerSeat;
  score: number;
  isWinner: boolean;
  isFounder?: boolean;
}

export interface MatchRecord {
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
  player1IsFounder?: boolean;
  player2IsFounder?: boolean;
  playerCount?: number;
  participants?: MatchParticipant[];
  summary: string;
  createdAt: number;
}

export interface RoomOptions {
  dotsSize?: DotsSize;
  playerCount?: DotsPlayerCount;
  playMode?: PlayMode;
  botDifficulty?: DotBotDifficulty;
  vsBot?: boolean;
  memorySize?: 16 | 24;
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatarColor: string;
  avatarUrl?: string | null;
  avatarVersion?: number;
  profileAccentColor?: string | null;
  isBot: boolean;
  connected: boolean;
  ready?: boolean;
  seat: DotsPlayerSeat;
  isFounder?: boolean;
  founderBadge?: string | null;
  founderEffectsEnabled?: boolean;
  isVip?: boolean;
  vipBadge?: string | null;
  appearance?: TierAppearanceConfig | null;
}

export interface RoomSummary {
  code: string;
  gameId: GameId;
  hostName: string;
  hostIsFounder?: boolean;
  hostFounderBadge?: string | null;
  playerCount: number;
  maxPlayers?: number;
  status: 'waiting' | 'playing' | 'finished' | 'host_left' | 'closed';
  options: RoomOptions;
  createdAt: number;
}

export interface OnlinePlayerSummary {
  id: string;
  name: string;
  avatarColor: string;
  avatarUrl?: string | null;
  avatarVersion?: number;
  inRoomCode: string | null;
  isFounder?: boolean;
  founderBadge?: string | null;
}

export interface RoomAvatarUpdatedPayload {
  code: string;
  playerId: string;
  avatarUrl: string | null;
  avatarVersion: number;
}

export type BlackFireFxKind =
  | 'match_start'
  | 'identity_reveal'
  | 'founder_interact'
  | 'avatar_updated'
  | 'victory';

export interface BlackFireFxEvent {
  code: string;
  eventId: string;
  kind: BlackFireFxKind;
  playerId: string;
  seat: DotsPlayerSeat;
  tier: 'normal' | 'premium';
  startedAt: number;
}

export interface RoomInvitePayload {
  roomCode: string;
  gameId: GameId;
  fromPlayerId: string;
  fromPlayerName: string;
}

export interface GameColorSettings {
  // A. X and O colours
  xColor: string;
  oColor: string;
  xGlowColor: string;
  oGlowColor: string;
  // B. Connect Dots line colours
  normalLineColor: string;
  selectedLineColor: string;
  completedBoxOutlineColor: string;
  player1LineColor: string;
  player2LineColor: string;
  // C. Additional game colours
  dotColor: string;
  boardBackgroundColor: string;
  boardBorderColor: string;
  winningColor: string;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type SkyMoodTheme = 'auto' | 'dawn' | 'day' | 'sunset' | 'moonlight';

export interface UserSettings {
  soundEnabled: boolean;
  soundVolume: number;
  sfxVolume?: number;
  soundBoost?: number;
  musicEnabled?: boolean;
  musicVolume?: number;
  ambienceEnabled?: boolean;
  animationsEnabled: boolean;
  introEnabled?: boolean;
  pencilSoundEnabled: boolean;
  dotsPaperTheme: 'cream' | 'obsidian';
  founderEffectsEnabled?: boolean;
  graphicsQuality?: GraphicsQuality;
  skyTheme?: SkyMoodTheme;
  gameColors?: GameColorSettings;
  appearance?: TierAppearanceConfig;
}

// Per-game public/player-scoped client state interfaces

export interface TicTacToeViewState {
  board: Array<'X' | 'O' | null>;
  turnSeat: 0 | 1;
  winnerSeat: 0 | 1 | null;
  winningLine: number[] | null;
  isDraw: boolean;
}

export interface SixDigitGuess {
  seat: 0 | 1;
  guess: string;
  correctDigits: number;
  correctPositions: number;
  timestamp: number;
}

export interface SixDigitViewState {
  phase: 'setup' | 'playing' | 'finished';
  mySecretSet: boolean;
  opponentSecretSet: boolean;
  mySecret: string | null;
  revealedSecrets: [string | null, string | null];
  turnSeat: 0 | 1;
  guesses: SixDigitGuess[];
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
}

export interface MemoryCardView {
  index: number;
  symbol: string | null;
  matchedBySeat: 0 | 1 | null;
  isFlipped: boolean;
}

export interface MemoryViewState {
  cards: MemoryCardView[];
  totalCards: number;
  turnSeat: 0 | 1;
  scores: [number, number];
  locked: boolean;
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
}

export interface Board2048PlayerState {
  grid: number[][];
  score: number;
  highestTile: number;
  gameOver: boolean;
  won2048: boolean;
  moves: number;
}

export interface Battle2048ViewState {
  players: [Board2048PlayerState, Board2048PlayerState];
  finished: boolean;
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface RpsRoundResult {
  round: number;
  choices: [RpsChoice, RpsChoice];
  winnerSeat: 0 | 1 | null;
}

export interface RpsViewState {
  round: number;
  targetWins: number;
  scores: [number, number];
  myChoice: RpsChoice | null;
  opponentLocked: boolean;
  lastReveal: RpsRoundResult | null;
  history: RpsRoundResult[];
  winnerSeat: 0 | 1 | null;
}

export interface DotsAndBoxesViewState {
  dotCount: DotsSize;
  playerCount?: DotsPlayerCount;
  cols: number;
  rows: number;
  hEdges: Array<DotsPlayerSeat | null>;
  vEdges: Array<DotsPlayerSeat | null>;
  boxes: Array<DotsPlayerSeat | null>;
  scores: number[];
  turnSeat: DotsPlayerSeat;
  lastEdge: { type: 'h' | 'v'; index: number; seat: DotsPlayerSeat } | null;
  lastClaimedBoxes: number[];
  winnerSeat: DotsPlayerSeat | null;
  winners?: DotsPlayerSeat[];
  isDraw: boolean;
  botDifficulty?: DotBotDifficulty;
  botMood: DotBotMood;
  botMessage: string;
}

export interface MovieRoundView {
  round: number;
  totalRounds: number;
  hero: string;
  heroine: string;
  year: number;
  genre: string;
  maskedTitle: string;
  wordLengths: number[];
  roundWinnerSeat: 0 | 1 | null;
  revealedTitle: string | null;
  skipVotes: [boolean, boolean];
  lastFeedback: { seat: 0 | 1; message: string; correct: boolean } | null;
}

export interface MovieBattleViewState {
  scores: [number, number];
  currentRound: MovieRoundView;
  history: Array<{
    round: number;
    title: string;
    winnerSeat: 0 | 1 | null;
  }>;
  finished: boolean;
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
}

export interface BingoViewState {
  myCard: number[][];
  calledNumbers: number[];
  lastCalled: number | null;
  markedCells: boolean[][];
  opponentMarkedCount: number;
  falseClaimCooldownUntil: number;
  winnerSeat: 0 | 1 | null;
  winningLine: Array<[number, number]> | null;
  falseClaimMessage: string | null;
}

export type GameViewState =
  | { gameId: 'tictactoe'; data: TicTacToeViewState }
  | { gameId: 'sixdigit'; data: SixDigitViewState }
  | { gameId: 'memory'; data: MemoryViewState }
  | { gameId: '2048'; data: Battle2048ViewState }
  | { gameId: 'rps'; data: RpsViewState }
  | { gameId: 'dotsandboxes'; data: DotsAndBoxesViewState }
  | { gameId: 'movies'; data: MovieBattleViewState }
  | { gameId: 'bingo'; data: BingoViewState };

export interface RoomViewState {
  code: string;
  sessionId?: string;
  seq?: number;
  gameId: GameId;
  status: 'waiting' | 'playing' | 'finished' | 'host_left' | 'closed';
  closedReason?: 'host_left' | 'room_closed' | 'expired' | 'player_left' | null;
  options: RoomOptions;
  players: RoomPlayer[];
  maxPlayers?: number;
  hostPlayerId?: string;
  mySeat: DotsPlayerSeat | null;
  rematchVotes: boolean[];
  expiresAt?: number;
  game: GameViewState | null;
}
