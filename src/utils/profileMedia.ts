import { normalizeHex } from './gameColors.ts';

export const PROFILE_MEDIA_STORAGE_KEY = 'connect_dots_profile_media_v1';
export const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw gallery file limit
export const MAX_AVATAR_DIMENSION_PX = 384;
export const MAX_STORED_AVATAR_DATA_URL_LENGTH = 52_000;

export interface ProfileAccentSwatch {
  id: string;
  label: string;
  hex: string;
}

export const PROFILE_ACCENT_SWATCHES: ProfileAccentSwatch[] = [
  { id: 'royal-violet', label: 'Royal Violet', hex: '#6D28D9' },
  { id: 'cobalt-ink', label: 'Cobalt Ink', hex: '#1D63B8' },
  { id: 'castle-gold', label: 'Castle Gold', hex: '#D97706' },
  { id: 'emerald-quill', label: 'Emerald Quill', hex: '#1E7F6B' },
  { id: 'crimson-seal', label: 'Crimson Seal', hex: '#BE123C' },
  { id: 'arcane-indigo', label: 'Arcane Indigo', hex: '#4338CA' },
  { id: 'sky-frost', label: 'Sky Frost', hex: '#0284C7' },
  { id: 'amethyst', label: 'Amethyst', hex: '#9333EA' },
  { id: 'ember-rose', label: 'Ember Rose', hex: '#E11D48' },
  { id: 'sun-amber', label: 'Sun Amber', hex: '#B45309' },
  { id: 'teal-mist', label: 'Teal Mist', hex: '#0F766E' },
  { id: 'berry-plum', label: 'Berry Plum', hex: '#A21CAF' },
  { id: 'midnight-ink', label: 'Midnight Ink', hex: '#1E242B' },
  { id: 'coral-spark', label: 'Coral Spark', hex: '#EA580C' },
  { id: 'forest-sage', label: 'Forest Sage', hex: '#15803D' },
  { id: 'copper-dusk', label: 'Copper Dusk', hex: '#9A3412' },
];

export interface StoredProfileMedia {
  avatarUrl: string | null;
  profileAccentColor: string;
}

const DEFAULT_MEDIA: StoredProfileMedia = {
  avatarUrl: null,
  profileAccentColor: '#1D63B8',
};

export function isValidAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    /^data:image\/(jpeg|jpg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= MAX_STORED_AVATAR_DATA_URL_LENGTH
  );
}

export function sanitizeStoredAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('preset:') && trimmed.length <= 48) return trimmed;
  if (trimmed.startsWith('https://') && trimmed.length <= 512) return trimmed;
  if (isValidAvatarDataUrl(trimmed)) return trimmed;
  return null;
}

export function loadProfileMedia(): StoredProfileMedia {
  try {
    const raw = window.localStorage.getItem(PROFILE_MEDIA_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MEDIA };
    const parsed = JSON.parse(raw) as Partial<StoredProfileMedia>;
    return {
      avatarUrl: sanitizeStoredAvatarUrl(parsed?.avatarUrl),
      profileAccentColor: normalizeHex(parsed?.profileAccentColor, DEFAULT_MEDIA.profileAccentColor),
    };
  } catch {
    return { ...DEFAULT_MEDIA };
  }
}

export function saveProfileMedia(patch: Partial<StoredProfileMedia>): StoredProfileMedia {
  const current = loadProfileMedia();
  const next: StoredProfileMedia = {
    avatarUrl:
      patch.avatarUrl !== undefined ? sanitizeStoredAvatarUrl(patch.avatarUrl) : current.avatarUrl,
    profileAccentColor:
      patch.profileAccentColor !== undefined
        ? normalizeHex(patch.profileAccentColor, current.profileAccentColor)
        : current.profileAccentColor,
  };
  try {
    window.localStorage.setItem(PROFILE_MEDIA_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable
  }
  return next;
}

export function isSupportedImageFile(file: File | null | undefined): boolean {
  if (!file) return false;
  return ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type.toLowerCase());
}

/**
 * Resizes and compresses a gallery image client-side so it fits safely in localStorage
 * and can be transmitted directly inside WebRTC DataChannel hello payloads.
 */
export async function compressAvatarImageFile(
  file: File
): Promise<{ ok: true; dataUrl: string; byteLength: number } | { ok: false; error: string }> {
  if (!isSupportedImageFile(file)) {
    return { ok: false, error: 'Choose a JPG, PNG, or WebP photo from your gallery.' };
  }
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
    return { ok: false, error: 'Image is too large (max 5 MB). Choose a smaller photo.' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ ok: false, error: 'Could not read the selected image file.' });
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        resolve({ ok: false, error: 'The selected file is not a valid image.' });
      };
      img.onload = () => {
        try {
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          if (!srcW || !srcH) {
            resolve({ ok: false, error: 'Image dimensions are invalid.' });
            return;
          }

          // Center-crop square thumbnail so avatars never look stretched
          const side = Math.min(srcW, srcH);
          const sx = Math.floor((srcW - side) / 2);
          const sy = Math.floor((srcH - side) / 2);

          const mimeCandidates: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];
          const qualities = [0.9, 0.84, 0.78, 0.7, 0.6];
          const sizes = [MAX_AVATAR_DIMENSION_PX, 320, 256, 192];

          for (const targetSize of sizes) {
            const canvas = document.createElement('canvas');
            canvas.width = targetSize;
            canvas.height = targetSize;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve({ ok: false, error: 'Canvas compression is unavailable on this device.' });
              return;
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.fillStyle = '#0C0C10';
            ctx.fillRect(0, 0, targetSize, targetSize);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

            for (const mime of mimeCandidates) {
              for (const quality of qualities) {
                const dataUrl = canvas.toDataURL(mime, quality);
                if (dataUrl.startsWith(`data:${mime};base64,`) && dataUrl.length <= MAX_STORED_AVATAR_DATA_URL_LENGTH) {
                  resolve({ ok: true, dataUrl, byteLength: dataUrl.length });
                  return;
                }
              }
            }
          }

          resolve({
            ok: false,
            error: 'Could not compress this photo small enough for P2P sharing. Try another image.',
          });
        } catch {
          resolve({ ok: false, error: 'Failed to process the selected image.' });
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
