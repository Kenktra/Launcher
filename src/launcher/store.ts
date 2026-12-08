import { create } from 'zustand';
import { bridge } from './bridge';
import type {
  AppSettings,
  AuthResult,
  Bootstrap,
  CurationSnapshot,
  FriendItem,
  FriendLists,
  LocalGame,
  LocalProfile,
  Platform,
  Profile,
  PublicProfileResult,
  RemoteDevice,
  ScanAction,
  ScanGame,
  ScanProgress,
  ScanStatus,
  ScanSummary,
  SyncAccount,
  SyncStatus,
} from './types';
import { useToastStore } from '@/stores/toastStore';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/config/env';

const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'neutral-gray',
  reducedMotion: false,
  performanceMode: false,
  syncEnabled: true,
  deviceName: 'Mon appareil',
};

const EMPTY_FRIENDS: FriendLists = { friends: [], incoming: [], outgoing: [] };

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Une erreur inattendue est survenue.';
}

function toastError(error: unknown): string {
  const message = messageOf(error);
  useToastStore.getState().pushToast({ tone: 'error', title: 'Action impossible', description: message });
  return message;
}

interface UpdateProfilePayload {
  displayName?: string;
  bio?: string;
  avatarUrl?: string | null;
  libraryVisibility?: Profile['libraryVisibility'];
}

interface LauncherState {
  ready: boolean;
  loading: boolean;
  platform: Platform;
  deviceId: string;
  games: LocalGame[];
  profile: LocalProfile | null;
  settings: AppSettings;
  supabaseConfigured: boolean;
  account: SyncAccount | null;
  friends: FriendLists;
  searchResults: Profile[];
  publicProfile: PublicProfileResult | null;
  publicProfileLoading: boolean;
  devices: RemoteDevice[];
  curation: CurationSnapshot[];
  remoteCuration: CurationSnapshot[];
  scanGames: ScanGame[];
  scanFilter: 'all' | ScanStatus;
  scanProgress: ScanProgress | null;
  scanSummary: ScanSummary | null;
  scanning: boolean;
  syncStatus: SyncStatus;
  recoveryCode: string | null;
  error: string | null;

  bootstrap: () => Promise<void>;
  refreshGames: () => Promise<void>;
  createProfile: (pseudo: string, displayName: string) => Promise<void>;
  addGame: (input: Parameters<typeof bridge.addGame>[0]) => Promise<LocalGame>;
  removeGame: (gameId: string) => Promise<void>;
  toggleFavorite: (gameId: string) => Promise<void>;
  setCover: (gameId: string, coverPath: string) => Promise<void>;
  launchGame: (gameId: string, allowScripts: boolean) => Promise<void>;
  startScan: () => Promise<void>;
  cancelScan: () => Promise<void>;
  refreshScan: (filter?: 'all' | ScanStatus) => Promise<void>;
  scanAction: (stableKey: string, action: ScanAction) => Promise<void>;
  refreshCuration: () => Promise<void>;
  saveSettings: (partial: Partial<AppSettings>) => Promise<void>;
  login: (pseudo: string, password: string) => Promise<void>;
  register: (pseudo: string, password: string, displayName: string) => Promise<void>;
  recover: (pseudo: string, recoveryCode: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  updateSyncProfile: (payload: UpdateProfilePayload) => Promise<void>;
  deleteSyncAccount: (password: string) => Promise<void>;
  dismissRecoveryCode: () => void;
  syncNow: () => Promise<void>;
  refreshFriends: () => Promise<void>;
  searchProfiles: (query: string) => Promise<void>;
  sendFriendRequest: (pseudo: string) => Promise<void>;
  respondFriend: (friendshipId: string, action: 'accept' | 'decline') => Promise<void>;
  blockUser: (userId: string, blocked: boolean) => Promise<void>;
  loadPublicProfile: (pseudo: string) => Promise<void>;
  clearPublicProfile: () => void;
  refreshDevices: () => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
}

let progressSubscriptionStarted = false;

export const useLauncherStore = create<LauncherState>((set, get) => ({
  ready: false,
  loading: false,
  platform: 'unknown',
  deviceId: '',
  games: [],
  profile: null,
  settings: DEFAULT_SETTINGS,
  supabaseConfigured: false,
  account: null,
  friends: EMPTY_FRIENDS,
  searchResults: [],
  publicProfile: null,
  publicProfileLoading: false,
  devices: [],
  curation: [],
  remoteCuration: [],
  scanGames: [],
  scanFilter: 'all',
  scanProgress: null,
  scanSummary: null,
  scanning: false,
  syncStatus: { state: 'local' },
  recoveryCode: null,
  error: null,

  bootstrap: async () => {
    if (get().loading || get().ready) return;
    set({ loading: true, error: null });
    try {
      const data: Bootstrap = await bridge.bootstrap();
      let configured = data.supabaseConfigured;
      if (!configured && SUPABASE_URL && SUPABASE_ANON_KEY) {
        configured = await bridge.configureSupabase(SUPABASE_URL, SUPABASE_ANON_KEY).catch(() => false);
      }
      set({
        ready: true,
        loading: false,
        platform: data.platform,
        deviceId: data.deviceId,
        games: data.games,
        profile: data.profile,
        settings: data.settings ?? DEFAULT_SETTINGS,
        supabaseConfigured: configured,
        account: data.account ?? null,
        syncStatus: data.account ? { state: 'synced' } : { state: 'local' },
      });

      if (!progressSubscriptionStarted) {
        progressSubscriptionStarted = true;
        void bridge.onScanProgress((progress) => set({ scanProgress: progress })).catch(() => undefined);
      }

      if (data.account) {
        void get().refreshFriends().catch(() => undefined);
      } else if (configured) {
        // Une session peut exister sur disque ; on rafraîchit sans bloquer l'UI.
        void get().refreshAccount();
      }
    } catch (error) {
      set({ loading: false, ready: true, error: messageOf(error) });
      toastError(error);
    }
  },

  refreshGames: async () => {
    try {
      const games = await bridge.listGames();
      set({ games });
    } catch (error) {
      toastError(error);
    }
  },

  createProfile: async (pseudo, displayName) => {
    try {
      const profile = await bridge.setProfile(pseudo, displayName);
      set({ profile });
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Profil local créé',
        description: `Bienvenue ${profile.displayName}.`,
      });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  addGame: async (input) => {
    try {
      const game = await bridge.addGame(input);
      await get().refreshGames();
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Jeu ajouté',
        description: `${game.title} est maintenant dans ta bibliothèque.`,
      });
      return game;
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  removeGame: async (gameId) => {
    try {
      await bridge.removeGame(gameId);
      set({ games: get().games.filter((game) => game.id !== gameId) });
      useToastStore.getState().pushToast({ tone: 'success', title: 'Jeu retiré' });
    } catch (error) {
      toastError(error);
    }
  },

  toggleFavorite: async (gameId) => {
    const game = get().games.find((item) => item.id === gameId);
    if (!game) return;
    try {
      await bridge.setFavorite(gameId, !game.favorite);
      set({
        games: get().games.map((item) =>
          item.id === gameId ? { ...item, favorite: !item.favorite } : item,
        ),
      });
    } catch (error) {
      toastError(error);
    }
  },

  setCover: async (gameId, coverPath) => {
    try {
      const updated = await bridge.setCover(gameId, coverPath);
      set({ games: get().games.map((game) => (game.id === gameId ? updated : game)) });
      useToastStore.getState().pushToast({ tone: 'success', title: 'Jaquette mise à jour' });
    } catch (error) {
      toastError(error);
    }
  },

  launchGame: async (gameId, allowScripts) => {
    const game = get().games.find((item) => item.id === gameId);
    if (!game) return;
    if (game.remote) {
      useToastStore.getState().pushToast({
        tone: 'warning',
        title: 'Lancement local uniquement',
        description: 'Un jeu synchronisé depuis un autre appareil ne peut pas être lancé ici.',
      });
      return;
    }
    try {
      await bridge.launchGame(gameId, allowScripts, true);
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Lancement',
        description: `${game.title} démarre sur cet appareil.`,
      });
      window.setTimeout(() => void get().refreshGames(), 1200);
    } catch (error) {
      toastError(error);
    }
  },

  startScan: async () => {
    if (get().scanning) return;
    set({ scanning: true, scanSummary: null, scanProgress: null, scanFilter: 'all' });
    try {
      const summary = await bridge.startScan({ includeHome: false, timeoutSec: 120 });
      set({ scanning: false, scanSummary: summary });
      await get().refreshScan('all');
      useToastStore.getState().pushToast({
        tone: summary.candidates > 0 ? 'success' : 'info',
        title: 'Scan terminé',
        description: summary.candidates > 0
          ? `${summary.candidates} jeu(x) trouvé(s), ${summary.errors} erreur(s).`
          : 'Aucun nouveau jeu détecté.',
      });
    } catch (error) {
      set({ scanning: false });
      toastError(error);
    }
  },

  cancelScan: async () => {
    try {
      await bridge.cancelScan();
      set({ scanning: false });
      useToastStore.getState().pushToast({ tone: 'info', title: 'Scan annulé' });
    } catch (error) {
      toastError(error);
    }
  },

  refreshScan: async (filter) => {
    const nextFilter = filter ?? get().scanFilter;
    try {
      const scanGames = await bridge.listScan(nextFilter === 'all' ? undefined : nextFilter);
      set({ scanGames, scanFilter: nextFilter });
    } catch (error) {
      toastError(error);
    }
  },

  scanAction: async (stableKey, action) => {
    try {
      await bridge.scanAction(stableKey, action);
      await get().refreshScan();
      if (action === 'accept') {
        await get().refreshGames();
        useToastStore.getState().pushToast({ tone: 'success', title: 'Jeu ajouté à la bibliothèque' });
      }
      if (action === 'ban') {
        useToastStore.getState().pushToast({ tone: 'info', title: 'Jeu banni', description: 'Il ne sera plus proposé.' });
      }
    } catch (error) {
      toastError(error);
    }
  },

  refreshCuration: async () => {
    try {
      const [curation, remote] = await Promise.all([
        bridge.curation(),
        get().account ? bridge.syncCuration().catch(() => []) : Promise.resolve([]),
      ]);
      set({ curation, remoteCuration: remote });
    } catch (error) {
      toastError(error);
    }
  },

  saveSettings: async (partial) => {
    const settings = { ...get().settings, ...partial };
    try {
      const saved = await bridge.setSettings(settings);
      set({ settings: saved });
    } catch (error) {
      toastError(error);
    }
  },

  login: async (pseudo, password) => {
    try {
      const result: AuthResult = await bridge.syncLogin(pseudo, password);
      set({ account: result.account, syncStatus: { state: 'synced' } });
      await get().refreshFriends();
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Compte connecté',
        description: `Bienvenue ${result.account.profile.displayName}.`,
      });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  register: async (pseudo, password, displayName) => {
    try {
      const result: AuthResult = await bridge.syncRegister(pseudo, password, displayName);
      set({ account: result.account, syncStatus: { state: 'synced' }, recoveryCode: result.recoveryCode ?? null });
      await get().refreshFriends();
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Compte créé',
        description: 'Note le code de récupération : il ne sera plus affiché.',
      });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  recover: async (pseudo, recoveryCode, newPassword) => {
    try {
      const result = await bridge.syncRecover(pseudo, recoveryCode, newPassword);
      set({ recoveryCode: result.recoveryCode, account: null });
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Mot de passe réinitialisé',
        description: 'Un nouveau code de récupération a été généré. Note-le.',
      });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  logout: async () => {
    try {
      await bridge.syncLogout();
      set({ account: null, friends: EMPTY_FRIENDS, devices: [], remoteCuration: [], syncStatus: { state: 'local' } });
      useToastStore.getState().pushToast({ tone: 'info', title: 'Déconnecté de la synchronisation' });
    } catch (error) {
      toastError(error);
    }
  },

  refreshAccount: async () => {
    try {
      const account = await bridge.syncAccount();
      set({ account, syncStatus: account ? { state: 'synced' } : { state: 'local' } });
    } catch {
      set({ account: null, syncStatus: { state: 'local' } });
    }
  },

  updateSyncProfile: async (payload) => {
    try {
      const account = await bridge.syncUpdateProfile(payload);
      set({ account });
      useToastStore.getState().pushToast({ tone: 'success', title: 'Profil mis à jour' });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  deleteSyncAccount: async (password) => {
    try {
      await bridge.syncDeleteAccount(password);
      set({
        account: null,
        friends: EMPTY_FRIENDS,
        devices: [],
        remoteCuration: [],
        syncStatus: { state: 'local' },
      });
      useToastStore.getState().pushToast({ tone: 'info', title: 'Compte supprimé' });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  dismissRecoveryCode: () => set({ recoveryCode: null }),

  syncNow: async () => {
    if (!get().account) {
      useToastStore.getState().pushToast({
        tone: 'warning',
        title: 'Aucun compte synchronisé',
        description: 'Crée un compte ou connecte-toi dans Comptes.',
      });
      return;
    }
    set({ syncStatus: { state: 'syncing' } });
    try {
      await bridge.syncPush();
      const pull = await bridge.syncPull();
      await get().refreshGames();
      set({
        devices: pull.devices ?? [],
        remoteCuration: pull.curation ?? [],
        syncStatus: { state: 'synced', lastSyncAt: new Date().toISOString() },
      });
      await get().refreshFriends();
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Synchronisation terminée',
        description: `${pull.games?.length ?? 0} jeu(x) distant(s) reçu(s).`,
      });
    } catch (error) {
      const message = toastError(error);
      set({ syncStatus: { state: 'error', message } });
    }
  },

  refreshFriends: async () => {
    if (!get().account) {
      set({ friends: EMPTY_FRIENDS });
      return;
    }
    try {
      const friends = await bridge.socialFriends();
      set({ friends });
    } catch (error) {
      toastError(error);
    }
  },

  searchProfiles: async (query) => {
    if (!query.trim()) {
      set({ searchResults: [] });
      return;
    }
    try {
      const profiles = await bridge.socialSearch(query.trim());
      set({ searchResults: profiles });
    } catch (error) {
      toastError(error);
    }
  },

  sendFriendRequest: async (pseudo) => {
    try {
      await bridge.socialRequest(pseudo);
      await get().refreshFriends();
      useToastStore.getState().pushToast({ tone: 'success', title: 'Demande envoyée' });
    } catch (error) {
      toastError(error);
    }
  },

  respondFriend: async (friendshipId, action) => {
    try {
      await bridge.socialRespond(friendshipId, action);
      await get().refreshFriends();
      useToastStore.getState().pushToast({
        tone: 'success',
        title: action === 'accept' ? 'Ami ajouté' : 'Demande refusée',
      });
    } catch (error) {
      toastError(error);
    }
  },

  blockUser: async (userId, blocked) => {
    try {
      await bridge.socialBlock(userId, blocked);
      await get().refreshFriends();
      useToastStore.getState().pushToast({
        tone: 'info',
        title: blocked ? 'Utilisateur bloqué' : 'Utilisateur débloqué',
      });
    } catch (error) {
      toastError(error);
    }
  },

  loadPublicProfile: async (pseudo) => {
    set({ publicProfileLoading: true, publicProfile: null });
    try {
      const publicProfile = await bridge.socialProfile(pseudo);
      set({ publicProfile, publicProfileLoading: false });
    } catch (error) {
      set({ publicProfileLoading: false });
      toastError(error);
    }
  },

  clearPublicProfile: () => set({ publicProfile: null, publicProfileLoading: false }),

  refreshDevices: async () => {
    if (!get().account) return;
    try {
      const devices = await bridge.syncDevices();
      set({ devices });
    } catch (error) {
      toastError(error);
    }
  },

  revokeDevice: async (deviceId) => {
    try {
      await bridge.syncRevokeDevice(deviceId);
      await get().refreshDevices();
      useToastStore.getState().pushToast({ tone: 'info', title: 'Appareil révoqué' });
    } catch (error) {
      toastError(error);
    }
  },
}));

export function isIncomingFriend(item: FriendItem): boolean {
  return item.status === 'pending';
}
