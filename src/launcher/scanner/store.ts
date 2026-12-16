import { create } from 'zustand';
import { useToastStore } from '@/stores/toastStore';
import { bridge } from '../bridge';
import { isTauriRuntime } from '@/config/env';
import { useLauncherStore } from '../store';
import {
  exportRulesJson,
  isScanCategory,
  parseRulesImport,
  type RulesParseResult,
} from './engine';
import {
  SCANNER_STORAGE_KEYS,
  readScannerExclusions,
  readStorageJson,
  sanitizeExclusion,
  writeStorageJson,
} from './storage';
import {
  SCAN_CATEGORIES,
  type DuplicateGroup,
  type ItemOverride,
  type LocalRule,
  type MergeRecord,
  type RulesImportResult,
  type ScanAnalysis,
  type ScanCategory,
  type ScannerKnowledgeState,
} from './types';

function nowIso(): string {
  return new Date().toISOString();
}

function pushToast(toast: {
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}): void {
  useToastStore.getState().pushToast(toast);
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter((value) => typeof value === 'string' && value.trim().length > 0)));
}

/** Relit l'état local persisté (utilisé au démarrage et par les tests). */
export function readScannerStateFromStorage(): ScannerKnowledgeState {
  const rulesRaw = readStorageJson<unknown>(SCANNER_STORAGE_KEYS.rules, []);
  let rules: LocalRule[] = [];
  if (Array.isArray(rulesRaw)) {
    const imported = parseRulesImport(
      JSON.stringify({ schemaVersion: 1, rules: rulesRaw }),
    );
    if (imported.ok && imported.rules) rules = imported.rules;
  }

  const overridesRaw = readStorageJson<unknown>(SCANNER_STORAGE_KEYS.overrides, []);
  const overrides: ItemOverride[] = [];
  if (Array.isArray(overridesRaw)) {
    for (const entry of overridesRaw) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      if (typeof item.stableKey !== 'string' || !item.stableKey) continue;
      const override: ItemOverride = {
        stableKey: item.stableKey,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso(),
      };
      if (isScanCategory(item.category)) override.category = item.category;
      if (typeof item.title === 'string' && item.title.trim()) override.title = item.title.trim();
      if (typeof item.launchPath === 'string' && item.launchPath.trim()) {
        override.launchPath = item.launchPath.trim();
      }
      if (override.category || override.title || override.launchPath) overrides.push(override);
    }
  }

  const mergesRaw = readStorageJson<unknown>(SCANNER_STORAGE_KEYS.merges, []);
  const merges: MergeRecord[] = [];
  if (Array.isArray(mergesRaw)) {
    for (const entry of mergesRaw) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      if (
        typeof item.groupId !== 'string' ||
        typeof item.primaryKey !== 'string' ||
        !Array.isArray(item.keys) ||
        !Array.isArray(item.paths)
      ) {
        continue;
      }
      merges.push({
        groupId: item.groupId,
        primaryKey: item.primaryKey,
        keys: uniqueStrings(item.keys.map((key) => String(key))),
        paths: uniqueStrings(item.paths.map((value) => String(value))),
        mergedAt: typeof item.mergedAt === 'string' ? item.mergedAt : nowIso(),
      });
    }
  }

  const localIgnoresRaw = readStorageJson<unknown>(SCANNER_STORAGE_KEYS.localIgnores, []);
  const localAddedRaw = readStorageJson<unknown>(SCANNER_STORAGE_KEYS.localAdded, []);
  return {
    rules,
    exclusions: readScannerExclusions(),
    overrides,
    merges,
    localIgnores: Array.isArray(localIgnoresRaw)
      ? uniqueStrings(localIgnoresRaw.map((value) => String(value)))
      : [],
    localAdded: Array.isArray(localAddedRaw)
      ? uniqueStrings(localAddedRaw.map((value) => String(value)))
      : [],
  };
}

function persistKnowledge(state: ScannerKnowledgeState): void {
  writeStorageJson(SCANNER_STORAGE_KEYS.rules, state.rules);
  writeStorageJson(SCANNER_STORAGE_KEYS.exclusions, state.exclusions);
  writeStorageJson(SCANNER_STORAGE_KEYS.overrides, state.overrides);
  writeStorageJson(SCANNER_STORAGE_KEYS.merges, state.merges);
  writeStorageJson(SCANNER_STORAGE_KEYS.localIgnores, state.localIgnores);
  writeStorageJson(SCANNER_STORAGE_KEYS.localAdded, state.localAdded);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Action impossible.';
}

export interface ScannerStoreState extends ScannerKnowledgeState {
  /** Incrémenté quand l'utilisateur relance l'analyse d'un élément. */
  epoch: number;
  lastReanalyzedKey: string | null;
  upsertRule: (input: {
    signatureKey: string;
    category: ScanCategory;
    title?: string;
    launchPath?: string;
  }) => LocalRule;
  removeRule: (signatureKey: string) => void;
  setOverride: (
    stableKey: string,
    patch: { category?: ScanCategory; title?: string; launchPath?: string },
  ) => void;
  clearOverride: (stableKey: string) => void;
  addExclusion: (folder: string) => boolean;
  removeExclusion: (folder: string) => void;
  mergeGroup: (group: DuplicateGroup) => void;
  unmergeGroup: (groupId: string) => void;
  acceptItem: (item: ScanAnalysis) => Promise<boolean>;
  ignoreItem: (item: ScanAnalysis) => Promise<boolean>;
  restoreItem: (item: ScanAnalysis) => Promise<boolean>;
  importRules: (text: string) => RulesImportResult;
  exportRules: () => string;
  resetKnowledge: () => void;
  reanalyze: (stableKey?: string) => void;
}

export const useScannerStore = create<ScannerStoreState>((set, get) => {
  const persist = () => {
    const state = get();
    persistKnowledge({
      rules: state.rules,
      exclusions: state.exclusions,
      overrides: state.overrides,
      merges: state.merges,
      localIgnores: state.localIgnores,
      localAdded: state.localAdded,
    });
  };

  return {
    ...readScannerStateFromStorage(),
    epoch: 0,
    lastReanalyzedKey: null,

    upsertRule: (input) => {
      const signatureKey = input.signatureKey.trim();
      const rule: LocalRule = {
        signatureKey,
        category: input.category,
        updatedAt: nowIso(),
      };
      const title = input.title?.trim();
      const launchPath = input.launchPath?.trim();
      if (title) rule.title = title;
      if (launchPath) rule.launchPath = launchPath;
      const rules = [
        ...get().rules.filter((item) => item.signatureKey !== signatureKey),
        rule,
      ];
      set({ rules });
      persist();
      return rule;
    },

    removeRule: (signatureKey) => {
      set({ rules: get().rules.filter((rule) => rule.signatureKey !== signatureKey) });
      persist();
    },

    setOverride: (stableKey, patch) => {
      const existing = get().overrides.find((item) => item.stableKey === stableKey);
      const next: ItemOverride = {
        ...(existing ?? { stableKey }),
        stableKey,
        updatedAt: nowIso(),
      };
      if (patch.category !== undefined) next.category = patch.category;
      if (patch.title !== undefined) {
        const title = patch.title.trim();
        if (title) next.title = title;
        else delete next.title;
      }
      if (patch.launchPath !== undefined) {
        const launchPath = patch.launchPath.trim();
        if (launchPath) next.launchPath = launchPath;
        else delete next.launchPath;
      }
      const overrides = [...get().overrides.filter((item) => item.stableKey !== stableKey), next];
      set({ overrides });
      persist();
    },

    clearOverride: (stableKey) => {
      set({ overrides: get().overrides.filter((item) => item.stableKey !== stableKey) });
      persist();
    },

    addExclusion: (folder) => {
      const clean = sanitizeExclusion(folder);
      if (!clean) return false;
      const lower = clean.toLowerCase();
      if (get().exclusions.some((item) => item.toLowerCase() === lower)) return false;
      set({ exclusions: [...get().exclusions, clean] });
      persist();
      return true;
    },

    removeExclusion: (folder) => {
      set({ exclusions: get().exclusions.filter((item) => item !== folder) });
      persist();
    },

    mergeGroup: (group) => {
      if (group.items.length < 2) return;
      const primary = group.items[0];
      const record: MergeRecord = {
        groupId: group.id,
        primaryKey: primary.stableKey,
        keys: group.items.map((item) => item.stableKey),
        paths: uniqueStrings(group.items.map((item) => item.launchPath)),
        mergedAt: nowIso(),
      };
      set({
        merges: [...get().merges.filter((item) => item.groupId !== group.id), record],
      });
      persist();
      pushToast({
        tone: 'success',
        title: 'Doublons fusionnés',
        description: `${group.items.length} chemins conservés pour « ${group.title} ». Aucun fichier n’est supprimé.`,
      });
    },

    unmergeGroup: (groupId) => {
      set({ merges: get().merges.filter((item) => item.groupId !== groupId) });
      persist();
    },

    acceptItem: async (item) => {
      if (item.category === 'unknown') {
        pushToast({
          tone: 'info',
          title: 'À identifier d’abord',
          description: 'Choisis une catégorie pour cet élément avant de l’ajouter à la bibliothèque.',
        });
        return false;
      }
      if (item.category === 'junk') {
        pushToast({
          tone: 'info',
          title: 'Élément technique',
          description: 'Corrige sa catégorie s’il s’agit bien d’un jeu ou d’une application.',
        });
        return false;
      }
      const title = (item.title || item.originalTitle || '').trim();
      const launchPath = (item.launchPath || item.path || '').trim();
      if (!title || !launchPath) {
        pushToast({ tone: 'error', title: 'Ajout impossible', description: 'Nom ou chemin manquant.' });
        return false;
      }
      const native = isTauriRuntime();
      const corrected = item.launchPath !== item.path || item.title !== item.originalTitle;
      try {
        if (!corrected && native) {
          await useLauncherStore.getState().scanAction(item.stableKey, 'accept');
        } else {
          await bridge.addGame({ path: launchPath, title });
          if (native) {
            try {
              await bridge.scanAction(item.stableKey, 'ignore');
            } catch {
              // L'ajout manuel reste valide même si le résultat de scan a disparu.
            }
          }
          await useLauncherStore.getState().refreshGames();
          if (native) await useLauncherStore.getState().refreshScan();
        }
        const localAdded = uniqueStrings([...get().localAdded, item.stableKey]);
        const localIgnores = get().localIgnores.filter((key) => key !== item.stableKey);
        set({ localAdded, localIgnores });
        persist();
        pushToast({
          tone: 'success',
          title: 'Ajouté à la bibliothèque',
          description: `${title} est prêt, Boss.`,
        });
        return true;
      } catch (error) {
        const message = errorMessage(error);
        pushToast({ tone: 'error', title: 'Ajout impossible', description: message });
        return false;
      }
    },

    ignoreItem: async (item) => {
      const localIgnores = uniqueStrings([...get().localIgnores, item.stableKey]);
      set({ localIgnores });
      persist();
      if (isTauriRuntime()) {
        try {
          await bridge.scanAction(item.stableKey, 'ignore');
          await useLauncherStore.getState().refreshScan();
        } catch (error) {
          const message = errorMessage(error);
          pushToast({ tone: 'error', title: 'Action impossible', description: message });
          return false;
        }
      }
      pushToast({ tone: 'info', title: 'Élément ignoré', description: 'Il reste consultable et rien n’est supprimé.' });
      return true;
    },

    restoreItem: async (item) => {
      set({ localIgnores: get().localIgnores.filter((key) => key !== item.stableKey) });
      persist();
      if (isTauriRuntime() && item.nativeStatus === 'ignored') {
        try {
          await bridge.scanAction(item.stableKey, 'unignore');
          await useLauncherStore.getState().refreshScan();
        } catch (error) {
          const message = errorMessage(error);
          pushToast({ tone: 'error', title: 'Action impossible', description: message });
          return false;
        }
      }
      return true;
    },

    importRules: (text) => {
      const parsed: RulesParseResult = parseRulesImport(text);
      if (!parsed.ok || !parsed.rules) {
        return { ok: false, error: parsed.error ?? 'Règles invalides.' };
      }
      const map = new Map<string, LocalRule>();
      for (const rule of get().rules) map.set(rule.signatureKey, rule);
      for (const rule of parsed.rules) map.set(rule.signatureKey, rule);
      const rules = Array.from(map.values()).slice(-500);
      set({ rules });
      persist();
      pushToast({
        tone: 'success',
        title: 'Règles locales importées',
        description: `${parsed.rules.length} règle(s) appliquée(s) à cet appareil uniquement.`,
      });
      return { ok: true, imported: parsed.rules.length };
    },

    exportRules: () => exportRulesJson(get().rules),

    resetKnowledge: () => {
      set({ rules: [], overrides: [], merges: [], localIgnores: [], localAdded: [] });
      persist();
      pushToast({
        tone: 'info',
        title: 'Base locale réinitialisée',
        description: 'Les règles apprises et corrections sont oubliées. Les exclusions de dossiers sont conservées.',
      });
    },

    reanalyze: (stableKey) => {
      set({ epoch: get().epoch + 1, lastReanalyzedKey: stableKey ?? null });
    },
  };
});

export function resetScannerStoreForTests(): void {
  const empty: ScannerKnowledgeState = {
    rules: [],
    exclusions: [],
    overrides: [],
    merges: [],
    localIgnores: [],
    localAdded: [],
  };
  useScannerStore.setState({ ...empty, epoch: 0, lastReanalyzedKey: null });
  persistKnowledge(empty);
}

// `SCAN_CATEGORIES` est utile aux formulaires de correction.
export { SCAN_CATEGORIES };
