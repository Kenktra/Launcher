/**
 * Définition complète des badges communautaires.
 *
 * Chaque badge correspond à une condition réelle (automatique) ou à une
 * distinction attribuée par un administrateur autorisé (manuel). Les
 * identifiants et les seuils doivent rester alignés avec le moteur Rust
 * (`crates/launcher-core/src/community.rs`).
 */

export type BadgeCategory =
  | 'Ancienneté'
  | 'Participation communautaire'
  | 'Événements'
  | 'Succès de jeu'
  | 'Fondateur'
  | 'Développeur'
  | 'Créateur de studio'
  | 'Bêta-testeur'
  | 'Récompense spéciale'
  | 'Distinctions';

export type BadgeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BadgeIconName =
  | 'calendar'
  | 'sparkles'
  | 'library'
  | 'award'
  | 'trophy'
  | 'timer'
  | 'star'
  | 'users'
  | 'crown'
  | 'code'
  | 'factory'
  | 'flask'
  | 'party'
  | 'gem'
  | 'shield';

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
  icon: BadgeIconName;
  condition: string;
  /** Badge attribué automatiquement par condition ou manuellement par un admin. */
  manual: boolean;
  threshold?: number;
}

export const BADGE_CATEGORIES: BadgeCategory[] = [
  'Ancienneté',
  'Participation communautaire',
  'Succès de jeu',
  'Événements',
  'Fondateur',
  'Développeur',
  'Créateur de studio',
  'Bêta-testeur',
  'Récompense spéciale',
  'Distinctions',
];

export const RARITY_LABELS: Record<BadgeRarity, string> = {
  common: 'Commun',
  rare: 'Rare',
  epic: 'Épique',
  legendary: 'Légendaire',
};

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'anciennete-30j',
    name: 'Un mois ensemble',
    description: 'Ton compte existe depuis au moins 30 jours.',
    category: 'Ancienneté',
    rarity: 'common',
    icon: 'calendar',
    condition: 'Compte créé depuis au moins 30 jours.',
    manual: false,
    threshold: 30,
  },
  {
    id: 'anciennete-365j',
    name: 'Vétéran du launcher',
    description: 'Ton compte existe depuis au moins un an.',
    category: 'Ancienneté',
    rarity: 'rare',
    icon: 'calendar',
    condition: 'Compte créé depuis au moins 365 jours.',
    manual: false,
    threshold: 365,
  },
  {
    id: 'premier-jeu',
    name: 'Première case',
    description: 'Un premier jeu figure dans ta bibliothèque de profil.',
    category: 'Succès de jeu',
    rarity: 'common',
    icon: 'library',
    condition: 'Posséder au moins 1 jeu dans sa bibliothèque.',
    manual: false,
    threshold: 1,
  },
  {
    id: 'collection-10',
    name: 'Collectionneur',
    description: 'Dix jeux sont réunis dans ta bibliothèque.',
    category: 'Succès de jeu',
    rarity: 'common',
    icon: 'library',
    condition: 'Posséder au moins 10 jeux.',
    manual: false,
    threshold: 10,
  },
  {
    id: 'collection-50',
    name: 'Bibliothèque légendaire',
    description: 'Cinquante jeux sont réunis dans ta bibliothèque.',
    category: 'Succès de jeu',
    rarity: 'epic',
    icon: 'library',
    condition: 'Posséder au moins 50 jeux.',
    manual: false,
    threshold: 50,
  },
  {
    id: 'premiere-partie',
    name: 'Premier lancement',
    description: 'Tu as lancé au moins un jeu de ta bibliothèque.',
    category: 'Succès de jeu',
    rarity: 'common',
    icon: 'trophy',
    condition: 'Avoir lancé au moins 1 jeu de sa bibliothèque.',
    manual: false,
    threshold: 1,
  },
  {
    id: 'heures-10',
    name: 'Dix heures de jeu',
    description: 'Dix heures cumulées sur les jeux de ta bibliothèque.',
    category: 'Succès de jeu',
    rarity: 'common',
    icon: 'timer',
    condition: 'Cumuler au moins 10 heures de jeu.',
    manual: false,
    threshold: 36_000,
  },
  {
    id: 'heures-100',
    name: 'Cent heures de jeu',
    description: 'Cent heures cumulées sur les jeux de ta bibliothèque.',
    category: 'Succès de jeu',
    rarity: 'rare',
    icon: 'timer',
    condition: 'Cumuler au moins 100 heures de jeu.',
    manual: false,
    threshold: 360_000,
  },
  {
    id: 'favoris-5',
    name: 'Cinq coups de cœur',
    description: 'Cinq jeux de ta bibliothèque sont marqués comme favoris.',
    category: 'Succès de jeu',
    rarity: 'rare',
    icon: 'star',
    condition: 'Marquer 5 jeux favoris.',
    manual: false,
    threshold: 5,
  },
  {
    id: 'premier-ami',
    name: 'Premier compagnon',
    description: 'Tu as au moins un ami accepté dans la communauté.',
    category: 'Participation communautaire',
    rarity: 'common',
    icon: 'users',
    condition: 'Avoir au moins 1 ami.',
    manual: false,
    threshold: 1,
  },
  {
    id: 'amis-5',
    name: 'Cercle d’amis',
    description: 'Tu as au moins cinq amis acceptés dans la communauté.',
    category: 'Participation communautaire',
    rarity: 'rare',
    icon: 'users',
    condition: 'Avoir au moins 5 amis.',
    manual: false,
    threshold: 5,
  },
  {
    id: 'profil-complet',
    name: 'Profil soigné',
    description: 'Ta description, ta photo de profil et ta bannière sont renseignées.',
    category: 'Participation communautaire',
    rarity: 'common',
    icon: 'sparkles',
    condition: 'Renseigner une description, une photo de profil et une bannière.',
    manual: false,
  },
  {
    id: 'fondateur',
    name: 'Fondateur',
    description: 'Distinction réservée au fondateur du launcher.',
    category: 'Fondateur',
    rarity: 'legendary',
    icon: 'crown',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
  {
    id: 'developpeur',
    name: 'Développeur',
    description: 'Compte développeur reconnu par l’administration.',
    category: 'Développeur',
    rarity: 'epic',
    icon: 'code',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
  {
    id: 'createur-studio',
    name: 'Créateur de studio',
    description: 'A créé ou dirigé un studio de jeux validé.',
    category: 'Créateur de studio',
    rarity: 'rare',
    icon: 'factory',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
  {
    id: 'beta-testeur',
    name: 'Bêta-testeur',
    description: 'A testé une version bêta et transmis ses retours.',
    category: 'Bêta-testeur',
    rarity: 'rare',
    icon: 'flask',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
  {
    id: 'evenement',
    name: 'Participant événement',
    description: 'A participé à un événement officiel de la communauté.',
    category: 'Événements',
    rarity: 'rare',
    icon: 'party',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
  {
    id: 'recompense-speciale',
    name: 'Récompense spéciale',
    description: 'Récompense exceptionnelle décernée par l’administration.',
    category: 'Récompense spéciale',
    rarity: 'legendary',
    icon: 'gem',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
  {
    id: 'distinction',
    name: 'Distinction de l’administration',
    description: 'Distinction remise pour une contribution remarquable.',
    category: 'Distinctions',
    rarity: 'epic',
    icon: 'shield',
    condition: 'Attribué manuellement par un administrateur autorisé.',
    manual: true,
  },
];

export const BADGE_BY_ID: Record<string, BadgeDefinition> = Object.fromEntries(
  BADGE_DEFINITIONS.map((badge) => [badge.id, badge]),
);

export const AUTO_BADGES = BADGE_DEFINITIONS.filter((badge) => !badge.manual);
export const MANUAL_BADGES = BADGE_DEFINITIONS.filter((badge) => badge.manual);

export interface BadgeMetrics {
  accountAgeDays: number;
  libraryCount: number;
  launchedGames: number;
  playtimeSeconds: number;
  favoriteCount: number;
  friendCount: number;
  profileComplete: boolean;
}

/** Indique si la condition d'un badge automatique est remplie. */
export function isAutoBadgeEarned(badgeId: string, metrics: BadgeMetrics): boolean {
  switch (badgeId) {
    case 'anciennete-30j':
      return metrics.accountAgeDays >= 30;
    case 'anciennete-365j':
      return metrics.accountAgeDays >= 365;
    case 'premier-jeu':
      return metrics.libraryCount >= 1;
    case 'collection-10':
      return metrics.libraryCount >= 10;
    case 'collection-50':
      return metrics.libraryCount >= 50;
    case 'premiere-partie':
      return metrics.launchedGames >= 1;
    case 'heures-10':
      return metrics.playtimeSeconds >= 36_000;
    case 'heures-100':
      return metrics.playtimeSeconds >= 360_000;
    case 'favoris-5':
      return metrics.favoriteCount >= 5;
    case 'premier-ami':
      return metrics.friendCount >= 1;
    case 'amis-5':
      return metrics.friendCount >= 5;
    case 'profil-complet':
      return metrics.profileComplete;
    default:
      return false;
  }
}

export function earnedAutoBadgeIds(metrics: BadgeMetrics): string[] {
  return AUTO_BADGES.filter((badge) => isAutoBadgeEarned(badge.id, metrics)).map(
    (badge) => badge.id,
  );
}

/** Badge non attribué et condition automatique en cours de progression. */
export function badgeProgress(
  badge: BadgeDefinition,
  metrics: BadgeMetrics,
): { current: number; target: number } | null {
  if (badge.manual || badge.threshold === undefined) return null;
  switch (badge.id) {
    case 'anciennete-30j':
    case 'anciennete-365j':
      return { current: Math.min(metrics.accountAgeDays, badge.threshold), target: badge.threshold };
    case 'premier-jeu':
    case 'collection-10':
    case 'collection-50':
      return { current: Math.min(metrics.libraryCount, badge.threshold), target: badge.threshold };
    case 'premiere-partie':
      return { current: Math.min(metrics.launchedGames, badge.threshold), target: badge.threshold };
    case 'heures-10':
    case 'heures-100':
      return {
        current: Math.min(metrics.playtimeSeconds, badge.threshold),
        target: badge.threshold,
      };
    case 'favoris-5':
      return { current: Math.min(metrics.favoriteCount, badge.threshold), target: badge.threshold };
    case 'premier-ami':
    case 'amis-5':
      return { current: Math.min(metrics.friendCount, badge.threshold), target: badge.threshold };
    default:
      return null;
  }
}

export function sortAwards<T extends BadgeAwardLike>(awards: T[]): T[] {
  const order: Record<BadgeRarity, number> = { legendary: 4, epic: 3, rare: 2, common: 1 };
  return [...awards].sort((left, right) => {
    if (left.featured !== right.featured) return left.featured ? -1 : 1;
    const rarity =
      (order[BADGE_BY_ID[right.badgeId]?.rarity ?? 'common'] ?? 1) -
      (order[BADGE_BY_ID[left.badgeId]?.rarity ?? 'common'] ?? 1);
    if (rarity !== 0) return rarity;
    return new Date(right.awardedAt).getTime() - new Date(left.awardedAt).getTime();
  });
}

interface BadgeAwardLike {
  badgeId: string;
  featured: boolean;
  awardedAt: string;
}
