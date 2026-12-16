import type { Platform, ScanGame, ScanStatus } from '../types';

/**
 * Catégories du scanner intelligent Onyx Boot.
 *
 * Un exécutable n'est jamais supposé être un jeu par défaut : sans indice
 * suffisant, un élément reste dans « À identifier ».
 */
export type ScanCategory =
  | 'game'
  | 'application'
  | 'software'
  | 'devtool'
  | 'launcher'
  | 'emulator'
  | 'system'
  | 'junk'
  | 'unknown';

export const SCAN_CATEGORIES: ScanCategory[] = [
  'game',
  'application',
  'software',
  'launcher',
  'emulator',
  'devtool',
  'system',
  'unknown',
  'junk',
];

export const SCAN_CATEGORY_ORDER: ScanCategory[] = [
  'game',
  'application',
  'software',
  'launcher',
  'emulator',
  'devtool',
  'system',
  'unknown',
  'junk',
];

export const SCAN_CATEGORY_LABELS: Record<ScanCategory, string> = {
  game: 'Jeu',
  application: 'Application',
  software: 'Logiciel',
  launcher: 'Launcher',
  emulator: 'Émulateur',
  devtool: 'Outil de développement',
  system: 'Outil système',
  junk: 'Potentiellement inutile',
  unknown: 'À identifier',
};

export const SCAN_CATEGORY_TONES: Record<ScanCategory, string> = {
  game: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200',
  application: 'border-sky-300/25 bg-sky-400/10 text-sky-200',
  software: 'border-indigo-300/25 bg-indigo-400/10 text-indigo-200',
  launcher: 'border-cyan-300/25 bg-cyan-400/10 text-cyan-200',
  emulator: 'border-fuchsia-300/25 bg-fuchsia-400/10 text-fuchsia-200',
  devtool: 'border-amber-300/25 bg-amber-300/10 text-amber-100',
  system: 'border-slate-300/20 bg-slate-300/10 text-slate-200',
  junk: 'border-orange-300/25 bg-orange-400/10 text-orange-200',
  unknown: 'border-white/15 bg-white/[0.06] text-ink-secondary',
};

export interface RecognizedInfo {
  id: string;
  officialName: string;
  publisher: string;
  category: ScanCategory;
  version?: string;
  engine?: string;
}

export interface ClassificationReason {
  signal: string;
  detail: string;
  weight: number;
}

export interface LocalRule {
  signatureKey: string;
  category: ScanCategory;
  title?: string;
  launchPath?: string;
  updatedAt: string;
}

export interface ItemOverride {
  stableKey: string;
  category?: ScanCategory;
  title?: string;
  launchPath?: string;
  updatedAt: string;
}

export interface MergeRecord {
  groupId: string;
  primaryKey: string;
  keys: string[];
  paths: string[];
  mergedAt: string;
}

export interface ScanAnalysis {
  stableKey: string;
  title: string;
  originalTitle: string;
  /** Chemin réellement détecté sur le disque. */
  path: string;
  /** Chemin utilisé pour le lancement (corrigé ou hérité d'une règle). */
  launchPath: string;
  folder: string;
  category: ScanCategory;
  confidence: number;
  recognized: RecognizedInfo | null;
  reasons: ClassificationReason[];
  needsReview: boolean;
  /** Une règle locale apprise a été appliquée à cet élément. */
  learned: boolean;
  status: ScanStatus;
  nativeStatus: ScanStatus;
  source: string;
  sizeBytes: number;
  platform: Platform;
  altPaths: string[];
  mergedFrom: string[];
  duplicateGroup: string | null;
  isDuplicate: boolean;
  signatureKey: string;
  override: ItemOverride | null;
  rule: LocalRule | null;
  raw: ScanGame;
}

export interface DuplicateGroup {
  id: string;
  key: string;
  title: string;
  category: ScanCategory;
  items: ScanAnalysis[];
}

export interface ScannerSummaryStats {
  total: number;
  games: number;
  applications: number;
  software: number;
  launchers: number;
  emulators: number;
  devtools: number;
  system: number;
  junk: number;
  unknown: number;
  duplicates: number;
  needsReview: number;
}

export interface ScannerComputation {
  items: ScanAnalysis[];
  duplicateGroups: DuplicateGroup[];
  summary: ScannerSummaryStats;
}

export interface ScannerKnowledgeState {
  rules: LocalRule[];
  exclusions: string[];
  overrides: ItemOverride[];
  merges: MergeRecord[];
  localIgnores: string[];
  localAdded: string[];
}

export interface RulesImportResult {
  ok: boolean;
  error?: string;
  imported?: number;
}
