import { BADGE_BY_ID, earnedAutoBadgeIds, sortAwards } from './badges';
import type {
  ActivityEvent,
  ActivityKind,
  BadgeAward,
  CommunityLoadContext,
  CommunityProfile,
  CommunitySnapshot,
  DeviceGameStats,
  LocalAccountRef,
  OwnProfile,
  OwnStats,
  ProfilePatch,
  ProfileStats,
  PublicProfile,
  SocialLink,
  Visibility,
} from './types';
import { DEFAULT_PRIVACY } from './types';
import {
  ACCENT_PRESETS,
  DISPLAY_NAME_MAX,
  MAX_FAVORITE_GAMES,
  MAX_FEATURED_BADGES,
  MAX_LIBRARY_GAMES,
  MAX_SOCIALS,
  NOTE_MAX,
  USERNAME_PATTERN,
  normalizeUsername,
  validateAccent,
  validateBio,
  validateDisplayName,
  validateImageDataUrl,
  validatePrivacyPatch,
  validateSocials,
  validateUsername,
} from './validation';

/**
 * Implémentation locale du domaine communautaire (aperçu navigateur et tests).
 *
 * L'application native utilise le même contrat, exécuté dans le cœur Rust et
 * stocké dans SQLite (`launcher_community_*`). Ici, tout est enregistré dans
 * `localStorage` avec les mêmes règles de validation, de confidentialité et
 * de permissions : les projections publiques ne contiennent jamais les
 * données masquées.
 */

export const COMMUNITY_STORAGE_KEY = 'gl.launcher.community.v2';
const ONLINE_WINDOW_MS = 5 * 60 * 1000;
const ACTIVITY_LIMIT = 60;
export const XP_PER_PLAYED_MINUTE = 1;
export const XP_PER_GAME = 10;
export const XP_PER_LEVEL = 500;

interface StoredProfile extends CommunityProfile {
  /** Pseudo de connexion local, lien stable avec le compte (jamais exposé). */
  accountPseudo: string;
}

interface StoredAward {
  badgeId: string;
  awardedAt: string;
  awardedBy: string | null;
  note: string | null;
  hidden: boolean;
}

interface StoredFriendship {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
  createdAt: string;
  respondedAt: string | null;
}

interface StoredActivity {
  id: string;
  profileId: string;
  kind: ActivityKind;
  detail: string;
  targetId: string | null;
  createdAt: string;
}

interface CommunityDb {
  version: 2;
  profiles: StoredProfile[];
  libraries: Record<string, string[]>;
  favorites: Record<string, string[]>;
  awards: Record<string, StoredAward[]>;
  featured: Record<string, string[]>;
  friendships: StoredFriendship[];
  activity: StoredActivity[];
}

function emptyDb(): CommunityDb {
  return {
    version: 2,
    profiles: [],
    libraries: {},
    favorites: {},
    awards: {},
    featured: {},
    friendships: [],
    activity: [],
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

let idCounter = 0;
function makeId(prefix: string): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}-${cryptoApi.randomUUID()}`;
  }
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Stockage plein ou bloqué : l'état mémoire du snapshot reste utilisable.
  }
}

function readDb(): CommunityDb {
  const raw = storageGet(COMMUNITY_STORAGE_KEY);
  if (!raw) return emptyDb();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return emptyDb();
    const db = emptyDb();
    if (Array.isArray(parsed.profiles)) {
      db.profiles = parsed.profiles.filter(isRecord) as unknown as StoredProfile[];
    }
    for (const field of ['libraries', 'favorites', 'awards', 'featured'] as const) {
      if (isRecord(parsed[field])) {
        db[field] = parsed[field] as never;
      }
    }
    if (Array.isArray(parsed.friendships)) db.friendships = parsed.friendships as StoredFriendship[];
    if (Array.isArray(parsed.activity)) db.activity = parsed.activity as StoredActivity[];
    return db;
  } catch {
    return emptyDb();
  }
}

function writeDb(db: CommunityDb): void {
  storageSet(COMMUNITY_STORAGE_KEY, JSON.stringify(db));
}

function uniqueUsername(db: CommunityDb, base: string): string {
  let candidate = base;
  let suffix = 2;
  while (db.profiles.some((profile) => profile.username.toLowerCase() === candidate.toLowerCase())) {
    candidate = `${base.slice(0, 20)}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function usernameFromAccount(db: CommunityDb, accountPseudo: string): string {
  const normalized = normalizeUsername(accountPseudo);
  const base = USERNAME_PATTERN.test(normalized)
    ? normalized
    : normalized.replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || 'joueur';
  const padded = base.length >= 2 ? base : `${base}1`;
  return uniqueUsername(db, padded);
}

function hashAccent(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return ACCENT_PRESETS[hash % ACCENT_PRESETS.length];
}

function addActivity(
  db: CommunityDb,
  profileId: string,
  kind: ActivityKind,
  detail: string,
  targetId: string | null,
  at: string,
): void {
  db.activity.push({
    id: makeId('act'),
    profileId,
    kind,
    detail,
    targetId,
    createdAt: at,
  });
  if (db.activity.length > 400) {
    db.activity = db.activity.slice(-400);
  }
}

function ensureProfile(
  db: CommunityDb,
  account: LocalAccountRef,
  deviceGames: DeviceGameStats[],
  at: string,
): StoredProfile {
  const existing = db.profiles.find(
    (profile) => profile.accountPseudo.toLowerCase() === account.pseudo.trim().toLowerCase(),
  );
  const role = account.role === 'super-admin' ? 'super-admin' : 'player';
  if (existing) {
    if (existing.role !== role) existing.role = role;
    return existing;
  }
  const profile: StoredProfile = {
    id: makeId('profil'),
    accountPseudo: account.pseudo.trim(),
    username: usernameFromAccount(db, account.pseudo),
    displayName: (account.displayName || account.pseudo).trim().slice(0, DISPLAY_NAME_MAX) || account.pseudo,
    bio: '',
    avatarUrl: null,
    bannerUrl: null,
    accent: hashAccent(account.pseudo),
    socials: [],
    privacy: { ...DEFAULT_PRIVACY },
    hideStatus: false,
    role,
    createdAt: account.createdAt || at,
    updatedAt: at,
    lastSeenAt: null,
  };
  db.profiles.push(profile);
  db.libraries[profile.id] = deviceGames.map((game) => game.id);
  db.favorites[profile.id] = [];
  db.awards[profile.id] = [];
  db.featured[profile.id] = [];
  addActivity(db, profile.id, 'profile_created', 'a rejoint la communauté', null, at);
  return profile;
}

function ensureAccounts(
  db: CommunityDb,
  context: CommunityLoadContext,
  at: string,
): void {
  const accounts = [...context.accounts];
  if (!accounts.some((account) => account.pseudo.toLowerCase() === context.actor.toLowerCase())) {
    accounts.push({
      pseudo: context.actor,
      displayName: context.actor,
      createdAt: at,
      role: 'player',
    });
  }
  for (const account of accounts) {
    ensureProfile(db, account, context.deviceGames, at);
  }
}

function findMe(db: CommunityDb, actor: string): StoredProfile {
  const profile = db.profiles.find(
    (item) => item.accountPseudo.toLowerCase() === actor.trim().toLowerCase(),
  );
  if (!profile) throw new Error('Profil communautaire introuvable. Recharge la page.');
  return profile;
}

function friendshipStatus(
  db: CommunityDb,
  viewerId: string,
  targetId: string,
): 'none' | 'outgoing' | 'incoming' | 'friends' {
  const accepted = db.friendships.some(
    (item) =>
      item.status === 'accepted' &&
      ((item.requesterId === viewerId && item.addresseeId === targetId) ||
        (item.requesterId === targetId && item.addresseeId === viewerId)),
  );
  if (accepted) return 'friends';
  const outgoing = db.friendships.some(
    (item) =>
      item.status === 'pending' && item.requesterId === viewerId && item.addresseeId === targetId,
  );
  if (outgoing) return 'outgoing';
  const incoming = db.friendships.some(
    (item) =>
      item.status === 'pending' && item.requesterId === targetId && item.addresseeId === viewerId,
  );
  if (incoming) return 'incoming';
  return 'none';
}

function canView(visibility: Visibility, relation: 'none' | 'outgoing' | 'incoming' | 'friends'): boolean {
  if (visibility === 'public') return true;
  if (visibility === 'friends') return relation === 'friends';
  return false;
}

function computeStats(
  db: CommunityDb,
  profile: StoredProfile,
  deviceGames: DeviceGameStats[],
  now: string,
): OwnStats {
  const library = db.libraries[profile.id] ?? [];
  const gameMap = new Map(deviceGames.map((game) => [game.id, game]));
  let playtime = 0;
  let launched = 0;
  for (const id of library) {
    const game = gameMap.get(id);
    if (!game) continue;
    const seconds = Number.isFinite(game.playtimeSeconds) ? Math.max(0, game.playtimeSeconds) : 0;
    playtime += seconds;
    if (game.lastLaunchedAt) launched += 1;
  }
  const librarySet = new Set(library);
  const favorites = (db.favorites[profile.id] ?? []).filter((id) => librarySet.has(id));
  const friends = db.friendships.filter(
    (item) =>
      item.status === 'accepted' &&
      (item.requesterId === profile.id || item.addresseeId === profile.id),
  ).length;
  const xp = Math.floor(playtime / 60) * XP_PER_PLAYED_MINUTE + library.length * XP_PER_GAME;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const created = new Date(profile.createdAt).getTime();
  const age = Number.isFinite(created)
    ? Math.max(0, Math.floor((new Date(now).getTime() - created) / 86_400_000))
    : 0;
  return {
    libraryCount: library.length,
    favoriteCount: favorites.length,
    totalPlaytimeSeconds: playtime,
    launchedGames: launched,
    friendsCount: friends,
    level,
    xp,
    accountAgeDays: age,
  };
}

function isProfileComplete(profile: Pick<CommunityProfile, 'bio' | 'avatarUrl' | 'bannerUrl'>): boolean {
  return profile.bio.trim().length > 0 && Boolean(profile.avatarUrl) && Boolean(profile.bannerUrl);
}

function syncAutoBadges(db: CommunityDb, deviceGames: DeviceGameStats[], at: string): void {
  for (const profile of db.profiles) {
    const stats = computeStats(db, profile, deviceGames, at);
    const earned = earnedAutoBadgeIds({
      accountAgeDays: stats.accountAgeDays,
      libraryCount: stats.libraryCount,
      launchedGames: stats.launchedGames,
      playtimeSeconds: stats.totalPlaytimeSeconds,
      favoriteCount: stats.favoriteCount,
      friendCount: stats.friendsCount,
      profileComplete: isProfileComplete(profile),
    });
    const awards = db.awards[profile.id] ?? [];
    for (const badgeId of earned) {
      if (awards.some((award) => award.badgeId === badgeId)) continue;
      awards.push({
        badgeId,
        awardedAt: at,
        awardedBy: null,
        note: null,
        hidden: false,
      });
      const definition = BADGE_BY_ID[badgeId];
      addActivity(
        db,
        profile.id,
        'badge_earned',
        `a obtenu le badge « ${definition?.name ?? badgeId} »`,
        badgeId,
        at,
      );
    }
    db.awards[profile.id] = awards;
  }
}

function projectProfile(
  db: CommunityDb,
  viewer: StoredProfile,
  target: StoredProfile,
  deviceGames: DeviceGameStats[],
  now: string,
): PublicProfile {
  const relation = friendshipStatus(db, viewer.id, target.id);
  const stats = computeStats(db, target, deviceGames, now);
  const libraryVisible = canView(target.privacy.library, relation);
  const library = db.libraries[target.id] ?? [];
  const librarySet = new Set(library);
  const favorites = (db.favorites[target.id] ?? []).filter((id) => librarySet.has(id));
  const badgesVisible = canView(target.privacy.badges, relation);
  const featured = new Set(db.featured[target.id] ?? []);
  const awards: BadgeAward[] | null = badgesVisible
    ? sortAwards(
        (db.awards[target.id] ?? [])
          .filter((award) => !award.hidden)
          .map((award) => ({ ...award, featured: featured.has(award.badgeId) })),
      )
    : null;
  const playtimeVisible = canView(target.privacy.playtime, relation);
  const friendsVisible = canView(target.privacy.friends, relation);
  const lastSeen = target.lastSeenAt ? new Date(target.lastSeenAt).getTime() : 0;
  const nowMs = new Date(now).getTime();
  const online =
    target.hideStatus ? null : lastSeen > 0 && nowMs - lastSeen >= 0 && nowMs - lastSeen <= ONLINE_WINDOW_MS;
  const statsProjection: ProfileStats = {
    accountAgeDays: stats.accountAgeDays,
    libraryCount: libraryVisible ? stats.libraryCount : null,
    favoriteCount: libraryVisible ? stats.favoriteCount : null,
    totalPlaytimeSeconds: playtimeVisible ? stats.totalPlaytimeSeconds : null,
    launchedGames: playtimeVisible ? stats.launchedGames : null,
    level: playtimeVisible ? stats.level : null,
    xp: playtimeVisible ? stats.xp : null,
    friendsCount: friendsVisible ? stats.friendsCount : null,
  };
  return {
    id: target.id,
    username: target.username,
    displayName: target.displayName,
    bio: target.bio,
    avatarUrl: target.avatarUrl,
    bannerUrl: target.bannerUrl,
    accent: target.accent,
    socials: target.socials,
    privacy: target.privacy,
    role: target.role,
    createdAt: target.createdAt,
    updatedAt: target.updatedAt,
    online,
    friendship: relation,
    badges: awards,
    libraryGameIds: libraryVisible ? [...library] : null,
    favoriteGameIds: libraryVisible ? favorites : null,
    stats: statsProjection,
  };
}

function buildSnapshot(
  db: CommunityDb,
  actor: string,
  deviceGames: DeviceGameStats[],
  now: string,
): CommunitySnapshot {
  const me = findMe(db, actor);
  const stats = computeStats(db, me, deviceGames, now);
  const featured = db.featured[me.id] ?? [];
  const featureSet = new Set(featured);
  const awards: BadgeAward[] = sortAwards(
    (db.awards[me.id] ?? []).map((award) => ({
      ...award,
      featured: featureSet.has(award.badgeId),
    })),
  );
  const library = db.libraries[me.id] ?? [];
  const librarySet = new Set(library);
  const own: OwnProfile = {
    id: me.id,
    username: me.username,
    displayName: me.displayName,
    bio: me.bio,
    avatarUrl: me.avatarUrl,
    bannerUrl: me.bannerUrl,
    accent: me.accent,
    socials: me.socials,
    privacy: me.privacy,
    hideStatus: me.hideStatus,
    role: me.role,
    createdAt: me.createdAt,
    updatedAt: me.updatedAt,
    online: true,
    libraryGameIds: [...library],
    favoriteGameIds: (db.favorites[me.id] ?? []).filter((id) => librarySet.has(id)),
    badges: awards,
    featuredBadgeIds: featured.filter((badgeId) =>
      awards.some((award) => award.badgeId === badgeId && !award.hidden),
    ),
    stats,
  };
  const profiles = db.profiles
    .filter((profile) => profile.id !== me.id)
    .map((profile) => projectProfile(db, me, profile, deviceGames, now));
  const indexed = db.activity.map((event, index) => ({ event, index }));
  const activity: ActivityEvent[] = indexed
    .filter(({ event }) => {
      const actorProfile = db.profiles.find((profile) => profile.id === event.profileId);
      if (!actorProfile) return false;
      if (event.profileId !== me.id) {
        const relation = friendshipStatus(db, me.id, actorProfile.id);
        if (!canView(actorProfile.privacy.activity, relation)) return false;
        // Un jeu ajouté ne doit jamais révéler le contenu d'une bibliothèque masquée.
        if (event.kind === 'game_added' && !canView(actorProfile.privacy.library, relation)) {
          return false;
        }
        // Un badge obtenu reste soumis à la confidentialité des badges du profil.
        if (event.kind === 'badge_earned' && !canView(actorProfile.privacy.badges, relation)) {
          return false;
        }
      }
      // Un badge masqué ou révoqué ne laisse aucun événement visible, même à son propriétaire.
      if (event.kind === 'badge_earned') {
        if (!event.targetId) return false;
        const award = (db.awards[actorProfile.id] ?? []).find(
          (item) => item.badgeId === event.targetId,
        );
        if (!award || award.hidden) return false;
      }
      return true;
    })
    .sort((left, right) => {
      const diff =
        new Date(right.event.createdAt).getTime() - new Date(left.event.createdAt).getTime();
      return diff !== 0 ? diff : right.index - left.index;
    })
    .slice(0, ACTIVITY_LIMIT)
    .map(({ event }) => {
      const actorProfile = db.profiles.find((profile) => profile.id === event.profileId);
      return {
        id: event.id,
        profileId: event.profileId,
        username: actorProfile?.username ?? '',
        displayName: actorProfile?.displayName ?? '',
        avatarUrl: actorProfile?.avatarUrl ?? null,
        kind: event.kind,
        detail: event.detail,
        targetId: event.targetId,
        createdAt: event.createdAt,
      };
    });
  return { me: own, profiles, activity };
}

function cleanGameIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || clean.length > 128 || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

export const localCommunityBackend = {
  load(context: CommunityLoadContext): CommunitySnapshot {
    const db = readDb();
    const at = nowIso();
    ensureAccounts(db, context, at);
    const me = findMe(db, context.actor);
    me.lastSeenAt = at;
    syncAutoBadges(db, context.deviceGames, at);
    const snapshot = buildSnapshot(db, context.actor, context.deviceGames, at);
    writeDb(db);
    return snapshot;
  },

  updateProfile(actor: string, patch: ProfilePatch): void {
    const db = readDb();
    const me = findMe(db, actor);
    const at = nowIso();
    if (patch.displayName !== undefined) {
      const error = validateDisplayName(patch.displayName);
      if (error) throw new Error(error);
      me.displayName = patch.displayName.trim();
    }
    if (patch.username !== undefined) {
      const username = normalizeUsername(patch.username);
      const error = validateUsername(username);
      if (error) throw new Error(error);
      if (
        db.profiles.some(
          (profile) => profile.id !== me.id && profile.username.toLowerCase() === username,
        )
      ) {
        throw new Error('Ce pseudo unique est déjà utilisé.');
      }
      me.username = username;
    }
    if (patch.bio !== undefined) {
      const error = validateBio(patch.bio);
      if (error) throw new Error(error);
      me.bio = patch.bio.trim();
    }
    if (patch.avatarUrl !== undefined) {
      if (patch.avatarUrl === '') {
        me.avatarUrl = null;
      } else {
        const error = validateImageDataUrl(patch.avatarUrl, 'avatar');
        if (error) throw new Error(error);
        me.avatarUrl = patch.avatarUrl;
      }
    }
    if (patch.bannerUrl !== undefined) {
      if (patch.bannerUrl === '') {
        me.bannerUrl = null;
      } else {
        const error = validateImageDataUrl(patch.bannerUrl, 'banner');
        if (error) throw new Error(error);
        me.bannerUrl = patch.bannerUrl;
      }
    }
    if (patch.accent !== undefined) {
      if (!validateAccent(patch.accent)) throw new Error('Couleur d’accent invalide.');
      me.accent = patch.accent.toLowerCase();
    }
    if (patch.socials !== undefined) {
      if (patch.socials.length > MAX_SOCIALS) {
        throw new Error(`${MAX_SOCIALS} liens sociaux au maximum.`);
      }
      const socials: SocialLink[] = patch.socials.map((social) => ({
        id: social.id || makeId('lien'),
        label: String(social.label ?? '').trim(),
        url: String(social.url ?? '').trim(),
      }));
      const error = validateSocials(socials);
      if (error) throw new Error(error);
      me.socials = socials;
    }
    if (patch.privacy !== undefined) {
      const error = validatePrivacyPatch(patch.privacy);
      if (error) throw new Error(error);
      me.privacy = { ...me.privacy, ...patch.privacy };
    }
    if (patch.hideStatus !== undefined) {
      me.hideStatus = Boolean(patch.hideStatus);
    }
    me.updatedAt = at;
    writeDb(db);
  },

  setLibrary(actor: string, gameIds: string[]): void {
    const db = readDb();
    const me = findMe(db, actor);
    const at = nowIso();
    const next = cleanGameIds(gameIds);
    if (next.length > MAX_LIBRARY_GAMES) {
      throw new Error(`La bibliothèque de profil est limitée à ${MAX_LIBRARY_GAMES} jeux.`);
    }
    const previous = new Set(db.libraries[me.id] ?? []);
    const nextSet = new Set(next);
    db.libraries[me.id] = next;
    db.favorites[me.id] = (db.favorites[me.id] ?? []).filter((id) => nextSet.has(id));
    for (const gameId of next) {
      if (!previous.has(gameId)) {
        addActivity(db, me.id, 'game_added', 'a ajouté un jeu à sa bibliothèque', gameId, at);
      }
    }
    me.updatedAt = at;
    writeDb(db);
  },

  setFavorites(actor: string, gameIds: string[]): void {
    const db = readDb();
    const me = findMe(db, actor);
    const library = new Set(db.libraries[me.id] ?? []);
    const next = cleanGameIds(gameIds).filter((id) => library.has(id));
    if (next.length > MAX_FAVORITE_GAMES) {
      throw new Error(`${MAX_FAVORITE_GAMES} jeux favoris au maximum.`);
    }
    db.favorites[me.id] = next;
    me.updatedAt = nowIso();
    writeDb(db);
  },

  setFeaturedBadges(actor: string, badgeIds: string[]): void {
    const db = readDb();
    const me = findMe(db, actor);
    const seen = new Set<string>();
    const next: string[] = [];
    for (const badgeId of Array.isArray(badgeIds) ? badgeIds : []) {
      if (typeof badgeId !== 'string' || seen.has(badgeId)) continue;
      seen.add(badgeId);
      next.push(badgeId);
    }
    if (next.length > MAX_FEATURED_BADGES) {
      throw new Error(`${MAX_FEATURED_BADGES} badges mis en avant au maximum.`);
    }
    const awards = db.awards[me.id] ?? [];
    for (const badgeId of next) {
      const award = awards.find((item) => item.badgeId === badgeId);
      if (!award || award.hidden || !BADGE_BY_ID[badgeId]) {
        throw new Error('Sélectionne uniquement des badges obtenus et visibles.');
      }
    }
    db.featured[me.id] = next;
    me.updatedAt = nowIso();
    writeDb(db);
  },

  setBadgeHidden(actor: string, badgeId: string, hidden: boolean): void {
    const db = readDb();
    const me = findMe(db, actor);
    const awards = db.awards[me.id] ?? [];
    const award = awards.find((item) => item.badgeId === badgeId);
    if (!award) throw new Error('Badge introuvable sur ce profil.');
    award.hidden = Boolean(hidden);
    if (award.hidden) {
      db.featured[me.id] = (db.featured[me.id] ?? []).filter((id) => id !== badgeId);
    }
    me.updatedAt = nowIso();
    writeDb(db);
  },

  friendRequest(actor: string, targetId: string): void {
    const db = readDb();
    const me = findMe(db, actor);
    const target = db.profiles.find((profile) => profile.id === targetId);
    if (!target) throw new Error('Profil introuvable.');
    if (target.id === me.id) throw new Error('Tu ne peux pas t’ajouter toi-même.');
    const relation = friendshipStatus(db, me.id, target.id);
    if (relation === 'friends') throw new Error('Vous êtes déjà amis.');
    if (relation === 'outgoing') throw new Error('Une demande est déjà en attente.');
    if (relation === 'incoming') {
      throw new Error('Cette personne t’a déjà envoyé une demande : accepte-la.');
    }
    db.friendships.push({
      id: makeId('ami'),
      requesterId: me.id,
      addresseeId: target.id,
      status: 'pending',
      createdAt: nowIso(),
      respondedAt: null,
    });
    writeDb(db);
  },

  friendRespond(actor: string, profileId: string, accept: boolean): void {
    const db = readDb();
    const me = findMe(db, actor);
    const request = db.friendships.find(
      (item) =>
        item.status === 'pending' && item.requesterId === profileId && item.addresseeId === me.id,
    );
    if (!request) throw new Error('Aucune demande d’ami à traiter.');
    if (!accept) {
      db.friendships = db.friendships.filter((item) => item.id !== request.id);
      writeDb(db);
      return;
    }
    const at = nowIso();
    request.status = 'accepted';
    request.respondedAt = at;
    const other = db.profiles.find((profile) => profile.id === profileId);
    const otherName = other?.username ?? 'joueur';
    addActivity(db, me.id, 'friend_added', `est désormais ami avec @${otherName}`, profileId, at);
    addActivity(db, profileId, 'friend_added', `est désormais ami avec @${me.username}`, me.id, at);
    writeDb(db);
  },

  friendCancel(actor: string, targetId: string): void {
    const db = readDb();
    const me = findMe(db, actor);
    const before = db.friendships.length;
    db.friendships = db.friendships.filter(
      (item) =>
        !(
          item.status === 'pending' &&
          item.requesterId === me.id &&
          item.addresseeId === targetId
        ),
    );
    if (db.friendships.length === before) throw new Error('Aucune demande à annuler.');
    writeDb(db);
  },

  friendRemove(actor: string, profileId: string): void {
    const db = readDb();
    const me = findMe(db, actor);
    const before = db.friendships.length;
    db.friendships = db.friendships.filter(
      (item) =>
        !(
          item.status === 'accepted' &&
          ((item.requesterId === me.id && item.addresseeId === profileId) ||
            (item.requesterId === profileId && item.addresseeId === me.id))
        ),
    );
    if (db.friendships.length === before) throw new Error('Cette personne n’est pas dans tes amis.');
    writeDb(db);
  },

  awardBadge(actor: string, profileId: string, badgeId: string, note: string): void {
    const db = readDb();
    const me = findMe(db, actor);
    if (me.role !== 'super-admin') {
      throw new Error('Seul un administrateur autorisé peut attribuer un badge manuel.');
    }
    const definition = BADGE_BY_ID[badgeId];
    if (!definition || !definition.manual) {
      throw new Error('Ce badge ne peut pas être attribué manuellement.');
    }
    const target = db.profiles.find((profile) => profile.id === profileId);
    if (!target) throw new Error('Profil introuvable.');
    const cleanNote = String(note ?? '').trim();
    if (cleanNote.length > NOTE_MAX) {
      throw new Error(`La note ne doit pas dépasser ${NOTE_MAX} caractères.`);
    }
    const awards = db.awards[target.id] ?? [];
    if (awards.some((award) => award.badgeId === badgeId)) {
      throw new Error('Ce badge est déjà attribué à ce profil.');
    }
    const at = nowIso();
    awards.push({
      badgeId,
      awardedAt: at,
      awardedBy: me.username,
      note: cleanNote || null,
      hidden: false,
    });
    db.awards[target.id] = awards;
    addActivity(
      db,
      target.id,
      'badge_earned',
      `a reçu le badge « ${definition.name} »`,
      badgeId,
      at,
    );
    writeDb(db);
  },

  revokeBadge(actor: string, profileId: string, badgeId: string): void {
    const db = readDb();
    const me = findMe(db, actor);
    if (me.role !== 'super-admin') {
      throw new Error('Seul un administrateur autorisé peut retirer un badge manuel.');
    }
    const awards = db.awards[profileId] ?? [];
    const award = awards.find((item) => item.badgeId === badgeId && item.awardedBy !== null);
    if (!award) {
      throw new Error('Seuls les badges attribués manuellement peuvent être retirés.');
    }
    db.awards[profileId] = awards.filter((item) => item !== award);
    db.featured[profileId] = (db.featured[profileId] ?? []).filter((id) => id !== badgeId);
    // Un badge révoqué ne doit plus laisser d'événement « badge obtenu » dans l'activité.
    db.activity = db.activity.filter(
      (event) =>
        !(
          event.profileId === profileId &&
          event.kind === 'badge_earned' &&
          event.targetId === badgeId
        ),
    );
    writeDb(db);
  },
};

export type LocalCommunityBackend = typeof localCommunityBackend;

/** Efface uniquement le stockage du domaine communautaire (tests). */
export function resetLocalCommunityStorage(): void {
  try {
    window.localStorage.removeItem(COMMUNITY_STORAGE_KEY);
  } catch {
    // rien à faire
  }
}
