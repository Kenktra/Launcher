/**
 * Persistance locale du scanner intelligent.
 *
 * Tout reste dans localStorage, sous le préfixe « gl.launcher.scanner. » :
 * aucune règle n'est envoyée sur le réseau ni publiée aux autres utilisateurs.
 */
export const SCANNER_STORAGE_KEYS = {
  rules: 'gl.launcher.scanner.rules.v1',
  exclusions: 'gl.launcher.scanner.exclusions.v1',
  overrides: 'gl.launcher.scanner.overrides.v1',
  merges: 'gl.launcher.scanner.merges.v1',
  localIgnores: 'gl.launcher.scanner.ignores.v1',
  localAdded: 'gl.launcher.scanner.added.v1',
} as const;

export function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorageJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage plein ou indisponible : l'état mémoire reste utilisable.
  }
}

/** Normalise un dossier d'exclusion saisi par l'utilisateur. */
export function sanitizeExclusion(value: string): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  // Caractères de contrôle interdits : un dossier n'est pas un script.
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed.replace(/\\/g, '/').replace(/\/+$/, '');
}

/** Dossiers exclus par l'utilisateur, lus par le lancement des scans. */
export function readScannerExclusions(): string[] {
  const stored = readStorageJson<unknown>(SCANNER_STORAGE_KEYS.exclusions, []);
  if (!Array.isArray(stored)) return [];
  const out: string[] = [];
  for (const value of stored) {
    if (typeof value !== 'string') continue;
    const clean = sanitizeExclusion(value);
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}
