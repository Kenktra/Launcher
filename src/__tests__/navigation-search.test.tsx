import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { GameSummaryDto, LauncherAccessDto } from '@shared/contracts';
import type { LandingPayload } from '@/api/platformApi';
import { platformApi } from '@/api/platformApi';
import { AppShell } from '@/components/layout/AppShell';
import { LandingPage } from '@/pages/LandingPage';
import { LauncherAccessPage } from '@/pages/LauncherAccessPage';
import { LibraryDiscoverPage } from '@/pages/LibraryDiscoverPage';
import { setTauriDesktopOverrideForTests } from '@/services/desktopBridge';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';
import { useLibraryStore } from '@/stores/libraryStore';

vi.mock('@/services/signalrClient', () => ({
  signalRManager: {
    start: vi.fn(),
    stop: vi.fn(),
  },
}));

const WINDOWS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const LANDING: LandingPayload = {
  platform: { name: 'GameLauncher', tagline: 'Vos jeux, votre studio', version: '2026.12' },
  counts: { publishedGames: 1, studios: 1, players: 12 },
  featuredGames: [],
  studios: [],
  superAdminInitialized: true,
};

const EMPTY_ACCESS: LauncherAccessDto = {
  latestVersion: null,
  installers: [],
  webEntry: { available: true, path: '/' },
  desktopClient: {
    sourceAvailable: true,
    sourcePath: 'apps/desktop',
    buildGuide: '/docs/INSTALLATION.md#client-de-bureau',
  },
  generatedAt: '2026-12-08T10:00:00.000Z',
};

function makeGame(overrides: Partial<GameSummaryDto> = {}): GameSummaryDto {
  return {
    id: 'game-nebula',
    slug: 'nebula-vanguard',
    title: 'Nebula Vanguard',
    shortDescription: 'Combat spatial tactique.',
    coverImageUrl: '/assets/covers/nebula-vanguard.png',
    bannerImageUrl: '/assets/covers/hero-banner.png',
    developerName: 'Studio Nova',
    developerSlug: 'studio-nova',
    primaryCategory: 'Action',
    categories: ['Action'],
    programmingLanguage: 'TypeScript',
    engineOrFramework: 'Canvas',
    currentVersion: '1.0.0',
    totalSizeBytes: 512_000,
    publishedAt: '2026-12-06T10:00:00Z',
    status: 'Published',
    supportedPlatforms: ['web'],
    supportedRuntimes: ['html5'],
    averageRating: 4.8,
    reviewsCount: 12,
    downloadsCount: 45,
    launchesCount: 128,
    isDemoContent: false,
    isFavorite: false,
    ...overrides,
  };
}

function setUserAgent(userAgent: string) {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    get: () => userAgent,
  });
}

function SearchProbe() {
  const location = useLocation();
  const search = new URLSearchParams(location.search).get('search') ?? '';
  return <div>Recherche : {search}</div>;
}

describe('Navigation publique et recherche', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setUserAgent(WINDOWS_UA);
    setTauriDesktopOverrideForTests(false);
    useAuthStore.getState().clearSessionLocal();
  });

  it('navigue depuis la page d’accueil vers le catalogue et la page launcher', async () => {
    const user = userEvent.setup();
    vi.spyOn(platformApi, 'landing').mockResolvedValue(LANDING);

    render(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/discover" element={<div>Page découverte</div>} />
          <Route path="/launcher" element={<div>Page launcher</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getAllByRole('link', { name: 'Découvrir' })[0]);
    expect(await screen.findByText('Page découverte')).toBeInTheDocument();
  });

  it('ouvre la page d’accès au launcher depuis l’en-tête public', async () => {
    const user = userEvent.setup();
    vi.spyOn(platformApi, 'landing').mockResolvedValue(LANDING);

    render(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/launcher" element={<div>Page launcher</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('link', { name: /Télécharger \/ ouvrir/i }));
    expect(await screen.findByText('Page launcher')).toBeInTheDocument();
  });

  it('transmet la recherche rapide du shell vers /discover', async () => {
    const user = userEvent.setup();
    useDesktopStore.setState({ initialize: async () => {} });

    render(
      <MemoryRouter initialEntries={['/home']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/home" element={<div>Accueil interne</div>} />
            <Route path="/discover" element={<SearchProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const input = screen.getByLabelText(/Rechercher un jeu, un studio ou un moteur/i);
    await user.type(input, 'nebula{enter}');

    expect(await screen.findByText('Recherche : nebula')).toBeInTheDocument();
  });

  it('ouvre la page launcher depuis le bouton d’accès de la vitrine', async () => {
    const user = userEvent.setup();
    vi.spyOn(platformApi, 'landing').mockResolvedValue(LANDING);
    vi.spyOn(platformApi, 'launcherAccess').mockResolvedValue(EMPTY_ACCESS);

    render(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/launcher" element={<LauncherAccessPage />} />
          <Route path="/login" element={<div>Écran de connexion</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('link', { name: 'Choisir mon accès' }));
    expect(await screen.findByText('Aucun installateur publié pour le moment')).toBeInTheDocument();
  });
});

describe('Recherche du catalogue', () => {
  let fetchCatalog: ReturnType<typeof vi.fn>;
  let resetFilters: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    setUserAgent(WINDOWS_UA);
    fetchCatalog = vi.fn().mockResolvedValue(undefined);
    resetFilters = vi.fn();
    useLibraryStore.setState({
      games: [makeGame()],
      totalCount: 1,
      totalPages: 1,
      categories: [],
      favoriteIds: [],
      filters: {
        search: '',
        category: '',
        platform: '',
        runtime: '',
        language: '',
        sort: 'popular',
        page: 1,
        pageSize: 12,
      },
      isLoadingCatalog: false,
      error: null,
      fetchCatalog: fetchCatalog as never,
      fetchCategories: vi.fn().mockResolvedValue(undefined) as never,
      fetchFavorites: vi.fn().mockResolvedValue(undefined) as never,
      resetFilters: resetFilters as never,
    });
    useEcosystemStore.setState({
      bundle: null,
      loadEcosystem: vi.fn().mockResolvedValue(undefined) as never,
    });
  });

  it('applique une recherche saisie dans le catalogue après le debounce', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/discover']}>
        <Routes>
          <Route path="/discover" element={<LibraryDiscoverPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const input = screen.getByLabelText('Rechercher un jeu');
    await user.type(input, 'nebula');

    await waitFor(
      () =>
        expect(fetchCatalog).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'nebula', page: 1 }),
        ),
      { timeout: 2500 },
    );
    expect(screen.getByText('Nebula Vanguard')).toBeInTheDocument();
  });

  it('respecte le paramètre ?search= de l’URL', async () => {
    render(
      <MemoryRouter initialEntries={['/discover?search=iron']}>
        <Routes>
          <Route path="/discover" element={<LibraryDiscoverPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Rechercher un jeu')).toHaveValue('iron');
    await waitFor(() =>
      expect(fetchCatalog).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'iron', page: 1 }),
      ),
    );
  });

  it('réinitialise la recherche et les filtres', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/discover?search=iron']}>
        <Routes>
          <Route path="/discover" element={<LibraryDiscoverPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /Réinitialiser/i }));

    expect(resetFilters).toHaveBeenCalled();
    await waitFor(() =>
      expect(fetchCatalog).toHaveBeenCalledWith(
        expect.objectContaining({ search: '', category: '', page: 1, sort: 'popular' }),
      ),
    );
    expect(screen.getByLabelText('Rechercher un jeu')).toHaveValue('');
  });
});
