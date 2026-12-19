import { VIP_BADGE_LABEL } from '../../shared/types.ts';

export const VIP_STORE_STORAGE_KEY = 'connect_dots_vip_passes_v1';
export const VIP_SESSION_STORAGE_KEY = 'connect_dots_vip_session_v1';

export const VIP_ID_RE = /^\d{1,9}$/;
export const VIP_PASSWORD_RE = /^\d{1,8}$/;
const PBKDF2_ITERATIONS = 100_000;

export interface StoredVipCredential {
  vipId: string;
  saltHex: string;
  hashHex: string;
  label?: string;
  createdAt: number;
}

export interface StoredVipSession {
  vipId: string;
  badge: string;
  claimedAt: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveVipPasswordHash(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(`dc-vip:${password}`),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export function validateVipId(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = String(raw ?? '').trim();
  if (!VIP_ID_RE.test(value)) {
    return { ok: false, error: 'VIP ID must be 1 to 9 digits (numbers only, 0–9).' };
  }
  return { ok: true, value };
}

export function validateVipPassword(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = String(raw ?? '').trim();
  if (!VIP_PASSWORD_RE.test(value)) {
    return { ok: false, error: 'VIP Password must be 1 to 8 digits (numbers only, 0–9).' };
  }
  return { ok: true, value };
}

export function loadConfiguredVipPasses(): StoredVipCredential[] {
  try {
    const raw = window.localStorage.getItem(VIP_STORE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is StoredVipCredential =>
        Boolean(entry) &&
        typeof entry.vipId === 'string' &&
        VIP_ID_RE.test(entry.vipId) &&
        typeof entry.saltHex === 'string' &&
        typeof entry.hashHex === 'string' &&
        entry.hashHex.length === 64
    );
  } catch {
    return [];
  }
}

function saveConfiguredVipPasses(passes: StoredVipCredential[]): void {
  window.localStorage.setItem(VIP_STORE_STORAGE_KEY, JSON.stringify(passes));
}

export function loadActiveVipSession(): StoredVipSession | null {
  try {
    const raw = window.localStorage.getItem(VIP_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVipSession>;
    if (!parsed.vipId || !VIP_ID_RE.test(parsed.vipId)) return null;
    return {
      vipId: parsed.vipId,
      badge: typeof parsed.badge === 'string' && parsed.badge.trim() ? parsed.badge : VIP_BADGE_LABEL,
      claimedAt: Number(parsed.claimedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearActiveVipSession(): void {
  try {
    window.localStorage.removeItem(VIP_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Registers or updates a VIP pass credential as a salted PBKDF2-SHA256 hash.
 * Plaintext passwords are never stored in source code or localStorage.
 */
export async function registerLocalVipPass(input: {
  vipId: string;
  vipPassword: string;
  label?: string;
}): Promise<{ ok: true; passCount: number } | { ok: false; error: string }> {
  const idCheck = validateVipId(input.vipId);
  if (!idCheck.ok) return idCheck;
  const pwCheck = validateVipPassword(input.vipPassword);
  if (!pwCheck.ok) return pwCheck;

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { ok: false, error: 'Secure hashing (Web Crypto) is unavailable on this device.' };
  }

  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await deriveVipPasswordHash(pwCheck.value, saltHex);

  const passes = loadConfiguredVipPasses().filter((p) => p.vipId !== idCheck.value);
  passes.push({
    vipId: idCheck.value,
    saltHex,
    hashHex,
    label: input.label ? input.label.trim().slice(0, 28) : undefined,
    createdAt: Date.now(),
  });
  saveConfiguredVipPasses(passes);
  return { ok: true, passCount: passes.length };
}

export function removeLocalVipPass(vipId: string): StoredVipCredential[] {
  const next = loadConfiguredVipPasses().filter((p) => p.vipId !== vipId);
  saveConfiguredVipPasses(next);
  return next;
}

/**
 * Validates and verifies VIP credentials against locally configured salted hashes.
 * Never auto-unlocks VIP and never uses hardcoded plaintext passwords.
 */
export async function verifyLocalVipClaim(input: {
  vipId: string;
  vipPassword: string;
}): Promise<{ ok: true; session: StoredVipSession } | { ok: false; error: string }> {
  const idCheck = validateVipId(input.vipId);
  if (!idCheck.ok) return idCheck;
  const pwCheck = validateVipPassword(input.vipPassword);
  if (!pwCheck.ok) return pwCheck;

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { ok: false, error: 'Secure hashing (Web Crypto) is unavailable on this device.' };
  }

  const passes = loadConfiguredVipPasses();
  if (passes.length === 0) {
    return {
      ok: false,
      error:
        'No VIP credentials are configured on this device or server yet. The Founder can issue hashed VIP passes in the Vault (no default passwords are hardcoded in public source).',
    };
  }

  const match = passes.find((p) => p.vipId === idCheck.value);
  if (!match) {
    return { ok: false, error: 'Invalid VIP ID or VIP Password.' };
  }

  const candidateHash = await deriveVipPasswordHash(pwCheck.value, match.saltHex);
  if (!constantTimeEqual(candidateHash, match.hashHex)) {
    return { ok: false, error: 'Invalid VIP ID or VIP Password.' };
  }

  const session: StoredVipSession = {
    vipId: match.vipId,
    badge: VIP_BADGE_LABEL,
    claimedAt: Date.now(),
  };
  try {
    window.localStorage.setItem(VIP_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
  return { ok: true, session };
}
