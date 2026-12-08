import { ApiError } from "./errors.ts";
import {
  LIBRARY_VISIBILITIES,
  type LibraryVisibility,
  MAX_CURATION_ITEMS,
  MAX_METADATA_BYTES,
  MAX_SYNC_GAMES,
  type Platform,
  PLATFORMS,
} from "./constants.ts";

const PSEUDO_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FORBIDDEN_METADATA_KEY =
  /^(path|filepath|file_path|executable|exe|args?|arguments?|argv|workdir|work_dir|workingdirectory|working_directory|installpath|install_path|launchargs?|launch_args?|target|shortcut|command|cmd)$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizePseudo(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "invalid_pseudo", "Le pseudo est requis.");
  }
  const pseudo = value.trim().toLowerCase();
  if (!PSEUDO_RE.test(pseudo)) {
    throw new ApiError(
      400,
      "invalid_pseudo",
      "Le pseudo doit contenir 3 à 32 caractères : lettres minuscules, chiffres, point, tiret ou underscore, et commencer par une lettre ou un chiffre.",
    );
  }
  return pseudo;
}

export function validatePassword(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "invalid_password", "Le mot de passe est requis.");
  }
  if (value.length < 10 || value.length > 128) {
    throw new ApiError(
      400,
      "invalid_password",
      "Le mot de passe doit contenir entre 10 et 128 caractères.",
    );
  }
  return value;
}

export function requiredText(
  value: unknown,
  maxLength: number,
  field: string,
): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "invalid_field", `Le champ ${field} est requis.`);
  }
  const text = value.trim();
  if (text.length < 1 || text.length > maxLength) {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit contenir entre 1 et ${maxLength} caractères.`,
    );
  }
  return text;
}

export function optionalText(
  value: unknown,
  maxLength: number,
  field: string,
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit être du texte.`,
    );
  }
  const text = value.trim();
  if (text.length === 0) return null;
  if (text.length > maxLength) {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} ne doit pas dépasser ${maxLength} caractères.`,
    );
  }
  return text;
}

export function asUuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new ApiError(
      400,
      "invalid_uuid",
      `Le champ ${field} doit être un UUID valide.`,
    );
  }
  return value.toLowerCase();
}

export function asEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit valoir : ${allowed.join(", ")}.`,
    );
  }
  return value as T;
}

export function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit être un booléen.`,
    );
  }
  return value;
}

export function asInt(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit être un entier entre ${min} et ${max}.`,
    );
  }
  return value;
}

export function asIsoDate(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit être une date ISO.`,
    );
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(
      400,
      "invalid_field",
      `Le champ ${field} doit être une date ISO.`,
    );
  }
  return date.toISOString();
}

export function optionalIsoDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  return asIsoDate(value, field);
}

export function asLibraryVisibility(value: unknown): LibraryVisibility {
  return asEnum(value, LIBRARY_VISIBILITIES, "libraryVisibility");
}

export function asPlatform(value: unknown, field = "platform"): Platform {
  return asEnum(value, PLATFORMS, field);
}

/**
 * Metadata is deliberately an allowlist of primitive values / shallow objects.
 * Forbidden launch/path keys are rejected at any depth.
 */
export function sanitizeMetadata(
  value: unknown,
  depth = 0,
): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) {
    throw new ApiError(
      400,
      "invalid_metadata",
      "Les métadonnées doivent être un objet.",
    );
  }
  if (depth > 2) {
    throw new ApiError(400, "invalid_metadata", "Métadonnées trop profondes.");
  }

  const result: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(value)) {
    if (FORBIDDEN_METADATA_KEY.test(key)) {
      throw new ApiError(
        400,
        "forbidden_metadata",
        `La clé de métadonnée ${key} est interdite : aucun chemin ou exécutable ne doit être synchronisé.`,
      );
    }

    if (raw === null || typeof raw === "number" || typeof raw === "boolean") {
      result[key] = raw;
      continue;
    }

    if (typeof raw === "string") {
      if (raw.length > 500) {
        throw new ApiError(
          400,
          "invalid_metadata",
          "Valeur de métadonnée trop longue.",
        );
      }
      result[key] = raw;
      continue;
    }

    if (Array.isArray(raw)) {
      if (raw.length > 50) {
        throw new ApiError(
          400,
          "invalid_metadata",
          "Liste de métadonnées trop longue.",
        );
      }
      result[key] = raw.map((item) => {
        if (
          item === null ||
          typeof item === "number" ||
          typeof item === "boolean" ||
          (typeof item === "string" && item.length <= 500)
        ) {
          return item;
        }
        throw new ApiError(
          400,
          "invalid_metadata",
          "Les listes de métadonnées ne peuvent contenir que des valeurs simples.",
        );
      });
      continue;
    }

    if (isRecord(raw)) {
      result[key] = sanitizeMetadata(raw, depth + 1);
      continue;
    }

    throw new ApiError(
      400,
      "invalid_metadata",
      "Valeur de métadonnée invalide.",
    );
  }

  const bytes = new TextEncoder().encode(JSON.stringify(result)).length;
  if (bytes > MAX_METADATA_BYTES) {
    throw new ApiError(
      400,
      "invalid_metadata",
      "Métadonnées trop volumineuses.",
    );
  }

  return result;
}

export interface SafeGame {
  id: string;
  deviceId: string;
  title: string;
  platform: Platform;
  favorite: boolean;
  playtimeSeconds: number;
  externalId: string | null;
  metadata: Record<string, unknown>;
  addedAt: string | null;
  deletedAt: string | null;
  revision: number;
}

export function sanitizeGame(raw: unknown): SafeGame {
  if (!isRecord(raw)) {
    throw new ApiError(400, "invalid_game", "Chaque jeu doit être un objet.");
  }

  return {
    id: asUuid(raw.id, "id"),
    deviceId: asUuid(raw.deviceId ?? raw.device_id, "deviceId"),
    title: requiredText(raw.title, 200, "title"),
    platform: asPlatform(raw.platform),
    favorite: raw.favorite === undefined
      ? false
      : asBoolean(raw.favorite, "favorite"),
    playtimeSeconds: raw.playtimeSeconds === undefined ? 0 : asInt(
      raw.playtimeSeconds,
      "playtimeSeconds",
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    externalId: optionalText(raw.externalId, 200, "externalId"),
    metadata: sanitizeMetadata(raw.metadata),
    addedAt: optionalIsoDate(raw.addedAt, "addedAt"),
    deletedAt: optionalIsoDate(raw.deletedAt, "deletedAt"),
    revision: raw.revision === undefined
      ? 0
      : asInt(raw.revision, "revision", 0, 2_147_483_647),
  };
}

export function sanitizeGames(raw: unknown): SafeGame[] {
  if (!Array.isArray(raw)) {
    throw new ApiError(
      400,
      "invalid_games",
      "Le champ games doit être une liste.",
    );
  }
  if (raw.length > MAX_SYNC_GAMES) {
    throw new ApiError(
      400,
      "too_many_games",
      `La synchronisation est limitée à ${MAX_SYNC_GAMES} jeux par requête.`,
    );
  }
  return raw.map(sanitizeGame);
}

export interface SafeCurationItem {
  key: string;
  title: string;
  platform: Platform;
  source: string | null;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  sizeBytes: number | null;
  status: "banned" | "ignored";
}

export function sanitizeCuration(
  raw: unknown,
  kind: "bans" | "ignored",
): SafeCurationItem[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new ApiError(
      400,
      "invalid_curation",
      `Le champ ${kind} doit être une liste.`,
    );
  }
  if (raw.length > MAX_CURATION_ITEMS) {
    throw new ApiError(
      400,
      "too_many_curation_items",
      `La liste ${kind} est limitée à ${MAX_CURATION_ITEMS} éléments.`,
    );
  }

  return raw.map((item) => {
    if (!isRecord(item)) {
      throw new ApiError(
        400,
        "invalid_curation",
        "Chaque élément de curation doit être un objet.",
      );
    }
    // Ensure no forbidden path/executable keys are smuggled into the snapshot.
    sanitizeMetadata(item);
    const key = requiredText(item.key, 300, "key");
    if (/^([a-zA-Z]:[\\/]|\/|~[\\/])/.test(key)) {
      throw new ApiError(
        400,
        "path_in_curation",
        "La clé de curation doit être stable (package, AppID, bundle id, nom + éditeur), pas un chemin local.",
      );
    }

    return {
      key,
      title: requiredText(item.title, 200, "title"),
      platform: asPlatform(item.platform),
      source: optionalText(item.source, 100, "source"),
      firstSeenAt: optionalIsoDate(item.firstSeenAt, "firstSeenAt"),
      lastSeenAt: optionalIsoDate(item.lastSeenAt, "lastSeenAt"),
      sizeBytes: item.sizeBytes === undefined || item.sizeBytes === null
        ? null
        : asInt(item.sizeBytes, "sizeBytes", 0, Number.MAX_SAFE_INTEGER),
      status: kind === "bans" ? "banned" : "ignored",
    };
  });
}

export interface SafeSettings {
  themeId?: string;
  reducedMotion?: boolean;
  performanceMode?: boolean;
  syncEnabled?: boolean;
}

export function sanitizeSettings(raw: unknown): SafeSettings {
  if (raw === undefined || raw === null) return {};
  if (!isRecord(raw)) {
    throw new ApiError(
      400,
      "invalid_settings",
      "Les réglages doivent être un objet.",
    );
  }
  const settings: SafeSettings = {};
  if (raw.themeId !== undefined) {
    settings.themeId = requiredText(raw.themeId, 64, "themeId");
  }
  if (raw.reducedMotion !== undefined) {
    settings.reducedMotion = asBoolean(raw.reducedMotion, "reducedMotion");
  }
  if (raw.performanceMode !== undefined) {
    settings.performanceMode = asBoolean(
      raw.performanceMode,
      "performanceMode",
    );
  }
  if (raw.syncEnabled !== undefined) {
    settings.syncEnabled = asBoolean(raw.syncEnabled, "syncEnabled");
  }
  return settings;
}

export interface SafeDevice {
  deviceKey: string;
  name: string;
  platform: Platform;
  appVersion: string | null;
}

export function sanitizeDevice(raw: unknown): SafeDevice {
  if (!isRecord(raw)) {
    throw new ApiError(400, "invalid_device", "L'appareil doit être un objet.");
  }
  return {
    deviceKey: requiredText(raw.deviceKey, 128, "deviceKey"),
    name: requiredText(raw.name, 80, "name"),
    platform: asPlatform(raw.platform),
    appVersion: optionalText(raw.appVersion, 40, "appVersion"),
  };
}

export function isValidCoverPath(path: string): boolean {
  return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg|jpeg|png)$/i.test(path);
}
