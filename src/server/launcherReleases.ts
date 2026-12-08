import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  LauncherAccessDto,
  LauncherArchitecture,
  LauncherInstallerDto,
  LauncherPlatform,
} from '../../shared/contracts/index';

/**
 * Inventaire des installateurs publiés du client de bureau.
 *
 * Aucun binaire n'est versionné dans le dépôt : le dossier `public/releases/`
 * est rempli lors d'une livraison. Cette source unique décrit ce qui est
 * réellement téléchargeable, avec la taille et l'empreinte SHA-256 calculées
 * côté serveur. Le client n'invente donc jamais un lien de téléchargement.
 *
 * Convention de nommage :
 *   GameLauncher-<version>-<windows|macos|linux>-<x64|arm64|universal>.<ext>
 */

const INSTALLER_PATTERN =
  /^GameLauncher-(?<version>\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)-(?<platform>windows|macos|linux)-(?<arch>x64|arm64|universal)\.(?<ext>exe|msi|dmg|pkg|zip|deb|rpm|appimage)$/i;

const ALLOWED_FORMATS: Record<LauncherPlatform, ReadonlySet<string>> = {
  windows: new Set(['exe', 'msi', 'zip']),
  macos: new Set(['dmg', 'pkg', 'zip']),
  linux: new Set(['appimage', 'deb', 'rpm', 'zip']),
};

const PLATFORM_ORDER: Record<LauncherPlatform, number> = {
  windows: 0,
  macos: 1,
  linux: 2,
};

const FORMAT_LABEL: Record<string, string> = {
  exe: 'EXE',
  msi: 'MSI',
  dmg: 'DMG',
  pkg: 'PKG',
  zip: 'ZIP',
  appimage: 'AppImage',
  deb: 'DEB',
  rpm: 'RPM',
};

let cachedIndex: { key: string; value: LauncherAccessDto } | null = null;

export function getLauncherReleasesDir(): string {
  const configured = process.env.LAUNCHER_RELEASES_DIR;
  return configured
    ? path.resolve(configured)
    : path.join(process.cwd(), 'public', 'releases');
}

export function isLauncherInstallerFileName(fileName: string): boolean {
  return INSTALLER_PATTERN.test(fileName);
}

function sha256FileSync(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const file = fs.openSync(filePath, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let read = 0;
    while ((read = fs.readSync(file, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(file);
  }
  return hash.digest('hex');
}

function compareVersionsDesc(a: string, b: string): number {
  const [aCore, aPre = ''] = a.split(/[-+]/, 2);
  const [bCore, bPre = ''] = b.split(/[-+]/, 2);
  const coreDelta = bCore.localeCompare(aCore, 'en', { numeric: true, sensitivity: 'base' });
  if (coreDelta !== 0) return coreDelta;
  // À version de base égale, une version stable précède ses release candidates.
  if (aPre && !bPre) return 1;
  if (!aPre && bPre) return -1;
  return bPre.localeCompare(aPre, 'en', { numeric: true, sensitivity: 'base' });
}

function platformFromName(value: string): LauncherPlatform {
  return value.toLowerCase() as LauncherPlatform;
}

function architectureFromName(value: string): LauncherArchitecture {
  return value.toLowerCase() as LauncherArchitecture;
}

function readInstallers(releasesDir: string): LauncherInstallerDto[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(releasesDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const installers: LauncherInstallerDto[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = INSTALLER_PATTERN.exec(entry.name);
    if (!match?.groups) continue;

    const platform = platformFromName(match.groups.platform ?? '');
    const format = (match.groups.ext ?? '').toLowerCase();
    if (!ALLOWED_FORMATS[platform]?.has(format)) continue;

    const filePath = path.join(releasesDir, entry.name);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size <= 0) continue;

    installers.push({
      fileName: entry.name,
      version: match.groups.version ?? '',
      platform,
      architecture: architectureFromName(match.groups.arch ?? ''),
      format: FORMAT_LABEL[format] ?? format.toUpperCase(),
      sizeBytes: stat.size,
      sha256: sha256FileSync(filePath),
      downloadUrl: `/releases/${encodeURIComponent(entry.name)}`,
      publishedAt: stat.mtime.toISOString(),
    });
  }

  return installers.sort((a, b) => {
    const platformDelta = PLATFORM_ORDER[a.platform] - PLATFORM_ORDER[b.platform];
    if (platformDelta !== 0) return platformDelta;
    const versionDelta = compareVersionsDesc(a.version, b.version);
    if (versionDelta !== 0) return versionDelta;
    return a.fileName.localeCompare(b.fileName);
  });
}

export function buildLauncherAccessIndex(
  releasesDir: string = getLauncherReleasesDir(),
): LauncherAccessDto {
  let fingerprint = '';
  try {
    fingerprint = fs
      .readdirSync(releasesDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const stat = fs.statSync(path.join(releasesDir, entry.name));
        return `${entry.name}:${stat.size}:${stat.mtimeMs}`;
      })
      .sort()
      .join('|');
  } catch {
    fingerprint = 'missing';
  }

  if (cachedIndex && cachedIndex.key === `${releasesDir}::${fingerprint}`) {
    return cachedIndex.value;
  }

  const installers = readInstallers(releasesDir);
  const latestVersion =
    installers
      .map((installer) => installer.version)
      .sort((a, b) => compareVersionsDesc(a, b))[0] ?? null;
  const value: LauncherAccessDto = {
    latestVersion,
    installers,
    webEntry: { available: true, path: '/' },
    desktopClient: {
      sourceAvailable: fs.existsSync(path.join(process.cwd(), 'apps', 'desktop')),
      sourcePath: 'apps/desktop',
      buildGuide: '/docs/INSTALLATION.md',
    },
    generatedAt: new Date().toISOString(),
  };

  cachedIndex = { key: `${releasesDir}::${fingerprint}`, value };
  return value;
}
