import { describe, expect, it } from 'vitest';
import {
  canSelfUpdate,
  cleanNotes,
  compareVersions,
  pickAsset,
  pickLatestRelease,
  updatePercent,
} from '../launcher/updater';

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
});
