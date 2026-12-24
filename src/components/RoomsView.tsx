import { useState } from 'react';
import { Radio, ShieldCheck, Wifi } from 'lucide-react';
import type {
  DotsPlayerCount,
  DotsSize,
  GameId,
  OnlinePlayerSummary,
  RoomOptions,
  RoomSummary,
  RoomViewState,
} from '../../shared/types.ts';
import { P2PConnectPanel, type P2PHostOfferRequest } from './P2PConnectPanel.tsx';
import { ServerRoomsPanel } from './ServerRoomsPanel.tsx';
import type { P2PIceDiagnostics } from '../utils/p2pIce.ts';
import type { P2POfferPayload, P2PPeerInfo } from '../utils/p2pSignal.ts';
import type { P2PConnectionState } from '../utils/p2pTransport.ts';
import type { SocketConnectionState } from '../utils/socketClient.ts';
import { soundEngine } from '../utils/sound.ts';

export interface RoomsP2PBridge {
  localPeer: P2PPeerInfo;
  connectionState: P2PConnectionState;
  connectionDetail: string | null;
  diagnostics: P2PIceDiagnostics | null;
  defaultGameId?: GameId;
  onCreateOffer: (
    req: P2PHostOfferRequest
  ) => Promise<{ ok: true; code: string; diagnostics: P2PIceDiagnostics } | { ok: false; error: string }>;
  onApplyAnswer: (answerCode: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onAcceptOffer: (
    offerCode: string
  ) => Promise<
    | { ok: true; code: string; offer: P2POfferPayload; diagnostics: P2PIceDiagnostics }
    | { ok: false; error: string }
  >;
  onCancel?: () => void;
}

export interface RoomsServerBridge {
  connectionState: SocketConnectionState;
  connectionDetail: string | null;
  activeRoom: RoomViewState | null;
  openRooms: RoomSummary[];
  onlinePlayers: OnlinePlayerSummary[];
  myPlayerId: string;
  defaultGameId?: GameId;
  defaultPlayerCount?: DotsPlayerCount;
  defaultDotsSize?: DotsSize;
  matchmakingActive: boolean;
  onConnect: () => void;
  onRetry?: () => void;
  onCreateRoom: (gameId: GameId, options: RoomOptions) => Promise<{ ok: true; code: string } | { ok: false; error: string }>;
  onJoinRoom: (code: string) => Promise<{ ok: true; code: string } | { ok: false; error: string }>;
  onToggleReady?: (ready?: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
  onStartRoom: () => Promise<{ ok: true } | { ok: false; error: string }>;
  onLeaveRoom: () => void;
  onQuickMatch: (gameId: GameId, options: RoomOptions) => Promise<{ ok: true; waiting?: boolean } | { ok: false; error: string }>;
  onCancelMatchmaking: () => void;
}

interface RoomsViewProps {
  p2p: RoomsP2PBridge;
  server?: RoomsServerBridge;
  initialMode?: 'server' | 'p2p';
}

export function RoomsView({ p2p, server, initialMode = 'server' }: RoomsViewProps) {
  const [mode, setMode] = useState<'server' | 'p2p'>(server ? initialMode : 'p2p');
  const activeMode = server ? mode : 'p2p';

  return (
    <div className="space-y-4 animate-paper-settle max-w-2xl mx-auto">
      {server && (
        <div className="space-y-2">
          <div
            className="paper-card grid grid-cols-2 gap-2 p-1.5"
            role="tablist"
            aria-label="Multiplayer transport mode"
          >
            <button
              type="button"
              role="tab"
              data-glass-surface="approved"
              data-glass-profile="nav-button"
              aria-selected={activeMode === 'server'}
              onClick={() => {
                soundEngine.playOptionSelect();
                setMode('server');
              }}
              className={`relative overflow-hidden min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                activeMode === 'server'
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#1D63B8] text-white border border-white/50 shadow-sm'
                  : 'text-[#3B4452] hover:text-[#1E242B] hover:bg-[#FFFDF9]/45 border border-transparent'
              }`}
            >
              <Radio className="relative z-10 w-4 h-4 shrink-0" />
              <span className="relative z-10">Online Rooms (2–4P)</span>
            </button>
            <button
              type="button"
              role="tab"
              data-glass-surface="approved"
              data-glass-profile="nav-button"
              aria-selected={activeMode === 'p2p'}
              onClick={() => {
                soundEngine.playOptionSelect();
                setMode('p2p');
              }}
              className={`relative overflow-hidden min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                activeMode === 'p2p'
                  ? 'bg-[#1D63B8] text-white border border-white/50 shadow-sm'
                  : 'text-[#3B4452] hover:text-[#1E242B] hover:bg-[#FFFDF9]/45 border border-transparent'
              }`}
            >
              <Wifi className="relative z-10 w-4 h-4 shrink-0" />
              <span className="relative z-10">Direct P2P (LAN Fallback)</span>
            </button>
          </div>
          <p className="text-[11px] sm:text-xs text-center text-[#3B4452] px-2 font-medium">
            Use <strong className="text-[#7C3AED]">Online Rooms</strong> for reliable 2–4P play across Wi-Fi and mobile data. <strong className="text-[#1D63B8]">Direct P2P</strong> is an optional 2P no-server LAN fallback.
          </p>
        </div>
      )}

      {activeMode === 'server' && server ? (
        <ServerRoomsPanel
          connectionState={server.connectionState}
          connectionDetail={server.connectionDetail}
          activeRoom={server.activeRoom}
          openRooms={server.openRooms}
          onlinePlayers={server.onlinePlayers}
          myPlayerId={server.myPlayerId}
          defaultGameId={server.defaultGameId ?? p2p.defaultGameId}
          defaultPlayerCount={server.defaultPlayerCount}
          defaultDotsSize={server.defaultDotsSize}
          matchmakingActive={server.matchmakingActive}
          onConnect={server.onConnect}
          onRetry={server.onRetry}
          onCreateRoom={server.onCreateRoom}
          onJoinRoom={server.onJoinRoom}
          onToggleReady={server.onToggleReady}
          onStartRoom={server.onStartRoom}
          onLeaveRoom={server.onLeaveRoom}
          onQuickMatch={server.onQuickMatch}
          onCancelMatchmaking={server.onCancelMatchmaking}
        />
      ) : (
        <>
          <div className="paper-card-soft px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#3B4452]">
            <ShieldCheck className="w-4 h-4 text-[#1E7F6B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[#1E242B]">Optional Direct WebRTC Fallback • 2P Only:</strong> Connect two nearby devices directly over Wi-Fi LAN with QR codes or copy/share offer codes when no server is reachable. For mobile data or 3–4 players, switch back to <strong>Online Rooms</strong>.
            </p>
          </div>

          <P2PConnectPanel
            localPeer={p2p.localPeer}
            connectionState={p2p.connectionState}
            connectionDetail={p2p.connectionDetail}
            diagnostics={p2p.diagnostics}
            defaultGameId={p2p.defaultGameId}
            onCreateOffer={p2p.onCreateOffer}
            onApplyAnswer={p2p.onApplyAnswer}
            onAcceptOffer={p2p.onAcceptOffer}
            onCancel={p2p.onCancel}
          />
        </>
      )}
    </div>
  );
}
