import { memo, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, DoorOpen, Globe, QrCode, RefreshCw, RotateCcw, Swords, Users, Wifi, WifiOff } from 'lucide-react';
import { GAME_CATALOG, type RoomViewState, type UserSettings } from '../../shared/types.ts';
import type { IceCandidateType, P2PIceDiagnostics, P2PNetworkMode } from '../utils/p2pIce.ts';
import type { P2PConnectionState } from '../utils/p2pTransport.ts';
import { TicTacToeGame } from './games/TicTacToeGame.tsx';
import { SixDigitGame } from './games/SixDigitGame.tsx';
import { MemoryGame } from './games/MemoryGame.tsx';
import { Battle2048Game } from './games/Battle2048Game.tsx';
import { RpsGame } from './games/RpsGame.tsx';
import { DotsAndBoxesGame } from './games/DotsAndBoxesGame.tsx';
import { MovieBattleGame } from './games/MovieBattleGame.tsx';
import { BingoGame } from './games/BingoGame.tsx';
import { GameIllustration } from './PaperIllustrations.tsx';
import { FounderBadge } from './FounderBadge.tsx';
import { FounderMatchCard } from './FounderMatchCard.tsx';
import { BlackFirePhotoFrame, resolveFounderBorderTier } from './BlackFireBorder.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { soundEngine } from '../utils/sound.ts';
import {
  DefeatSketchEncouragement,
  DrawSketchCelebration,
  PencilProgressIndicator,
  VictorySketchCelebration,
} from './PaperEffects.tsx';
import { FantasyFxOverlay } from './FantasyFxOverlay.tsx';
import { TierBadge, TierPlayerName } from './TierIdentityBadges.tsx';
import { roomPlayerToShowcase, TierVersusOverlay } from './TierShowcaseOverlay.tsx';
import { resolveEffectiveTier } from '../utils/tierIdentity.ts';

export interface ArenaP2PStatus {
  role: 'host' | 'guest';
  connectionState: P2PConnectionState;
  mode: P2PNetworkMode;
  latencyMs: number | null;
  candidateType: IceCandidateType | null;
  diagnostics: P2PIceDiagnostics | null;
  detail: string | null;
  onOpenReconnect: () => void;
}

interface GameArenaProps {
  room: RoomViewState;
  playerId: string;
  settings: UserSettings;
  p2pStatus?: ArenaP2PStatus | null;
  fxBurstToken?: number;
  onTriggerFxEvent?: (kind: 'identity_reveal' | 'founder_interact') => void;
  onUpdateSettings: (next: UserSettings) => void;
  onAction: (type: string, data?: Record<string, unknown>) => void;
  onRematch: () => void;
  onLeave: () => void;
  onSwitchToOnline?: () => void;
  onSwitchToOffline?: () => void;
}

function resolveWinnerInfo(room: RoomViewState): { title: string; outcome: 'win' | 'loss' | 'draw' } {
  const g = room.game;
  if (!g) return { title: 'Match Finished', outcome: 'draw' };

  const mySeat = room.mySeat;
  const p1 = room.players[0];
  const p2 = room.players[1];

  let winnerSeat: number | null = null;
  let isDraw = false;

  if (
    g.gameId === 'tictactoe' ||
    g.gameId === 'sixdigit' ||
    g.gameId === 'memory' ||
    g.gameId === '2048' ||
    g.gameId === 'dotsandboxes' ||
    g.gameId === 'movies'
  ) {
    winnerSeat = g.data.winnerSeat;
    isDraw = g.data.isDraw;
  } else if (g.gameId === 'rps' || g.gameId === 'bingo') {
    winnerSeat = g.data.winnerSeat;
  }

  if (isDraw || winnerSeat === null) {
    return { title: 'Match Ended in a Draw!', outcome: 'draw' };
  }
  const isLocalOffline = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const winnerPlayer = room.players[winnerSeat];
  if (!isLocalOffline && mySeat !== null && winnerSeat === mySeat) {
    return { title: 'You Won the Match!', outcome: 'win' };
  }
  return {
    title: `${winnerPlayer?.name || (winnerSeat === 0 ? p1?.name : p2?.name) || 'Opponent'} Wins!`,
    outcome: mySeat !== null && winnerSeat === mySeat ? 'win' : 'loss',
  };
}

export const GameArena = memo(function GameArena({
  room,
  playerId,
  settings,
  p2pStatus = null,
  fxBurstToken = 0,
  onTriggerFxEvent,
  onUpdateSettings,
  onAction,
  onRematch,
  onLeave,
  onSwitchToOnline,
  onSwitchToOffline,
}: GameArenaProps) {
  const [copied, setCopied] = useState(false);
  const [localBurstToken, setLocalBurstToken] = useState(0);
  const copyTimerRef = useRef<number | null>(null);
  const shownVersusKeyRef = useRef<string | null>(null);
  const prevStatusRef = useRef<RoomViewState['status']>(room.status);
  const [versusOpen, setVersusOpen] = useState(false);
  const combinedBurstToken = fxBurstToken + localBurstToken;

  const p1 = room.players[0];
  const p2 = room.players[1];
  const isLocalOfflineEarly = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const isRobotEarly = room.code === 'ROBOT' || Boolean(room.options.vsBot);
  const hasTierShowcasePlayer = Boolean(
    p1?.isFounder || p2?.isFounder || p1?.isVip || p2?.isVip
  );

  // Auto-show the Versus entrance screen once per active match when Founder/VIP or multiplayer
  useEffect(() => {
    if (room.status !== 'playing') return;
    const matchKey = `${room.code}:${room.gameId}:${p1?.id || ''}:${p2?.id || ''}`;
    if (shownVersusKeyRef.current === matchKey) return;
    shownVersusKeyRef.current = matchKey;
    if (!isLocalOfflineEarly && !isRobotEarly && p2) {
      setVersusOpen(true);
    } else if (hasTierShowcasePlayer) {
      setVersusOpen(true);
    }
  }, [room.status, room.code, room.gameId, p1?.id, p2?.id, isLocalOfflineEarly, isRobotEarly, hasTierShowcasePlayer]);

  // Play tier-specific victory cue when transitioning into finished state
  useEffect(() => {
    const wasFinished = prevStatusRef.current === 'finished';
    prevStatusRef.current = room.status;
    if (!wasFinished && room.status === 'finished' && room.game) {
      let wSeat: number | null = null;
      if ('winnerSeat' in room.game.data) {
        wSeat = room.game.data.winnerSeat;
      }
      if (wSeat !== null && room.players[wSeat]) {
        const winner = room.players[wSeat];
        const wTier = resolveEffectiveTier({
          isFounder: Boolean(winner.isFounder),
          isVip: Boolean(winner.isVip),
        });
        soundEngine.playTierEvent(wTier, 'victory');
      }
    }
  }, [room.status, room.game, room.players]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const meta = GAME_CATALOG.find((g) => g.id === room.gameId);
  const mySeat = room.mySeat ?? 0;
  const myRematchVoted = Boolean(room.rematchVotes[mySeat]);
  const isLocalOffline = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const isRobotMatch = room.code === 'ROBOT' || Boolean(room.options.vsBot);
  const isNonMultiplayer = isLocalOffline || isRobotMatch;
  const isSoloMatch = isNonMultiplayer && room.players.length === 1;
  const modeBadgeLabel =
    room.status === 'finished'
      ? 'Finished'
      : room.status === 'waiting'
        ? 'Waiting'
        : isLocalOffline
          ? 'Offline'
          : isRobotMatch
            ? 'vs Robot'
            : p2pStatus
              ? 'Direct P2P'
              : 'Multiplayer';

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      soundEngine.playConfirm();
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  if (
    room.gameId === 'dotsandboxes' &&
    room.status !== 'waiting' &&
    room.game?.gameId === 'dotsandboxes'
  ) {
    return (
      <DotsAndBoxesGame
        room={room}
        playerId={playerId}
        state={room.game.data}
        settings={settings}
        p2pStatus={p2pStatus}
        onUpdateSettings={onUpdateSettings}
        onAction={onAction}
        onRematch={onRematch}
        onLeave={onLeave}
        onSwitchToOnline={onSwitchToOnline}
        onSwitchToOffline={onSwitchToOffline}
      />
    );
  }

  const winnerSummary = resolveWinnerInfo(room);
  const founderFxActive = Boolean(
    settings.founderEffectsEnabled !== false &&
      room.players.some((p) => p.isFounder && p.founderEffectsEnabled !== false)
  );

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-active-match="true"
      data-game-id={room.gameId}
      className="game-arena-root space-y-5 animate-paper-settle"
    >
      {/* Compact Notebook Room Header */}
      <div className="paper-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-9 rounded-lg overflow-hidden hidden sm:block shrink-0">
            <GameIllustration type={room.gameId} className="w-full h-full" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1E242B] truncate">
                {meta?.title || room.gameId}
              </h1>
              <span
                className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0 ${
                  room.status === 'finished'
                    ? 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
                    : isLocalOffline
                      ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                      : isRobotMatch
                        ? 'bg-[#F3E8FF] border-[#7C3AED] text-[#6D28D9]'
                        : room.status === 'waiting'
                          ? 'bg-[#FEF3C7] border-[#B4690E] text-[#B4690E]'
                          : 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
                }`}
              >
                {modeBadgeLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#4F5965] mt-0.5">
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                {p1 && (
                  p1.isFounder ? (
                    <BlackFirePhotoFrame
                      name={p1.name}
                      avatarUrl={p1.avatarUrl ?? 'preset:dragon-crimson'}
                      avatarColor={p1.avatarColor || '#7F1D1D'}
                      isFounder
                      tier={resolveFounderBorderTier(p1)}
                      size="xs"
                      animationsEnabled={settings.animationsEnabled}
                      eager
                    />
                  ) : (
                    <PlayerAvatar
                      name={p1.name}
                      avatarUrl={p1.avatarUrl}
                      avatarColor={p1.avatarColor}
                      profileAccentColor={p1.profileAccentColor}
                      isFounder={false}
                      isVip={Boolean(p1.isVip)}
                      frameId={p1.appearance?.avatarFrame}
                      size="xs"
                    />
                  )
                )}
                {p1?.isFounder || p1?.isVip ? (
                  <TierPlayerName
                    name={p1.name}
                    tier={p1.isFounder ? 'founder' : 'vip'}
                    appearance={p1.appearance}
                    className="text-xs font-extrabold"
                  />
                ) : (
                  <strong
                    style={
                      p1?.profileAccentColor ? { color: p1.profileAccentColor } : undefined
                    }
                    className={p1?.connected ? 'text-[#1D63B8]' : 'text-[#5B6472]'}
                  >
                    {p1?.name || 'Player 1'}
                  </strong>
                )}
                {p1?.isFounder && <FounderBadge label={p1.founderBadge} size="xs" />}
                {p1?.isVip && !p1?.isFounder && (
                  <TierBadge tier="vip" label={p1.vipBadge} size="xs" compact />
                )}
              </span>
              {!isSoloMatch && (
                <>
                  <span>vs</span>
                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                    {p2 && !p2.isBot && (
                      p2.isFounder ? (
                        <BlackFirePhotoFrame
                          name={p2.name}
                          avatarUrl={p2.avatarUrl ?? 'preset:dragon-crimson'}
                          avatarColor={p2.avatarColor || '#7F1D1D'}
                          isFounder
                          tier={resolveFounderBorderTier(p2)}
                          size="xs"
                          animationsEnabled={settings.animationsEnabled}
                          eager
                        />
                      ) : (
                        <PlayerAvatar
                          name={p2.name}
                          avatarUrl={p2.avatarUrl}
                          avatarColor={p2.avatarColor}
                          profileAccentColor={p2.profileAccentColor}
                          isFounder={false}
                          isVip={Boolean(p2.isVip)}
                          frameId={p2.appearance?.avatarFrame}
                          size="xs"
                        />
                      )
                    )}
                    {p2 && (p2.isFounder || p2.isVip) ? (
                      <TierPlayerName
                        name={p2.name}
                        tier={p2.isFounder ? 'founder' : 'vip'}
                        appearance={p2.appearance}
                        className="text-xs font-extrabold"
                      />
                    ) : (
                      <strong
                        style={
                          p2?.profileAccentColor ? { color: p2.profileAccentColor } : undefined
                        }
                        className={p2 ? (p2.connected ? 'text-[#BE123C]' : 'text-[#5B6472]') : 'text-[#5B6472]'}
                      >
                        {p2 ? p2.name : 'Waiting for opponent...'}
                      </strong>
                    )}
                    {p2?.isFounder && <FounderBadge label={p2.founderBadge} size="xs" />}
                    {p2?.isVip && !p2?.isFounder && (
                      <TierBadge tier="vip" label={p2.vipBadge} size="xs" compact />
                    )}
                  </span>
                </>
              )}
              {isSoloMatch && <span>· Solo Session</span>}
              {!isNonMultiplayer && p2 && !p2.isBot && !p2.connected && (
                <span className="text-[#B4690E] font-semibold">· Opponent offline</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {p1 && (
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                if (p1?.isFounder || p2?.isFounder) {
                  setLocalBurstToken((n) => n + 1);
                  onTriggerFxEvent?.('identity_reveal');
                }
                setVersusOpen(true);
              }}
              className="paper-btn px-2.5 py-2 bg-[#FFFDF9]/35 hover:bg-[#FFFDF9]/60 text-[#1E242B] text-xs font-bold flex items-center gap-1 cursor-pointer min-h-[40px]"
              title="View Player Identity & Versus Card"
            >
              <Swords className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span>VS</span>
            </button>
          )}
          {isNonMultiplayer && onSwitchToOnline && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onSwitchToOnline();
              }}
              className="paper-btn px-3 py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Multiplayer</span>
            </button>
          )}
          {!isNonMultiplayer && onSwitchToOffline && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onSwitchToOffline();
              }}
              className="paper-btn px-3 py-2 bg-[#1E7F6B]/90 hover:bg-[#176455] text-[#FFFDF9] text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span>Play Offline</span>
            </button>
          )}
          {!isNonMultiplayer && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="paper-btn px-3 py-2 bg-[#FFFDF9]/26 hover:bg-[#FFFDF9]/42 text-xs font-mono font-bold text-[#1E242B] flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              title="Copy Room Code"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#1E7F6B]" /> : <Copy className="w-3.5 h-3.5 text-[#1D63B8]" />}
              <span>CODE: {room.code}</span>
            </button>
          )}

          {room.status === 'finished' && (
            <button
              type="button"
              onClick={onRematch}
              disabled={myRematchVoted}
              className="paper-btn px-3.5 py-2 bg-[#1D63B8] hover:bg-[#175197] disabled:opacity-60 text-[#FFFDF9] text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{myRematchVoted ? 'Waiting Rematch...' : 'Rematch'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="paper-btn px-3.5 py-2 bg-[#FFFDF9]/24 hover:bg-[#FFFDF9]/40 text-[#1E242B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <DoorOpen className="w-3.5 h-3.5 text-[#BE123C]" />
            <span>Leave</span>
          </button>
        </div>
      </div>

      {/* Direct P2P Live Connection Strip */}
      {p2pStatus && (
        <div
          className={`rounded-2xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
            p2pStatus.connectionState === 'connected'
              ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-950'
              : p2pStatus.connectionState === 'reconnecting'
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-950'
                : 'border-rose-400/60 bg-rose-500/15 text-rose-950'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {p2pStatus.connectionState === 'connected' ? (
              p2pStatus.mode === 'lan' || p2pStatus.candidateType === 'host' ? (
                <Wifi className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <Globe className="w-4 h-4 text-sky-700 shrink-0" />
              )
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-bold">
              Direct P2P ({p2pStatus.role === 'host' ? 'Host' : 'Guest'}) ·{' '}
              {p2pStatus.connectionState === 'connected'
                ? p2pStatus.candidateType === 'host' || p2pStatus.mode === 'lan'
                  ? 'Wi-Fi LAN'
                  : 'Internet Direct'
                : p2pStatus.connectionState === 'reconnecting'
                  ? 'Reconnecting…'
                  : 'Connection Lost'}
            </span>
            {p2pStatus.connectionState === 'connected' && p2pStatus.latencyMs !== null && (
              <span className="font-mono font-semibold opacity-80">
                {p2pStatus.latencyMs} ms
              </span>
            )}
            {p2pStatus.detail && p2pStatus.connectionState !== 'connected' && (
              <span className="opacity-90">· {p2pStatus.detail}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              p2pStatus.onOpenReconnect();
            }}
            className="paper-btn inline-flex items-center gap-1.5 rounded-lg bg-white/55 hover:bg-white/80 px-3 py-1 text-xs font-bold text-[#1E242B] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {p2pStatus.connectionState === 'connected' ? 'Reconnect Info' : 'Reconnect (QR / Code)'}
            </span>
          </button>
        </div>
      )}

      {/* Waiting Room Sheet with Pencil Drawing Indicator */}
      {room.status === 'waiting' && (
        <div className="paper-card bg-notebook-sheet p-8 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#DBEAFE] border-2 border-[#1E242B] flex items-center justify-center text-[#1D63B8]">
            <Users className="w-8 h-8" />
          </div>
          <h2 className="font-display text-3xl font-bold text-[#1E242B]">Waiting for Opponent to Join</h2>
          <p className="text-sm sm:text-base text-[#4F5965] max-w-md mx-auto">
            Share the room code below with a friend. As soon as they open your code, the game sheet begins automatically.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {p1 && (
              p1.isFounder ? (
                <FounderMatchCard
                  player={p1}
                  seatLabel="Host · Player 1"
                  animationsEnabled={settings.animationsEnabled}
                  burstToken={combinedBurstToken}
                  compact
                />
              ) : (
                <div className="paper-card-soft px-3.5 py-2 inline-flex items-center gap-2">
                  <PlayerAvatar
                    name={p1.name}
                    avatarUrl={p1.avatarUrl}
                    avatarColor={p1.avatarColor}
                    isFounder={false}
                    size="xs"
                  />
                  <span className="text-xs font-bold text-[#1E242B]">{p1.name}</span>
                </div>
              )
            )}
          </div>
          <div className="inline-flex flex-wrap items-center justify-center gap-3 px-4 sm:px-6 py-3.5 rounded-xl bg-[#FFFDF9]/28 backdrop-blur-[4px] border border-white/50 shadow-[0_4px_14px_rgba(30,36,43,0.06)] max-w-full">
            <span className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.2em] sm:tracking-[0.25em] text-[#1D63B8]">
              {room.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="paper-btn px-3 py-1.5 bg-[#1D63B8] text-[#FFFDF9] text-xs font-semibold cursor-pointer"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <PencilProgressIndicator label="Pencil ready for opponent..." />
        </div>
      )}

      {/* Finished Banner with Hand-Drawn Celebration & Fantasy VFX */}
      {room.status === 'finished' && (
        <div className="relative overflow-hidden paper-card p-4 sm:p-5 bg-[#FEF3C7]/28 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-paper-settle">
          {winnerSummary.outcome === 'win' && (
            <FantasyFxOverlay
              effect="victory-shower"
              animationsEnabled={settings.animationsEnabled}
              quality={settings.graphicsQuality}
            />
          )}
          {winnerSummary.outcome === 'draw' && (
            <FantasyFxOverlay
              effect="draw-shimmer"
              animationsEnabled={settings.animationsEnabled}
              quality={settings.graphicsQuality}
            />
          )}
          <div className="relative z-10 flex items-center gap-3">
            {winnerSummary.outcome === 'win' ? (
              <VictorySketchCelebration className="w-24 h-12 shrink-0" />
            ) : winnerSummary.outcome === 'draw' ? (
              <DrawSketchCelebration className="w-24 h-12 shrink-0" />
            ) : (
              <DefeatSketchEncouragement className="w-24 h-12 shrink-0" />
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-2xl font-bold text-[#1E242B]">{winnerSummary.title}</span>
                {((room.game && 'winnerSeat' in room.game.data && room.game.data.winnerSeat === 0 && p1?.isFounder) ||
                  (room.game && 'winnerSeat' in room.game.data && room.game.data.winnerSeat === 1 && p2?.isFounder)) && (
                  <FounderBadge size="xs" />
                )}
              </div>
              <div className="text-xs text-[#4F5965] flex flex-wrap items-center gap-1.5">
                <span>Score saved to your notebook history ledger.</span>
                {p1?.isFounder && (
                  <span className="inline-flex items-center gap-1">
                    <strong>{p1.name}</strong>
                    <FounderBadge label={p1.founderBadge} size="xs" compact />
                  </span>
                )}
                {p2?.isFounder && (
                  <span className="inline-flex items-center gap-1">
                    <strong>{p2.name}</strong>
                    <FounderBadge label={p2.founderBadge} size="xs" compact />
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onRematch}
            disabled={myRematchVoted}
            className="relative z-10 paper-btn fantasy-btn-glow px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] disabled:opacity-60 text-[#FFFDF9] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{myRematchVoted ? 'Voted for Rematch' : 'Play Rematch'}</span>
          </button>
        </div>
      )}

      {/* Active Game Sheet */}
      {room.status !== 'waiting' && room.game && (
        <div className="space-y-5">
          {founderFxActive && (
            <div
              className={`grid gap-2.5 ${
                room.players.filter((pl) => pl.isFounder && pl.founderEffectsEnabled !== false).length > 1
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              {room.players
                .filter((pl) => pl.isFounder && pl.founderEffectsEnabled !== false)
                .map((founderPlayer) => (
                  <FounderMatchCard
                    key={founderPlayer.id}
                    player={founderPlayer}
                    seatLabel={`Player ${founderPlayer.seat + 1}`}
                    animationsEnabled={settings.animationsEnabled}
                    burstToken={combinedBurstToken}
                    onSelect={() => {
                      setLocalBurstToken((n) => n + 1);
                      onTriggerFxEvent?.('founder_interact');
                    }}
                  />
                ))}
            </div>
          )}
          <div className={founderFxActive && room.game.gameId !== 'tictactoe' ? 'founder-aura-frame rounded-2xl border p-1.5 transition-shadow' : ''}>
          {room.game.gameId === 'tictactoe' && (
            <TicTacToeGame
              room={room}
              state={room.game.data}
              gameColors={settings.gameColors}
              founderEffectsEnabled={settings.founderEffectsEnabled !== false}
              animationsEnabled={settings.animationsEnabled}
              onAction={onAction}
            />
          )}
          {room.game.gameId === 'sixdigit' && (
            <SixDigitGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'memory' && (
            <MemoryGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === '2048' && (
            <Battle2048Game room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'rps' && (
            <RpsGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'movies' && (
            <MovieBattleGame room={room} state={room.game.data} onAction={onAction} />
          )}
          {room.game.gameId === 'bingo' && (
            <BingoGame room={room} state={room.game.data} onAction={onAction} />
          )}
          </div>

          {meta && (
            <details className="paper-card-soft px-4 py-3 text-xs sm:text-sm text-[#4F5965] leading-relaxed">
              <summary className="font-display text-sm sm:text-base font-bold text-[#1E242B] cursor-pointer select-none">
                Rules · {meta.title}
              </summary>
              <p className="mt-2">{meta.rules.join(' ')}</p>
            </details>
          )}
        </div>
      )}

      {versusOpen && p1 && (
        <TierVersusOverlay
          player1={roomPlayerToShowcase(p1)}
          player2={p2 ? roomPlayerToShowcase(p2) : null}
          gameTitle={meta?.title || room.gameId}
          animationsEnabled={settings.animationsEnabled}
          quality={settings.graphicsQuality}
          onDismiss={() => setVersusOpen(false)}
        />
      )}
    </div>
  );
});
