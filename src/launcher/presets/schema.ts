/**
 * Format de preset Onyx Boot (`onyx.preset`, version 1).
 *
 * Un preset est un fichier JSON pur : aucune fonction, aucun code, aucune URL
 * exécutable. Toutes les sections sont validées par liste blanche avant
 * application (voir `registry.ts`). Le champ `checksum` est une empreinte de
 * contenu (FNV-1a 64 bits en hexadécimal) qui permet de vérifier qu'un fichier
 * n'a pas été altéré après son export.
 */

export const PRESET_FORMAT = 'onyx.preset';
export const PRESET_VERSION = 1;
export const PRESET_MAX_BYTES = 512 * 1024;
export const PRESET_IMAGE_MAX_CHARS = 320_000;
export const PRESET_NAME_MAX = 80;
export const PRESET_DESCRIPTION_MAX = 600;
export const PRESET_AUTHOR_MAX = 60;
export const PRESET_MIN_LAUNCHER = '1.8.0';

export type PresetCategory =
  | 'full'
  | 'theme'
  | 'widgets'
  | 'layout'
  | 'profile'
  | 'animations'
  | 'notifications'
  | 'mobile'
  | 'bundle';

export const PRESET_CATEGORIES: { id: PresetCategory; label: string }[] = [
  { id: 'full', label: 'Preset complet' },
  { id: 'theme', label: 'Thème' },
  { id: 'animations', label: 'Animations' },
  { id: 'layout', label: 'Organisation' },
  { id: 'widgets', label: 'Widgets' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'mobile', label: 'Personnalisation mobile' },
  { id: 'profile', label: 'Profil de travail' },
  { id: 'bundle', label: 'Pack communautaire' },
];

export interface OnyxPreset {
  format: typeof PRESET_FORMAT;
  version: number;
  id: string;
  name: string;
  author: string;
  description: string;
  image?: string;
  category: PresetCategory;
  createdAt: string;
  updatedAt: string;
  minLauncher: string;
  payload: Record<string, unknown>;
  checksum: string;
}

export interface PresetParseResult {
  ok: boolean;
  preset?: OnyxPreset;
  errors: string[];
  warnings: string[];
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Sérialisation canonique (clés triées) pour des empreintes stables. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  const entries = Object.keys(value as Record<string, unknown>)
    .filter((key) => !FORBIDDEN_KEYS.has(key))
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`);
  return `{${entries.join(',')}}`;
}

/** Empreinte FNV-1a 64 bits (BigInt) en hexadécimal. */
export function presetChecksum(payload: unknown): string {
  const text = canonicalJson(payload);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Vérifie qu'une valeur est du JSON pur, bornée et sans clé dangereuse. */
export function isSafeJson(value: unknown, depth = 0): boolean {
  if (depth > 10) return false;
  if (value === null) return true;
  const type = typeof value;
  if (type === 'string') return (value as string).length <= 120_000;
  if (type === 'number') return Number.isFinite(value);
  if (type === 'boolean') return true;
  if (type !== 'object') return false;
  if (Array.isArray(value)) {
    if (value.length > 500) return false;
    return value.every((item) => isSafeJson(item, depth + 1));
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 80) return false;
  for (const [key, item] of entries) {
    if (FORBIDDEN_KEYS.has(key) || key.length > 80) return false;
    if (!isSafeJson(item, depth + 1)) return false;
  }
  return true;
}

export function isPresetImage(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= PRESET_IMAGE_MAX_CHARS &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

function normalizeDate(value: unknown, fallback: string): string {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return fallback;
}

/**
 * Valide un preset (objet ou texte JSON). Les sections inconnues sont retirées
 * avec un avertissement ; une empreinte erronée est refusée.
 */
export function validatePreset(input: unknown, knownSections: string[] = []): PresetParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw: unknown = input;

  if (typeof input === 'string') {
    if (input.length > PRESET_MAX_BYTES * 2) {
      return { ok: false, errors: ['Fichier trop volumineux (512 Ko maximum).'], warnings };
    }
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, errors: ['JSON invalide : le fichier n’est pas lisible.'], warnings };
    }
  }
  if (!isPlainObject(raw)) return { ok: false, errors: ['Le preset doit être un objet JSON.'], warnings };

  if (raw.format !== PRESET_FORMAT) errors.push('Format inconnu : « onyx.preset » attendu.');
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) {
    errors.push('Version de preset invalide.');
  } else if (raw.version > PRESET_VERSION) {
    errors.push(`Version ${raw.version} plus récente que ce launcher (version ${PRESET_VERSION} prise en charge).`);
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) errors.push('Le nom du preset est obligatoire.');
  else if (name.length > PRESET_NAME_MAX) errors.push(`Nom trop long (${PRESET_NAME_MAX} caractères maximum).`);

  const description = typeof raw.description === 'string' ? raw.description : '';
  if (description.length > PRESET_DESCRIPTION_MAX) errors.push('Description trop longue.');
  const author = (typeof raw.author === 'string' && raw.author.trim()) || 'Anonyme';
  if (author.length > PRESET_AUTHOR_MAX) errors.push('Nom d’auteur trop long.');
  const category = PRESET_CATEGORIES.some((item) => item.id === raw.category)
    ? (raw.category as PresetCategory)
    : 'full';
  if (typeof raw.category === 'string' && raw.category !== category) {
    warnings.push(`Catégorie inconnue « ${raw.category} » : classée comme preset complet.`);
  }

  let image: string | undefined;
  if (raw.image !== undefined && raw.image !== null && raw.image !== '') {
    if (isPresetImage(raw.image)) image = raw.image;
    else warnings.push('Image de présentation ignorée : format ou taille non autorisé.');
  }

  if (!isPlainObject(raw.payload)) {
    errors.push('Le contenu du preset (payload) est manquant.');
    return { ok: false, errors, warnings };
  }
  if (!isSafeJson(raw.payload)) {
    errors.push('Contenu du preset refusé : données non conformes ou trop volumineuses.');
    return { ok: false, errors, warnings };
  }
  if (new TextEncoder().encode(JSON.stringify(raw)).length > PRESET_MAX_BYTES) {
    errors.push('Preset trop volumineux (512 Ko maximum).');
  }

  const payload: Record<string, unknown> = {};
  const unknownSections: string[] = [];
  for (const [section, value] of Object.entries(raw.payload)) {
    if (knownSections.length > 0 && !knownSections.includes(section)) {
      unknownSections.push(section);
      continue;
    }
    payload[section] = value;
  }
  if (unknownSections.length > 0) {
    warnings.push(`Sections inconnues ignorées : ${unknownSections.join(', ')}.`);
  }

  const computed = presetChecksum(payload);
  if (typeof raw.checksum === 'string' && raw.checksum.length > 0) {
    // L'empreinte d'origine porte sur le payload complet ; si des sections
    // inconnues ont été retirées, on accepte l'empreinte d'origine.
    const originalChecksum = presetChecksum(raw.payload);
    if (raw.checksum !== originalChecksum && raw.checksum !== computed) {
      errors.push('Empreinte du preset invalide : le fichier a été modifié ou corrompu.');
    }
  } else {
    warnings.push('Empreinte absente : elle a été recalculée.');
  }

  if (errors.length > 0) return { ok: false, errors, warnings };

  const now = new Date().toISOString();
  const preset: OnyxPreset = {
    format: PRESET_FORMAT,
    version: raw.version as number,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.slice(0, 80) : `preset-${Date.now().toString(36)}`,
    name,
    author,
    description,
    ...(image ? { image } : {}),
    category,
    createdAt: normalizeDate(raw.createdAt, now),
    updatedAt: normalizeDate(raw.updatedAt, now),
    minLauncher:
      typeof raw.minLauncher === 'string' && /^\d+\.\d+\.\d+$/.test(raw.minLauncher)
        ? raw.minLauncher
        : PRESET_MIN_LAUNCHER,
    payload,
    checksum: computed,
  };
  return { ok: true, preset, errors, warnings };
}

export interface CreatePresetInput {
  name: string;
  description?: string;
  author?: string;
  image?: string;
  category?: PresetCategory;
  payload: Record<string, unknown>;
  id?: string;
}

export function buildPreset(input: CreatePresetInput): OnyxPreset {
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input.payload)) {
    if (isSafeJson(value) && !FORBIDDEN_KEYS.has(key)) payload[key] = value;
  }
  return {
    format: PRESET_FORMAT,
    version: PRESET_VERSION,
    id: input.id ?? `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim() || 'Preset sans nom',
    author: (input.author ?? 'Anonyme').trim() || 'Anonyme',
    description: (input.description ?? '').trim(),
    ...(input.image && isPresetImage(input.image) ? { image: input.image } : {}),
    category: input.category ?? 'full',
    createdAt: now,
    updatedAt: now,
    minLauncher: PRESET_MIN_LAUNCHER,
    payload,
    checksum: presetChecksum(payload),
  };
}

export function exportPresetJson(preset: OnyxPreset): string {
  return JSON.stringify(preset, null, 2);
}

/**
 * Compare deux versions de versionnage de launcher (« 1.8.0 » vs « 1.7.2 »).
 * Renvoie true si `minLauncher` est compatible avec `current`.
 */
export function isCompatibleLauncher(minLauncher: string, current: string): boolean {
  const parse = (value: string) => value.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const [minMajor, minMinor, minPatch] = parse(minLauncher);
  const [curMajor, curMinor, curPatch] = parse(current);
  if (curMajor !== minMajor) return curMajor > minMajor;
  if (curMinor !== minMinor) return curMinor > minMinor;
  return curPatch >= minPatch;
}

/** Télécharge un preset dans le navigateur (fonction sans effet hors DOM). */
export function downloadPreset(preset: OnyxPreset): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const blob = new Blob([exportPresetJson(preset)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${preset.name.replace(/[^a-z0-9._-]+/gi, '-').toLowerCase()}.onyxpreset.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
