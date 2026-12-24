import crypto from 'node:crypto';
import type { AccountRole, PlayerProfile } from '../shared/types.ts';
import { FOUNDER_BADGE_LABEL } from '../shared/types.ts';

export const SERVER_FOUNDER_BRAND = 'DEMON CASTLE';
export const SERVER_FOUNDER_BADGE = FOUNDER_BADGE_LABEL;
export const SERVER_FOUNDER_DEFAULT_NAME = 'DRAGO';
export const SERVER_FOUNDER_DEFAULT_INSTAGRAM = '@itzzzz_me_drago_game_lover_7';
export const SERVER_FOUNDER_DEFAULT_INSTAGRAM_URL =
  'https://www.instagram.com/itzzzz_me_drago_game_lover_7/';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const ephemeralSigningKey = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  return configured.length >= 16 ? configured : ephemeralSigningKey;
}

export function getConfiguredFounderEmail(): string {
  return (process.env.FOUNDER_EMAIL || 'rithishraj2432009@gmail.com').trim().toLowerCase();
}

export function getConfiguredFounderClaimSecret(): string {
  return (process.env.FOUNDER_CLAIM_SECRET || '').trim();
}

export function isValidEmail(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const clean = raw.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isFounderEmailMatch(candidateEmail: string): boolean {
  const a = Buffer.from(normalizeEmail(candidateEmail), 'utf8');
  const b = Buffer.from(getConfiguredFounderEmail(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyClaimSecretIfConfigured(providedSecret?: string): boolean {
  const configured = getConfiguredFounderClaimSecret();
  if (!configured) return true;
  if (typeof providedSecret !== 'string' || !providedSecret) return false;
  const a = Buffer.from(providedSecret, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash?: string | null): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface SessionTokenPayload {
  sub: string;
  userId: string;
  role: AccountRole;
  isFounder: boolean;
  iat: number;
  exp: number;
}

export function issueSessionToken(profile: PlayerProfile): string {
  const now = Date.now();
  const payload: SessionTokenPayload = {
    sub: profile.id,
    userId: profile.userId || profile.id,
    role: profile.accountRole === 'founder' && profile.isFounder ? 'founder' : 'player',
    isFounder: Boolean(profile.isFounder && profile.accountRole === 'founder'),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const raw = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

const FORBIDDEN_PRIVILEGE_FIELDS = new Set([
  'role',
  'accountRole',
  'account_role',
  'isFounder',
  'is_founder',
  'founderBadge',
  'founder_badge',
  'founderAssignedAt',
  'founder_assigned_at',
  'verifiedEmail',
  'verified_email',
  'authProvider',
  'auth_provider',
  'isGuest',
  'is_guest',
  'userId',
  'user_id',
  'passwordHash',
  'password_hash',
  'isVip',
  'is_vip',
  'vipId',
  'vip_id',
  'vipBadge',
  'vip_badge',
]);

export function findForbiddenPrivilegeField(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  for (const key of Object.keys(body as Record<string, unknown>)) {
    if (FORBIDDEN_PRIVILEGE_FIELDS.has(key)) {
      return key;
    }
  }
  return null;
}

const PRESET_AVATAR_PREFIX = 'preset:';
export const ALLOWED_AVATAR_PRESETS = new Set([
  'preset:crown-gold',
  'preset:pencil-cobalt',
  'preset:crimson-shield',
  'preset:emerald-leaf',
  'preset:violet-star',
  'preset:paper-owl',
  'preset:dragon-crimson',
  'preset:dragon-gold',
  'preset:dragon-shadow',
  'preset:vip-phoenix',
  'preset:magic-knight',
  'preset:forest-mage',
]);

export const MAX_AVATAR_DATA_URL_LENGTH = 56_000;
export const MAX_AVATAR_BINARY_BYTES = 40_000;
const SAFE_INTERNAL_AVATAR_RE = /^\/api\/avatars\/[a-zA-Z0-9_-]{6,64}(\?v=\d+)?$/;
const SAFE_DATA_IMAGE_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

export interface ParsedAvatarImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  byteLength: number;
  buffer: Buffer;
}

export function parseSafeAvatarDataUrl(raw: unknown): ParsedAvatarImage | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return null;
  const match = SAFE_DATA_IMAGE_RE.exec(trimmed);
  if (!match) return null;
  const mimeType = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
  const base64 = match[2];
  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    return null;
  }
  if (buffer.length === 0 || buffer.length > MAX_AVATAR_BINARY_BYTES) return null;
  // Verify magic bytes match claimed raster MIME type (blocks disguised HTML/SVG payloads)
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP';
  if ((mimeType === 'image/jpeg' && !isJpeg) || (mimeType === 'image/png' && !isPng) || (mimeType === 'image/webp' && !isWebp)) {
    return null;
  }
  return {
    mimeType,
    dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
    byteLength: buffer.length,
    buffer,
  };
}

export function sanitizeAvatarUrl(raw: unknown): string | null {
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(PRESET_AVATAR_PREFIX)) {
    return ALLOWED_AVATAR_PRESETS.has(trimmed) ? trimmed : null;
  }
  if (SAFE_INTERNAL_AVATAR_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 512);
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeInstagramHandle(raw: unknown): string | null {
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const clean = raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._]/g, '')
    .slice(0, 40);
  return clean ? `@${clean}` : null;
}

export function sanitizeInstagramUrl(raw: unknown, handle?: string | null): string | null {
  if (raw === null || raw === '') {
    if (handle) {
      const slug = handle.replace(/^@+/, '');
      return `https://www.instagram.com/${slug}/`;
    }
    return null;
  }
  if (typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'www.instagram.com' || parsed.hostname === 'instagram.com')
    ) {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizePublicProfile(profile: PlayerProfile): PlayerProfile {
  const { verifiedEmail: _hiddenEmail, ...rest } = profile;
  return {
    ...rest,
    verifiedEmail: null,
    instagramUsername: profile.instagramVisible === false ? null : profile.instagramUsername ?? null,
    instagramUrl: profile.instagramVisible === false ? null : profile.instagramUrl ?? null,
  };
}
