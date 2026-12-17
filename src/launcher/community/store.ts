import { create } from 'zustand';
import { bridge } from '../bridge';
import { useLauncherStore } from '../store';
import { useToastStore } from '@/stores/toastStore';
import { notifyLauncher } from '../notifications/service';
import type { CommunitySnapshot, ProfilePatch } from './types';
import { MAX_FAVORITE_GAMES } from './validation';

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Une erreur inattendue est survenue.';
}

function toastError(error: unknown): string {
  const message = messageOf(error);
  useToastStore.getState().pushToast({
    tone: 'error',
    title: 'Action impossible',
    description: message,
  });
  return message;
}

function toastSuccess(title: string, description?: string): void {
  useToastStore.getState().pushToast({ tone: 'success', title, description });
}

interface CommunityState {
  actor: string | null;
  snapshot: CommunitySnapshot | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
  reset: () => void;
  updateProfile: (actor: string, patch: ProfilePatch) => Promise<boolean>;
  setLibrary: (actor: string, gameIds: string[]) => Promise<boolean>;
  setFavorites: (actor: string, gameIds: string[]) => Promise<boolean>;
  toggleFavoriteGame: (actor: string, gameId: string) => Promise<boolean>;
  addGameToLibrary: (actor: string, gameId: string) => Promise<boolean>;
  setFeaturedBadges: (actor: string, badgeIds: string[]) => Promise<boolean>;
  setBadgeHidden: (actor: string, badgeId: string, hidden: boolean) => Promise<boolean>;
  friendRequest: (actor: string, targetId: string) => Promise<boolean>;
  friendRespond: (actor: string, profileId: string, accept: boolean) => Promise<boolean>;
  friendCancel: (actor: string, targetId: string) => Promise<boolean>;
  friendRemove: (actor: string, profileId: string) => Promise<boolean>;
  awardBadge: (
    actor: string,
    profileId: string,
    badgeId: string,
    note: string,
  ) => Promise<boolean>;
  revokeBadge: (actor: string, profileId: string, badgeId: string) => Promise<boolean>;
}

// Demandes d'amis entrantes déjà vues par compte : sert à détecter les
// nouvelles demandes réelles sans notifier celles déjà présentes au démarrage.
const knownIncomingByActor = new Map<string, Set<string>>();

function notifyIncomingFriendRequests(actor: string, snapshot: CommunitySnapshot): void {
  const incoming = snapshot.profiles.filter((profile) => profile.friendship === 'incoming');
  const previous = knownIncomingByActor.get(actor);
  const current = new Set(incoming.map((profile) => profile.id));
  if (previous) {
    for (const profile of incoming) {
      if (previous.has(profile.id)) continue;
      notifyLauncher({
        category: 'friendRequest',
        account: actor,
        priority: 'high',
        title: 'Nouvelle demande d’ami',
        body: `${profile.displayName} souhaite t’ajouter en ami.`,
        action: { label: 'Voir les demandes', route: '/friends' },
      });
    }
  }
  knownIncomingByActor.set(actor, current);
}

export const useCommunityStore = create<CommunityState>((set, get) => {
  const apply = async (
    actor: string,
    action: (activeActor: string) => Promise<void>,
    success?: { title: string; description?: string },
  ): Promise<boolean> => {
    try {
      await action(actor);
      await get().load();
      if (success) toastSuccess(success.title, success.description);
      return true;
    } catch (error) {
      toastError(error);
      return false;
    }
  };

  return {
    actor: null,
    snapshot: null,
    loading: false,
    loaded: false,
    error: null,

    reset: () => {
      knownIncomingByActor.clear();
      set({ actor: null, snapshot: null, loading: false, loaded: false, error: null });
    },

    load: async () => {
      const launcher = useLauncherStore.getState();
      const profile = launcher.profile;
      if (!profile) {
        set({ actor: null, snapshot: null, loaded: false, error: null });
        return;
      }
      const actor = profile.pseudo;
      set({ loading: true, error: null });
      try {
        const accounts = launcher.accounts.some(
          (account) => account.pseudo.toLowerCase() === actor.toLowerCase(),
        )
          ? launcher.accounts
          : [...launcher.accounts, profile];
        const deviceGames = launcher.games.map((game) => ({
          id: game.id,
          playtimeSeconds: game.playtimeSeconds,
          lastLaunchedAt: game.lastLaunchedAt ?? null,
        }));
        let snapshot = await bridge.communityLoad({ actor, accounts, deviceGames });
        // Les nouveaux jeux de l'appareil rejoignent automatiquement la
        // bibliothèque du profil actif.
        const inLibrary = new Set(snapshot.me.libraryGameIds);
        const missing = deviceGames.map((game) => game.id).filter((id) => !inLibrary.has(id));
        if (missing.length > 0) {
          await bridge.communitySetLibrary(actor, [...snapshot.me.libraryGameIds, ...missing]);
          snapshot = await bridge.communityLoad({ actor, accounts, deviceGames });
        }
        // Un autre compte a pu devenir actif pendant le chargement.
        if (useLauncherStore.getState().profile?.pseudo !== actor) return;
        set({ actor, snapshot, loading: false, loaded: true, error: null });
        notifyIncomingFriendRequests(actor, snapshot);
      } catch (error) {
        const message = toastError(error);
        set({ loading: false, loaded: true, error: message });
      }
    },

    updateProfile: (actor, patch) =>
      apply(actor, (active) => bridge.communityUpdateProfile(active, patch), {
        title: 'Profil mis à jour',
      }),

    setLibrary: (actor, gameIds) =>
      apply(actor, (active) => bridge.communitySetLibrary(active, gameIds), {
        title: 'Bibliothèque du profil mise à jour',
      }),

    setFavorites: (actor, gameIds) =>
      apply(actor, (active) => bridge.communitySetFavorites(active, gameIds), {
        title: 'Favoris mis à jour',
      }),

    toggleFavoriteGame: async (actor, gameId) => {
      const snapshot = get().snapshot;
      if (!snapshot) return false;
      const favorites = snapshot.me.favoriteGameIds;
      const isFavorite = favorites.includes(gameId);
      if (!isFavorite && favorites.length >= MAX_FAVORITE_GAMES) {
        toastError(`Tu peux mettre en avant ${MAX_FAVORITE_GAMES} jeux favoris au maximum.`);
        return false;
      }
      const next = isFavorite ? favorites.filter((id) => id !== gameId) : [...favorites, gameId];
      return apply(actor, (active) => bridge.communitySetFavorites(active, next));
    },

    addGameToLibrary: async (actor, gameId) => {
      const snapshot = get().snapshot;
      if (!snapshot) return false;
      if (snapshot.me.libraryGameIds.includes(gameId)) return true;
      return apply(
        actor,
        (active) => bridge.communitySetLibrary(active, [...snapshot.me.libraryGameIds, gameId]),
        { title: 'Jeu ajouté à ta bibliothèque de profil' },
      );
    },

    setFeaturedBadges: (actor, badgeIds) =>
      apply(actor, (active) => bridge.communitySetFeaturedBadges(active, badgeIds)),

    setBadgeHidden: (actor, badgeId, hidden) =>
      apply(actor, (active) => bridge.communitySetBadgeHidden(active, badgeId, hidden)),

    friendRequest: (actor, targetId) =>
      apply(actor, (active) => bridge.communityFriendRequest(active, targetId), {
        title: 'Demande d’ami envoyée',
      }),

    friendRespond: async (actor, profileId, accept) => {
      const ok = await apply(actor, (active) => bridge.communityFriendRespond(active, profileId, accept), {
        title: accept ? 'Demande acceptée' : 'Demande refusée',
      });
      if (ok && accept) {
        const friend = get().snapshot?.profiles.find((profile) => profile.id === profileId);
        notifyLauncher(
          {
            category: 'friendActivity',
            account: actor,
            title: 'Nouvelle amitié',
            body: `${friend?.displayName ?? 'Un joueur'} fait maintenant partie de tes amis.`,
            action: { label: 'Voir mes amis', route: '/friends' },
          },
          { silent: true },
        );
      }
      return ok;
    },

    friendCancel: (actor, targetId) =>
      apply(actor, (active) => bridge.communityFriendCancel(active, targetId), {
        title: 'Demande annulée',
      }),

    friendRemove: (actor, profileId) =>
      apply(actor, (active) => bridge.communityFriendRemove(active, profileId), {
        title: 'Ami retiré',
      }),

    awardBadge: (actor, profileId, badgeId, note) =>
      apply(actor, (active) => bridge.communityAwardBadge(active, profileId, badgeId, note), {
        title: 'Badge attribué',
      }),

    revokeBadge: (actor, profileId, badgeId) =>
      apply(actor, (active) => bridge.communityRevokeBadge(active, profileId, badgeId), {
        title: 'Badge retiré',
      }),
  };
});

export { messageOf };
