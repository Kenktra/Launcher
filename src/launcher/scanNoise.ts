import type { ScanGame } from './types';

/**
 * Familles d'entrées techniques qui ne sont pas des jeux.
 * Elles sont masquées par défaut dans la page « Connus », puis affichables
 * d'un clic. Aucune décision n'est écrite dans la base.
 */
export type ScanNoiseFamily = 'dev' | 'installer' | 'shortcut' | 'component';

export const SCAN_NOISE_LABELS: Record<ScanNoiseFamily, string> = {
  dev: 'Outil de développement',
  installer: 'Installateur ou mise à jour',
  shortcut: 'Raccourci ou lien',
  component: 'Composant d’application',
};

const SHORTCUT_EXTENSIONS = /\.(lnk|url|webloc|website|desktop)$/i;
const INSTALLER_NAME =
  /(^|[-_. ])(setup|installer|installer32|installer64|install|update|updater|unins|uninstall|uninstaller|squirrel|patcher)([-_. ]|$)|^(unins\d+|owver64|installer)$/i;

const DEV_MARKERS = [
  '/android/sdk/',
  '/android sdk/',
  '/build-tools/',
  '/platform-tools/',
  '/ndk/',
  '/ndk-bundle/',
  '/llvm-mingw/',
  'toolchain',
  '/tools/llvm',
  '/dotnet/',
  '/source/repos/',
  '/bin/release/net',
  '/bin/debug/net',
  '/obj/release/net',
  '/obj/debug/net',
  '/unity/bin/',
  '/unity/hub/',
  '/microsoft.netcore',
  '/microsoft.aspnetcore',
  '/jre/',
  '/jdk',
  '/java/jre',
  '/runtime/jre',
  '/site-packages/',
  '/venv/',
  '/.venv/',
  '/ms-playwright/',
  '/playwright/',
  '/resources/git/',
  '/busybox/',
  '/node_modules/',
  '/.nuget/',
  '/.cargo/',
  '/.gradle/',
  '/uv/tools/',
  '/uv/python/',
  '/.gemini/',
  '/.vscode/extensions/',
  '/.cursor/',
  '/hermes-agent/',
  '/.llm-infra/',
  '/android/emulator/',
  '/qemu/',
];

const COMPONENT_MARKERS = [
  '/app.asar.unpacked/',
  '/native messaging/',
  '/nativehosts/',
  '/crashpad',
  '/crash-report',
  '/crashreport',
  '/crashhandler/',
  '/crash handler',
  '/modules/',
  '/plugins/',
  '/integrations/',
  '/updates_v2/',
  '/update-splash/',
  '/package cache/',
  '/windowsapps/',
  '/resources/bin/',
  '/resources/app/',
  '/resources/bun/',
  '/battleye/',
  '/service/',
  '/services/',
  '/overlay/',
  '/vortxengine/',
  '/discord/',
  '/capcut/',
  '/medal/',
  '/opera gx/',
  '/lghub/',
  '/nvidia corporation/',
  '/epic games/launcher/',
  '/google/gemini/',
  '/antigravity/',
  '/ollama/lib/',
  '/ms-playwright/',
  '/.cua-driver/',
  '/com.gamelauncher.app',
];

const COMPONENT_NAMES =
  /(crashpad_handler|crashreportclient|crashhandler|crash handler|hookhelper|computeruse|sentry-crash|boost_interprocess|inject-helper|helper-(ui|x86|64)|_helper(\.exe)?$|native[_-]?host|browser-harness|studio-?mcp)/i;

const INSTALLER_PATH_MARKERS = [
  '/updater/pending/',
  '/updater/',
  '/updates/',
  '/pending/',
];

function normalize(value: string): string {
  return value.replace(/\\/g, '/').toLowerCase();
}

function fileName(path: string): string {
  const normalized = normalize(path);
  const index = normalized.lastIndexOf('/');
  return index >= 0 ? normalized.slice(index + 1) : normalized;
}

/**
 * Renvoie la famille technique de l'entrée, ou null si elle peut être un jeu.
 * Ne regarde ni le statut ni les décisions de l'utilisateur : l'appelant
 * décide où appliquer le masque.
 */
export function scanNoiseFamily(
  candidate: Pick<ScanGame, 'path' | 'title' | 'source'>,
): ScanNoiseFamily | null {
  const path = normalize(candidate.path ?? '');
  const name = fileName(path) || normalize(candidate.title ?? '');
  const source = normalize(candidate.source ?? '');

  if (SHORTCUT_EXTENSIONS.test(name)) return 'shortcut';
  if (path.includes('/crossdevice/') || path.includes('/quick launch/')) return 'shortcut';

  if (source === 'uninstall_entry') return 'installer';
  if (INSTALLER_NAME.test(name)) return 'installer';
  if (INSTALLER_PATH_MARKERS.some((marker) => path.includes(marker))) return 'installer';

  if (DEV_MARKERS.some((marker) => path.includes(marker))) return 'dev';
  if (COMPONENT_NAMES.test(name)) return 'component';
  if (COMPONENT_MARKERS.some((marker) => path.includes(marker))) return 'component';

  return null;
}

/** Une entrée technique n'est masquée que si l'utilisateur n'a rien décidé. */
export function isHiddenScanNoise(
  candidate: Pick<ScanGame, 'path' | 'title' | 'source' | 'status'>,
): boolean {
  if (candidate.status !== 'new' && candidate.status !== 'known') return false;
  return scanNoiseFamily(candidate) !== null;
}
