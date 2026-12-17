import { canonicalJson } from './schema';

/**
 * Registre des sections de preset. Chaque domaine (thème, widgets, profils,
 * notifications, mobile, bibliothèque…) enregistre un adaptateur qui sait
 * capturer sa configuration et l'appliquer. Un preset ne peut appeler que ces
 * adaptateurs : aucun code arbitraire n'est exécuté.
 */

export interface MissingComponent {
  section: string;
  item: string;
  reason: string;
}

export interface PresetDiffEntry {
  id: string;
  label: string;
  changes: string[];
}

export interface ApplyPresetResult {
  applied: string[];
  skipped: string[];
  missing: MissingComponent[];
}

export interface PresetSectionAdapter {
  id: string;
  label: string;
  description: string;
  capture: () => unknown;
  apply: (value: unknown) => void;
  /** Renvoie un message d'erreur si la valeur de la section est invalide. */
  validate?: (value: unknown) => string | null;
  /** Composants requis absents (widget inconnu, police, thème…). */
  checkComponents?: (value: unknown) => MissingComponent[];
  /** Résumé lisible des changements pour le diff. */
  summarize?: (value: unknown) => string[];
}

const adapters = new Map<string, PresetSectionAdapter>();
const listeners = new Set<() => void>();

export function registerPresetSection(adapter: PresetSectionAdapter): void {
  adapters.set(adapter.id, adapter);
  for (const listener of listeners) listener();
}

export function unregisterPresetSection(id: string): void {
  adapters.delete(id);
  for (const listener of listeners) listener();
}

export function subscribePresetSections(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function listPresetSections(): PresetSectionAdapter[] {
  return Array.from(adapters.values());
}

export function presetSectionIds(): string[] {
  return listPresetSections().map((adapter) => adapter.id);
}

export function capturePresetSections(ids?: string[]): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const adapter of listPresetSections()) {
    if (ids && !ids.includes(adapter.id)) continue;
    payload[adapter.id] = adapter.capture();
  }
  return payload;
}

export function collectMissingComponents(payload: Record<string, unknown>): MissingComponent[] {
  const missing: MissingComponent[] = [];
  for (const adapter of listPresetSections()) {
    if (!(adapter.id in payload) || !adapter.checkComponents) continue;
    missing.push(...adapter.checkComponents(payload[adapter.id]));
  }
  return missing;
}

export function validatePresetSections(payload: Record<string, unknown>): {
  errors: string[];
  missing: MissingComponent[];
} {
  const errors: string[] = [];
  for (const adapter of listPresetSections()) {
    if (!(adapter.id in payload)) continue;
    const message = adapter.validate?.(payload[adapter.id]);
    if (message) errors.push(`${adapter.label} : ${message}`);
  }
  return { errors, missing: collectMissingComponents(payload) };
}

/**
 * Applique les sections choisies d'un payload. Les sections inconnues,
 * invalides ou dont un composant manque sont ignorées et signalées ; les
 * autres paramètres de l'utilisateur ne sont jamais remplacés.
 */
export function applyPresetSections(
  payload: Record<string, unknown>,
  selected: string[],
): ApplyPresetResult {
  const applied: string[] = [];
  const skipped: string[] = [];
  const missing: MissingComponent[] = [];
  for (const adapter of listPresetSections()) {
    if (!selected.includes(adapter.id)) continue;
    if (!(adapter.id in payload)) {
      skipped.push(adapter.id);
      continue;
    }
    const value = payload[adapter.id];
    const error = adapter.validate?.(value);
    if (error) {
      skipped.push(adapter.id);
      continue;
    }
    const sectionMissing = adapter.checkComponents?.(value) ?? [];
    if (sectionMissing.length > 0) {
      missing.push(...sectionMissing);
      // Pour le thème, un thème de base absent rend la section inapplicable.
      if (adapter.id === 'theme') {
        skipped.push(adapter.id);
        continue;
      }
    }
    try {
      adapter.apply(value);
      applied.push(adapter.id);
    } catch {
      skipped.push(adapter.id);
    }
  }
  return { applied, skipped, missing };
}

/** Différences entre la configuration actuelle et un payload entrant. */
export function diffPresetPayload(
  current: Record<string, unknown>,
  incoming: Record<string, unknown>,
): PresetDiffEntry[] {
  const entries: PresetDiffEntry[] = [];
  for (const adapter of listPresetSections()) {
    if (!(adapter.id in incoming)) continue;
    const before = current[adapter.id];
    const after = incoming[adapter.id];
    if (canonicalJson(before) === canonicalJson(after)) continue;
    const changes = (() => {
      try {
        return adapter.summarize ? adapter.summarize(after) : [];
      } catch {
        return [];
      }
    })();
    entries.push({
      id: adapter.id,
      label: adapter.label,
      changes: changes.length > 0 ? changes : ['Configuration différente de l’actuelle'],
    });
  }
  return entries;
}
