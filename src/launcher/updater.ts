import { APP_VERSION } from '@/config/env';
import type { Platform } from './types';

const RELEASES_API = 'https://api.github.com/repos/Kenktra/Launcher/releases/latest';
const RELEASES_PAGE = 'https://github.com/Kenktra/Launcher/releases/latest';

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
  message?: string;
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

export async function checkForUpdates(
  platform: Platform,
  signal?: AbortSignal,
): Promise<UpdateCheck> {
  let response: Response;
  try {
    response = await fetch(RELEASES_API, {
      cache: 'no-store',
      signal,
      headers: { Accept: 'application/vnd.github+json' },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error('Impossible de joindre GitHub. Vérifie ta connexion.');
  }

  const data = (await response.json().catch(() => ({}))) as GitHubRelease;

  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new Error('GitHub a limité le nombre de demandes. Réessaie dans une heure.');
    }
    if (response.status === 404) {
      throw new Error('Aucune version publiée sur GitHub pour le moment.');
    }
    throw new Error(`GitHub a répondu avec le code ${response.status}.`);
  }

  const latestVersion = String(data.tag_name ?? '')
    .replace(/^v/i, '')
    .trim();
  if (!latestVersion) {
    throw new Error('GitHub a renvoyé une version illisible.');
  }

  const assets: UpdateAsset[] = (data.assets ?? []).flatMap((asset) =>
    asset.name && asset.browser_download_url
      ? [{ name: asset.name, downloadUrl: asset.browser_download_url }]
      : [],
  );
  const asset = pickAsset(assets, platform);
  const releaseUrl = data.html_url || RELEASES_PAGE;

  return {
    currentVersion: APP_VERSION,
    latestVersion,
    name: data.name?.trim() || `Version ${latestVersion}`,
    notes: cleanNotes(data.body ?? ''),
    publishedAt: data.published_at ?? null,
    releaseUrl,
    downloadUrl: asset?.downloadUrl ?? null,
    updateAvailable: compareVersions(latestVersion, APP_VERSION) > 0,
  };
}
