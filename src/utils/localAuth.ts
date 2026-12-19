import type { PlayerProfile } from '../../shared/types.ts';

export const LOCAL_ACCOUNTS_STORAGE_KEY = 'connect_dots_local_accounts_v1';
export const PBKDF2_ITERATIONS = 100_000;

interface StoredLocalAccount {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  instagramUsername: string | null;
  instagramUrl: string | null;
  instagramVisible: boolean;
  saltHex: string;
  hashHex: string;
  iterations: number;
  createdAt: number;
  updatedAt: number;
}

export interface LocalAuthResult {
  ok: true;
  account: PlayerProfile;
  isLocalOnly: true;
}

export interface LocalAuthError {
  ok: false;
  error: string;
}

const AVATAR_COLORS = ['#1D63B8', '#BE123C', '#1E7F6B', '#6D28D9', '#B4690E', '#0F766E'];

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure password hashing (Web Crypto) is unavailable in this environment.');
  }
  return subtle;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePasswordHash(
  password: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const derivedBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

function generateSalt(): Uint8Array {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  return salt;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function readStoredAccounts(): StoredLocalAccount[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredLocalAccount[]) : [];
  } catch {
    return [];
  }
}

function writeStoredAccounts(accounts: StoredLocalAccount[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(LOCAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
}

function toPublicProfile(record: StoredLocalAccount): PlayerProfile {
  // Never grant Founder or server-verified roles from local-only device storage.
  return {
    id: record.id,
    userId: record.id,
    name: record.displayName,
    displayName: record.displayName,
    avatarColor: record.avatarColor,
    avatarUrl: record.avatarUrl,
    wins: 0,
    losses: 0,
    draws: 0,
    matchesPlayed: 0,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    authProvider: 'email',
    isGuest: false,
    verifiedEmail: null,
    accountRole: 'player',
    isFounder: false,
    founderBadge: null,
    founderAssignedAt: null,
    instagramUsername: record.instagramUsername,
    instagramUrl: record.instagramUrl,
    instagramVisible: record.instagramVisible,
  };
}

export function isLocalAccountId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith('local-');
}

export function listLocalAccountEmails(): string[] {
  return readStoredAccounts().map((a) => a.email);
}

export async function registerLocalAccount(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<LocalAuthResult | LocalAuthError> {
  const email = normalizeEmail(input.email);
  if (!email || !email.includes('@')) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (typeof input.password !== 'string' || input.password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }

  const accounts = readStoredAccounts();
  if (accounts.some((a) => a.email === email)) {
    return {
      ok: false,
      error: 'A local account with this email already exists on this device. Use Sign In instead.',
    };
  }

  const salt = generateSalt();
  const hashHex = await derivePasswordHash(input.password, salt, PBKDF2_ITERATIONS);
  const now = Date.now();
  const safeName = (input.displayName || email.split('@')[0] || 'Player').trim().slice(0, 24);
  const randSuffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 12)
      : bytesToHex(generateSalt()).slice(0, 12);

  const record: StoredLocalAccount = {
    id: `local-${randSuffix}`,
    email,
    displayName: safeName.length >= 2 ? safeName : 'Player',
    avatarColor: AVATAR_COLORS[accounts.length % AVATAR_COLORS.length],
    avatarUrl: null,
    instagramUsername: null,
    instagramUrl: null,
    instagramVisible: true,
    saltHex: bytesToHex(salt),
    hashHex,
    iterations: PBKDF2_ITERATIONS,
    createdAt: now,
    updatedAt: now,
  };

  writeStoredAccounts([...accounts, record]);
  return {
    ok: true,
    account: toPublicProfile(record),
    isLocalOnly: true,
  };
}

export async function loginLocalAccount(input: {
  email: string;
  password: string;
}): Promise<LocalAuthResult | LocalAuthError> {
  const email = normalizeEmail(input.email);
  if (!email || !input.password) {
    return { ok: false, error: 'Enter both your email address and password.' };
  }

  const accounts = readStoredAccounts();
  const existing = accounts.find((a) => a.email === email);
  if (!existing) {
    return {
      ok: false,
      error: 'No local account found for this email on this device. Create an account first.',
    };
  }

  const salt = hexToBytes(existing.saltHex);
  const candidateHash = await derivePasswordHash(input.password, salt, existing.iterations);
  if (!constantTimeEqualHex(candidateHash, existing.hashHex)) {
    return { ok: false, error: 'Incorrect password for this local account.' };
  }

  return {
    ok: true,
    account: toPublicProfile(existing),
    isLocalOnly: true,
  };
}

export function updateLocalAccountProfile(
  accountId: string,
  patch: {
    displayName?: string;
    avatarUrl?: string | null;
    instagramUsername?: string | null;
    instagramUrl?: string | null;
    instagramVisible?: boolean;
  }
): LocalAuthResult | LocalAuthError {
  const accounts = readStoredAccounts();
  const idx = accounts.findIndex((a) => a.id === accountId);
  if (idx === -1) {
    return { ok: false, error: 'Local account not found on this device.' };
  }
  const current = accounts[idx];
  const nextName =
    typeof patch.displayName === 'string' && patch.displayName.trim().length >= 2
      ? patch.displayName.trim().slice(0, 24)
      : current.displayName;
  const updated: StoredLocalAccount = {
    ...current,
    displayName: nextName,
    avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : current.avatarUrl,
    instagramUsername:
      patch.instagramUsername !== undefined ? patch.instagramUsername : current.instagramUsername,
    instagramUrl: patch.instagramUrl !== undefined ? patch.instagramUrl : current.instagramUrl,
    instagramVisible:
      patch.instagramVisible !== undefined ? patch.instagramVisible : current.instagramVisible,
    updatedAt: Date.now(),
  };
  const nextList = [...accounts];
  nextList[idx] = updated;
  writeStoredAccounts(nextList);
  return {
    ok: true,
    account: toPublicProfile(updated),
    isLocalOnly: true,
  };
}
