import type { StudioGame, Submission } from '../studios/types';
import type { CreateGameInput, SubmitGameInput } from '../studios/store';
import { useStudiosStore } from '../studios/store';
import { can } from '../studios/permissions';
import { CATEGORIES } from '../studios/model';
import type { PublishDraft, ReleaseChannel } from './types';
import { isValidSemver, parseCommaList, parseLineList, sha256Hex, uniqueStrings } from './utils';

export interface ReleaseChannelDefinition {
  id: ReleaseChannel;
  label: string;
  short: string;
  description: string;
  publicHint: string;
  tone: string;
  badgeClass: string;
}

export const RELEASE_CHANNELS: ReleaseChannelDefinition[] = [
  {
    id: 'stable',
    label: 'Version stable',
    short: 'Stable',
    description:
      'Version aboutie, testée et recommandée à tous les joueurs. Elle devient la version publique de référence.',
    publicHint: 'Recommandée à tous les joueurs.',
    tone: 'success',
    badgeClass: 'border-emerald-300/35 bg-emerald-300/10 text-emerald-100',
  },
  {
    id: 'alpha',
    label: 'Alpha',
    short: 'Alpha',
    description:
      'Première version expérimentale : le contenu peut être incomplet, instable ou changer fortement.',
    publicHint: 'Version de test précoce, réservée aux joueurs avertis.',
    tone: 'danger',
    badgeClass: 'border-rose-300/35 bg-rose-300/10 text-rose-100',
  },
  {
    id: 'beta',
    label: 'Bêta',
    short: 'Bêta',
    description:
      'Version proche de la sortie : les fonctionnalités principales sont là, mais des bugs restent possibles.',
    publicHint: 'Version de test avancée, des corrections sont encore attendues.',
    tone: 'warning',
    badgeClass: 'border-amber-300/35 bg-amber-300/10 text-amber-100',
  },
  {
    id: 'early-access',
    label: 'Accès anticipé',
    short: 'Accès anticipé',
    description:
      'Version jouable proposée avant la sortie finale. Le jeu continue d’évoluer avec les retours des joueurs.',
    publicHint: 'Jeu en cours de développement, acheté ou essayé avant la sortie finale.',
    tone: 'info',
    badgeClass: 'border-sky-300/35 bg-sky-300/10 text-sky-100',
  },
];

export const CHANNEL_BY_ID: Record<ReleaseChannel, ReleaseChannelDefinition> = Object.fromEntries(
  RELEASE_CHANNELS.map((channel) => [channel.id, channel]),
) as Record<ReleaseChannel, ReleaseChannelDefinition>;

export function channelLabel(channel: ReleaseChannel | undefined): string {
  return CHANNEL_BY_ID[channel ?? 'stable']?.label ?? 'Version stable';
}

export const PUBLICATION_STEPS = [
  { id: 1, label: 'Informations', hint: 'Présentation générale du jeu' },
  { id: 2, label: 'Présentation', hint: 'Visuels et captures' },
  { id: 3, label: 'Version', hint: 'Canal, numéro et notes' },
  { id: 4, label: 'Fichiers', hint: 'Build, lancement et intégrité' },
  { id: 5, label: 'Publication', hint: 'Vérification et envoi' },
] as const;

export const PLATFORM_OPTIONS = ['Windows', 'macOS', 'Linux', 'Android', 'Web'] as const;

const GENRE_COLORS: Record<string, { color: string; accent: string }> = {
  Action: { color: '#3b1d1d', accent: '#f97316' },
  Aventure: { color: '#1c2b3a', accent: '#38bdf8' },
  RPG: { color: '#2a2038', accent: '#c084fc' },
  Stratégie: { color: '#1f2d24', accent: '#34d399' },
  Simulation: { color: '#22303d', accent: '#60a5fa' },
  Course: { color: '#3a2418', accent: '#fb923c' },
  Puzzle: { color: '#2b2040', accent: '#f472b6' },
  Plateforme: { color: '#1d2f36', accent: '#2dd4bf' },
  Horreur: { color: '#23191c', accent: '#fb7185' },
  Sport: { color: '#182f2a', accent: '#4ade80' },
};

function initialsOf(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '??';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function createPublishDraft(actor: string, studioName = ''): PublishDraft {
  return {
    id: `draft-${Date.now().toString(36)}`,
    actor,
    savedAt: new Date().toISOString(),
    studioId: '',
    name: '',
    shortDescription: '',
    description: '',
    developer: studioName,
    genre: CATEGORIES[0] ?? 'Action',
    tags: [],
    languages: ['Français'],
    platforms: ['Windows'],
    logoUrl: '',
    coverUrl: '',
    iconUrl: '',
    videoUrl: '',
    screenshots: [],
    channel: 'stable',
    version: '1.0.0',
    changelog: '',
    releaseNotes: '',
    prerequisites: '',
    supportedPlatforms: ['Windows'],
    files: [],
    launchArgs: '',
    launchWorkdir: '',
    dependencies: [],
    integrityVerified: false,
    confirmPublic: false,
    confirmRights: false,
  };
}

export function validateGeneralStep(draft: PublishDraft): string[] {
  const errors: string[] = [];
  if (draft.name.trim().length < 2) errors.push('Le nom du jeu doit contenir au moins 2 caractères.');
  if (draft.shortDescription.trim().length < 10) {
    errors.push('La description courte doit contenir au moins 10 caractères.');
  }
  if (draft.description.trim().length < 20) {
    errors.push('La description complète doit contenir au moins 20 caractères.');
  }
  if (!draft.developer.trim()) errors.push('Indique le développeur ou le studio.');
  if (!draft.genre.trim()) errors.push('Choisis un genre.');
  if (draft.tags.length === 0) errors.push('Ajoute au moins un tag.');
  if (draft.languages.length === 0) errors.push('Indique au moins une langue disponible.');
  if (draft.platforms.length === 0) errors.push('Choisis au moins une plateforme compatible.');
  return errors;
}

export function validatePresentationStep(draft: PublishDraft): string[] {
  const errors: string[] = [];
  if (!draft.logoUrl.trim() && !draft.coverUrl.trim() && !draft.iconUrl.trim()) {
    errors.push('Ajoute un logo, une icône ou une image de couverture.');
  }
  const urlPattern = /^(https?:\/\/|data:image\/|\/)/i;
  for (const [label, value] of [
    ['logo', draft.logoUrl],
    ['image de couverture', draft.coverUrl],
    ['icône', draft.iconUrl],
    ['vidéo', draft.videoUrl],
  ] as const) {
    const clean = value.trim();
    if (clean && label !== 'vidéo' && !urlPattern.test(clean)) {
      errors.push(`L’URL du champ « ${label} » est invalide.`);
    }
    if (clean && label === 'vidéo' && !/^https?:\/\//i.test(clean)) {
      errors.push('L’URL de la vidéo doit commencer par http(s)://.');
    }
  }
  if (draft.screenshots.length === 0) {
    errors.push('Ajoute au moins une capture d’écran.');
  }
  draft.screenshots.forEach((shot, index) => {
    if (!shot.label.trim()) errors.push(`La capture ${index + 1} doit avoir un libellé.`);
    if (!urlPattern.test(shot.url.trim())) {
      errors.push(`L’URL de la capture ${index + 1} est invalide.`);
    }
  });
  return errors;
}

export function validateVersionStep(draft: PublishDraft): string[] {
  const errors: string[] = [];
  if (!RELEASE_CHANNELS.some((channel) => channel.id === draft.channel)) {
    errors.push('Choisis un type de version (stable, alpha, bêta ou accès anticipé).');
  }
  if (!isValidSemver(draft.version)) {
    errors.push('Le numéro de version est invalide. Utilise le format 1.0.0.');
  }
  if (draft.changelog.trim().length < 5) {
    errors.push('Ajoute un changelog pour cette version.');
  }
  if (draft.supportedPlatforms.length === 0) {
    errors.push('Choisis au moins une plateforme prise en charge par cette version.');
  }
  return errors;
}

export function verifyDraftIntegrity(draft: PublishDraft): {
  ok: boolean;
  issues: string[];
  files: { name: string; status: 'ok' | 'invalid'; sha256: string }[];
} {
  const issues: string[] = [];
  if (draft.files.length === 0) issues.push('Ajoute au moins un fichier de build.');
  const files = draft.files.map((file, index) => {
    const label = file.name.trim() || `fichier ${index + 1}`;
    const sha = file.sha256.trim().toLowerCase();
    let valid = true;
    if (!file.name.trim()) {
      issues.push(`Le fichier ${index + 1} doit avoir un nom.`);
      valid = false;
    }
    if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
      issues.push(`La taille de « ${label} » doit être supérieure à 0 octet.`);
      valid = false;
    }
    if (!/^[0-9a-f]{64}$/.test(sha)) {
      issues.push(`L’empreinte SHA-256 de « ${label} » doit contenir 64 caractères hexadécimaux.`);
      valid = false;
    }
    return { name: label, status: valid ? ('ok' as const) : ('invalid' as const), sha256: sha };
  });
  return { ok: issues.length === 0 && files.length > 0, issues, files };
}

export function validateFilesStep(draft: PublishDraft): string[] {
  const integrity = verifyDraftIntegrity(draft);
  const errors = [...integrity.issues];
  if (integrity.ok && !draft.integrityVerified) {
    errors.push('Lance la vérification d’intégrité des fichiers avant de continuer.');
  }
  return errors;
}

export function validatePublicationStep(draft: PublishDraft): string[] {
  const errors: string[] = [];
  if (!draft.confirmPublic) errors.push('Confirme que les informations publiées sont exactes.');
  if (!draft.confirmRights) errors.push('Confirme que tu détiens les droits sur les fichiers publiés.');
  return errors;
}

export function validateStep(draft: PublishDraft, step: number): string[] {
  switch (step) {
    case 1:
      return validateGeneralStep(draft);
    case 2:
      return validatePresentationStep(draft);
    case 3:
      return validateVersionStep(draft);
    case 4:
      return validateFilesStep(draft);
    case 5:
      return validatePublicationStep(draft);
    default:
      return [];
  }
}

export function validatePublishDraft(draft: PublishDraft): Record<number, string[]> {
  return {
    1: validateGeneralStep(draft),
    2: validatePresentationStep(draft),
    3: validateVersionStep(draft),
    4: validateFilesStep(draft),
    5: validatePublicationStep(draft),
  };
}

export function allDraftErrors(draft: PublishDraft): string[] {
  return Object.values(validatePublishDraft(draft)).flat();
}

export function draftProgress(draft: PublishDraft): number {
  const steps = validatePublishDraft(draft);
  const valid = Object.values(steps).filter((errors) => errors.length === 0).length;
  return Math.round((valid / 5) * 100);
}

/** Calcule une empreinte SHA-256 réelle à partir d’un contenu texte (WebCrypto si disponible). */
export async function computeContentSha256(content: string): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
      const bytes = new TextEncoder().encode(content);
      const digest = await subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Contexte non sécurisé : repli sur l’implémentation pure JS.
  }
  return sha256Hex(content);
}

export function formatFromName(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'BIN';
}

export function buildCreateGameInput(draft: PublishDraft, studioName = ''): CreateGameInput {
  const colors = GENRE_COLORS[draft.genre] ?? { color: '#1e293b', accent: '#6ea8ff' };
  const screenshots = draft.screenshots.map((shot) => ({ label: shot.label.trim(), url: shot.url.trim() }));
  return {
    name: draft.name.trim(),
    tagline: draft.shortDescription.trim(),
    description: draft.description.trim(),
    category: draft.genre,
    version: draft.version.trim(),
    minSpec: draft.prerequisites.trim() || 'Configuration minimale non précisée',
    recSpec: '',
    notes: draft.releaseNotes.trim() || draft.changelog.trim(),
    logoInitial: initialsOf(draft.name),
    color: colors.color,
    accent: colors.accent,
    bannerStyle: 'minimal',
    publication: {
      developer: draft.developer.trim() || studioName,
      tags: uniqueStrings(draft.tags),
      languages: uniqueStrings(draft.languages),
      platforms: uniqueStrings(draft.platforms),
      ...(draft.logoUrl.trim() ? { logoUrl: draft.logoUrl.trim() } : {}),
      ...(draft.coverUrl.trim() ? { coverUrl: draft.coverUrl.trim() } : {}),
      ...(draft.iconUrl.trim() ? { iconUrl: draft.iconUrl.trim() } : {}),
      ...(draft.videoUrl.trim() ? { videoUrl: draft.videoUrl.trim() } : {}),
      ...(draft.launchArgs.trim() ? { launchArgs: draft.launchArgs.trim() } : {}),
      ...(draft.launchWorkdir.trim() ? { launchWorkdir: draft.launchWorkdir.trim() } : {}),
      ...(draft.dependencies.length > 0 ? { dependencies: uniqueStrings(draft.dependencies) } : {}),
    },
    screenshots,
  };
}

export function buildSubmitInput(draft: PublishDraft, studioId: string, gameId: string): SubmitGameInput {
  return {
    studioId,
    gameId,
    actor: draft.actor.trim(),
    version: draft.version.trim(),
    notes: draft.changelog.trim(),
    features: parseLineList(draft.changelog),
    fixes: [],
    technical: uniqueStrings(draft.dependencies),
    files: draft.files.map((file) => ({
      name: file.name.trim(),
      sizeBytes: Math.round(file.sizeBytes),
      format: file.format.trim() || formatFromName(file.name),
      sha256: file.sha256.trim().toLowerCase(),
    })),
    channel: draft.channel,
    prerequisites: draft.prerequisites.trim(),
    platforms: uniqueStrings(draft.supportedPlatforms),
    releaseNotes: draft.releaseNotes.trim(),
  };
}

export interface PublishResult {
  game: StudioGame;
  submission: Submission;
}

/**
 * Envoie le brouillon dans le pipeline existant des studios : création de la
 * fiche puis soumission à la validation du Super Admin. Aucune publication
 * automatique n’a lieu ici.
 */
export function publishDraftToStore(draft: PublishDraft, studioId: string): PublishResult {
  const actor = draft.actor.trim();
  if (!actor) throw new Error('Connecte-toi pour publier un jeu.');
  if (!studioId.trim()) throw new Error('Choisis ou crée un studio avant de publier.');
  const stepErrors = allDraftErrors(draft);
  if (stepErrors.length > 0) throw new Error(stepErrors[0]);
  const state = useStudiosStore.getState();
  const studio = state.studios.find((item) => item.id === studioId);
  if (!studio) throw new Error('Studio introuvable.');
  if (!can(studio, actor, 'games.create') || !can(studio, actor, 'games.submit')) {
    throw new Error('Ton rôle dans ce studio ne permet pas de publier un jeu.');
  }
  state.activateDeveloper(actor);
  const game = useStudiosStore
    .getState()
    .createGame(actor, studioId, buildCreateGameInput(draft, studio.name));
  const submission = useStudiosStore
    .getState()
    .submitGame(buildSubmitInput(draft, studioId, game.id));
  const freshGame =
    useStudiosStore.getState().games.find((item) => item.id === game.id) ?? game;
  return { game: freshGame, submission };
}

export { CATEGORIES, parseCommaList, parseLineList };
