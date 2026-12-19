import { ShieldCheck } from 'lucide-react';
import type { GameId } from '../../shared/types.ts';
import { P2PConnectPanel, type P2PHostOfferRequest } from './P2PConnectPanel.tsx';
import type { P2PIceDiagnostics } from '../utils/p2pIce.ts';
import type { P2POfferPayload, P2PPeerInfo } from '../utils/p2pSignal.ts';
import type { P2PConnectionState } from '../utils/p2pTransport.ts';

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

interface RoomsViewProps {
  p2p: RoomsP2PBridge;
}

export function RoomsView({ p2p }: RoomsViewProps) {
  return (
    <div className="space-y-4 animate-paper-settle max-w-2xl mx-auto">
      <div className="paper-card-soft px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#3B4452]">
        <ShieldCheck className="w-4 h-4 text-[#1E7F6B] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#1E242B]">Direct Serverless WebRTC • Real Players Only:</strong> Connect two devices directly with QR codes or copy/share invitation codes over Wi-Fi LAN or the internet — no private game server required. For Offline Pass &amp; Play or DotBot AI, open any game from the <strong>Games</strong> tab.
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
    </div>
  );
}
