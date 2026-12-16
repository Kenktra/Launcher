import { APP_VERSION, isTauriRuntime } from '@/config/env';
import type { Update } from '@tauri-apps/plugin-updater';
import type { Platform } from './types';

const RELEASES_API = 'https://api.github.com/repos/Kenktra/Launcher/releases?per_page=100';
const MAX_RELEASE_PAGES = 5;
export const RELEASES_URL = 'https://github.com/Kenktra/Launcher/releases/latest';

/** Délai après le démarrage avant la recherche automatique. */
export const AUTO_UPDATE_DELAY_MS = 45_000;
/** Une seule recherche automatique par période de 24 h. */
export const AUTO_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const AUTO_UPDATE_STORAGE_KEY = 'gl.launcher.update-auto-check.v1';

type KeyValueStorage = Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>;

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Décide si une recherche automatique de mise à jour doit partir : jamais
 * hors ligne, et au plus une fois toutes les 24 heures.
 */
export function shouldRunAutoUpdateCheck(
  now = Date.now(),
  storage: KeyValueStorage | null = defaultStorage(),
): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (!storage) return true;
  try {
    const raw = storage.getItem(AUTO_UPDATE_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { lastAttemptAt?: unknown };
    if (typeof parsed.lastAttemptAt !== 'number' || !Number.isFinite(parsed.lastAttemptAt)) {
      return true;
    }
    return now - parsed.lastAttemptAt >= AUTO_UPDATE_INTERVAL_MS;
  } catch {
    return true;
  }
}

/** Enregistre la tentative pour respecter l'intervalle de 24 heures. */
export function markAutoUpdateAttempt(
  now = Date.now(),
  storage: KeyValueStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem?.(AUTO_UPDATE_STORAGE_KEY, JSON.stringify({ lastAttemptAt: now }));
  } catch {
    // Stockage indisponible : la recherche reste limitée à cette session.
  }
}

export interface UpdateAsset {
  name: string;
  downloadUrl: string;
}

export interface UpdateCheck {
  currentVersion: string;
  latestVersion: string;
  name: string;
  notes: string;
  publishedAt: string | null;
  releaseUrl: string;
  downloadUrl: string | null;
  updateAvailable: boolean;
}

export interface SelfUpdateCheck {
  currentVersion: string;
  version: string;
  notes: string;
  publishedAt: string | null;
}

export interface SelfUpdateProgress {
  phase: 'downloading' | 'installing' | 'restarting';
  downloaded: number;
  total: number;
  percent: number | null;
}

let pendingUpdate: Update | null = null;

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAsset[];
}

function versionParts(version: string): number[] {
  return version
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
}

export function compareVersions(left: string, right: string): number {
  const a = versionParts(left);
  const b = versionParts(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference > 0 ? 1 : -1;
  }
  return 0;
}

/**
 * GitHub classe « latest » par date de publication, pas par numéro de
 * version. Une release plus ancienne publiée après une plus récente masque
 * donc la mise à jour. On lit la liste et on garde la version la plus haute.
 */
export function pickLatestRelease(releases: GitHubRelease[]): GitHubRelease | null {
  let best: GitHubRelease | null = null;
  for (const release of releases) {
    if (release.draft || release.prerelease) continue;
    const tag = String(release.tag_name ?? '').trim();
    if (!/^v?\d+\.\d+\.\d+$/.test(tag)) continue;
    if (!best || compareVersions(tag, String(best.tag_name ?? '')) > 0) best = release;
  }
  return best;
}

function nextPageUrl(linkHeader: string | null): string | null {
  const match = linkHeader?.match(/<([^>]+)>\s*;\s*rel="next"/i);
  return match ? match[1] : null;
}

export function cleanNotes(notes: string): string {
  return notes
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^- /gm, '• ')
    .trim();
}

export function pickAsset(assets: UpdateAsset[], platform: Platform): UpdateAsset | null {
  const rules: Partial<Record<Platform, RegExp[]>> = {
    windows: [/windows.*\.(msi|exe)$/i, /\.(msi|exe)$/i],
    macos: [/macos.*\.dmg$/i, /\.dmg$/i],
    linux: [
      /linux.*x86_64.*\.AppImage$/i,
      /linux.*\.AppImage$/i,
      /linux.*\.deb$/i,
      /\.AppImage$/i,
      /\.deb$/i,
    ],
    android: [/android.*\.apk$/i, /\.apk$/i],
  };
  const candidates = rules[platform] ?? [];
  for (const pattern of candidates) {
    const asset = assets.find((item) => pattern.test(item.name));
    if (asset) return asset;
  }
  return assets.find((item) => /\.(msi|exe|dmg|AppImage|deb|apk)$/i.test(item.name)) ?? null;
}

/**
 * Mise à jour en place : Windows, macOS et Linux seulement. Android et iOS
 * passent par l'installeur fourni par le système.
 */
export function canSelfUpdate(platform: Platform): boolean {
  return (
    isTauriRuntime() &&
    (platform === 'windows' || platform === 'macos' || platform === 'linux')
  );
}

export function updatePercent(downloaded: number, total: number): number | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((downloaded / total) * 100)));
}

/**
 * Demande au manifeste de mise à jour (latest.json) publié avec la release.
 * Retourne null si l'application est déjà à jour.
 */
export async function checkSelfUpdate(): Promise<SelfUpdateCheck | null> {
  const { check } = await import('@tauri-apps/plugin-updater');
  let update: Update | null;
  try {
    update = await check();
  } catch (error) {
    if (pendingUpdate) {
      await pendingUpdate.close().catch(() => undefined);
      pendingUpdate = null;
    }
    throw error;
  }
  if (pendingUpdate && pendingUpdate !== update) {
    await pendingUpdate.close().catch(() => undefined);
  }
  pendingUpdate = update;
  if (!update) return null;
  return {
    currentVersion: update.currentVersion,
    version: update.version,
    notes: cleanNotes(update.body ?? ''),
    publishedAt: update.date ?? null,
  };
}

/**
 * Télécharge et installe la mise à jour par-dessus la version installée.
 * Les données locales (bibliothèque SQLite, compte) restent en place.
 */
export async function installSelfUpdate(
  onProgress: (progress: SelfUpdateProgress) => void,
): Promise<void> {
  if (!pendingUpdate) {
    throw new Error("Aucune mise à jour n'est prête. Relance la recherche.");
  }
  const update = pendingUpdate;
  let downloaded = 0;
  let total = 0;

  onProgress({ phase: 'downloading', downloaded, total, percent: null });
  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      total = event.data.contentLength ?? 0;
      onProgress({
        phase: 'downloading',
        downloaded,
        total,
        percent: updatePercent(downloaded, total),
      });
    } else if (event.event === 'Progress') {
      downloaded += event.data.chunkLength;
      onProgress({
        phase: 'downloading',
        downloaded,
        total,
        percent: updatePercent(downloaded, total),
      });
    } else if (event.event === 'Finished') {
      onProgress({ phase: 'installing', downloaded, total, percent: 100 });
    }
  });

  pendingUpdate = null;
  onProgress({ phase: 'restarting', downloaded, total, percent: 100 });
  const { relaunch } = await import('@tauri-apps/plugin-process');
  await relaunch();
}

export function selfUpdateErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/valid release json|404|not found/i.test(message)) {
    return "Aucune mise à jour en place n'est publiée pour le moment. Tu peux télécharger l'installeur.";
  }
  if (/signature/i.test(message)) {
    return "La signature de la mise à jour est invalide. Télécharge l'installeur depuis GitHub.";
  }
  if (/private key|public key/i.test(message)) {
    return "La mise à jour en place n'est pas configurée sur cette version. Télécharge l'installeur.";
  }
  return message || "La mise à jour a échoué. Tu peux télécharger l'installeur.";
}

export async function checkForUpdates(
  platform: Platform,
  signal?: AbortSignal,
): Promise<UpdateCheck> {
  const releases: GitHubRelease[] = [];
  let url: string | null = RELEASES_API;
  for (let page = 0; url && page < MAX_RELEASE_PAGES; page += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        cache: 'no-store',
        signal,
        headers: { Accept: 'application/vnd.github+json' },
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      throw new Error('Impossible de joindre GitHub. Vérifie ta connexion.');
    }

    const data = (await response.json().catch(() => ({}))) as GitHubRelease[] | GitHubRelease;

    if (!response.ok) {
      if (response.status === 403 || response.status === 429) {
        throw new Error('GitHub a limité le nombre de demandes. Réessaie dans une heure.');
      }
      if (response.status === 404) {
        throw new Error('Aucune version publiée sur GitHub pour le moment.');
      }
      throw new Error(`GitHub a répondu avec le code ${response.status}.`);
    }

    if (!Array.isArray(data)) break;
    releases.push(...data);
    url = nextPageUrl(response.headers.get('link'));
  }

  const release = pickLatestRelease(releases);
  if (!release) {
    throw new Error('Aucune version publiée sur GitHub pour le moment.');
  }

  const latestVersion = String(release.tag_name ?? '')
    .replace(/^v/i, '')
    .trim();

  const assets: UpdateAsset[] = (release.assets ?? []).flatMap((asset) =>
    asset.name && asset.browser_download_url
      ? [{ name: asset.name, downloadUrl: asset.browser_download_url }]
      : [],
  );
  const asset = pickAsset(assets, platform);
  const releaseUrl = release.html_url || RELEASES_URL;

  return {
    currentVersion: APP_VERSION,
    latestVersion,
    name: release.name?.trim() || `Version ${latestVersion}`,
    notes: cleanNotes(release.body ?? ''),
    publishedAt: release.published_at ?? null,
    releaseUrl,
    downloadUrl: asset?.downloadUrl ?? null,
    updateAvailable: compareVersions(latestVersion, APP_VERSION) > 0,
  };
}
