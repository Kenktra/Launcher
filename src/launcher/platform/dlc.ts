import type { StudioGame } from '../studios/types';
import { compareSemver, isValidSemver, uniqueStrings } from './utils';

/**
 * DLC et contenus additionnels — domaine pur.
 *
 * Un DLC appartient toujours à un jeu parent publié. Sa version est
 * indépendante de celle du jeu : une mise à jour du parent ne casse pas
 * automatiquement le DLC, mais la compatibilité est vérifiée avant chaque
 * installation ou mise à jour et un avertissement est affiché sinon.
 */

export type DlcCategory = 'characters' | 'extensions' | 'packs' | 'other';

export type DlcStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'changes-requested'
  | 'suspended';

export type DlcModerationDecision = 'approved' | 'rejected' | 'changes-requested' | 'suspend' | 'reactivate';

export interface DlcCategoryDefinition {
  id: DlcCategory;
  label: string;
  description: string;
  subtypes: string[];
}

export const DLC_CATEGORIES: DlcCategoryDefinition[] = [
  {
    id: 'characters',
    label: 'Personnages',
    description: 'Nouveaux personnages, personnages jouables, skins ou apparences.',
    subtypes: ['Nouveau personnage', 'Personnage jouable', 'Skin / apparence'],
  },
  {
    id: 'extensions',
    label: 'Extensions',
    description:
      'Nouvelles zones, nouveaux niveaux, nouvelles campagnes, nouvelles histoires ou fonctionnalités de gameplay.',
    subtypes: [
      'Nouvelle zone',
      'Nouveau niveau',
      'Nouvelle campagne',
      'Nouvelle histoire',
      'Fonctionnalité de gameplay',
    ],
  },
  {
    id: 'packs',
    label: 'Packs',
    description: 'Packs de ressources, packs cosmétiques, packs d’objets ou packs de contenu.',
    subtypes: ['Pack de ressources', 'Pack cosmétique', 'Pack d’objets', 'Pack de contenu'],
  },
  {
    id: 'other',
    label: 'Autres',
    description:
      'Bandes originales, contenus bonus, extensions techniques et autres contenus additionnels.',
    subtypes: ['Bande originale', 'Contenu bonus', 'Extension technique', 'Autre contenu additionnel'],
  },
];

export const DLC_CATEGORY_BY_ID: Record<DlcCategory, DlcCategoryDefinition> = Object.fromEntries(
  DLC_CATEGORIES.map((category) => [category.id, category]),
) as Record<DlcCategory, DlcCategoryDefinition>;

export const DLC_STATUS_LABELS: Record<DlcStatus, string> = {
  draft: 'Brouillon',
  pending: 'En attente de validation',
  approved: 'Approuvé',
  rejected: 'Refusé',
  'changes-requested': 'Corrections demandées',
  suspended: 'Suspendu',
};

export const DLC_STATUS_CLASSES: Record<DlcStatus, string> = {
  draft: 'border-white/15 bg-white/[0.06] text-ink-secondary',
  pending: 'border-amber-300/35 bg-amber-300/10 text-amber-100',
  approved: 'border-emerald-300/35 bg-emerald-300/10 text-emerald-100',
  rejected: 'border-rose-300/35 bg-rose-300/10 text-rose-100',
  'changes-requested': 'border-orange-300/35 bg-orange-300/10 text-orange-100',
  suspended: 'border-rose-300/35 bg-rose-300/10 text-rose-100',
};

export interface DlcFile {
  name: string;
  sizeBytes: number;
  format: string;
  sha256: string;
}

export interface DlcInput {
  gameId: string;
  name: string;
  description: string;
  category: DlcCategory;
  /** Sous-type prédéfini de la catégorie (facultatif si un type personnalisé est fourni). */
  subtype: string;
  /** Type personnalisé libre, utile hors des sous-types proposés. */
  customType: string;
  logoUrl: string;
  coverUrl: string;
  screenshots: string[];
  version: string;
  files: DlcFile[];
  publishDate: string;
  compatibility: {
    minGameVersion: string;
    maxGameVersion: string;
  };
  prerequisites: {
    requiredDlcIds: string[];
    technical: string[];
  };
  incompatibilities: string[];
  changelog: string;
}

export interface DlcContent extends DlcInput {
  id: string;
  studioId: string;
  status: DlcStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  submittedBy?: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionReason?: string;
}

export interface DlcInstallation {
  /** Identifiant stable : dlcId + empreinte anonyme du compte/appareil. */
  id: string;
  dlcId: string;
  gameId: string;
  version: string;
  installedAt: string;
  updatedAt: string;
  ownerRef: string;
}

export interface DlcCompatibilityIssue {
  code: string;
  message: string;
  blocking: boolean;
}

export interface DlcCompatibilityResult {
  ok: boolean;
  issues: DlcCompatibilityIssue[];
}

export interface DlcCompatibilityArgs {
  game: Pick<StudioGame, 'id' | 'status' | 'version'>;
  dlc: DlcContent;
  allDlcs: DlcContent[];
  installedDlcIds: string[];
  gameVersion?: string;
  /**
   * `install` (strict) pour une nouvelle installation ou une mise à jour ;
   * `installed` (avertissements non bloquants) pour un DLC déjà présent.
   */
  mode?: 'install' | 'installed';
}

export function dlcCategoryLabel(category: DlcCategory): string {
  return DLC_CATEGORY_BY_ID[category]?.label ?? 'Autres';
}

export function dlcTypeLabel(dlc: Pick<DlcContent, 'category' | 'subtype' | 'customType'>): string {
  const custom = dlc.customType.trim();
  const subtype = dlc.subtype.trim();
  const base = dlcCategoryLabel(dlc.category);
  if (custom && subtype) return `${base} · ${subtype} · ${custom}`;
  if (custom) return `${base} · ${custom}`;
  if (subtype) return `${base} · ${subtype}`;
  return base;
}

export function emptyDlcInput(gameId = '', minGameVersion = '1.0.0'): DlcInput {
  return {
    gameId,
    name: '',
    description: '',
    category: 'extensions',
    subtype: DLC_CATEGORY_BY_ID.extensions.subtypes[0] ?? '',
    customType: '',
    logoUrl: '',
    coverUrl: '',
    screenshots: [],
    version: '1.0.0',
    files: [],
    publishDate: new Date().toISOString().slice(0, 10),
    compatibility: { minGameVersion, maxGameVersion: '' },
    prerequisites: { requiredDlcIds: [], technical: [] },
    incompatibilities: [],
    changelog: '',
  };
}

export function normalizeDlcInput(input: DlcInput): DlcInput {
  return {
    ...input,
    gameId: input.gameId.trim(),
    name: input.name.trim(),
    description: input.description.trim(),
    subtype: input.subtype.trim(),
    customType: input.customType.trim(),
    logoUrl: input.logoUrl.trim(),
    coverUrl: input.coverUrl.trim(),
    screenshots: uniqueStrings(input.screenshots ?? []),
    version: input.version.trim(),
    files: (input.files ?? []).map((file) => ({
      name: file.name.trim(),
      sizeBytes: Number(file.sizeBytes) || 0,
      format: file.format.trim(),
      sha256: file.sha256.trim().toLowerCase(),
    })),
    publishDate: input.publishDate.trim(),
    compatibility: {
      minGameVersion: input.compatibility?.minGameVersion?.trim() ?? '',
      maxGameVersion: input.compatibility?.maxGameVersion?.trim() ?? '',
    },
    prerequisites: {
      requiredDlcIds: uniqueStrings(input.prerequisites?.requiredDlcIds ?? []),
      technical: uniqueStrings(input.prerequisites?.technical ?? []),
    },
    incompatibilities: uniqueStrings(input.incompatibilities ?? []),
    changelog: input.changelog.trim(),
  };
}

function hasDependencyCycle(graph: Map<string, string[]>, start: string): boolean {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (node: string): boolean => {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of graph.get(node) ?? []) {
      if (visit(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  };
  return visit(start);
}

export function validateDlcInput(
  rawInput: DlcInput,
  allDlcs: DlcContent[],
  options: { requireFiles?: boolean; currentId?: string } = {},
): string[] {
  const input = normalizeDlcInput(rawInput);
  const errors: string[] = [];
  if (!input.gameId) errors.push('Choisis le jeu parent du DLC.');
  if (input.name.length < 2) errors.push('Donne un nom au contenu additionnel (2 caractères minimum).');
  if (input.description.length < 10) {
    errors.push('La description doit contenir au moins 10 caractères.');
  }
  if (!DLC_CATEGORIES.some((category) => category.id === input.category)) {
    errors.push('Choisis une catégorie de contenu.');
  }
  if (!input.subtype && !input.customType) {
    errors.push('Précise un sous-type ou un type personnalisé.');
  }
  if (!isValidSemver(input.version)) {
    errors.push('Numéro de version du DLC invalide. Utilise le format 1.0.0.');
  }
  if (!isValidSemver(input.compatibility.minGameVersion)) {
    errors.push('Version minimale du jeu parent invalide. Utilise le format 1.0.0.');
  }
  if (input.compatibility.maxGameVersion && !isValidSemver(input.compatibility.maxGameVersion)) {
    errors.push('Version maximale du jeu parent invalide. Utilise le format 1.0.0.');
  }
  if (
    isValidSemver(input.compatibility.minGameVersion) &&
    isValidSemver(input.compatibility.maxGameVersion) &&
    compareSemver(input.compatibility.maxGameVersion, input.compatibility.minGameVersion) < 0
  ) {
    errors.push('La version maximale doit être supérieure ou égale à la version minimale.');
  }
  if (!input.publishDate || Number.isNaN(Date.parse(input.publishDate))) {
    errors.push('Indique une date de publication valide.');
  }
  if (input.changelog.length < 5) errors.push('Ajoute un changelog pour ce DLC.');

  const hasAnyFileContent = input.files.length > 0;
  if ((options.requireFiles || hasAnyFileContent) && input.files.length === 0) {
    errors.push('Ajoute au moins un fichier pour soumettre le DLC.');
  }
  for (const file of input.files) {
    if (!file.name) errors.push('Chaque fichier du DLC doit avoir un nom.');
    if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
      errors.push(`La taille de « ${file.name || 'un fichier'} » doit être supérieure à 0 octet.`);
    }
    if (!/^[0-9a-f]{64}$/.test(file.sha256)) {
      errors.push(
        `L’empreinte SHA-256 de « ${file.name || 'un fichier'} » doit contenir 64 caractères hexadécimaux.`,
      );
    }
  }

  const byId = new Map(allDlcs.map((dlc) => [dlc.id, dlc]));
  const graph = new Map<string, string[]>();
  for (const dlc of allDlcs) graph.set(dlc.id, dlc.prerequisites.requiredDlcIds);
  const selfNode = options.currentId ?? '__nouveau_dlc__';
  graph.set(selfNode, input.prerequisites.requiredDlcIds);

  for (const depId of input.prerequisites.requiredDlcIds) {
    if (depId === options.currentId) {
      errors.push('Un DLC ne peut pas dépendre de lui-même.');
      continue;
    }
    const dependency = byId.get(depId);
    if (!dependency) {
      errors.push('Une dépendance requise est introuvable.');
      continue;
    }
    if (dependency.gameId !== input.gameId) {
      errors.push(`La dépendance « ${dependency.name} » appartient à un autre jeu.`);
    }
    if (input.incompatibilities.includes(depId)) {
      errors.push(`« ${dependency.name} » ne peut pas être à la fois requis et incompatible.`);
    }
  }
  for (const incId of input.incompatibilities) {
    if (incId === options.currentId) {
      errors.push('Un DLC ne peut pas être incompatible avec lui-même.');
      continue;
    }
    const incompatible = byId.get(incId);
    if (!incompatible) {
      errors.push('Une incompatibilité déclarée est introuvable.');
      continue;
    }
    if (incompatible.gameId !== input.gameId) {
      errors.push(`L’incompatibilité « ${incompatible.name} » appartient à un autre jeu.`);
    }
  }
  if (hasDependencyCycle(graph, selfNode)) {
    errors.push('Les dépendances de ce DLC forment une boucle.');
  }

  return Array.from(new Set(errors));
}

export function checkDlcCompatibility({
  game,
  dlc,
  allDlcs,
  installedDlcIds,
  gameVersion,
  mode,
}: DlcCompatibilityArgs): DlcCompatibilityResult {
  const installed = installedDlcIds.includes(dlc.id);
  const strict = (mode ?? (installed ? 'installed' : 'install')) === 'install';
  const issues: DlcCompatibilityIssue[] = [];
  const parentVersion = (gameVersion ?? game.version ?? '').trim();

  if (dlc.status !== 'approved') {
    issues.push({
      code: 'not-approved',
      message: installed
        ? `Ce contenu est « ${DLC_STATUS_LABELS[dlc.status].toLowerCase()} » : il reste installé mais n’est plus distribuable.`
        : 'Ce contenu n’est pas approuvé et ne peut pas être installé.',
      blocking: strict,
    });
  }
  if (game.status !== 'published') {
    issues.push({
      code: 'game-unavailable',
      message: 'Le jeu parent n’est pas publié ou est suspendu.',
      blocking: strict,
    });
  }

  if (!isValidSemver(parentVersion)) {
    issues.push({
      code: 'parent-version-invalid',
      message: 'La version du jeu parent est invalide.',
      blocking: strict,
    });
  } else if (isValidSemver(dlc.compatibility.minGameVersion)) {
    if (compareSemver(parentVersion, dlc.compatibility.minGameVersion) < 0) {
      issues.push({
        code: 'parent-version-too-old',
        message: `Version du jeu ${parentVersion} trop ancienne : ce contenu exige la version ${dlc.compatibility.minGameVersion} minimum.`,
        blocking: strict,
      });
    }
  }
  if (
    isValidSemver(parentVersion) &&
    dlc.compatibility.maxGameVersion &&
    isValidSemver(dlc.compatibility.maxGameVersion) &&
    compareSemver(parentVersion, dlc.compatibility.maxGameVersion) > 0
  ) {
    issues.push({
      code: 'parent-version-too-new',
      message: `Version du jeu ${parentVersion} plus récente que la plage compatible (maximum ${dlc.compatibility.maxGameVersion}).`,
      blocking: strict,
    });
  }

  if (dlc.prerequisites.requiredDlcIds.length > 0) {
    const byId = new Map(allDlcs.map((item) => [item.id, item]));
    for (const depId of dlc.prerequisites.requiredDlcIds) {
      const dependency = byId.get(depId);
      if (!dependency || dependency.gameId !== dlc.gameId) {
        issues.push({
          code: 'missing-dependency',
          message: 'Une dépendance requise est introuvable pour ce jeu.',
          blocking: true,
        });
        continue;
      }
      if (dependency.status !== 'approved') {
        issues.push({
          code: 'dependency-not-approved',
          message: `Le contenu requis « ${dependency.name} » n’est pas approuvé.`,
          blocking: strict,
        });
      } else if (!installedDlcIds.includes(depId)) {
        issues.push({
          code: 'dependency-not-installed',
          message: `Le contenu requis « ${dependency.name} » doit d’abord être installé.`,
          blocking: strict,
        });
      }
    }
  }

  for (const incId of dlc.incompatibilities) {
    if (incId === dlc.id) continue;
    if (installedDlcIds.includes(incId)) {
      const incompatible = allDlcs.find((item) => item.id === incId);
      issues.push({
        code: 'incompatible-installed',
        message: `Incompatible avec « ${incompatible?.name ?? 'un contenu'} » actuellement installé.`,
        blocking: strict,
      });
    }
  }

  const graph = new Map<string, string[]>();
  for (const item of allDlcs) graph.set(item.id, item.prerequisites.requiredDlcIds);
  if (hasDependencyCycle(graph, dlc.id)) {
    issues.push({
      code: 'dependency-cycle',
      message: 'Les dépendances de ce contenu forment une boucle.',
      blocking: true,
    });
  }

  return { ok: !issues.some((issue) => issue.blocking), issues };
}

export function installationsForActor(
  actor: string | null | undefined,
  installations: DlcInstallation[],
  ownerRef: string,
): DlcInstallation[] {
  if (!actor?.trim()) return [];
  return installations.filter((installation) => installation.ownerRef === ownerRef);
}

export function canEditDlc(dlc: DlcContent): boolean {
  return dlc.status === 'draft' || dlc.status === 'rejected' || dlc.status === 'changes-requested' || dlc.status === 'approved';
}

export function canSubmitDlc(dlc: DlcContent): boolean {
  return dlc.status === 'draft' || dlc.status === 'rejected' || dlc.status === 'changes-requested';
}
