import type {
  BadgeDefinition,
  BetaProgram,
  BugStatus,
  Changelog,
  GameFile,
  LevelConfig,
  OfferCollaboration,
  SecurityCheck,
  SecurityReport,
  Studio,
  StudioGame,
  StudioPermission,
  StudioRoleId,
  SubmissionFile,
  SubmissionKind,
  TaskPriority,
  TaskStatus,
} from './types';
import { defaultRolePermissions, STUDIO_ROLES } from './permissions';

export const DEFAULT_LEVELS: LevelConfig = {
  names: ['Débutant', 'Confirmé', 'Avancé', 'Expert', 'Élite', 'Légendaire'],
  thresholds: [0, 600, 1600, 3600, 7200, 12000],
};

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first-game',
    name: 'Premier jeu publié',
    description: 'Un jeu du studio a été validé par le Super Admin.',
    icon: 'Rocket',
    rarity: 'common',
    condition: 'Publier un premier jeu validé.',
  },
  {
    id: 'downloads-1k',
    name: '1 000 téléchargements',
    description: 'Les jeux du studio dépassent 1 000 téléchargements.',
    icon: 'Download',
    rarity: 'common',
    condition: 'Atteindre 1 000 téléchargements cumulés.',
  },
  {
    id: 'downloads-10k',
    name: '10 000 téléchargements',
    description: 'Les jeux du studio dépassent 10 000 téléchargements.',
    icon: 'TrendingUp',
    rarity: 'rare',
    condition: 'Atteindre 10 000 téléchargements cumulés.',
  },
  {
    id: 'acclaimed',
    name: 'Excellente évaluation',
    description: 'Un jeu obtient une moyenne d’au moins 4,5 sur 5.',
    icon: 'Star',
    rarity: 'rare',
    condition: 'Obtenir 4,5/5 avec au moins 25 évaluations.',
  },
  {
    id: 'five-games',
    name: 'Studio à cinq jeux',
    description: 'Cinq jeux du studio sont publiés sur le launcher.',
    icon: 'Gamepad2',
    rarity: 'rare',
    condition: 'Publier cinq jeux validés.',
  },
  {
    id: 'ten-games',
    name: 'Studio à dix jeux',
    description: 'Dix jeux du studio sont publiés sur le launcher.',
    icon: 'Library',
    rarity: 'epic',
    condition: 'Publier dix jeux validés.',
  },
  {
    id: 'anniversary',
    name: 'Studio actif depuis un an',
    description: 'Le studio existe depuis au moins un an.',
    icon: 'CalendarDays',
    rarity: 'rare',
    condition: 'Atteindre un an d’existence.',
  },
  {
    id: 'update-master',
    name: 'Suivi des mises à jour',
    description: 'Le studio a publié plusieurs mises à jour validées.',
    icon: 'RefreshCw',
    rarity: 'rare',
    condition: 'Publier au moins trois mises à jour validées.',
  },
  {
    id: 'event',
    name: 'Événement officiel',
    description: 'Le studio a participé à un événement de la plateforme.',
    icon: 'PartyPopper',
    rarity: 'epic',
    condition: 'Attribué par le Super Admin après un événement.',
    manualOnly: true,
  },
  {
    id: 'admin-choice',
    name: 'Choix du Super Admin',
    description: 'Récompense spéciale attribuée par le Super Admin.',
    icon: 'Crown',
    rarity: 'legendary',
    condition: 'Attribué manuellement par le Super Admin.',
    manualOnly: true,
  },
];

export const BADGE_BY_ID = Object.fromEntries(
  BADGE_DEFINITIONS.map((badge) => [badge.id, badge]),
) as Record<string, BadgeDefinition>;

export const TASK_COLUMNS: { id: TaskStatus; label: string; hint: string }[] = [
  { id: 'todo', label: 'À faire', hint: 'Préparé, pas commencé' },
  { id: 'doing', label: 'En cours', hint: 'Travail actif' },
  { id: 'waiting', label: 'En attente', hint: 'Bloqué ou en revue' },
  { id: 'testing', label: 'En test', hint: 'Vérification en cours' },
  { id: 'done', label: 'Terminé', hint: 'Validé' },
];

export const TASK_PRIORITIES: Record<TaskPriority, string> = {
  low: 'Basse',
  medium: 'Moyenne',
  high: 'Haute',
  urgent: 'Urgente',
};

export const BUG_STATUS_LABELS: Record<BugStatus, string> = {
  open: 'Nouveau',
  triaged: 'Classé',
  'in-progress': 'En cours',
  fixed: 'Corrigé',
  closed: 'Fermé',
};

export const COLLABORATION_LABELS: Record<OfferCollaboration, string> = {
  remote: 'À distance',
  hybrid: 'Hybride',
  'on-site': 'Sur place',
  volunteer: 'Bénévolat',
  'revenue-share': 'Partage de revenus',
};

export const CATEGORIES = [
  'Action',
  'Aventure',
  'RPG',
  'Stratégie',
  'Simulation',
  'Course',
  'Puzzle',
  'Plateforme',
  'Horreur',
  'Sport',
];

export const BANNER_STYLES: { id: Studio['bannerStyle']; label: string }[] = [
  { id: 'aurora', label: 'Aurore' },
  { id: 'grid', label: 'Grille' },
  { id: 'orbit', label: 'Orbite' },
  { id: 'pulse', label: 'Pulsation' },
  { id: 'minimal', label: 'Minimal' },
];

export const STUDIO_COLORS = [
  '#60A5FA',
  '#A78BFA',
  '#F472B6',
  '#34D399',
  '#FBBF24',
  '#FB7185',
  '#22D3EE',
  '#F97316',
];

export function levelProgress(xp: number, config: LevelConfig = DEFAULT_LEVELS) {
  const thresholds = config.thresholds;
  let index = 0;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (xp >= thresholds[i]) index = i;
  }
  const current = thresholds[index] ?? 0;
  const next = thresholds[index + 1];
  const progress = next === undefined ? 100 : Math.min(100, Math.max(0, ((xp - current) / (next - current)) * 100));
  return {
    level: index + 1,
    name: config.names[index] ?? `Niveau ${index + 1}`,
    current,
    next: next ?? null,
    needed: next === undefined ? 0 : Math.max(0, next - xp),
    progress,
  };
}

export function publishedGames(games: StudioGame[]): StudioGame[] {
  return games.filter((game) => game.status === 'published');
}

export function gameRating(game: StudioGame): number {
  return game.ratingCount > 0 ? game.rating : 0;
}

export function aggregateStats(games: StudioGame[]) {
  const published = publishedGames(games);
  const downloads = published.reduce((sum, game) => sum + game.downloads, 0);
  const players = published.reduce((sum, game) => sum + game.players, 0);
  const activePlayers = published.reduce((sum, game) => sum + game.activePlayers, 0);
  const launches = published.reduce((sum, game) => sum + game.launches, 0);
  const playtimeHours = published.reduce((sum, game) => sum + game.playtimeHours, 0);
  const ratingCount = published.reduce((sum, game) => sum + game.ratingCount, 0);
  const rating =
    ratingCount > 0
      ? published.reduce((sum, game) => sum + game.rating * game.ratingCount, 0) / ratingCount
      : 0;
  return { published, downloads, players, activePlayers, launches, playtimeHours, rating, ratingCount };
}

export function studioScore(studio: Studio, games: StudioGame[]): number {
  const stats = aggregateStats(games);
  const updates = games.reduce(
    (sum, game) => sum + Math.max(0, game.versions.length - 1),
    0,
  );
  return Math.round(
    stats.downloads * 0.15 +
      stats.players * 1.2 +
      stats.launches * 0.04 +
      stats.rating * 120 +
      updates * 25 +
      studio.metrics.followers * 0.5 +
      studio.xp * 0.1,
  );
}

export function studioBadgeCandidates(
  studio: Studio,
  games: StudioGame[],
): BadgeDefinition[] {
  const stats = aggregateStats(games);
  const updates = games.reduce((sum, game) => sum + Math.max(0, game.versions.length - 1), 0);
  const ageDays = (Date.now() - new Date(studio.createdAt).getTime()) / 86_400_000;
  const candidates: string[] = [];
  if (stats.published.length >= 1) candidates.push('first-game');
  if (stats.downloads >= 1000) candidates.push('downloads-1k');
  if (stats.downloads >= 10_000) candidates.push('downloads-10k');
  if (stats.rating >= 4.5 && stats.ratingCount >= 25) candidates.push('acclaimed');
  if (stats.published.length >= 5) candidates.push('five-games');
  if (stats.published.length >= 10) candidates.push('ten-games');
  if (ageDays >= 365) candidates.push('anniversary');
  if (updates >= 3) candidates.push('update-master');
  return candidates
    .map((id) => BADGE_BY_ID[id])
    .filter((badge): badge is BadgeDefinition => Boolean(badge));
}

export function newBadgesFor(
  studio: Studio,
  games: StudioGame[],
): BadgeDefinition[] {
  const owned = new Set(studio.badges.map((badge) => badge.badgeId));
  return studioBadgeCandidates(studio, games).filter((badge) => !owned.has(badge.id));
}

export function fileFormat(name: string): string {
  const match = name.trim().toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1].toUpperCase() : 'BIN';
}

export function hashPreview(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return `${hash.toString(16).padStart(8, '0')}${'0'.repeat(56)}`.slice(0, 64);
}

/**
 * Analyse locale limitée.
 *
 * Elle vérifie ce qu'un navigateur peut vérifier : présence des fichiers,
 * empreinte, format et taille. Aucun antivirus réel n'est exécuté ici. Le
 * rapport affiche donc explicitement les contrôles non réalisés.
 */
export function buildSecurityReport(files: SubmissionFile[]): SecurityReport {
  const checks: SecurityCheck[] = [];
  const missing = files.filter((file) => file.integrity !== 'ok');
  const formats = new Set(files.map((file) => file.format.toLowerCase()));
  const executable = formats.has('exe') || formats.has('msi') || formats.has('apk') || formats.has('appimage');

  checks.push({
    id: 'files',
    label: 'Fichiers joints',
    status: files.length > 0 ? 'pass' : 'fail',
    detail: files.length > 0 ? `${files.length} fichier(s) décrit(s).` : 'Aucun fichier joint.',
  });
  checks.push({
    id: 'integrity',
    label: 'Intégrité des fichiers',
    status: missing.length === 0 ? 'pass' : 'fail',
    detail:
      missing.length === 0
        ? 'Empreintes SHA-256 renseignées et formats cohérents.'
        : `${missing.length} fichier(s) manquant(s) ou corrompu(s).`,
  });
  checks.push({
    id: 'format',
    label: 'Formats et exécutables',
    status: executable ? 'warn' : 'pass',
    detail: executable
      ? 'Le build contient un exécutable. Il doit être testé dans un environnement isolé.'
      : 'Aucun exécutable direct détecté dans les noms de fichiers.',
  });
  checks.push({
    id: 'malware',
    label: 'Recherche de logiciels malveillants',
    status: 'warn',
    detail:
      'Non exécutée dans cet aperçu local. Le serveur central branchera un moteur d’analyse avant validation.',
  });
  checks.push({
    id: 'manifest',
    label: 'Manifeste du build',
    status: files.length > 0 ? 'pass' : 'fail',
    detail:
      files.length > 0
        ? `Version de build décrite par ${files[0].format} · ${files[0].name}.`
        : 'Le manifeste est absent.',
  });
  checks.push({
    id: 'signature',
    label: 'Signature de l’éditeur',
    status: 'warn',
    detail: 'Aucune signature vérifiée dans l’aperçu local.',
  });

  const verdict: SecurityReport['verdict'] = missing.length > 0 ? 'danger' : 'review';
  return {
    scannedAt: new Date().toISOString(),
    verdict,
    checks,
    note:
      'Analyse locale limitée : elle ne garantit jamais la sécurité absolue d’un jeu. Une analyse positive ne remplace pas un test isolé et une analyse serveur.',
  };
}

export function demoFile(name: string, sizeBytes: number, sha256 = hashPreview(name)): GameFile {
  return { name, sizeBytes, format: fileFormat(name), sha256 };
}

export function changelogFromSubmission(
  version: string,
  features: string[],
  fixes: string[],
  technical: string[],
): Changelog {
  return {
    version,
    date: new Date().toISOString(),
    features,
    improvements: technical,
    fixes,
    misc: [],
  };
}

export function betaOf(game: StudioGame | undefined): BetaProgram | null {
  return game?.beta ?? null;
}

export function roleLabel(role: StudioRoleId): string {
  return STUDIO_ROLES.find((item) => item.id === role)?.label ?? role;
}

export function allPermissions(): StudioPermission[] {
  return STUDIO_ROLES.find((role) => role.id === 'founder')?.permissions ?? [];
}

export function initialRolePermissions() {
  return defaultRolePermissions();
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1).replace('.', ',')} M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1).replace('.', ',')} k`;
  }
  return String(Math.round(value));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2).replace('.', ',')} Go`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} Mo`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${bytes} o`;
}

export function formatDate(value: string | undefined, withTime = false): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function relativeTime(value: string): string {
  const date = new Date(value).getTime();
  if (Number.isNaN(date)) return '—';
  const diff = Date.now() - date;
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  return formatDate(value);
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function isSubmissionKind(value: string): value is SubmissionKind {
  return value === 'first-release' || value === 'update';
}
