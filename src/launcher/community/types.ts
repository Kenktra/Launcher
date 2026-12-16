/**
 * Modèle du système de profils communautaires.
 *
 * L'identité interne d'un profil est son `id` stable (UUID). Le pseudo unique
 * (`username`) sert à la recherche et aux demandes d'amis ; il peut changer
 * sans casser les relations. Le pseudo d'affichage (`displayName`) est libre.
 * Les relations, badges et bibliothèques sont toujours indexés par `id`.
 */

export type Visibility = 'public' | 'friends' | 'private';
export type ProfileRole = 'player' | 'super-admin';

export interface ProfilePrivacy {
  library: Visibility;
  activity: Visibility;
  badges: Visibility;
  playtime: Visibility;
  friends: Visibility;
}

export interface SocialLink {
  id: string;
  label: string;
  url: string;
}

/** Profil complet tel qu'enregistré (jamais exposé tel quel aux autres). */
export interface CommunityProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** Couleur du médaillon et de la bannière par défaut. */
  accent: string;
  socials: SocialLink[];
  privacy: ProfilePrivacy;
  hideStatus: boolean;
  role: ProfileRole;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string | null;
}

export interface BadgeAward {
  badgeId: string;
  awardedAt: string;
  /** Pseudo de l'administrateur, ou null pour un badge automatique. */
  awardedBy: string | null;
  note: string | null;
  hidden: boolean;
  featured: boolean;
}

export type FriendshipStatus = 'none' | 'outgoing' | 'incoming' | 'friends';

export interface ProfileStats {
  libraryCount: number | null;
  favoriteCount: number | null;
  totalPlaytimeSeconds: number | null;
  launchedGames: number | null;
  friendsCount: number | null;
  level: number | null;
  xp: number | null;
  accountAgeDays: number;
}

export interface OwnStats {
  libraryCount: number;
  favoriteCount: number;
  totalPlaytimeSeconds: number;
  launchedGames: number;
  friendsCount: number;
  level: number;
  xp: number;
  accountAgeDays: number;
}

/** Projection d'un autre profil, déjà filtrée par la confidentialité. */
export interface PublicProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  accent: string;
  socials: SocialLink[];
  privacy: ProfilePrivacy;
  role: ProfileRole;
  createdAt: string;
  updatedAt: string;
  /** null quand le statut est masqué. */
  online: boolean | null;
  friendship: FriendshipStatus;
  /** null quand les badges ne sont pas visibles pour le lecteur. */
  badges: BadgeAward[] | null;
  /** null quand la bibliothèque n'est pas visible pour le lecteur. */
  libraryGameIds: string[] | null;
  favoriteGameIds: string[] | null;
  stats: ProfileStats;
}

/** Profil du compte connecté : toutes les données réelles, sans filtrage. */
export interface OwnProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  accent: string;
  socials: SocialLink[];
  privacy: ProfilePrivacy;
  hideStatus: boolean;
  role: ProfileRole;
  createdAt: string;
  updatedAt: string;
  online: boolean;
  libraryGameIds: string[];
  favoriteGameIds: string[];
  badges: BadgeAward[];
  featuredBadgeIds: string[];
  stats: OwnStats;
}

export type ActivityKind = 'profile_created' | 'badge_earned' | 'friend_added' | 'game_added';

export interface ActivityEvent {
  id: string;
  profileId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  kind: ActivityKind;
  detail: string;
  targetId: string | null;
  createdAt: string;
}

export interface CommunitySnapshot {
  me: OwnProfile;
  profiles: PublicProfile[];
  activity: ActivityEvent[];
}

/** Modification du profil connecté. Une chaîne vide retire l'image. */
export interface ProfilePatch {
  displayName?: string;
  username?: string;
  bio?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  accent?: string;
  socials?: SocialLink[];
  privacy?: Partial<ProfilePrivacy>;
  hideStatus?: boolean;
}

export interface LocalAccountRef {
  pseudo: string;
  displayName: string;
  createdAt: string;
  role?: string;
}

export interface DeviceGameStats {
  id: string;
  playtimeSeconds: number;
  lastLaunchedAt?: string | null;
}

export interface CommunityLoadContext {
  actor: string;
  accounts: LocalAccountRef[];
  deviceGames: DeviceGameStats[];
}

export const DEFAULT_PRIVACY: ProfilePrivacy = Object.freeze({
  library: 'public',
  activity: 'friends',
  badges: 'public',
  playtime: 'public',
  friends: 'public',
});
