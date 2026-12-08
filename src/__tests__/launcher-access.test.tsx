import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { LauncherAccessDto, LauncherInstallerDto } from '@shared/contracts';
import { platformApi } from '@/api/platformApi';
import { detectDevice } from '@/lib/device';
import { LauncherAccessPage } from '@/pages/LauncherAccessPage';
import { setTauriDesktopOverrideForTests } from '@/services/desktopBridge';
import { useAuthStore } from '@/stores/authStore';

const WINDOWS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const MAC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPAD_UA =
  'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

const EMPTY_ACCESS: LauncherAccessDto = {
  latestVersion: null,
  installers: [],
  webEntry: { available: true, path: '/' },
  desktopClient: {
    sourceAvailable: true,
    sourcePath: 'apps/desktop',
    buildGuide: '/docs/INSTALLATION.md',
  },
  generatedAt: '2026-12-08T10:00:00.000Z',
};

const WINDOWS_INSTALLER: LauncherInstallerDto = {
  fileName: 'GameLauncher-1.2.0-windows-x64.exe',
  version: '1.2.0',
  platform: 'windows',
  architecture: 'x64',
  format: 'EXE',
  sizeBytes: 104_857_600,
  sha256: `${'a'.repeat(64)}`,
  downloadUrl: '/releases/GameLauncher-1.2.0-windows-x64.exe',
  publishedAt: '2026-12-01T09:00:00.000Z',
};

function setUserAgent(userAgent: string, maxTouchPoints = 0) {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    get: () => userAgent,
  });
  Object.defineProperty(window.navigator, 'maxTouchPoints', {
    configurable: true,
    get: () => maxTouchPoints,
  });
}

function renderLauncher() {
  return render(
    <MemoryRouter initialEntries={['/launcher']}>
      <Routes>
        <Route path="/launcher" element={<LauncherAccessPage />} />
        <Route path="/login" element={<div>Écran de connexion</div>} />
        <Route path="/home" element={<div>Accueil du launcher</div>} />
        <Route path="/register" element={<div>Création de compte</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Détection d’appareil', () => {
  it('reconnaît un ordinateur Windows, un iPhone, un iPad et Android', () => {
    const windows = detectDevice(WINDOWS_UA);
    expect(windows.desktopPlatform).toBe('windows');
    expect(windows.isDesktop).toBe(true);
    expect(windows.browser).toBe('Chrome');

    const iphone = detectDevice(IPHONE_UA, { maxTouchPoints: 5 });
    expect(iphone.os).toBe('ios');
    expect(iphone.isMobile).toBe(true);
    expect(iphone.label).toBe('iPhone');
    expect(iphone.desktopPlatform).toBeNull();

    const ipadDesktopMode = detectDevice(MAC_UA, { maxTouchPoints: 5 });
    expect(ipadDesktopMode.os).toBe('ios');
    expect(ipadDesktopMode.isTablet).toBe(true);

    const android = detectDevice(ANDROID_UA);
    expect(android.os).toBe('android');
    expect(android.isMobile).toBe(true);
  });
});

describe('Parcours d’accès au launcher', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setUserAgent(WINDOWS_UA);
    setTauriDesktopOverrideForTests(false);
    useAuthStore.getState().clearSessionLocal();
  });

  it('propose le téléchargement Windows quand un installateur publié existe', async () => {
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue({
      ...EMPTY_ACCESS,
      latestVersion: '1.2.0',
      installers: [WINDOWS_INSTALLER],
    });

    renderLauncher();

    const download = await screen.findByRole('link', { name: 'Télécharger pour Windows' });
    expect(download).toHaveAttribute('href', WINDOWS_INSTALLER.downloadUrl);
    expect(download).toHaveAttribute('download', WINDOWS_INSTALLER.fileName);
    expect(screen.getByRole('link', { name: /Ouvrir dans le navigateur/i })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByText(new RegExp(WINDOWS_INSTALLER.sha256))).toBeInTheDocument();
    expect(screen.getByText(/Dernière version publiée : v1.2.0/i)).toBeInTheDocument();
  });

  it('ouvre le guide de compilation comme un lien statique, pas comme une route SPA', async () => {
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue(EMPTY_ACCESS);

    renderLauncher();

    const guide = await screen.findByRole('link', { name: /Compiler le client de bureau/i });
    expect(guide).toHaveAttribute('href', '/docs/INSTALLATION.md');
  });

  it('ouvre la version mobile sur iPhone sans proposer d’installateur de bureau', async () => {
    setUserAgent(IPHONE_UA);
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue(EMPTY_ACCESS);

    renderLauncher();

    expect(await screen.findByRole('link', { name: 'Ouvrir le launcher mobile' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.queryByRole('link', { name: /Télécharger pour Windows/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Aucun installateur publié pour le moment/i)).toBeInTheDocument();
    expect(screen.getByText(/iPhone \/ iPad/i)).toBeInTheDocument();
    expect(screen.getByText(/Sur l’écran d’accueil/i)).toBeInTheDocument();
  });

  it('ouvre le launcher web et redirige vers la connexion quand aucun installateur n’est publié', async () => {
    const user = userEvent.setup();
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue(EMPTY_ACCESS);

    renderLauncher();

    const openWeb = await screen.findByRole('link', { name: 'Ouvrir le launcher web' });
    expect(screen.getByText('Aucun installateur publié pour le moment')).toBeInTheDocument();
    await user.click(openWeb);

    expect(await screen.findByText('Écran de connexion')).toBeInTheDocument();
  });

  it('reconnaît le client de bureau déjà ouvert et propose d’y entrer', async () => {
    setTauriDesktopOverrideForTests(true);
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue(EMPTY_ACCESS);

    renderLauncher();

    expect(await screen.findByRole('link', { name: 'Entrer dans le launcher' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByText(/Le client de bureau est détecté/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Télécharger pour Windows/i })).not.toBeInTheDocument();
  });

  it('garde le launcher web accessible si l’inventaire des installateurs échoue', async () => {
    vi.spyOn(platformApi, 'launcherAccess').mockRejectedValueOnce(new Error('réseau indisponible'));

    renderLauncher();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Inventaire des installateurs indisponible/i,
    );
    expect(screen.getByRole('link', { name: 'Ouvrir le launcher web' })).toBeInTheDocument();
  });

  it('dirige un utilisateur connecté vers son accueil', async () => {
    useAuthStore.setState({
      user: {
        id: 'user-1',
        userName: 'player_one',
        email: 'player@gamelauncher.local',
        emailConfirmed: true,
        displayName: 'Player One',
        avatarUrl: null,
        bio: '',
        isActive: true,
        roles: ['Member'],
        permissions: [],
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      accessToken: 'jwt',
    });
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue(EMPTY_ACCESS);

    renderLauncher();

    const open = await screen.findByRole('link', { name: 'Ouvrir le launcher web' });
    expect(open).toHaveAttribute('href', '/home');
    await waitFor(() =>
      expect(screen.getByText(/Prêt à reprendre, Player One/i)).toBeInTheDocument(),
    );
  });
});
