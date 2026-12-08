import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AuthResponseDto, AuthUserDto, GameSummaryDto } from '@shared/contracts';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { GameCard } from '@/components/game/GameCard';
import { LoginPage, RegisterPage } from '@/pages/AuthPages';
import { setTauriDesktopOverrideForTests } from '@/services/desktopBridge';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { ACCENT_PRESETS, LIQUID_GLASS_THEMES, useThemeStore } from '@/stores/themeStore';
import { ApiClientError } from '@/api/httpClient';
import * as endpoints from '@/api/endpoints';

function makeUser(overrides: Partial<AuthUserDto> = {}): AuthUserDto {
  return {
    id: 'user-1',
    userName: 'player_one',
    email: 'player@gamelauncher.local',
    emailConfirmed: true,
    displayName: 'Player One',
    avatarUrl: null,
    bio: 'Joueur passionné',
    isActive: true,
    roles: ['Member'],
    permissions: ['games.view', 'games.play.web'],
    createdAt: '2026-12-06T12:00:00Z',
    ...overrides,
  };
}

function makeGame(overrides: Partial<GameSummaryDto> = {}): GameSummaryDto {
  return {
    id: 'game-nebula',
    slug: 'nebula-vanguard',
    title: 'Nebula Vanguard',
    shortDescription: 'Combat spatial tactique à haute vitesse.',
    coverImageUrl: '/assets/covers/nebula-vanguard.png',
    bannerImageUrl: '/assets/covers/hero-banner.png',
    developerName: 'Studio Nova',
    developerSlug: 'studio-nova',
    primaryCategory: 'Action',
    categories: ['Action', 'Sci-Fi'],
    programmingLanguage: 'JavaScript',
    engineOrFramework: 'HTML5 Canvas',
    currentVersion: '1.0.0',
    totalSizeBytes: 512_000,
    publishedAt: '2026-12-06T10:00:00Z',
    status: 'Published',
    supportedPlatforms: ['web'],
    supportedRuntimes: ['html5', 'web'],
    averageRating: 4.8,
    reviewsCount: 12,
    downloadsCount: 45,
    launchesCount: 128,
    isDemoContent: true,
    isFavorite: false,
    ...overrides,
  };
}

describe('GameLauncher Frontend — Stores, RBAC, Formulaires & Cartes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setTauriDesktopOverrideForTests(false);
    useAuthStore.getState().clearSessionLocal();
    useDesktopStore.setState({
      isDesktop: false,
      installations: [],
      downloads: {},
      activeWebSession: null,
      pendingFirstLaunch: null,
    });
    useLibraryStore.setState({
      games: [],
      favoriteGames: [],
      favoriteIds: [],
      error: null,
    });
  });

  it('applique par défaut Silver Mist clair et conserve les accents personnalisables', () => {
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');
    expect(LIQUID_GLASS_THEMES['neutral-gray'].textPrimary).toBe('#F1F2F4');
    expect(Object.keys(ACCENT_PRESETS).length).toBeGreaterThan(0);
    const theme = useThemeStore.getState();
    theme.setAccentPreset('system-emerald');
    expect(useThemeStore.getState().accentPreset).toBe('system-emerald');
    expect(useThemeStore.getState().themeId).toBe('emerald');
  });

  it('gère la connexion, la hiérarchie des rôles et la déconnexion dans authStore', async () => {
    const authResponse: AuthResponseDto = {
      accessToken: 'jwt-access-token',
      refreshToken: 'refresh-token-1',
      expiresAt: '2026-12-08T00:00:00Z',
      sessionId: 'sess-1',
      user: makeUser({ roles: ['Administrator'], permissions: ['admin.games.manage'] }),
    };
    vi.spyOn(endpoints.authApi, 'login').mockResolvedValueOnce(authResponse);
    vi.spyOn(endpoints.authApi, 'logout').mockResolvedValueOnce(true);

    await useAuthStore.getState().login({ identifier: 'admin', password: 'Admin!Game2026#' });

    expect(useAuthStore.getState().accessToken).toBe('jwt-access-token');
    expect(useAuthStore.getState().hasAnyRole(['Moderator'])).toBe(true);
    expect(useAuthStore.getState().hasPermission('admin.games.manage')).toBe(true);

    await useAuthStore.getState().logout();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('redirige un visiteur non connecté vers /login sur une route protégée', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <div>Contenu privé</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Écran de connexion requis</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Contenu privé')).not.toBeInTheDocument();
    expect(screen.getByText('Écran de connexion requis')).toBeInTheDocument();
  });

  it('bloque un simple Membre tentant d’accéder à une section réservée aux Administrateurs', () => {
    useAuthStore.setState({
      user: makeUser({ roles: ['Member'] }),
      accessToken: 'jwt-member',
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <ProtectedRoute allowedRoles={['Moderator', 'Administrator', 'SuperAdmin']}>
          <div>Console Admin Secrète</div>
        </ProtectedRoute>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Console Admin Secrète')).not.toBeInTheDocument();
    expect(screen.getByText('Accès non autorisé')).toBeInTheDocument();
  });

  it('autorise un Administrateur à accéder au composant protégé', () => {
    useAuthStore.setState({
      user: makeUser({ userName: 'admin', roles: ['Administrator'] }),
      accessToken: 'jwt-admin',
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <ProtectedRoute allowedRoles={['Moderator', 'Administrator', 'SuperAdmin']}>
          <div>Console Admin Active</div>
        </ProtectedRoute>
      </MemoryRouter>,
    );

    expect(screen.getByText('Console Admin Active')).toBeInTheDocument();
  });

  it('affiche le badge [DÉMO] et le bouton Lancer (WebRuntime) pour un jeu Web sur navigateur', () => {
    const webGame = makeGame({ isDemoContent: true });

    render(
      <MemoryRouter>
        <GameCard game={webGame} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Nebula Vanguard')).toBeInTheDocument();
    expect(screen.getByText(/DÉMO/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lancer \(WebRuntime\)/i })).toBeInTheDocument();
  });

  it('affiche "Desktop requis" sur navigateur pour un jeu exclusivement natif Windows', () => {
    const nativeOnlyGame = makeGame({
      id: 'game-native',
      slug: 'native-warrior',
      title: 'Native Warrior',
      supportedPlatforms: ['windows'],
      supportedRuntimes: ['native'],
    });

    render(
      <MemoryRouter>
        <GameCard game={nativeOnlyGame} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Desktop requis')).toBeInTheDocument();
    expect(screen.queryByText(/Lancer \(WebRuntime\)/i)).not.toBeInTheDocument();
  });

  it('affiche "Installer" puis "Jouer (Desktop)" lorsque le client Desktop Tauri 2 est actif', () => {
    useDesktopStore.setState({ isDesktop: true, installations: [] });
    const nativeGame = makeGame({
      id: 'game-iron',
      slug: 'iron-citadel',
      title: 'Iron Citadel Tactics',
      supportedPlatforms: ['windows'],
      supportedRuntimes: ['dotnet'],
    });

    const { unmount } = render(
      <MemoryRouter>
        <GameCard game={nativeGame} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Installer')).toBeInTheDocument();
    unmount();

    useDesktopStore.setState({
      isDesktop: true,
      installations: [
        {
          id: 'inst-1',
          gameId: 'game-iron',
          gameTitle: 'Iron Citadel Tactics',
          coverImageUrl: '/assets/covers/iron-citadel.png',
          installedVersion: '1.0.0',
          latestVersion: '1.0.0',
          updateAvailable: false,
          platform: 'windows',
          architecture: 'x64',
          runtime: 'dotnet',
          installPath: 'C:\\GameLauncher\\Games\\iron-citadel',
          entryPoint: 'IronCitadel.exe',
          sizeBytes: 180_000,
          sha256: 'a'.repeat(64),
          firstLaunchConfirmed: false,
          installedAt: '2026-12-06T12:00:00Z',
          lastLaunchedAt: null,
        },
      ],
    });

    render(
      <MemoryRouter>
        <GameCard game={nativeGame} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /Jouer \(Desktop\)/i })).toBeInTheDocument();
  });

  it('ajoute et retire un jeu des favoris via libraryStore', async () => {
    const game = makeGame();
    vi.spyOn(endpoints.favoritesApi, 'add').mockResolvedValueOnce(true);
    vi.spyOn(endpoints.favoritesApi, 'remove').mockResolvedValueOnce(true);

    const added = await useLibraryStore.getState().toggleFavorite(game);
    expect(added).toBe(true);
    expect(useLibraryStore.getState().isFavorite(game.id)).toBe(true);

    const stillFav = await useLibraryStore.getState().toggleFavorite(game);
    expect(stillFav).toBe(false);
    expect(useLibraryStore.getState().isFavorite(game.id)).toBe(false);
  });

  it('affiche proprement une erreur API lors d’une tentative de connexion refusée', async () => {
    vi.spyOn(endpoints.authApi, 'login').mockRejectedValueOnce(
      new ApiClientError('Identifiants invalides ou compte verrouillé.', 401),
    );

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const identifierInput = screen.getByLabelText(/Nom d.utilisateur/i);
    const passwordInput = screen.getByLabelText(/^Mot de passe/i);
    fireEvent.change(identifierInput, { target: { value: 'inconnu' } });
    fireEvent.change(passwordInput, { target: { value: 'MauvaisMotDePasse1!' } });

    const submitButtons = screen.getAllByRole('button', { name: /Se connecter/i });
    fireEvent.click(submitButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/Identifiants invalides ou compte verrouillé/i),
      ).toBeInTheDocument();
    });
  });

  it('valide la correspondance des mots de passe sur le formulaire d’inscription', async () => {
    const registerSpy = vi.spyOn(endpoints.authApi, 'register');

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Nom d.utilisateur/i), {
      target: { value: 'nouveau_joueur' },
    });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail/i), {
      target: { value: 'nouveau@gamelauncher.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Mot de passe$/i), {
      target: { value: 'ValidPass!2026' },
    });
    fireEvent.change(screen.getByLabelText(/^Confirmation$/i), {
      target: { value: 'AutrePass!2026' },
    });

    const submitBtn = screen.getByRole('button', { name: /Créer mon compte/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(registerSpy).not.toHaveBeenCalled();
    });
  });
});
