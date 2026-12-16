import type { ProfilePrivacy, SocialLink, Visibility } from './types';

/**
 * Validation partagée côté client. Le backend Rust rejoue les mêmes règles :
 * le frontend ne constitue jamais la seule barrière de sécurité.
 */

export const USERNAME_PATTERN = /^[a-z0-9_.-]{2,24}$/;
export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 48;
export const BIO_MAX = 300;
export const NOTE_MAX = 200;
export const MAX_SOCIALS = 4;
export const MAX_FAVORITE_GAMES = 12;
export const MAX_FEATURED_BADGES = 6;
export const MAX_LIBRARY_GAMES = 5000;

export const MAX_AVATAR_BYTES = 512 * 1024;
export const MAX_BANNER_BYTES = 1024 * 1024;
export const MAX_UPLOAD_FILE_BYTES = 6 * 1024 * 1024;
export const AVATAR_OUTPUT_SIZE = 512;
export const BANNER_OUTPUT_WIDTH = 1200;
export const BANNER_OUTPUT_HEIGHT = 450;
export const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const ACCENT_PRESETS = [
  '#6ea8ff',
  '#9b8cff',
  '#ff8a65',
  '#4fd1c5',
  '#f472b6',
  '#fbbf24',
  '#34d399',
  '#e2e8f0',
] as const;

export const VISIBILITY_VALUES: Visibility[] = ['public', 'friends', 'private'];

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateUsername(value: string): string | null {
  const clean = normalizeUsername(value);
  if (!clean) return 'Choisis un pseudo unique.';
  if (!USERNAME_PATTERN.test(clean)) {
    return 'Le pseudo unique doit contenir 2 à 24 caractères : lettres, chiffres, point, tiret ou underscore.';
  }
  return null;
}

export function validateDisplayName(value: string): string | null {
  const clean = value.trim();
  if (clean.length < DISPLAY_NAME_MIN) return 'Le pseudo d’affichage ne peut pas être vide.';
  if (clean.length > DISPLAY_NAME_MAX) {
    return `Le pseudo d’affichage ne doit pas dépasser ${DISPLAY_NAME_MAX} caractères.`;
  }
  return null;
}

export function validateBio(value: string): string | null {
  if (value.length > BIO_MAX) return `La description ne doit pas dépasser ${BIO_MAX} caractères.`;
  return null;
}

export function validateAccent(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function validateSocials(socials: SocialLink[]): string | null {
  if (!Array.isArray(socials)) return 'Liens sociaux invalides.';
  if (socials.length > MAX_SOCIALS) return `${MAX_SOCIALS} liens sociaux au maximum.`;
  for (const social of socials) {
    const label = social.label?.trim() ?? '';
    const url = social.url?.trim() ?? '';
    if (!label || label.length > 24) {
      return 'Chaque lien social doit avoir un libellé de 1 à 24 caractères.';
    }
    if (!url || url.length > 300) return 'Chaque lien social doit avoir une adresse valide.';
    if (!/^https?:\/\/[^\s]+$/i.test(url) || /[\u0000-\u001f]/.test(url)) {
      return 'Une adresse sociale doit commencer par http:// ou https://.';
    }
  }
  return null;
}

export function validatePrivacyPatch(patch: Partial<ProfilePrivacy>): string | null {
  for (const [key, value] of Object.entries(patch)) {
    if (!['library', 'activity', 'badges', 'playtime', 'friends'].includes(key)) {
      return 'Paramètre de confidentialité inconnu.';
    }
    if (!VISIBILITY_VALUES.includes(value as Visibility)) {
      return 'Valeur de confidentialité invalide.';
    }
  }
  return null;
}

const DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Taille binaire approximative d'une URL de données base64. */
export function dataUrlBytes(value: string): number {
  const comma = value.indexOf(',');
  if (comma < 0) return 0;
  const payload = value.slice(comma + 1);
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

export function validateImageDataUrl(value: string, kind: 'avatar' | 'banner'): string | null {
  if (!DATA_URL_PATTERN.test(value)) {
    return 'Format d’image refusé. Utilise une image PNG, JPEG ou WebP.';
  }
  const bytes = dataUrlBytes(value);
  const max = kind === 'avatar' ? MAX_AVATAR_BYTES : MAX_BANNER_BYTES;
  if (bytes <= 0) return 'L’image est vide ou illisible.';
  if (bytes > max) {
    return `L’image est trop lourde (${Math.round(bytes / 1024)} Ko). Maximum : ${Math.round(max / 1024)} Ko.`;
  }
  return null;
}

export function validateImageFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!ALLOWED_IMAGE_MIME.includes(file.type as (typeof ALLOWED_IMAGE_MIME)[number])) {
    return 'Format refusé. Choisis une image PNG, JPEG ou WebP.';
  }
  if (file.size <= 0) return 'Le fichier est vide.';
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return 'Fichier trop lourd (6 Mo maximum avant recadrage).';
  }
  return null;
}

/** Arrondit les dimensions et construit une URL de données pour le stockage. */
export function isValidLinkUrl(value: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(value.trim()) && !/[\u0000-\u001f]/.test(value);
}
