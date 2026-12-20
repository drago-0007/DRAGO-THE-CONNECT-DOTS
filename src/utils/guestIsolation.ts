export const GUEST_PLAYER_NAME_KEY = 'connect_dots_guest_name_v1';
export const LEGACY_PLAYER_NAME_KEY = 'connect_dots_player_name';

export function getOrCreateGuestName(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): string {
  const existingGuest = storage.getItem(GUEST_PLAYER_NAME_KEY);
  if (existingGuest && existingGuest.trim().length >= 2) {
    return existingGuest.trim();
  }
  const legacy = storage.getItem(LEGACY_PLAYER_NAME_KEY);
  // Guard against migrating a previously leaked Founder/DRAGO name as a guest default
  const safeLegacy =
    legacy && legacy.trim().length >= 2 && legacy.trim().toUpperCase() !== 'DRAGO'
      ? legacy.trim()
      : null;
  const resolved = safeLegacy ?? `Player ${Math.floor(100 + Math.random() * 900)}`;
  storage.setItem(GUEST_PLAYER_NAME_KEY, resolved);
  return resolved;
}

export function saveGuestName(
  name: string,
  storage: Pick<Storage, 'setItem'> = localStorage
): string {
  const clean = name.trim().slice(0, 24) || 'Player';
  storage.setItem(GUEST_PLAYER_NAME_KEY, clean);
  return clean;
}

export function clearLegacyPlayerName(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    storage.removeItem(LEGACY_PLAYER_NAME_KEY);
  } catch {
    // ignore storage errors
  }
}

export function resolveEffectiveAvatarUrl(params: {
  isAuthenticated: boolean;
  accountAvatarUrl?: string | null;
  guestAvatarUrl?: string | null;
}): string | null {
  if (params.isAuthenticated) {
    return params.accountAvatarUrl ?? null;
  }
  return params.guestAvatarUrl ?? null;
}
