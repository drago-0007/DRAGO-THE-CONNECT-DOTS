import LZString from 'lz-string';
import {
  GAME_CATALOG,
  type DotsSize,
  type GameId,
  type RoomOptions,
  type RoomViewState,
  type TierAppearanceConfig,
} from '../../shared/types.ts';
import type { P2PNetworkMode } from './p2pIce.ts';
import { sanitizeAppearanceForTier } from './tierIdentity.ts';

export const OFFER_PREFIX = 'DCO1:';
export const ANSWER_PREFIX = 'DCA1:';
export const MAX_SIGNAL_CODE_LENGTH = 24_000;
export const MAX_PEER_NAME_LENGTH = 28;
export const MAX_ACTION_JSON_LENGTH = 4_096;

export const MAX_PEER_AVATAR_DATA_URL_LENGTH = 36_000;

export interface P2PPeerInfo {
  id: string;
  name: string;
  avatarColor: string;
  avatarUrl?: string | null;
  profileAccentColor?: string | null;
  isVip?: boolean;
  vipBadge?: string | null;
  isFounder?: boolean;
  founderBadge?: string | null;
  founderEffectsEnabled?: boolean;
  appearance?: TierAppearanceConfig | null;
}

export interface P2POfferPayload {
  v: 1;
  t: 'offer';
  s: string; // SDP offer
  r: string; // Room code (6 chars)
  k: string; // Reconnect/session matching key
  g: GameId;
  m: P2PNetworkMode;
  o?: RoomOptions;
  p: P2PPeerInfo;
  rc?: boolean; // true when reconnecting an existing match
  ts: number;
}

export interface P2PAnswerPayload {
  v: 1;
  t: 'answer';
  s: string; // SDP answer
  r: string; // Must match offer room code
  k: string; // Must match offer reconnect key
  p: P2PPeerInfo;
  ts: number;
}

export type P2PProtocolMessage =
  | { type: 'hello'; peer: P2PPeerInfo; reconnectKey: string }
  | { type: 'action'; actionType: string; data: Record<string, unknown>; actionId?: string }
  | { type: 'rematch' }
  | { type: 'leave' }
  | { type: 'state:request'; lastSeq: number }
  | { type: 'state:sync'; seq: number; room: RoomViewState }
  | { type: 'error'; message: string }
  | { type: 'ping'; id: number; ts: number }
  | { type: 'pong'; id: number; ts: number };

const VALID_GAME_IDS = new Set<string>(GAME_CATALOG.map((g) => g.id));
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ROOM_CODE_RE = /^[A-Z0-9]{4,10}$/;
const RECONNECT_KEY_RE = /^[a-zA-Z0-9_-]{6,48}$/;

export function sanitizePeerName(raw: unknown, fallback = 'Player'): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, MAX_PEER_NAME_LENGTH);
  return cleaned || fallback;
}

export function sanitizePeerColor(raw: unknown, fallback = '#1D63B8'): string {
  const str = String(raw ?? '').trim();
  return HEX_COLOR_RE.test(str) ? str : fallback;
}

export function sanitizePeerId(raw: unknown, fallback = 'peer-unknown'): string {
  const str = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return str.length >= 4 ? str : fallback;
}

export const SIX_DIGIT_ROOM_CODE_RE = /^\d{6}$/;

export function isValidSixDigitRoomCode(value: unknown): value is string {
  return SIX_DIGIT_ROOM_CODE_RE.test(String(value ?? '').trim());
}

export function generateP2PRoomCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
  }
  return String(100000 + Math.floor(Math.random() * 900000));
}

export function generateReconnectKey(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(12);
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length; i++) {
      out += chars[buf[i] % chars.length];
    }
    return out;
  }
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sanitizeRoomOptions(raw: unknown): RoomOptions {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const opts: RoomOptions = {};
  if (
    obj.dotsSize === 50 ||
    obj.dotsSize === 100 ||
    obj.dotsSize === 150 ||
    obj.dotsSize === 200 ||
    obj.dotsSize === 250 ||
    obj.dotsSize === 300
  ) {
    opts.dotsSize = obj.dotsSize as DotsSize;
  }
  if (obj.playerCount === 2 || obj.playerCount === 3 || obj.playerCount === 4) {
    opts.playerCount = obj.playerCount;
  }
  if (obj.memorySize === 16 || obj.memorySize === 24) {
    opts.memorySize = obj.memorySize;
  }
  return opts;
}

export function sanitizePeerAvatarUrl(raw: unknown, allowDataUrl = true): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('preset:') && trimmed.length <= 48) return trimmed;
  if (trimmed.startsWith('https://') && trimmed.length <= 512) return trimmed;
  if (
    allowDataUrl &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= MAX_PEER_AVATAR_DATA_URL_LENGTH
  ) {
    return trimmed;
  }
  return null;
}

function validatePeerInfo(raw: unknown, allowDataUrl = true): P2PPeerInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return null;
  const accentRaw = typeof obj.profileAccentColor === 'string' ? obj.profileAccentColor.trim() : '';
  const profileAccentColor = HEX_COLOR_RE.test(accentRaw) ? accentRaw : null;
  const avatarUrl = sanitizePeerAvatarUrl(obj.avatarUrl, allowDataUrl);
  const isVip = obj.isVip === true;
  const vipBadge =
    isVip && typeof obj.vipBadge === 'string'
      ? obj.vipBadge.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 48) || null
      : null;
  const founderEffectsEnabled =
    typeof obj.founderEffectsEnabled === 'boolean' ? obj.founderEffectsEnabled : undefined;
  // Remote peers over P2P can never self-claim Founder cosmetics.
  const appearance = obj.appearance
    ? sanitizeAppearanceForTier(obj.appearance as Partial<TierAppearanceConfig>, isVip ? 'vip' : 'player')
    : undefined;
  return {
    id: sanitizePeerId(obj.id),
    name: sanitizePeerName(obj.name),
    avatarColor: sanitizePeerColor(obj.avatarColor),
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(profileAccentColor ? { profileAccentColor } : {}),
    ...(isVip ? { isVip: true, ...(vipBadge ? { vipBadge } : {}) } : {}),
    ...(founderEffectsEnabled !== undefined ? { founderEffectsEnabled } : {}),
    ...(appearance ? { appearance } : {}),
  };
}

function buildCompactQrPeer(peer: P2PPeerInfo): P2PPeerInfo {
  const avatarUrl = sanitizePeerAvatarUrl(peer.avatarUrl, false);
  const accentRaw = typeof peer.profileAccentColor === 'string' ? peer.profileAccentColor.trim() : '';
  const profileAccentColor = HEX_COLOR_RE.test(accentRaw) ? accentRaw : null;
  return {
    id: sanitizePeerId(peer.id),
    name: sanitizePeerName(peer.name),
    avatarColor: sanitizePeerColor(peer.avatarColor),
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(profileAccentColor ? { profileAccentColor } : {}),
    ...(peer.isVip ? { isVip: true } : {}),
  };
}

function isValidSdp(sdp: unknown): sdp is string {
  if (typeof sdp !== 'string') return false;
  const trimmed = sdp.trim();
  if (trimmed.length < 20 || trimmed.length > 20_000) return false;
  return trimmed.includes('v=0') && trimmed.includes('m=');
}

/**
 * Trim unnecessary SDP lines (e.g., unused codecs? No — keep full ICE/DTLS/SCTP integrity
 * so Safari/Android WebView/Chrome stay 100% compatible). Only normalize line endings.
 */
export function compactSdpForQr(sdp: string): string {
  return sdp
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\r\n') + '\r\n';
}

export function encodeOfferCode(payload: P2POfferPayload): string {
  const sanitized: P2POfferPayload = {
    v: 1,
    t: 'offer',
    s: compactSdpForQr(payload.s),
    r: payload.r.toUpperCase(),
    k: payload.k,
    g: payload.g,
    m: payload.m === 'lan' ? 'lan' : 'internet',
    o: sanitizeRoomOptions(payload.o),
    p: buildCompactQrPeer(payload.p),
    ...(payload.rc ? { rc: true } : {}),
    ts: Number.isFinite(payload.ts) ? payload.ts : Date.now(),
  };
  const json = JSON.stringify(sanitized);
  const compressed = LZString.compressToEncodedURIComponent(json);
  return `${OFFER_PREFIX}${compressed}`;
}

export function decodeOfferCode(
  raw: string
): { ok: true; payload: P2POfferPayload } | { ok: false; error: string } {
  const cleaned = String(raw ?? '').trim().replace(/\s+/g, '');
  if (!cleaned) {
    return { ok: false, error: 'Paste or scan an Invite Offer code first.' };
  }
  if (cleaned.length > MAX_SIGNAL_CODE_LENGTH) {
    return { ok: false, error: 'Invite code is unexpectedly large or corrupted.' };
  }
  if (!cleaned.startsWith(OFFER_PREFIX)) {
    if (cleaned.startsWith(ANSWER_PREFIX)) {
      return {
        ok: false,
        error: 'That looks like a Reply Answer code (DCA1:). Switch to Host Match to paste it.',
      };
    }
    return {
      ok: false,
      error: 'Invalid Invite Offer code. Expected a code starting with DCO1:.',
    };
  }

  let parsed: unknown;
  try {
    const body = cleaned.slice(OFFER_PREFIX.length);
    const json = LZString.decompressFromEncodedURIComponent(body);
    if (!json) {
      return { ok: false, error: 'Could not decompress Invite code. It may be truncated.' };
    }
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Invite code is malformed or incomplete.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invite code payload is invalid.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1 || obj.t !== 'offer') {
    return { ok: false, error: 'Unsupported Invite code version or type.' };
  }
  if (!isValidSdp(obj.s)) {
    return { ok: false, error: 'Invite code is missing a valid WebRTC session offer.' };
  }
  const roomCode = String(obj.r ?? '').toUpperCase();
  if (!ROOM_CODE_RE.test(roomCode)) {
    return { ok: false, error: 'Invite code contains an invalid room code.' };
  }
  const reconnectKey = String(obj.k ?? '');
  if (!RECONNECT_KEY_RE.test(reconnectKey)) {
    return { ok: false, error: 'Invite code contains an invalid session key.' };
  }
  const gameId = String(obj.g ?? '');
  if (!VALID_GAME_IDS.has(gameId)) {
    return { ok: false, error: 'Invite code specifies an unknown game.' };
  }
  const mode: P2PNetworkMode = obj.m === 'lan' ? 'lan' : obj.m === 'internet' ? 'internet' : 'internet';
  const peer = validatePeerInfo(obj.p, false);
  if (!peer) {
    return { ok: false, error: 'Invite code is missing host player info.' };
  }

  return {
    ok: true,
    payload: {
      v: 1,
      t: 'offer',
      s: compactSdpForQr(obj.s),
      r: roomCode,
      k: reconnectKey,
      g: gameId as GameId,
      m: mode,
      o: sanitizeRoomOptions(obj.o),
      p: peer,
      ...(obj.rc === true ? { rc: true } : {}),
      ts: Number(obj.ts || Date.now()),
    },
  };
}

export function encodeAnswerCode(payload: P2PAnswerPayload): string {
  const sanitized: P2PAnswerPayload = {
    v: 1,
    t: 'answer',
    s: compactSdpForQr(payload.s),
    r: payload.r.toUpperCase(),
    k: payload.k,
    p: buildCompactQrPeer(payload.p),
    ts: Number.isFinite(payload.ts) ? payload.ts : Date.now(),
  };
  const json = JSON.stringify(sanitized);
  const compressed = LZString.compressToEncodedURIComponent(json);
  return `${ANSWER_PREFIX}${compressed}`;
}

export function decodeAnswerCode(
  raw: string,
  expected?: { roomCode?: string; reconnectKey?: string }
): { ok: true; payload: P2PAnswerPayload } | { ok: false; error: string } {
  const cleaned = String(raw ?? '').trim().replace(/\s+/g, '');
  if (!cleaned) {
    return { ok: false, error: 'Paste or scan the Guest Reply Answer code first.' };
  }
  if (cleaned.length > MAX_SIGNAL_CODE_LENGTH) {
    return { ok: false, error: 'Answer code is unexpectedly large or corrupted.' };
  }
  if (!cleaned.startsWith(ANSWER_PREFIX)) {
    if (cleaned.startsWith(OFFER_PREFIX)) {
      return {
        ok: false,
        error: 'That is a Host Invite code (DCO1:). Ask your friend to send back their DCA1: Reply code.',
      };
    }
    return {
      ok: false,
      error: 'Invalid Reply Answer code. Expected a code starting with DCA1:.',
    };
  }

  let parsed: unknown;
  try {
    const body = cleaned.slice(ANSWER_PREFIX.length);
    const json = LZString.decompressFromEncodedURIComponent(body);
    if (!json) {
      return { ok: false, error: 'Could not decompress Answer code. It may be truncated.' };
    }
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Answer code is malformed or incomplete.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Answer code payload is invalid.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1 || obj.t !== 'answer') {
    return { ok: false, error: 'Unsupported Answer code version or type.' };
  }
  if (!isValidSdp(obj.s)) {
    return { ok: false, error: 'Answer code is missing a valid WebRTC session answer.' };
  }
  const roomCode = String(obj.r ?? '').toUpperCase();
  if (!ROOM_CODE_RE.test(roomCode)) {
    return { ok: false, error: 'Answer code contains an invalid room code.' };
  }
  const reconnectKey = String(obj.k ?? '');
  if (!RECONNECT_KEY_RE.test(reconnectKey)) {
    return { ok: false, error: 'Answer code contains an invalid session key.' };
  }

  if (expected?.roomCode && roomCode !== expected.roomCode.toUpperCase()) {
    return {
      ok: false,
      error: `Room code mismatch: Answer is for ${roomCode}, but your Invite is ${expected.roomCode.toUpperCase()}.`,
    };
  }
  if (expected?.reconnectKey && reconnectKey !== expected.reconnectKey) {
    return {
      ok: false,
      error: 'Answer code does not match this Invite session. Generate a fresh Answer from the latest Offer.',
    };
  }

  const peer = validatePeerInfo(obj.p, false);
  if (!peer) {
    return { ok: false, error: 'Answer code is missing guest player info.' };
  }

  return {
    ok: true,
    payload: {
      v: 1,
      t: 'answer',
      s: compactSdpForQr(obj.s),
      r: roomCode,
      k: reconnectKey,
      p: peer,
      ts: Number(obj.ts || Date.now()),
    },
  };
}

export function isValidP2PMessage(raw: unknown): raw is P2PProtocolMessage {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  switch (obj.type) {
    case 'hello':
      return Boolean(validatePeerInfo(obj.peer)) && typeof obj.reconnectKey === 'string';
    case 'action': {
      if (typeof obj.actionType !== 'string' || !obj.actionType || obj.actionType.length > 32) {
        return false;
      }
      if (obj.actionId !== undefined && (typeof obj.actionId !== 'string' || obj.actionId.length > 64)) {
        return false;
      }
      if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
        return false;
      }
      try {
        return JSON.stringify(obj.data).length <= MAX_ACTION_JSON_LENGTH;
      } catch {
        return false;
      }
    }
    case 'rematch':
    case 'leave':
      return true;
    case 'state:request':
      return Number.isFinite(Number(obj.lastSeq));
    case 'state:sync':
      return Number.isFinite(Number(obj.seq)) && Boolean(obj.room) && typeof obj.room === 'object';
    case 'error':
      return typeof obj.message === 'string' && obj.message.length <= 300;
    case 'ping':
    case 'pong':
      return Number.isFinite(Number(obj.id)) && Number.isFinite(Number(obj.ts));
    default:
      return false;
  }
}
