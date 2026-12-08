import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { isTauriRuntime } from '@/config/env';
import type {
  AddGameInput,
  AppSettings,
  AuthResult,
  Bootstrap,
  CurationSnapshot,
  FriendLists,
  LocalGame,
  LocalProfile,
  Palette,
  Profile,
  PublicProfileResult,
  RemoteDevice,
  ScanAction,
  ScanGame,
  ScanProgress,
  ScanStatus,
  ScanSummary,
  SyncAccount,
  SyncPullResult,
  SyncPushResult,
} from './types';

const LS_PROFILE = 'gl.launcher.profile.v1';
const LS_GAMES = 'gl.launcher.games.v1';
const LS_SETTINGS = 'gl.launcher.settings.v1';
const NATIVE_ONLY = "Cette fonction nécessite l'application native.";

const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'neutral-gray',
  reducedMotion: false,
  performanceMode: false,
  syncEnabled: true,
  deviceName: 'Mon appareil',
};

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // stockage plein ou bloqué : l'état mémoire reste utilisable
  }
}

function detectBrowserPlatform(): LocalGame['platform'] {
  if (typeof navigator === 'undefined') return 'unknown';
  const platform = navigator.platform.toLowerCase();
  if (platform.includes('win')) return 'windows';
  if (platform.includes('mac')) return 'macos';
  if (platform.includes('linux')) return 'linux';
  return 'unknown';
}

function fileName(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  return normalized.split('/').pop() || path;
}

function titleFromPath(path: string): string {
  return fileName(path).replace(/\.(exe|lnk|app|sh|appimage|x86_64|i686|desktop)$/i, '');
}

function browserGames(): LocalGame[] {
  return readStorage<LocalGame[]>(LS_GAMES, []);
}

function saveBrowserGames(games: LocalGame[]): void {
  writeStorage(LS_GAMES, games);
}

function browserBootstrap(): Bootstrap {
  return {
    platform: detectBrowserPlatform(),
    deviceId: 'navigateur',
    games: browserGames(),
    profile: readStorage<LocalProfile | null>(LS_PROFILE, null),
    settings: { ...DEFAULT_SETTINGS, ...readStorage<Partial<AppSettings>>(LS_SETTINGS, {}) },
    supabaseConfigured: false,
    account: null,
  };
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauriRuntime()) throw new Error(NATIVE_ONLY);
  return invoke<T>(command, args);
}

function nativeRequiredError(): Error {
  return new Error(NATIVE_ONLY);
}

export const isNative = isTauriRuntime;

export const bridge = {
  async bootstrap(): Promise<Bootstrap> {
    if (!isTauriRuntime()) return browserBootstrap();
    return call<Bootstrap>('launcher_bootstrap');
  },

  async configureSupabase(url: string, anonKey: string): Promise<boolean> {
    if (!isTauriRuntime()) return false;
    return call<boolean>('launcher_configure_supabase', { url, anonKey });
  },

  async addGame(input: AddGameInput): Promise<LocalGame> {
    if (!isTauriRuntime()) {
      const path = input.path.trim();
      if (!path) throw new Error('Choisis un fichier de jeu.');
      const now = new Date().toISOString();
      const game: LocalGame = {
        id: crypto.randomUUID(),
        title: input.title?.trim() || titleFromPath(path),
        platform: detectBrowserPlatform(),
        deviceId: 'navigateur',
        favorite: false,
        addedAt: now,
        updatedAt: now,
        lastLaunchedAt: null,
        playtimeSeconds: 0,
        coverUrl: input.coverPath ?? null,
        remote: false,
        metadata: {
          path,
          args: input.args ?? [],
          workdir: input.workdir ?? '',
          cover_path: input.coverPath ?? '',
          demo: true,
        },
      };
      saveBrowserGames([game, ...browserGames()]);
      return game;
    }
    return call<LocalGame>('launcher_add_game', {
      input: {
        path: input.path,
        title: input.title ?? '',
        args: input.args ?? [],
        workdir: input.workdir ?? '',
        allowScripts: Boolean(input.allowScripts),
        allowDuplicate: false,
        coverPath: input.coverPath ?? '',
      },
    });
  },

  async listGames(): Promise<LocalGame[]> {
    if (!isTauriRuntime()) return browserGames();
    return call<LocalGame[]>('launcher_list_games');
  },

  async removeGame(gameId: string): Promise<boolean> {
    if (!isTauriRuntime()) {
      saveBrowserGames(browserGames().filter((game) => game.id !== gameId));
      return true;
    }
    return call<boolean>('launcher_remove_game', { gameId });
  },

  async setFavorite(gameId: string, favorite: boolean): Promise<boolean> {
    if (!isTauriRuntime()) {
      const games = browserGames().map((game) =>
        game.id === gameId ? { ...game, favorite, updatedAt: new Date().toISOString() } : game,
      );
      saveBrowserGames(games);
      return true;
    }
    return call<boolean>('launcher_set_favorite', { gameId, favorite });
  },

  async setCover(gameId: string, coverPath: string): Promise<LocalGame> {
    if (!isTauriRuntime()) {
      const game = browserGames().find((item) => item.id === gameId);
      if (!game) throw new Error('Jeu introuvable.');
      const updated = { ...game, coverUrl: coverPath, updatedAt: new Date().toISOString() };
      saveBrowserGames(browserGames().map((item) => (item.id === gameId ? updated : item)));
      return updated;
    }
    return call<LocalGame>('launcher_set_game_cover', { gameId, coverPath });
  },

  async launchGame(gameId: string, allowScripts: boolean, firstLaunchConfirmed: boolean): Promise<{ pid?: number; command: string }> {
    if (!isTauriRuntime()) throw nativeRequiredError();
    return call<{ pid?: number; command: string }>('launcher_launch_game', {
      gameId,
      allowScripts,
      firstLaunchConfirmed,
    });
  },

  async recordPlaytime(gameId: string, seconds: number): Promise<boolean> {
    if (!isTauriRuntime()) return false;
    return call<boolean>('launcher_record_playtime', { gameId, seconds });
  },

  async startScan(input: { roots?: string[]; includeHome?: boolean; timeoutSec?: number } = {}): Promise<ScanSummary> {
    if (!isTauriRuntime()) {
      return { scanned: 0, candidates: 0, errors: 0, cancelled: false, timedOut: false, durationMs: 0 };
    }
    return call<ScanSummary>('launcher_scan_start', { input });
  },

  async cancelScan(): Promise<boolean> {
    if (!isTauriRuntime()) return false;
    return call<boolean>('launcher_scan_cancel');
  },

  async listScan(status?: ScanStatus): Promise<ScanGame[]> {
    if (!isTauriRuntime()) return [];
    return call<ScanGame[]>('launcher_scan_list', { status: status ?? null });
  },

  async scanAction(stableKey: string, action: ScanAction): Promise<boolean> {
    if (!isTauriRuntime()) throw nativeRequiredError();
    return call<boolean>('launcher_scan_action', { stableKey, action });
  },

  async curation(): Promise<CurationSnapshot[]> {
    if (!isTauriRuntime()) return [];
    return call<CurationSnapshot[]>('launcher_curation');
  },

  async getPalette(path: string): Promise<Palette> {
    if (!isTauriRuntime() || !path) {
      return {
        colors: [
          [120, 150, 220],
          [80, 100, 170],
          [200, 150, 220],
          [50, 70, 120],
          [230, 230, 250],
        ],
        dominant: [90, 120, 190],
      };
    }
    return call<Palette>('launcher_get_palette', { path });
  },

  async setProfile(pseudo: string, displayName: string): Promise<LocalProfile> {
    if (!isTauriRuntime()) {
      const profile: LocalProfile = {
        pseudo: pseudo.trim(),
        displayName: displayName.trim() || pseudo.trim(),
        createdAt: new Date().toISOString(),
      };
      writeStorage(LS_PROFILE, profile);
      return profile;
    }
    return call<LocalProfile>('launcher_set_profile', { pseudo, displayName });
  },

  async getSettings(): Promise<AppSettings> {
    if (!isTauriRuntime()) {
      return { ...DEFAULT_SETTINGS, ...readStorage<Partial<AppSettings>>(LS_SETTINGS, {}) };
    }
    return call<AppSettings>('launcher_get_settings');
  },

  async setSettings(settings: AppSettings): Promise<AppSettings> {
    if (!isTauriRuntime()) {
      writeStorage(LS_SETTINGS, settings);
      return settings;
    }
    return call<AppSettings>('launcher_set_settings', { settings });
  },

  async pickGameFile(): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        directory: false,
        title: 'Choisir un jeu',
        filters: [
          { name: 'Exécutables', extensions: ['exe', 'lnk', 'msi', 'app', 'sh', 'AppImage'] },
          { name: 'Tous les fichiers', extensions: ['*'] },
        ],
      });
      return typeof selected === 'string' ? selected : null;
    } catch {
      return null;
    }
  },

  async pickImageFile(): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        directory: false,
        title: 'Choisir une jaquette',
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
      });
      return typeof selected === 'string' ? selected : null;
    } catch {
      return null;
    }
  },

  async onScanProgress(handler: (progress: ScanProgress) => void): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) return null;
    return listen<ScanProgress>('scan-progress', (event) => handler(event.payload));
  },

  async syncRegister(pseudo: string, password: string, displayName: string): Promise<AuthResult> {
    return call<AuthResult>('launcher_sync_register', { pseudo, password, displayName });
  },

  async syncLogin(pseudo: string, password: string): Promise<AuthResult> {
    return call<AuthResult>('launcher_sync_login', { pseudo, password });
  },

  async syncRecover(pseudo: string, recoveryCode: string, newPassword: string): Promise<{ recoveryCode: string }> {
    return call<{ recoveryCode: string }>('launcher_sync_recover', { pseudo, recoveryCode, newPassword });
  },

  async syncLogout(): Promise<boolean> {
    return call<boolean>('launcher_sync_logout');
  },

  async syncAccount(): Promise<SyncAccount | null> {
    if (!isTauriRuntime()) return null;
    return call<SyncAccount | null>('launcher_sync_account');
  },

  async syncUpdateProfile(payload: Partial<Pick<Profile, 'displayName' | 'bio' | 'avatarUrl' | 'libraryVisibility'>>): Promise<SyncAccount> {
    return call<SyncAccount>('launcher_sync_update_profile', { payload });
  },

  async syncDeleteAccount(password: string): Promise<boolean> {
    return call<boolean>('launcher_sync_delete_account', { password });
  },

  async syncPush(): Promise<SyncPushResult> {
    return call<SyncPushResult>('launcher_sync_push');
  },

  async syncPull(): Promise<SyncPullResult> {
    return call<SyncPullResult>('launcher_sync_pull');
  },

  async syncDevices(): Promise<RemoteDevice[]> {
    const result = await call<RemoteDevice[] | { devices?: RemoteDevice[] }>('launcher_sync_devices');
    return Array.isArray(result) ? result : (result.devices ?? []);
  },

  async syncRevokeDevice(deviceId: string): Promise<boolean> {
    return call<boolean>('launcher_sync_revoke_device', { deviceId });
  },

  async syncCuration(): Promise<CurationSnapshot[]> {
    const result = await call<CurationSnapshot[] | { snapshots?: CurationSnapshot[] }>('launcher_sync_curation');
    return Array.isArray(result) ? result : (result.snapshots ?? []);
  },

  async socialFriends(): Promise<FriendLists> {
    return call<FriendLists>('launcher_social_friends');
  },

  async socialSearch(query: string): Promise<Profile[]> {
    const result = await call<{ results?: Profile[]; profiles?: Profile[] } | Profile[]>('launcher_social_search', { query });
    return Array.isArray(result) ? result : (result.results ?? result.profiles ?? []);
  },

  async socialProfile(pseudo: string): Promise<PublicProfileResult> {
    return call<PublicProfileResult>('launcher_social_profile', { pseudo });
  },

  async socialRequest(pseudo: string): Promise<boolean> {
    return call<boolean>('launcher_social_request', { pseudo });
  },

  async socialRespond(friendshipId: string, action: 'accept' | 'decline'): Promise<boolean> {
    return call<boolean>('launcher_social_respond', { friendshipId, action });
  },

  async socialBlock(userId: string, blocked: boolean): Promise<boolean> {
    return call<boolean>('launcher_social_block', { userId, blocked });
  },
};
