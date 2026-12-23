import type { GameId, RoomOptions } from '../../shared/types.ts';
import {
  analyzeGatheredCandidates,
  buildRtcConfiguration,
  explainConnectionFailure,
  extractCandidateLinesFromSdp,
  type IceCandidateType,
  type P2PIceDiagnostics,
  type P2PNetworkMode,
} from './p2pIce.ts';
import {
  decodeAnswerCode,
  decodeOfferCode,
  encodeAnswerCode,
  encodeOfferCode,
  isValidP2PMessage,
  type P2PAnswerPayload,
  type P2POfferPayload,
  type P2PPeerInfo,
  type P2PProtocolMessage,
} from './p2pSignal.ts';

export type P2PConnectionState =
  | 'idle'
  | 'gathering'
  | 'waiting-answer'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed'
  | 'closed';

export interface P2PTransportCallbacks {
  onStateChange?: (state: P2PConnectionState, detail?: string) => void;
  onMessage?: (msg: P2PProtocolMessage) => void;
  onDiagnostics?: (diagnostics: P2PIceDiagnostics) => void;
  onLatency?: (rttMs: number | null, candidateType: IceCandidateType | null) => void;
}

export interface CreateOfferParams {
  gameId: GameId;
  roomCode: string;
  reconnectKey: string;
  mode: P2PNetworkMode;
  options?: RoomOptions;
  hostPeer: P2PPeerInfo;
  isReconnect?: boolean;
}

const DATA_CHANNEL_LABEL = 'the-connect-dots-v1';
const ICE_GATHER_TIMEOUT_MS = 4500;
const DISCONNECT_GRACE_MS = 5500;
const HEARTBEAT_INTERVAL_MS = 4000;

export function isWebRTCSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.RTCPeerConnection === 'function'
  );
}

/**
 * Serverless WebRTC DataChannel transport.
 * Uses manual QR / copy-code signaling exchange — no signaling server, no TURN relay.
 */
export class P2PPeerTransport {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private callbacks: P2PTransportCallbacks;
  private state: P2PConnectionState = 'idle';
  private mode: P2PNetworkMode = 'internet';
  private diagnostics: P2PIceDiagnostics | null = null;
  private expectedRoomCode: string | null = null;
  private expectedReconnectKey: string | null = null;
  private gatheredCandidates: string[] = [];

  private disconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private pingSeq = 0;
  private pendingPings = new Map<number, number>();
  private closedManually = false;

  constructor(callbacks: P2PTransportCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getState(): P2PConnectionState {
    return this.state;
  }

  public getMode(): P2PNetworkMode {
    return this.mode;
  }

  public getDiagnostics(): P2PIceDiagnostics | null {
    return this.diagnostics;
  }

  private setState(next: P2PConnectionState, detail?: string): void {
    this.state = next;
    this.callbacks.onStateChange?.(next, detail);
  }

  private clearTimers(): void {
    if (this.disconnectTimer) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    if (this.connectTimeoutTimer) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.pendingPings.clear();
  }

  private createPeerConnection(mode: P2PNetworkMode): RTCPeerConnection {
    if (!isWebRTCSupported()) {
      throw new Error(
        'WebRTC DataChannels are not supported in this browser or WebView.'
      );
    }

    this.mode = mode;
    this.gatheredCandidates = [];
    const pc = new RTCPeerConnection(buildRtcConfiguration(mode));

    pc.onicecandidate = (event) => {
      if (event.candidate?.candidate) {
        this.gatheredCandidates.push(event.candidate.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.closedManually) return;
      const connState = pc.connectionState;
      if (connState === 'connected') {
        if (this.disconnectTimer) {
          clearTimeout(this.disconnectTimer);
          this.disconnectTimer = null;
        }
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        if (this.dc?.readyState === 'open' && this.state !== 'connected') {
          this.setState('connected');
          this.startHeartbeat();
          void this.pollCandidateStats();
        }
      } else if (connState === 'disconnected') {
        this.setState(
          'reconnecting',
          'Connection hiccup detected — attempting automatic direct recovery...'
        );
        if (!this.disconnectTimer) {
          this.disconnectTimer = setTimeout(() => {
            if (!this.closedManually && pc.connectionState !== 'connected') {
              this.stopHeartbeat();
              this.setState(
                'disconnected',
                explainConnectionFailure(this.diagnostics, this.mode)
              );
            }
          }, DISCONNECT_GRACE_MS);
        }
      } else if (connState === 'failed') {
        this.stopHeartbeat();
        if (this.disconnectTimer) {
          clearTimeout(this.disconnectTimer);
          this.disconnectTimer = null;
        }
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.setState(
          'failed',
          explainConnectionFailure(this.diagnostics, this.mode)
        );
      } else if (connState === 'closed' && !this.closedManually) {
        this.stopHeartbeat();
        this.setState('closed');
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.closedManually) return;
      if (pc.iceConnectionState === 'failed') {
        this.stopHeartbeat();
        if (this.disconnectTimer) {
          clearTimeout(this.disconnectTimer);
          this.disconnectTimer = null;
        }
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.setState(
          'failed',
          explainConnectionFailure(this.diagnostics, this.mode)
        );
      }
    };

    this.pc = pc;
    return pc;
  }

  private wireDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      if (this.closedManually) return;
      if (this.disconnectTimer) {
        clearTimeout(this.disconnectTimer);
        this.disconnectTimer = null;
      }
      if (this.connectTimeoutTimer) {
        clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      this.setState('connected');
      this.startHeartbeat();
      void this.pollCandidateStats();
    };

    dc.onclose = () => {
      if (this.closedManually) return;
      this.stopHeartbeat();
      if (this.state !== 'failed') {
        this.setState(
          'disconnected',
          'Direct peer channel closed. You can reconnect using fresh QR/copy codes.'
        );
      }
    };

    dc.onerror = () => {
      if (this.closedManually) return;
      if (this.state === 'connecting') {
        this.setState(
          'failed',
          explainConnectionFailure(this.diagnostics, this.mode)
        );
      }
    };

    dc.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!isValidP2PMessage(parsed)) return;

      if (parsed.type === 'ping') {
        this.send({ type: 'pong', id: parsed.id, ts: parsed.ts });
        return;
      }
      if (parsed.type === 'pong') {
        const sentAt = this.pendingPings.get(parsed.id);
        if (sentAt !== undefined) {
          this.pendingPings.delete(parsed.id);
          const rtt = Math.max(1, Math.round(Date.now() - sentAt));
          this.callbacks.onLatency?.(rtt, this.lastCandidateType);
        }
        return;
      }

      this.callbacks.onMessage?.(parsed);
    };
  }

  private lastCandidateType: IceCandidateType | null = null;

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.sendPing();
    this.heartbeatTimer = setInterval(() => this.sendPing(), HEARTBEAT_INTERVAL_MS);
    this.statsTimer = setInterval(() => void this.pollCandidateStats(), 6000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.pendingPings.clear();
  }

  private sendPing(): void {
    if (this.dc?.readyState !== 'open') return;
    this.pingSeq += 1;
    const id = this.pingSeq;
    const now = Date.now();
    this.pendingPings.set(id, now);
    // Prune stale pings
    if (this.pendingPings.size > 10) {
      const oldestKey = this.pendingPings.keys().next().value;
      if (oldestKey !== undefined) this.pendingPings.delete(oldestKey);
    }
    this.send({ type: 'ping', id, ts: now });
  }

  private async pollCandidateStats(): Promise<void> {
    if (!this.pc || this.closedManually) return;
    try {
      const report = await this.pc.getStats();
      let selectedPair: { localCandidateId?: string; currentRoundTripTime?: number } | null = null;
      const localCandidates = new Map<string, string>();

      report.forEach((stat) => {
        if (stat.type === 'local-candidate' && stat.id) {
          localCandidates.set(stat.id, String(stat.candidateType ?? 'unknown'));
        }
        if (stat.type === 'candidate-pair' && (stat.nominated || stat.state === 'succeeded')) {
          if (stat.selected || !selectedPair) {
            selectedPair = {
              localCandidateId: stat.localCandidateId,
              currentRoundTripTime: stat.currentRoundTripTime,
            };
          }
        }
      });

      if (selectedPair) {
        const pair = selectedPair as { localCandidateId?: string; currentRoundTripTime?: number };
        const rawType = pair.localCandidateId
          ? localCandidates.get(pair.localCandidateId)
          : undefined;
        const cType: IceCandidateType | null =
          rawType === 'host' ||
          rawType === 'srflx' ||
          rawType === 'prflx' ||
          rawType === 'relay'
            ? rawType
            : null;
        this.lastCandidateType = cType;
        const rttMs =
          typeof pair.currentRoundTripTime === 'number'
            ? Math.max(1, Math.round(pair.currentRoundTripTime * 1000))
            : null;
        if (rttMs !== null || cType !== null) {
          this.callbacks.onLatency?.(rttMs, cType);
        }
      }
    } catch {
      // Some older WebViews restrict getStats fields; ignore gracefully.
    }
  }

  private waitForIceGathering(pc: RTCPeerConnection, mode: P2PNetworkMode): Promise<void> {
    if (pc.iceGatheringState === 'complete') {
      return Promise.resolve();
    }
    const timeoutMs = mode === 'lan' ? 2200 : ICE_GATHER_TIMEOUT_MS;
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') {
          finish();
        }
      };
      const timer = setTimeout(finish, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onState);
    });
  }

  private updateDiagnostics(sdp: string, mode: P2PNetworkMode): P2PIceDiagnostics {
    const sdpCandidates = extractCandidateLinesFromSdp(sdp);
    const merged = Array.from(new Set([...this.gatheredCandidates, ...sdpCandidates]));
    const diag = analyzeGatheredCandidates(merged, mode);
    this.diagnostics = diag;
    this.callbacks.onDiagnostics?.(diag);
    return diag;
  }

  private startConnectTimeout(): void {
    if (this.connectTimeoutTimer) clearTimeout(this.connectTimeoutTimer);
    this.connectTimeoutTimer = setTimeout(() => {
      if (!this.closedManually && this.dc?.readyState !== 'open') {
        this.setState(
          'failed',
          explainConnectionFailure(this.diagnostics, this.mode)
        );
      }
    }, 18_000);
  }

  public async createOffer(
    params: CreateOfferParams
  ): Promise<{ code: string; diagnostics: P2PIceDiagnostics; offer: P2POfferPayload }> {
    this.close();
    this.closedManually = false;
    this.expectedRoomCode = params.roomCode.toUpperCase();
    this.expectedReconnectKey = params.reconnectKey;

    this.setState('gathering', 'Collecting direct network routes...');
    const pc = this.createPeerConnection(params.mode);

    const dc = pc.createDataChannel(DATA_CHANNEL_LABEL, {
      ordered: true,
    });
    this.wireDataChannel(dc);

    let offerDesc: RTCSessionDescriptionInit;
    try {
      offerDesc = await pc.createOffer();
      await pc.setLocalDescription(offerDesc);
      await this.waitForIceGathering(pc, params.mode);
    } catch (err) {
      this.close();
      const message = err instanceof Error ? err.message : 'Failed to create WebRTC invite offer.';
      this.setState('failed', message);
      throw err;
    }

    const localSdp = pc.localDescription?.sdp ?? offerDesc.sdp ?? '';
    const diagnostics = this.updateDiagnostics(localSdp, params.mode);

    const payload: P2POfferPayload = {
      v: 1,
      t: 'offer',
      s: localSdp,
      r: params.roomCode.toUpperCase(),
      k: params.reconnectKey,
      g: params.gameId,
      m: params.mode,
      o: params.options,
      p: params.hostPeer,
      ...(params.isReconnect ? { rc: true } : {}),
      ts: Date.now(),
    };

    const code = encodeOfferCode(payload);
    this.setState('waiting-answer', 'Share your QR or Invite code with your friend.');
    return { code, diagnostics, offer: payload };
  }

  public async applyAnswer(
    answerCode: string
  ): Promise<{ ok: true; answer: P2PAnswerPayload } | { ok: false; error: string }> {
    if (!this.pc || this.closedManually) {
      return {
        ok: false,
        error: 'Create an Invite Offer first before applying a Reply Answer code.',
      };
    }
    const decoded = decodeAnswerCode(answerCode, {
      roomCode: this.expectedRoomCode ?? undefined,
      reconnectKey: this.expectedReconnectKey ?? undefined,
    });
    if (!decoded.ok) {
      return decoded;
    }

    try {
      this.setState('connecting', 'Establishing direct peer-to-peer connection...');
      await this.pc.setRemoteDescription({
        type: 'answer',
        sdp: decoded.payload.s,
      });
      this.startConnectTimeout();
      return { ok: true, answer: decoded.payload };
    } catch (err) {
      const msg =
        err instanceof Error
          ? `Could not apply Answer code: ${err.message}`
          : 'Could not apply Answer code. Make sure it matches your latest Invite.';
      this.setState('failed', msg);
      return { ok: false, error: msg };
    }
  }

  public async acceptOffer(
    offerCode: string,
    guestPeer: P2PPeerInfo
  ): Promise<
    | { ok: true; code: string; offer: P2POfferPayload; diagnostics: P2PIceDiagnostics }
    | { ok: false; error: string }
  > {
    const decoded = decodeOfferCode(offerCode);
    if (!decoded.ok) {
      return decoded;
    }
    const offer = decoded.payload;

    this.close();
    this.closedManually = false;
    this.expectedRoomCode = offer.r;
    this.expectedReconnectKey = offer.k;

    try {
      this.setState('gathering', 'Generating Reply Answer and checking network...');
      const pc = this.createPeerConnection(offer.m);

      pc.ondatachannel = (event) => {
        if (event.channel) {
          this.wireDataChannel(event.channel);
        }
      };

      await pc.setRemoteDescription({ type: 'offer', sdp: offer.s });
      const answerDesc = await pc.createAnswer();
      await pc.setLocalDescription(answerDesc);
      await this.waitForIceGathering(pc, offer.m);

      const localSdp = pc.localDescription?.sdp ?? answerDesc.sdp ?? '';
      const diagnostics = this.updateDiagnostics(localSdp, offer.m);

      const answerPayload: P2PAnswerPayload = {
        v: 1,
        t: 'answer',
        s: localSdp,
        r: offer.r,
        k: offer.k,
        p: guestPeer,
        ts: Date.now(),
      };

      const code = encodeAnswerCode(answerPayload);
      this.setState(
        'connecting',
        'Send your Reply QR or Answer code back to the Host to finish connecting.'
      );
      this.startConnectTimeout();
      return { ok: true, code, offer, diagnostics };
    } catch (err) {
      const msg =
        err instanceof Error
          ? `Could not accept Invite: ${err.message}`
          : 'Could not accept Invite Offer code.';
      this.setState('failed', msg);
      return { ok: false, error: msg };
    }
  }

  public send(msg: P2PProtocolMessage): boolean {
    if (!this.dc || this.dc.readyState !== 'open') return false;
    try {
      this.dc.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  public checkConnectionHealth(): 'connected' | 'recovering' | 'disconnected' | 'idle' {
    if (!this.pc || this.closedManually) return 'idle';
    const dcOpen = this.dc?.readyState === 'open';
    const pcState = this.pc.connectionState;
    const iceState = this.pc.iceConnectionState;
    if (
      dcOpen &&
      (pcState === 'connected' ||
        (!pcState && (iceState === 'connected' || iceState === 'completed')))
    ) {
      this.sendPing();
      return 'connected';
    }
    if (pcState === 'connecting' || pcState === 'disconnected' || iceState === 'disconnected') {
      this.setState(
        'reconnecting',
        'App resumed — checking direct connection with your friend...'
      );
      return 'recovering';
    }
    if (pcState === 'failed' || pcState === 'closed' || iceState === 'failed' || !dcOpen) {
      this.setState(
        'disconnected',
        'Connection dropped while in the background. Tap Reconnect to resume your live match.'
      );
      return 'disconnected';
    }
    return 'idle';
  }

  public close(): void {
    this.closedManually = true;
    this.clearTimers();
    if (this.dc) {
      try {
        this.dc.onopen = null;
        this.dc.onclose = null;
        this.dc.onerror = null;
        this.dc.onmessage = null;
        this.dc.close();
      } catch {
        // Ignore close errors
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.onicecandidate = null;
        this.pc.onconnectionstatechange = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.ondatachannel = null;
        this.pc.close();
      } catch {
        // Ignore close errors
      }
      this.pc = null;
    }
    this.state = 'idle';
  }
}
