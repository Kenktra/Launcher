import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { isTauriRuntime } from '@/config/env';
import {
  LOCAL_ADMIN_DISPLAY_NAME,
  LOCAL_ADMIN_PASSWORD,
  LOCAL_ADMIN_PSEUDO,
} from './localAdmin';
import { coverPalette, fallbackPalette, paletteFromRgba } from './palette';
import { localCommunityBackend } from './community/localBackend';
import type {
  CommunityLoadContext,
  CommunitySnapshot,
  ProfilePatch,
} from './community/types';
import type {
  AddGameInput,
  AppSettings,
  Bootstrap,
  HostStatus,
  LocalGame,
  LocalProfile,
  Palette,
  ScanAction,
  ScanGame,
  ScanProgress,
  ScanStatus,
  ScanSummary,
} from './types';

const LS_PROFILE = 'gl.launcher.profile.v1';
const LS_PASSWORD = 'gl.launcher.password.v1';
const LS_ACCOUNTS = 'gl.launcher.accounts.v1';
const LS_GAMES = 'gl.launcher.games.v1';
const LS_SETTINGS = 'gl.launcher.settings.v1';
const BROWSER_PASSWORD_ITERATIONS = 100_000;
const NATIVE_ONLY = "Cette fonction nécessite l'application native.";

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

interface BrowserPasswordRecord {
  salt: string;
  hash: string;
  iterations: number;
}

interface BrowserAccount {
  profile: LocalProfile;
  password: BrowserPasswordRecord;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

async function deriveBrowserPassword(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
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

function browserAccounts(): BrowserAccount[] {
  const stored = readStorage<BrowserAccount[]>(LS_ACCOUNTS, []);
  const accounts =
    stored.length > 0
      ? stored
      : (() => {
          const profile = readStorage<LocalProfile | null>(LS_PROFILE, null);
          const password = readStorage<BrowserPasswordRecord | null>(LS_PASSWORD, null);
          return profile && password ? [{ profile, password }] : [];
        })();
  return accounts.map((account) => ({
    ...account,
    profile: {
      ...account.profile,
      role: account.profile.role === 'super-admin' ? 'super-admin' : 'player',
    },
  }));
}

function saveBrowserAccounts(accounts: BrowserAccount[]): void {
  writeStorage(LS_ACCOUNTS, accounts);
}

function activeBrowserProfile(): LocalProfile | null {
  const profile = readStorage<LocalProfile | null>(LS_PROFILE, null);
  if (!profile) return null;
  return { ...profile, role: profile.role === 'super-admin' ? 'super-admin' : 'player' };
}

async function ensureBrowserSuperAdmin(): Promise<void> {
  const accounts = browserAccounts();
  if (accounts.some((account) => account.profile.pseudo.toLowerCase() === LOCAL_ADMIN_PSEUDO)) {
    return;
  }
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const profile: LocalProfile = {
      pseudo: LOCAL_ADMIN_PSEUDO,
      displayName: LOCAL_ADMIN_DISPLAY_NAME,
      createdAt: new Date().toISOString(),
      role: 'super-admin',
    };
    const record: BrowserPasswordRecord = {
      salt: bytesToHex(salt),
      hash: await deriveBrowserPassword(LOCAL_ADMIN_PASSWORD, salt, BROWSER_PASSWORD_ITERATIONS),
      iterations: BROWSER_PASSWORD_ITERATIONS,
    };
    saveBrowserAccounts([...accounts, { profile, password: record }]);
  } catch {
    // WebCrypto peut être indisponible dans un aperçu sans contexte sécurisé.
    // Le compte sera alors créé à la première connexion si le navigateur le permet.
  }
}

async function browserBootstrap(): Promise<Bootstrap> {
  await ensureBrowserSuperAdmin();
  return {
    platform: detectBrowserPlatform(),
    deviceId: 'navigateur',
    games: browserGames(),
    profile: activeBrowserProfile(),
    accounts: browserAccounts().map((account) => account.profile),
    settings: { ...DEFAULT_SETTINGS, ...readStorage<Partial<AppSettings>>(LS_SETTINGS, {}) },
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

  async startScan(input: { roots?: string[]; includeHome?: boolean; timeoutSec?: number; exclusions?: string[] } = {}): Promise<ScanSummary> {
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

  async getPalette(path: string, cacheKey?: string): Promise<Palette> {
    if (!isTauriRuntime()) return coverPalette(path, cacheKey);
    if (!path) return fallbackPalette('Jeu');
    // Même clusterer OKLab que le navigateur : le backend renvoie une
    // vignette RGBA 16:9, le frontend applique les seuils et les 3 groupes.
    try {
      const bytes = await call<number[]>('launcher_get_cover_pixels', { path });
      const palette = paletteFromRgba(bytes, cacheKey ?? path);
      if (palette) return palette;
    } catch {
      // Ancien backend ou vignette illisible : repli RGB ci-dessous.
    }
    return call<Palette>('launcher_get_palette', { path });
  },

  async setProfile(pseudo: string, displayName: string, password: string): Promise<LocalProfile> {
    if (!isTauriRuntime()) {
      if (password.length < 8) {
        throw new Error('Le mot de passe doit contenir au moins 8 caractères.');
      }
      const accounts = browserAccounts();
      const cleanPseudo = pseudo.trim();
      if (accounts.some((account) => account.profile.pseudo.toLowerCase() === cleanPseudo.toLowerCase())) {
        throw new Error('Un compte avec ce pseudo existe déjà.');
      }
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const record: BrowserPasswordRecord = {
        salt: bytesToHex(salt),
        hash: await deriveBrowserPassword(password, salt, BROWSER_PASSWORD_ITERATIONS),
        iterations: BROWSER_PASSWORD_ITERATIONS,
      };
      const profile: LocalProfile = {
        pseudo: cleanPseudo,
        displayName: displayName.trim() || cleanPseudo,
        createdAt: new Date().toISOString(),
        role: 'player',
      };
      writeStorage(LS_PROFILE, profile);
      saveBrowserAccounts([...accounts, { profile, password: record }]);
      return profile;
    }
    return call<LocalProfile>('launcher_set_profile', { pseudo, displayName, password });
  },

  async listAccounts(): Promise<LocalProfile[]> {
    if (!isTauriRuntime()) return browserAccounts().map((account) => account.profile);
    return call<LocalProfile[]>('launcher_list_accounts');
  },

  async login(pseudo: string, password: string): Promise<LocalProfile> {
    if (!isTauriRuntime()) {
      if (pseudo.trim().toLowerCase() === LOCAL_ADMIN_PSEUDO) {
        await ensureBrowserSuperAdmin();
      }
      const account = browserAccounts().find(
        (item) => item.profile.pseudo.toLowerCase() === pseudo.trim().toLowerCase(),
      );
      if (!account) {
        throw new Error('Compte introuvable sur cet ordinateur.');
      }
      const hash = await deriveBrowserPassword(
        password,
        hexToBytes(account.password.salt),
        account.password.iterations,
      );
      if (hash !== account.password.hash) {
        throw new Error('Mot de passe incorrect.');
      }
      writeStorage(LS_PROFILE, account.profile);
      return account.profile;
    }
    return call<LocalProfile>('launcher_login_account', { pseudo, password });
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

  async hostStatus(): Promise<HostStatus> {
    if (!isTauriRuntime()) {
      return { running: false, port: null, url: null, password: null, codeUsed: false };
    }
    return call<HostStatus>('host_status');
  },

  async hostStart(): Promise<HostStatus> {
    if (!isTauriRuntime()) throw nativeRequiredError();
    return call<HostStatus>('host_start');
  },

  async hostStop(): Promise<HostStatus> {
    if (!isTauriRuntime()) throw nativeRequiredError();
    return call<HostStatus>('host_stop');
  },

  async hostOpen(): Promise<void> {
    if (!isTauriRuntime()) throw nativeRequiredError();
    return call<void>('host_open');
  },

  async openExternal(url: string): Promise<void> {
    if (!isTauriRuntime()) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    return call<void>('launcher_open_release', { url });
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

  // --- Profils communautaires -------------------------------------------------
  // En natif, le cœur Rust résout le compte actif et applique les permissions.
  // En navigateur (aperçu et tests), le même contrat tourne sur localStorage.
  async communityLoad(context: CommunityLoadContext): Promise<CommunitySnapshot> {
    if (!isTauriRuntime()) return localCommunityBackend.load(context);
    return call<CommunitySnapshot>('launcher_community_load');
  },

  async communityUpdateProfile(actor: string, patch: ProfilePatch): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.updateProfile(actor, patch);
      return;
    }
    await call<void>('launcher_community_update_profile', { patch });
  },

  async communitySetLibrary(actor: string, gameIds: string[]): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.setLibrary(actor, gameIds);
      return;
    }
    await call<void>('launcher_community_set_library', { gameIds });
  },

  async communitySetFavorites(actor: string, gameIds: string[]): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.setFavorites(actor, gameIds);
      return;
    }
    await call<void>('launcher_community_set_favorites', { gameIds });
  },

  async communitySetFeaturedBadges(actor: string, badgeIds: string[]): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.setFeaturedBadges(actor, badgeIds);
      return;
    }
    await call<void>('launcher_community_set_featured_badges', { badgeIds });
  },

  async communitySetBadgeHidden(actor: string, badgeId: string, hidden: boolean): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.setBadgeHidden(actor, badgeId, hidden);
      return;
    }
    await call<void>('launcher_community_set_badge_hidden', { badgeId, hidden });
  },

  async communityFriendRequest(actor: string, targetId: string): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.friendRequest(actor, targetId);
      return;
    }
    await call<void>('launcher_community_friend_request', { targetId });
  },

  async communityFriendRespond(actor: string, profileId: string, accept: boolean): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.friendRespond(actor, profileId, accept);
      return;
    }
    await call<void>('launcher_community_friend_respond', { profileId, accept });
  },

  async communityFriendCancel(actor: string, targetId: string): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.friendCancel(actor, targetId);
      return;
    }
    await call<void>('launcher_community_friend_cancel', { targetId });
  },

  async communityFriendRemove(actor: string, profileId: string): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.friendRemove(actor, profileId);
      return;
    }
    await call<void>('launcher_community_friend_remove', { profileId });
  },

  async communityAwardBadge(
    actor: string,
    profileId: string,
    badgeId: string,
    note: string,
  ): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.awardBadge(actor, profileId, badgeId, note);
      return;
    }
    await call<void>('launcher_community_award_badge', { profileId, badgeId, note });
  },

  async communityRevokeBadge(actor: string, profileId: string, badgeId: string): Promise<void> {
    if (!isTauriRuntime()) {
      localCommunityBackend.revokeBadge(actor, profileId, badgeId);
      return;
    }
    await call<void>('launcher_community_revoke_badge', { profileId, badgeId });
  },
};
