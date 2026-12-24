import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, DoorOpen, Play, WifiOff } from 'lucide-react';
import {
  getExitDialogCopy,
  type ExitDialogRequest,
} from '../utils/exitManager.ts';
import { soundEngine } from '../utils/sound.ts';

export interface ExitConfirmModalProps {
  request: ExitDialogRequest;
  /** Incrementing counter triggers a subtle pulse when Back is pressed repeatedly while open. */
  pulseKey?: number;
  onCancel: () => void;
  onConfirm: () => void;
}

const EXIT_ANIM_MS = 180;

export function ExitConfirmModal({
  request,
  pulseKey = 0,
  onCancel,
  onConfirm,
}: ExitConfirmModalProps) {
  const [closing, setClosing] = useState<'cancel' | 'confirm' | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const copy = getExitDialogCopy(request);

  useEffect(() => {
    const id = window.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const triggerCancel = () => {
    if (closing) return;
    soundEngine.playMenuClose();
    setClosing('cancel');
    closeTimerRef.current = window.setTimeout(() => {
      onCancel();
    }, EXIT_ANIM_MS);
  };

  const triggerConfirm = () => {
    if (closing) return;
    soundEngine.playConfirm();
    setClosing('confirm');
    closeTimerRef.current = window.setTimeout(() => {
      onConfirm();
    }, EXIT_ANIM_MS);
  };

  const triggerCancelRef = useRef(triggerCancel);
  triggerCancelRef.current = triggerCancel;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        triggerCancelRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isExitApp = request.kind === 'exit-app';

  return (
    <div
      className={`fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/82 backdrop-blur-[6px] ${
        closing ? 'animate-exit-overlay-out' : 'animate-exit-overlay-in'
      }`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="exit-confirm-title"
      aria-describedby="exit-confirm-desc"
      data-glass-crack-ignore={request.kind === 'leave-game' || request.matchKind !== 'none' ? 'true' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          triggerCancel();
        }
      }}
    >
      <div
        key={pulseKey}
        style={{ backgroundColor: 'rgba(11, 18, 32, 0.96)' }}
        className={`relative w-full max-w-md rounded-2xl border border-slate-600/80 shadow-[0_24px_70px_rgba(0,0,0,0.68),0_0_0_1px_rgba(245,158,11,0.14)] overflow-hidden text-slate-100 ${
          closing
            ? 'animate-exit-dialog-out'
            : pulseKey > 0
              ? 'animate-exit-dialog-pulse'
              : 'animate-exit-dialog-in'
        }`}
      >
        {/* Subtle paper-inspired notebook top edge accent */}
        <div
          aria-hidden="true"
          className={`h-1.5 w-full ${
            copy.isMultiplayerWarning
              ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-purple-500'
              : isExitApp
                ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500'
                : 'bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-400'
          }`}
        />

        {/* Faint ruled notebook line texture overlay for subtle brand identity */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, #93C5FD 1px, transparent 1px), linear-gradient(90deg, transparent 28px, #FB7185 28px, #FB7185 29px, transparent 29px)',
            backgroundSize: '100% 24px, 100% 100%',
          }}
        />

        <div className="relative p-5 sm:p-7 space-y-5 text-center">
          <div
            className={`mx-auto w-14 h-14 rounded-2xl border flex items-center justify-center shadow-inner ${
              copy.isMultiplayerWarning
                ? 'bg-rose-500/20 border-rose-400/55 text-rose-300'
                : isExitApp
                  ? 'bg-amber-500/20 border-amber-400/55 text-amber-300'
                  : 'bg-sky-500/20 border-sky-400/55 text-sky-300'
            }`}
          >
            {copy.isMultiplayerWarning ? (
              <WifiOff className="w-7 h-7" />
            ) : isExitApp ? (
              <DoorOpen className="w-7 h-7" />
            ) : (
              <AlertTriangle className="w-7 h-7" />
            )}
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300/95">
              {copy.contextNote}
            </div>
            <h2
              id="exit-confirm-title"
              className="font-display text-3xl sm:text-[2rem] font-bold tracking-tight text-white leading-tight"
            >
              {copy.title}
            </h2>
            <p
              id="exit-confirm-desc"
              className="text-sm sm:text-[15px] text-slate-200 leading-relaxed max-w-sm mx-auto"
            >
              {copy.message}
            </p>
          </div>

          <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-300">
            {copy.isMultiplayerWarning
              ? 'Your peer-to-peer connection stays active if you continue playing.'
              : 'Your current game, score, round, and turn stay safely intact if you cancel.'}
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={Boolean(closing)}
              data-glass-surface={request.kind === 'leave-game' || request.matchKind !== 'none' ? undefined : 'approved'}
              data-glass-profile={request.kind === 'leave-game' || request.matchKind !== 'none' ? undefined : 'modal-button'}
              onClick={triggerConfirm}
              className={`flex-1 min-h-[48px] px-4 py-3 rounded-xl border text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                copy.isMultiplayerWarning || isExitApp
                  ? 'bg-rose-600/95 hover:bg-rose-500 border-rose-400/60 text-white shadow-[0_6px_18px_rgba(225,29,72,0.3)]'
                  : 'bg-slate-800 hover:bg-rose-950/90 border-rose-500/50 text-rose-200'
              }`}
            >
              <DoorOpen className="w-4 h-4 shrink-0" />
              <span>{copy.confirmLabel}</span>
            </button>

            <button
              ref={cancelBtnRef}
              type="button"
              disabled={Boolean(closing)}
              data-glass-surface={request.kind === 'leave-game' || request.matchKind !== 'none' ? undefined : 'approved'}
              data-glass-profile={request.kind === 'leave-game' || request.matchKind !== 'none' ? undefined : 'modal-button'}
              onClick={triggerCancel}
              className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-white text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-[0_6px_18px_rgba(16,185,129,0.28)] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-300"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{copy.cancelLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
