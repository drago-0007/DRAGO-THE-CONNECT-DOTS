import { Capacitor } from '@capacitor/core';

const CUSTOM_SERVER_URL_KEY = 'connect_dots_server_url';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isDisallowedAndroidServerUrl(raw: string): boolean {
  const normalized = normalizeServerUrl(raw);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-')
    ) {
      return true;
    }
    return parsed.protocol !== 'https:';
  } catch {
    return true;
  }
}

export function getCustomServerUrl(): string {
  try {
    const stored = normalizeServerUrl(localStorage.getItem(CUSTOM_SERVER_URL_KEY) || '');
    if (!stored || isDisallowedAndroidServerUrl(stored)) return '';
    return stored;
  } catch {
    return '';
  }
}

export function setCustomServerUrl(url: string): { url: string; error?: string } {
  const normalized = normalizeServerUrl(url);
  if (!normalized) {
    try {
      localStorage.removeItem(CUSTOM_SERVER_URL_KEY);
    } catch {
      // Ignore storage errors
    }
    return { url: '' };
  }
  if (isDisallowedAndroidServerUrl(normalized)) {
    return {
      url: '',
      error: 'Enter your deployed public HTTPS backend URL (not localhost or an AI Studio preview URL).',
    };
  }
  try {
    localStorage.setItem(CUSTOM_SERVER_URL_KEY, normalized);
  } catch {
    // Ignore storage errors
  }
  return { url: normalized };
}

export const DEFAULT_PUBLIC_SERVER_URL = 'https://drago-the-connect-dots-1.onrender.com';

export function getServerBaseUrl(): string {
  const custom = getCustomServerUrl();
  if (custom) return custom;

  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? normalizeServerUrl(String(import.meta.env.VITE_API_BASE_URL))
      : '';
  if (envUrl && !isDisallowedAndroidServerUrl(envUrl)) return envUrl;

  if (isNativeAndroid()) {
    return DEFAULT_PUBLIC_SERVER_URL;
  }

  return '';
}

export function apiUrl(path: string): string {
  const base = getServerBaseUrl();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}

export function getSocketUrl(): string | undefined {
  const base = getServerBaseUrl();
  return base || undefined;
}
