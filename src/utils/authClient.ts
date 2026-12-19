import type { PlayerProfile } from '../../shared/types.ts';
import { apiUrl, getServerBaseUrl, isNativeAndroid } from './networkConfig.ts';

export const AUTH_REQUEST_TIMEOUT_MS = 12_000;
export const META_REQUEST_TIMEOUT_MS = 8_000;

export type AuthActionResult = { ok: true } | { ok: false; error: string; status?: number; timedOut?: boolean };

export type AuthFetchResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status?: number; error: string; timedOut?: boolean; aborted?: boolean };

export interface AuthFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  bearerToken?: string | null;
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  /** Override for deterministic tests */
  nativeAndroidOverride?: boolean;
  /** Override for deterministic tests */
  serverBaseUrlOverride?: string;
  /** Override for deterministic tests */
  onlineOverride?: boolean;
}

export function createInFlightGuard() {
  let busy = false;
  return {
    isBusy: () => busy,
    tryAcquire: () => {
      if (busy) return false;
      busy = true;
      return true;
    },
    release: () => {
      busy = false;
    },
  };
}

function mapHttpErrorMessage(status: number, serverError?: string): string {
  if (serverError && typeof serverError === 'string' && serverError.trim().length > 0) {
    return serverError.trim().slice(0, 220);
  }
  switch (status) {
    case 400:
      return 'Please check your email and password and try again.';
    case 401:
      return 'Invalid email or password.';
    case 403:
      return 'This account is not authorized for that action.';
    case 404:
      return 'Account verification endpoint is unavailable on this host.';
    case 409:
      return 'This account has already been registered or verified. Please sign in.';
    case 429:
      return 'Too many attempts. Please wait a moment and try again.';
    case 502:
    case 503:
    case 504:
      return 'Account verification server is temporarily unavailable. Please try again.';
    default:
      return status >= 500
        ? 'Account verification server error. Please try again shortly.'
        : 'Verification request failed. Please try again.';
  }
}

export function validateAuthSessionPayload(
  payload: unknown,
  options?: { requireFounder?: boolean }
): { ok: true; token: string; account: PlayerProfile } | { ok: false; error: string } {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Server returned an invalid verification response.' };
  }
  const obj = payload as Record<string, unknown>;
  const token = obj.token;
  const account = obj.account;

  if (typeof token !== 'string' || token.trim().length < 10) {
    return { ok: false, error: 'Server did not return a valid session token.' };
  }
  if (!account || typeof account !== 'object') {
    return { ok: false, error: 'Server did not return a valid account profile.' };
  }

  const profile = account as PlayerProfile;
  if (typeof profile.id !== 'string' || !profile.id.trim()) {
    return { ok: false, error: 'Server returned an incomplete account profile.' };
  }
  if (options?.requireFounder && !(profile.isFounder === true && profile.accountRole === 'founder')) {
    return {
      ok: false,
      error: 'Founder ownership could not be confirmed by the verification server.',
    };
  }

  return { ok: true, token: token.trim(), account: profile };
}

/**
 * Timeout-bounded, non-hanging JSON client for all authentication and founder
 * verification requests. Never logs credentials and always clears timers cleanly.
 */
export async function authFetchJson<T = Record<string, unknown>>(
  path: string,
  options: AuthFetchOptions = {}
): Promise<AuthFetchResult<T>> {
  const isOnline =
    options.onlineOverride !== undefined
      ? options.onlineOverride
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;

  if (!isOnline) {
    return {
      ok: false,
      error: 'You appear to be offline. Connect to the internet to verify your account.',
    };
  }

  const isAndroid =
    options.nativeAndroidOverride !== undefined
      ? options.nativeAndroidOverride
      : isNativeAndroid();
  const baseUrl =
    options.serverBaseUrlOverride !== undefined
      ? options.serverBaseUrlOverride
      : getServerBaseUrl();

  if (isAndroid && !baseUrl) {
    return {
      ok: false,
      error:
        'No account verification server is configured in this Android build. Offline play and direct P2P multiplayer still work without an account.',
    };
  }

  const targetUrl =
    options.serverBaseUrlOverride !== undefined
      ? `${options.serverBaseUrlOverride.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`
      : apiUrl(path);

  const timeoutMs = Math.max(50, options.timeoutMs ?? AUTH_REQUEST_TIMEOUT_MS);
  const fetchImpl = options.fetchFn ?? fetch;

  const controller = new AbortController();
  let timedOut = false;
  let abortedByCaller = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    abortedByCaller = true;
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      return { ok: false, aborted: true, error: 'Verification request was cancelled.' };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.bearerToken) {
      headers.Authorization = `Bearer ${options.bearerToken}`;
    }

    const res = await fetchImpl(targetUrl, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: unknown = null;
    let parsedAsJson = false;
    if (rawText.trim().length > 0) {
      try {
        parsed = JSON.parse(rawText);
        parsedAsJson = true;
      } catch {
        parsedAsJson = false;
      }
    }

    if (!res.ok) {
      const serverMsg =
        parsedAsJson && parsed && typeof parsed === 'object' && 'error' in parsed
          ? String((parsed as { error?: unknown }).error ?? '')
          : undefined;
      return {
        ok: false,
        status: res.status,
        error: mapHttpErrorMessage(res.status, serverMsg),
      };
    }

    if (!parsedAsJson || parsed === null) {
      return {
        ok: false,
        status: res.status,
        error:
          'Account server returned an unexpected response instead of JSON. Confirm the backend server is running.',
      };
    }

    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    if (timedOut) {
      const seconds = Math.max(1, Math.round(timeoutMs / 1000));
      return {
        ok: false,
        timedOut: true,
        error: `Verification timed out after ${seconds}s. Check your connection and try again.`,
      };
    }
    if (abortedByCaller || (err instanceof Error && err.name === 'AbortError')) {
      return {
        ok: false,
        aborted: true,
        error: 'Verification request was cancelled. You can try again.',
      };
    }
    return {
      ok: false,
      error: 'Unable to reach the account verification server. Check your internet connection and try again.',
    };
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
