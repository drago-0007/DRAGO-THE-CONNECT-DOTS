import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { UserSettings } from '../shared/types.ts';
import { ExitConfirmModal } from '../src/components/ExitConfirmModal.tsx';
import { SettingsView } from '../src/components/SettingsView.tsx';
import type { NavTab } from '../src/components/TopBar.tsx';
import {
  detectMatchKind,
  getExitDialogCopy,
  isMatchInProgress,
  resolveBackAction,
} from '../src/utils/exitManager.ts';

const baseSettings: UserSettings = {
  soundEnabled: true,
  soundVolume: 0.7,
  sfxVolume: 0.85,
  animationsEnabled: true,
  pencilSoundEnabled: true,
  dotsPaperTheme: 'cream',
};

describe('Global Exit Confirmation System', () => {
  describe('detectMatchKind & isMatchInProgress', () => {
    it('classifies offline, robot, multiplayer, and none accurately', () => {
      expect(detectMatchKind(null)).toBe('none');
      expect(detectMatchKind({ code: 'LOCAL', options: {} })).toBe('offline');
      expect(detectMatchKind({ code: 'OFFLINE', options: {} })).toBe('offline');
      expect(detectMatchKind({ code: 'ROOM1', options: { playMode: 'offline' } })).toBe('offline');
      expect(detectMatchKind({ code: 'ROBOT', options: {} })).toBe('robot');
      expect(detectMatchKind({ code: 'ROOM2', options: { vsBot: true } })).toBe('robot');
      expect(detectMatchKind({ code: 'ROOM3', options: { playMode: 'robot' } })).toBe('robot');
      expect(detectMatchKind({ code: 'P2P123', options: {} })).toBe('multiplayer');
    });

    it('detects active matches only for playing or waiting states', () => {
      expect(isMatchInProgress(null)).toBe(false);
      expect(isMatchInProgress({ status: 'playing' })).toBe(true);
      expect(isMatchInProgress({ status: 'waiting' })).toBe(true);
      expect(isMatchInProgress({ status: 'finished' })).toBe(false);
    });
  });

  describe('resolveBackAction', () => {
    it('prompts exit confirmation when pressing Back from the home screen', () => {
      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: null,
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'confirm-exit-app' });
    });

    it('navigates home instead of showing exit confirmation from non-home tabs', () => {
      const tabs: NavTab[] = ['rooms', 'history', 'profile', 'settings', 'about'];
      for (const activeTab of tabs) {
        expect(
          resolveBackAction({
            showIntro: false,
            exitDialogOpen: false,
            modalOpen: false,
            activeRoom: null,
            activeTab,
            isExiting: false,
          })
        ).toEqual({ type: 'navigate-home' });
      }
    });

    it('closes open modals before triggering leave-game or exit confirmation', () => {
      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: true,
          activeRoom: { status: 'playing', code: 'LOCAL', options: {}, gameId: 'tictactoe' },
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'close-modal' });
    });

    it('finishes intro screen on back press', () => {
      expect(
        resolveBackAction({
          showIntro: true,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: null,
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'finish-intro' });
    });

    it('protects active offline, robot, and multiplayer gameplay', () => {
      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: { status: 'playing', code: 'LOCAL', options: {}, gameId: 'dotsandboxes' },
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'confirm-leave-game', matchKind: 'offline' });

      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: { status: 'playing', code: 'ROBOT', options: { vsBot: true }, gameId: 'rps' },
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'confirm-leave-game', matchKind: 'robot' });

      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: { status: 'waiting', code: 'P2P123', options: {}, gameId: 'bingo' },
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'confirm-leave-game', matchKind: 'multiplayer' });
    });

    it('leaves a finished game cleanly without showing confirmation', () => {
      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: { status: 'finished', code: 'LOCAL', options: {}, gameId: 'memory' },
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'leave-finished-game' });
    });

    it('ignores repeated Back presses while exit dialog is open or while exiting', () => {
      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: true,
          modalOpen: false,
          activeRoom: null,
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'ignore' });

      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: true,
          modalOpen: false,
          activeRoom: { status: 'playing', code: 'P2P123', options: {}, gameId: '2048' },
          activeTab: 'dashboard',
          isExiting: false,
        })
      ).toEqual({ type: 'ignore' });

      expect(
        resolveBackAction({
          showIntro: false,
          exitDialogOpen: false,
          modalOpen: false,
          activeRoom: null,
          activeTab: 'dashboard',
          isExiting: true,
        })
      ).toEqual({ type: 'ignore' });
    });
  });

  describe('getExitDialogCopy', () => {
    it('returns exact app exit confirmation copy', () => {
      const copy = getExitDialogCopy({ kind: 'exit-app', matchKind: 'none' });
      expect(copy.title).toBe('Are you sure you want to exit?');
      expect(copy.message).toBe('Your current game progress may be lost if you leave now.');
      expect(copy.cancelLabel).toBe('CONTINUE PLAYING');
      expect(copy.confirmLabel).toBe('EXIT APP');
      expect(copy.isMultiplayerWarning).toBe(false);
    });

    it('returns exact active gameplay protection copy for offline & robot matches', () => {
      for (const matchKind of ['offline', 'robot'] as const) {
        const copy = getExitDialogCopy({
          kind: 'leave-game',
          matchKind,
          gameTitle: 'Tic-Tac-Toe',
        });
        expect(copy.title).toBe('Leave Current Game?');
        expect(copy.message).toBe(
          'Are you sure you want to leave this game? Your current progress may be lost.'
        );
        expect(copy.cancelLabel).toBe('KEEP PLAYING');
        expect(copy.confirmLabel).toBe('LEAVE GAME');
        expect(copy.isMultiplayerWarning).toBe(false);
      }
    });

    it('includes multiplayer disconnect warning during active P2P matches', () => {
      const leaveCopy = getExitDialogCopy({
        kind: 'leave-game',
        matchKind: 'multiplayer',
        gameTitle: 'Dots and Boxes',
      });
      expect(leaveCopy.title).toBe('Leave Current Game?');
      expect(leaveCopy.message.toLowerCase()).toContain('disconnect');
      expect(leaveCopy.cancelLabel).toBe('KEEP PLAYING');
      expect(leaveCopy.confirmLabel).toBe('LEAVE GAME');
      expect(leaveCopy.isMultiplayerWarning).toBe(true);

      const exitCopy = getExitDialogCopy({
        kind: 'exit-app',
        matchKind: 'multiplayer',
        gameTitle: 'Dots and Boxes',
      });
      expect(exitCopy.title).toBe('Are you sure you want to exit?');
      expect(exitCopy.message.toLowerCase()).toContain('disconnect');
      expect(exitCopy.cancelLabel).toBe('CONTINUE PLAYING');
      expect(exitCopy.confirmLabel).toBe('EXIT APP');
      expect(exitCopy.isMultiplayerWarning).toBe(true);
    });
  });

  describe('UI rendering', () => {
    it('renders ExitConfirmModal with alertdialog semantics and exact copy for app exit', () => {
      const html = renderToStaticMarkup(
        createElement(ExitConfirmModal, {
          request: { kind: 'exit-app', matchKind: 'none' },
          onCancel: () => {},
          onConfirm: () => {},
        })
      );
      expect(html).toContain('role="alertdialog"');
      expect(html).toContain('aria-modal="true"');
      expect(html).toContain('Are you sure you want to exit?');
      expect(html).toContain('Your current game progress may be lost if you leave now.');
      expect(html).toContain('CONTINUE PLAYING');
      expect(html).toContain('EXIT APP');
    });

    it('renders ExitConfirmModal for offline, robot, and multiplayer gameplay protection', () => {
      const offlineHtml = renderToStaticMarkup(
        createElement(ExitConfirmModal, {
          request: { kind: 'leave-game', matchKind: 'offline', gameTitle: 'Dots and Boxes' },
          onCancel: () => {},
          onConfirm: () => {},
        })
      );
      expect(offlineHtml).toContain('Leave Current Game?');
      expect(offlineHtml).toContain('KEEP PLAYING');
      expect(offlineHtml).toContain('LEAVE GAME');
      expect(offlineHtml).toContain('Offline Match · Dots and Boxes');

      const robotHtml = renderToStaticMarkup(
        createElement(ExitConfirmModal, {
          request: { kind: 'leave-game', matchKind: 'robot', gameTitle: 'Rock Paper Scissors' },
          onCancel: () => {},
          onConfirm: () => {},
        })
      );
      expect(robotHtml).toContain('Leave Current Game?');
      expect(robotHtml).toContain('vs DotBot AI · Rock Paper Scissors');

      const mpHtml = renderToStaticMarkup(
        createElement(ExitConfirmModal, {
          request: { kind: 'leave-game', matchKind: 'multiplayer', gameTitle: 'Bingo' },
          onCancel: () => {},
          onConfirm: () => {},
        })
      );
      expect(mpHtml).toContain('Leave Current Game?');
      expect(mpHtml).toContain('Active Multiplayer · Bingo');
      expect(mpHtml).toContain('disconnect');
      expect(mpHtml).toContain('peer-to-peer connection stays active');
    });

    it('renders Exit App control in SettingsView only when onRequestExit is provided', () => {
      const withExitHtml = renderToStaticMarkup(
        createElement(SettingsView, {
          settings: baseSettings,
          onChange: () => {},
          onRequestExit: () => {},
        })
      );
      expect(withExitHtml).toContain('Leave Application');
      expect(withExitHtml).toContain('Exit App');

      const withoutExitHtml = renderToStaticMarkup(
        createElement(SettingsView, {
          settings: baseSettings,
          onChange: () => {},
        })
      );
      expect(withoutExitHtml).not.toContain('Leave Application');
      expect(withoutExitHtml).not.toContain('Exit App');
    });
  });
});
