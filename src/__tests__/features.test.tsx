import { describe, expect, it } from 'vitest';
import { FLAME_LABELS, flameLevel, nextFlameThreshold } from '@/launcher/preferences';
import { isHiddenScanNoise, scanNoiseFamily } from '@/launcher/scanNoise';
import type { ScanGame } from '@/launcher/types';

function candidate(
  path: string,
  overrides: Partial<Pick<ScanGame, 'title' | 'source' | 'status'>> = {},
) {
  return {
    path,
    title: overrides.title ?? path.split(/[\\/]/).pop() ?? path,
    source: overrides.source ?? 'scan',
    status: overrides.status ?? 'new',
  } as Pick<ScanGame, 'path' | 'title' | 'source' | 'status'>;
}

describe('paliers de flamme', () => {
  it('ouvre un palier à 1, 3, 7, 14, 30, 60 et 100 jours', () => {
    expect([0, 1, 2, 3, 7, 14, 30, 60, 100, 365].map(flameLevel)).toEqual([
      0, 1, 1, 2, 3, 4, 5, 6, 7, 7,
    ]);
    expect(FLAME_LABELS).toHaveLength(8);
  });

  it('donne le prochain seuil, ou null au maximum', () => {
    expect(nextFlameThreshold(0)).toBe(1);
    expect(nextFlameThreshold(2)).toBe(3);
    expect(nextFlameThreshold(99)).toBe(100);
    expect(nextFlameThreshold(100)).toBeNull();
  });
});

describe('masquage des éléments techniques du scan', () => {
  it('reconnaît les outils de développement', () => {
    const paths = [
      'C:\\Users\\hugos\\AppData\\Local\\Programs\\@codebufffreebuff-desktop\\resources\\git\\usr\\bin\\bash.exe',
      'C:\\Users\\hugos\\AppData\\Local\\Android\\Sdk\\build-tools\\36.0.0\\aapt.exe',
      'C:\\Users\\hugos\\AppData\\Local\\LongshotLauncher\\toolchains\\v3.1.1\\LongshotBuilder\\tools\\llvm-mingw\\bin\\ar.exe',
      'C:\\Users\\hugos\\AppData\\Roaming\\uv\\tools\\browser-use\\Scripts\\browser.exe',
      'C:\\Users\\hugos\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
      'C:\\Users\\hugos\\AppData\\Local\\hermes\\hermes-agent\\venv\\Scripts\\pip.exe',
    ];
    for (const path of paths) expect(scanNoiseFamily(candidate(path))).toBe('dev');
  });

  it('reconnaît les installateurs, mises à jour et entrées de désinstallation', () => {
    expect(
      scanNoiseFamily(
        candidate('C:\\Users\\hugos\\Downloads\\GameLauncher-1.4.24-windows-x64-setup.exe'),
      ),
    ).toBe('installer');
    expect(
      scanNoiseFamily(
        candidate(
          'C:\\Users\\hugos\\AppData\\Local\\@codebufffreebuff-desktop-updater\\pending\\Freebuff-0.0.211-win-x64.exe',
        ),
      ),
    ).toBe('installer');
    expect(
      scanNoiseFamily(
        candidate('C:\\Users\\hugos\\AppData\\Local\\Programs\\Ollama\\unins000.exe', {
          source: 'uninstall_entry',
        }),
      ),
    ).toBe('installer');
  });

  it('reconnaît les raccourcis et liens', () => {
    expect(scanNoiseFamily(candidate('C:\\Users\\hugos\\Desktop\\Blender 5.3.lnk'))).toBe(
      'shortcut',
    );
    expect(
      scanNoiseFamily(candidate('C:\\Users\\hugos\\AppData\\Roaming\\Microsoft\\Office\\Recent\\Templates.LNK')),
    ).toBe('shortcut');
    expect(scanNoiseFamily(candidate('C:\\Users\\hugos\\Favorites\\Bing.url'))).toBe('shortcut');
  });

  it('reconnaît les composants d’applications', () => {
    expect(
      scanNoiseFamily(
        candidate('C:\\Users\\hugos\\AppData\\Local\\Discord\\app-1.0.9273\\DiscordSystemHelper.exe'),
      ),
    ).toBe('component');
    expect(
      scanNoiseFamily(
        candidate('C:\\Users\\hugos\\AppData\\Local\\CapCut\\Apps\\8.7.0.3685\\Service\\CapCutService.exe'),
      ),
    ).toBe('component');
    expect(
      scanNoiseFamily(
        candidate('C:\\Users\\hugos\\AppData\\Local\\VortxEngine\\app-2.5.86\\Signal-x64\\crashpad_handler.exe'),
      ),
    ).toBe('component');
    expect(
      scanNoiseFamily(candidate('C:\\Users\\hugos\\AppData\\Local\\Microsoft\\WindowsApps\\store.exe')),
    ).toBe('component');
  });

  it('laisse passer les vrais jeux', () => {
    const games = [
      'D:\\SteamLibrary\\steamapps\\common\\Hades II\\Hades2.exe',
      'C:\\Users\\hugos\\AppData\\Local\\launcher.retrac.site\\FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe',
      'C:\\Program Files\\Epic Games\\SorryWereClosedA6xd3\\Sorry We\u2019re Closed.exe',
    ];
    for (const path of games) expect(scanNoiseFamily(candidate(path))).toBeNull();
  });

  it('ne masque que les entrées sans décision', () => {
    const shortcut = 'C:\\Users\\hugos\\Desktop\\Blender 5.3.lnk';
    expect(isHiddenScanNoise(candidate(shortcut, { status: 'new' }))).toBe(true);
    expect(isHiddenScanNoise(candidate(shortcut, { status: 'known' }))).toBe(true);
    expect(isHiddenScanNoise(candidate(shortcut, { status: 'added' }))).toBe(false);
    expect(isHiddenScanNoise(candidate(shortcut, { status: 'ignored' }))).toBe(false);
  });
});
