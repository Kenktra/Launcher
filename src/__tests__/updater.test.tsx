import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../config/env';
import {
  AUTO_UPDATE_INTERVAL_MS,
  canSelfUpdate,
  checkForUpdates,
  cleanNotes,
  compareVersions,
  markAutoUpdateAttempt,
  pickAsset,
  pickLatestRelease,
  shouldRunAutoUpdateCheck,
  updatePercent,
} from '../launcher/updater';

function githubResponse(body: unknown, status = 200, link: string | null = null) {
  const headers = new Headers();
  if (link) headers.set('link', link);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    json: async () => body,
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('updater', () => {
  it('compare les versions numériquement', () => {
    expect(compareVersions('1.2.0', '1.1.9')).toBe(1);
    expect(compareVersions('v1.2.0', '1.2.0')).toBe(0);
    expect(compareVersions('1.2.10', '1.2.9')).toBe(1);
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
  });

  it('prend la version la plus haute, pas la dernière publiée', () => {
    const releases = [
      { tag_name: 'v1.4.24', assets: [{ name: 'GameLauncher-windows-x64-setup.exe', browser_download_url: 'a' }] },
      { tag_name: 'v1.3.26', assets: [] },
      { tag_name: 'v1.5.0', draft: true, assets: [] },
      { tag_name: 'v1.6.0', prerelease: true, assets: [] },
      { tag_name: 'nightly', assets: [] },
    ];
    expect(pickLatestRelease(releases)?.tag_name).toBe('v1.4.24');
    expect(pickLatestRelease([])).toBeNull();
  });

  it('interroge la liste des releases, pas la dernière publiée', async () => {
    const latest = `${Number(APP_VERSION.split('.')[0]) + 1}.0.0`;
    const fetchMock = vi.fn().mockResolvedValue(
      githubResponse([
        { tag_name: 'v1.3.26', draft: false, prerelease: false, assets: [] },
        {
          tag_name: `v${latest}`,
          draft: false,
          prerelease: false,
          assets: [
            { name: `GameLauncher-${latest}-windows-x64-setup.exe`, browser_download_url: 'https://example.com/setup.exe' },
          ],
        },
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await checkForUpdates('windows');

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/releases?per_page=100');
    expect(result.latestVersion).toBe(latest);
    expect(result.downloadUrl).toBe('https://example.com/setup.exe');
    expect(result.updateAvailable).toBe(true);
  });

  it('suit la pagination GitHub', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        githubResponse(
          [{ tag_name: 'v1.5.0', draft: false, prerelease: false, assets: [] }],
          200,
          '<https://api.github.com/repositories/1/releases?per_page=100&page=2>; rel="next"',
        ),
      )
      .mockResolvedValueOnce(
        githubResponse([{ tag_name: 'v1.6.1', draft: false, prerelease: false, assets: [] }]),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await checkForUpdates('linux');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.latestVersion).toBe('1.6.1');
  });

  it('explique les erreurs GitHub', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(githubResponse({}, 403)));
    await expect(checkForUpdates('windows')).rejects.toThrow(/limité/);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(githubResponse([])));
    await expect(checkForUpdates('windows')).rejects.toThrow(/Aucune version/);
  });

  it('calcule la progression du téléchargement', () => {
    expect(updatePercent(50, 200)).toBe(25);
    expect(updatePercent(300, 200)).toBe(100);
    expect(updatePercent(0, 0)).toBeNull();
    expect(updatePercent(10, Number.NaN)).toBeNull();
  });

  it('choisit le paquet de la plateforme', () => {
    const assets = [
      { name: 'GameLauncher-linux-x86_64.AppImage', downloadUrl: 'linux' },
      { name: 'GameLauncher-windows-x64-setup.exe', downloadUrl: 'windows' },
      { name: 'GameLauncher-macos.dmg', downloadUrl: 'macos' },
    ];
    expect(pickAsset(assets, 'windows')?.downloadUrl).toBe('windows');
    expect(pickAsset(assets, 'linux')?.downloadUrl).toBe('linux');
    expect(pickAsset(assets, 'macos')?.downloadUrl).toBe('macos');
    expect(pickAsset([], 'windows')).toBeNull();
  });

  it('nettoie les notes GitHub', () => {
    expect(cleanNotes('## Nouveautés\n- **Fonds** animés\n- `Animation` par élément')).toBe(
      'Nouveautés\n• Fonds animés\n• Animation par élément',
    );
  });

  it('réserve la mise à jour en place au runtime natif', () => {
    expect(canSelfUpdate('windows')).toBe(false);
    expect(canSelfUpdate('android')).toBe(false);
  });

  it('limite la recherche automatique à une fois par 24 h et la coupe hors ligne', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const start = 1_800_000_000_000;
    expect(shouldRunAutoUpdateCheck(start, storage)).toBe(true);

    markAutoUpdateAttempt(start, storage);
    expect(shouldRunAutoUpdateCheck(start + 1_000, storage)).toBe(false);
    expect(shouldRunAutoUpdateCheck(start + AUTO_UPDATE_INTERVAL_MS - 1, storage)).toBe(false);
    expect(shouldRunAutoUpdateCheck(start + AUTO_UPDATE_INTERVAL_MS, storage)).toBe(true);

    values.set('gl.launcher.update-auto-check.v1', '{corrompu');
    expect(shouldRunAutoUpdateCheck(start, storage)).toBe(true);

    online.mockReturnValue(false);
    expect(shouldRunAutoUpdateCheck(start + AUTO_UPDATE_INTERVAL_MS * 2, storage)).toBe(false);
    online.mockRestore();
  });
});
