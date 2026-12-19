import type { RoomViewState } from '../../shared/types.ts';
import type { NavTab } from '../components/TopBar.tsx';

export type ExitDialogKind = 'exit-app' | 'leave-game';

export type MatchKind = 'none' | 'offline' | 'robot' | 'multiplayer';

export interface ExitDialogRequest {
  kind: ExitDialogKind;
  matchKind: MatchKind;
  gameTitle?: string;
  /** Optional tab the user wanted to switch to after confirming leaving a match. */
  pendingTab?: NavTab | null;
}

export interface ExitDialogCopy {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  contextNote: string;
  isMultiplayerWarning: boolean;
}

export interface BackDecisionInput {
  showIntro: boolean;
  exitDialogOpen: boolean;
  modalOpen: boolean;
  activeRoom: Pick<RoomViewState, 'status' | 'code' | 'options' | 'gameId'> | null;
  activeTab: NavTab;
  isExiting: boolean;
}

export type BackDecision =
  | { type: 'ignore' }
  | { type: 'finish-intro' }
  | { type: 'close-modal' }
  | { type: 'confirm-leave-game'; matchKind: Exclude<MatchKind, 'none'> }
  | { type: 'leave-finished-game' }
  | { type: 'navigate-home' }
  | { type: 'confirm-exit-app' };

export function detectMatchKind(
  room: Pick<RoomViewState, 'code' | 'options'> | null | undefined
): MatchKind {
  if (!room) return 'none';
  if (room.code === 'ROBOT' || Boolean(room.options?.vsBot) || room.options?.playMode === 'robot') {
    return 'robot';
  }
  if (room.code === 'LOCAL' || room.code === 'OFFLINE' || room.options?.playMode === 'offline') {
    return 'offline';
  }
  return 'multiplayer';
}

export function isMatchInProgress(
  room: Pick<RoomViewState, 'status'> | null | undefined
): boolean {
  if (!room) return false;
  return room.status === 'playing' || room.status === 'waiting';
}

/**
 * Pure navigation state resolver for Back / predictive back presses.
 * Ensures:
 * - Never exits the app immediately without confirmation.
 * - Repeated back presses while the confirmation dialog is open never exit or stack dialogs.
 * - Normal tab navigation and open modals never trigger exit confirmation.
 * - Active gameplay always prompts before leaving so progress is never lost accidentally.
 */
export function resolveBackAction(input: BackDecisionInput): BackDecision {
  if (input.isExiting) {
    return { type: 'ignore' };
  }
  if (input.exitDialogOpen) {
    // Keep confirmation visible on repeated back presses so accidental double-taps cannot exit or dismiss.
    return { type: 'ignore' };
  }
  if (input.showIntro) {
    return { type: 'finish-intro' };
  }
  if (input.modalOpen) {
    return { type: 'close-modal' };
  }
  if (input.activeRoom) {
    if (isMatchInProgress(input.activeRoom)) {
      const matchKind = detectMatchKind(input.activeRoom);
      return {
        type: 'confirm-leave-game',
        matchKind: matchKind === 'none' ? 'offline' : matchKind,
      };
    }
    return { type: 'leave-finished-game' };
  }
  if (input.activeTab !== 'dashboard') {
    return { type: 'navigate-home' };
  }
  return { type: 'confirm-exit-app' };
}

export function getExitDialogCopy(req: ExitDialogRequest): ExitDialogCopy {
  if (req.kind === 'leave-game') {
    if (req.matchKind === 'multiplayer') {
      return {
        title: 'Leave Current Game?',
        message:
          'Are you sure you want to leave this game? Leaving now may disconnect you from the multiplayer match and your current progress may be lost.',
        cancelLabel: 'KEEP PLAYING',
        confirmLabel: 'LEAVE GAME',
        contextNote: req.gameTitle
          ? `Active Multiplayer · ${req.gameTitle}`
          : 'Active Multiplayer Match',
        isMultiplayerWarning: true,
      };
    }
    if (req.matchKind === 'robot') {
      return {
        title: 'Leave Current Game?',
        message:
          'Are you sure you want to leave this game? Your current progress may be lost.',
        cancelLabel: 'KEEP PLAYING',
        confirmLabel: 'LEAVE GAME',
        contextNote: req.gameTitle ? `vs DotBot AI · ${req.gameTitle}` : 'Offline Match vs Robot',
        isMultiplayerWarning: false,
      };
    }
    return {
      title: 'Leave Current Game?',
      message:
        'Are you sure you want to leave this game? Your current progress may be lost.',
      cancelLabel: 'KEEP PLAYING',
      confirmLabel: 'LEAVE GAME',
      contextNote: req.gameTitle ? `Offline Match · ${req.gameTitle}` : 'Offline Match',
      isMultiplayerWarning: false,
    };
  }

  // Global app exit confirmation
  if (req.matchKind === 'multiplayer') {
    return {
      title: 'Are you sure you want to exit?',
      message:
        'Your current game progress may be lost if you leave now. Exiting will also disconnect your active multiplayer match.',
      cancelLabel: 'CONTINUE PLAYING',
      confirmLabel: 'EXIT APP',
      contextNote: req.gameTitle
        ? `Active Multiplayer · ${req.gameTitle}`
        : 'THE CONNECT DOTS · DEMON CASTLE',
      isMultiplayerWarning: true,
    };
  }

  return {
    title: 'Are you sure you want to exit?',
    message: 'Your current game progress may be lost if you leave now.',
    cancelLabel: 'CONTINUE PLAYING',
    confirmLabel: 'EXIT APP',
    contextNote: req.gameTitle
      ? `Active Match · ${req.gameTitle}`
      : 'THE CONNECT DOTS · DEMON CASTLE',
    isMultiplayerWarning: false,
  };
}
