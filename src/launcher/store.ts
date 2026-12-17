import { create } from 'zustand';
import { bridge } from './bridge';
import type {
  AppSettings,
  Bootstrap,
  LocalGame,
  LocalProfile,
  Platform,
  ScanAction,
  ScanGame,
  ScanProgress,
  ScanStatus,
  ScanSummary,
} from './types';
import { useToastStore } from '@/stores/toastStore';
import { notifyLauncher } from './notifications/service';
import { usePreferencesStore } from './preferences';
import { readScannerExclusions } from './scanner/storage';

const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'neutral-gray',
  reducedMotion: false,
  performanceMode: false,
  deviceName: 'Mon appareil',
  hoverDuration: 700,
  hoverEdge: 'fade',
  hoverExit: 'shrink',
  hoverFluidity: 65,
  hoverIrregularity: 12,
};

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

interface LauncherState {
  ready: boolean;
  loading: boolean;
  platform: Platform;
  deviceId: string;
  games: LocalGame[];
  profile: LocalProfile | null;
  accounts: LocalProfile[];
  locked: boolean;
  settings: AppSettings;
  scanGames: ScanGame[];
  scanFilter: 'all' | ScanStatus;
  scanProgress: ScanProgress | null;
  scanSummary: ScanSummary | null;
  scanning: boolean;
  error: string | null;

  bootstrap: () => Promise<void>;
  refreshGames: () => Promise<void>;
  createProfile: (pseudo: string, displayName: string, password: string) => Promise<void>;
  login: (pseudo: string, password: string) => Promise<void>;
  lock: () => void;
  switchAccount: () => void;
  addGame: (input: Parameters<typeof bridge.addGame>[0]) => Promise<LocalGame>;
  removeGame: (gameId: string) => Promise<void>;
  toggleFavorite: (gameId: string) => Promise<void>;
  setCover: (gameId: string, coverPath: string) => Promise<void>;
  launchGame: (gameId: string, allowScripts: boolean) => Promise<void>;
  startScan: () => Promise<void>;
  cancelScan: () => Promise<void>;
  refreshScan: (filter?: 'all' | ScanStatus) => Promise<void>;
  scanAction: (stableKey: string, action: ScanAction) => Promise<void>;
  saveSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

let progressSubscriptionStarted = false;

export const useLauncherStore = create<LauncherState>((set, get) => ({
  ready: false,
  loading: false,
  platform: 'unknown',
  deviceId: '',
  games: [],
  profile: null,
  accounts: [],
  locked: false,
  settings: DEFAULT_SETTINGS,
  scanGames: [],
  scanFilter: 'all',
  scanProgress: null,
  scanSummary: null,
  scanning: false,
  error: null,

  bootstrap: async () => {
    if (get().loading || get().ready) return;
    set({ loading: true, error: null });
    try {
      const data: Bootstrap = await bridge.bootstrap();
      set({
        ready: true,
        loading: false,
        platform: data.platform,
        deviceId: data.deviceId,
        games: data.games,
        profile: data.profile,
        accounts: data.accounts ?? [],
        locked: Boolean(data.profile),
        settings: { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) },
      });

      if (!progressSubscriptionStarted) {
        progressSubscriptionStarted = true;
        void bridge.onScanProgress((progress) => set({ scanProgress: progress })).catch(() => undefined);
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

  createProfile: async (pseudo, displayName, password) => {
    try {
      const profile = await bridge.setProfile(pseudo, displayName, password);
      const accounts = get().accounts.filter(
        (account) => account.pseudo.toLowerCase() !== profile.pseudo.toLowerCase(),
      );
      set({ profile, accounts: [...accounts, profile], locked: false });
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Compte local ajouté',
        description: `Bienvenue ${profile.displayName}.`,
      });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  login: async (pseudo, password) => {
    try {
      const profile = await bridge.login(pseudo, password);
      const accounts = get().accounts.filter(
        (account) => account.pseudo.toLowerCase() !== profile.pseudo.toLowerCase(),
      );
      set({ profile, accounts: [...accounts, profile], locked: false });
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Connexion réussie',
        description: `Bienvenue ${profile.displayName}.`,
      });
    } catch (error) {
      throw new Error(toastError(error));
    }
  },

  lock: () => {
    set({ locked: true });
    useToastStore.getState().pushToast({ tone: 'info', title: 'Application verrouillée' });
  },

  switchAccount: () => {
    set({ locked: true });
    useToastStore.getState().pushToast({
      tone: 'info',
      title: 'Changement de compte',
      description: 'Choisis un compte local et entre son mot de passe.',
    });
  },

  addGame: async (input) => {
    try {
      const game = await bridge.addGame(input);
      await get().refreshGames();
      notifyLauncher({
        category: 'gameInstalled',
        title: 'Jeu ajouté',
        body: `${game.title} est maintenant dans ta bibliothèque.`,
        action: { label: 'Voir la bibliothèque', route: '/library' },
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
    try {
      await bridge.launchGame(gameId, allowScripts, true);
      notifyLauncher({
        category: 'gameLaunched',
        title: 'Lancement',
        body: `${game.title} démarre sur cet appareil.`,
        action: { label: 'Voir la bibliothèque', route: '/library' },
      });
      window.setTimeout(() => void get().refreshGames(), 1200);
    } catch (error) {
      toastError(error);
    }
  },

  startScan: async () => {
    if (get().scanning) return;
    const preferences = usePreferencesStore.getState().preferences;
    const lastScan = preferences.data.scanLog[0];
    const cacheFresh =
      preferences.scan.useCache &&
      lastScan &&
      Date.now() - new Date(lastScan.at).getTime() < 5 * 60 * 1000;
    set({ scanning: true, scanSummary: null, scanProgress: null, scanFilter: 'all' });
    if (cacheFresh) {
      await get().refreshScan('all');
      set({ scanning: false });
      useToastStore.getState().pushToast({
        tone: 'info',
        title: 'Scan récent réutilisé',
        description: 'Le dernier scan a moins de 5 minutes. Tu peux relancer un scan complet quand tu veux.',
      });
      return;
    }
    try {
      const summary = await bridge.startScan({
        includeHome: preferences.scan.includeHome,
        timeoutSec: Math.min(600, Math.max(30, preferences.scan.timeoutSec)),
        roots: preferences.scan.extraFolders.length > 0 ? preferences.scan.extraFolders : undefined,
        // Dossiers exclus par l'utilisateur dans le scanner intelligent :
        // transmis au backend qui les ajoute à ses exclusions par défaut.
        exclusions: readScannerExclusions(),
      });
      usePreferencesStore.getState().addScanLog({
        scanned: summary.scanned,
        candidates: summary.candidates,
        errors: summary.errors,
        durationMs: summary.durationMs,
      });
      set({ scanning: false, scanSummary: summary });
      await get().refreshScan('all');
      useToastStore.getState().pushToast({
        tone: summary.candidates > 0 ? 'success' : 'info',
        title: 'Scan terminé',
        description: summary.candidates > 0
          ? `${summary.candidates} élément(s) détecté(s), ${summary.errors} erreur(s). Analyse-les dans le Scanner.`
          : 'Aucun nouvel élément détecté.',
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

  saveSettings: async (partial) => {
    const settings = { ...get().settings, ...partial };
    try {
      const saved = await bridge.setSettings(settings);
      set({ settings: saved });
    } catch (error) {
      toastError(error);
    }
  },
}));
