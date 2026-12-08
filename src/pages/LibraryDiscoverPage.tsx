import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Filter,
  FolderHeart,
  FolderPlus,
  Grid,
  Heart,
  LayoutList,
  List,
  Play,
  RotateCcw,
  Rows3,
  Search,
  Trash2,
} from 'lucide-react';
import type { LibrarySmartCategory, LibraryViewMode } from '@shared/contracts';
import { GameCard } from '@/components/game/GameCard';
import { CoverImage } from '@/components/ui/CoverImage';
import { PlatformBadges, RuntimeBadge } from '@/components/ui/PlatformBadges';
import { formatDurationHuman } from '@/pages/MyStatisticsPage';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';
import { useLibraryStore } from '@/stores/libraryStore';

const SMART_CATEGORIES: Array<{ id: LibrarySmartCategory; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'installed', label: 'Installés' },
  { id: 'not_installed', label: 'Non installés' },
  { id: 'web', label: 'Web' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'recently_played', label: 'Récemment joués' },
  { id: 'favorites', label: 'Favoris' },
  { id: 'completed', label: 'Terminés' },
  { id: 'in_progress', label: 'En cours' },
  { id: 'recommended', label: 'Recommandés' },
  { id: 'downloaded', label: 'Téléchargés' },
  { id: 'recently_updated', label: 'Mis à jour récemment' },
];

export function LibraryDiscoverPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);

  const games = useLibraryStore((s) => s.games);
  const totalCount = useLibraryStore((s) => s.totalCount);
  const totalPages = useLibraryStore((s) => s.totalPages);
  const categories = useLibraryStore((s) => s.categories);
  const favoriteIds = useLibraryStore((s) => s.favoriteIds);
  const filters = useLibraryStore((s) => s.filters);
  const isLoadingCatalog = useLibraryStore((s) => s.isLoadingCatalog);
  const error = useLibraryStore((s) => s.error);
  const fetchCatalog = useLibraryStore((s) => s.fetchCatalog);
  const fetchCategories = useLibraryStore((s) => s.fetchCategories);
  const fetchFavorites = useLibraryStore((s) => s.fetchFavorites);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const resetFilters = useLibraryStore((s) => s.resetFilters);

  const launchWebGame = useDesktopStore((s) => s.launchWebGame);

  const bundle = useEcosystemStore((s) => s.bundle);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const createCollection = useEcosystemStore((s) => s.createCollection);
  const updateCollection = useEcosystemStore((s) => s.updateCollection);
  const deleteCollection = useEcosystemStore((s) => s.deleteCollection);
  const startDownloadTask = useEcosystemStore((s) => s.startDownloadTask);

  const isLibraryRoute = location.pathname.startsWith('/library');
  const [smartCategory, setSmartCategory] = useState<LibrarySmartCategory>(
    searchParams.get('tab') === 'favorites' ? 'favorites' : 'all',
  );
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<LibraryViewMode>('grid');
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? filters.search);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showNewCollectionForm, setShowNewCollectionForm] = useState(false);

  useEffect(() => {
    void fetchCategories();
    if (!bundle) {
      void loadEcosystem();
    }
  }, [fetchCategories, bundle, loadEcosystem]);

  useEffect(() => {
    const qSearch = searchParams.get('search') ?? '';
    const qCategory = searchParams.get('category') ?? '';
    setSearchInput(qSearch);
    void fetchCatalog({
      search: qSearch,
      category: qCategory || filters.category,
      page: 1,
    });
    if (user) {
      void fetchFavorites();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, searchParams.get('search'), searchParams.get('category')]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchInput !== filters.search) {
        void fetchCatalog({ search: searchInput, page: 1 });
      }
    }, 280);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const handleReset = () => {
    setSearchInput('');
    setSmartCategory('all');
    setActiveCollectionId(null);
    setSearchParams({});
    resetFilters();
    void fetchCatalog({
      search: '',
      category: '',
      platform: '',
      runtime: '',
      language: '',
      sort: 'popular',
      page: 1,
    });
  };

  const perGameStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        playTimeSeconds: number;
        sessionsCount: number;
        isInstalled: boolean;
        isCompleted: boolean;
        reallyPlayed: boolean;
        lastPlayedAt: string | null;
      }
    >();
    for (const st of bundle?.statistics.perGameStats ?? []) {
      map.set(st.gameId, {
        playTimeSeconds: st.totalEffectivePlaySeconds,
        sessionsCount: st.sessionsCount,
        isInstalled: st.isInstalled,
        isCompleted: st.isCompleted,
        reallyPlayed: st.reallyPlayed,
        lastPlayedAt: st.lastPlayedAt,
      });
    }
    return map;
  }, [bundle]);

  const filteredGames = useMemo(() => {
    // La bibliothèque ne montre que les jeux réellement rattachés au compte ;
    // Discover reste le catalogue public complet.
    const ownedIds = new Set(bundle?.libraryGameIds ?? []);
    let list =
      location.pathname === '/library'
        ? games.filter((game) => ownedIds.has(game.id))
        : [...games];

    // If a custom personal collection is selected
    if (activeCollectionId && bundle) {
      const col = bundle.collections.find((c) => c.id === activeCollectionId);
      if (col) {
        const setIds = new Set(col.gameIds);
        list = list.filter((g) => setIds.has(g.id));
      }
    } else {
      // Apply 12 Smart Categories
      list = list.filter((g) => {
        const st = perGameStatsMap.get(g.id);
        const isFav = favoriteIds.includes(g.id) || Boolean(g.isFavorite);
        const isDownloaded = Boolean(
          bundle?.downloads.some(
            (d) =>
              d.gameId === g.id &&
              (d.state === 'Completed' || d.state === 'UpdateAvailable' || d.state === 'Downloading'),
          ),
        );

        switch (smartCategory) {
          case 'installed':
            return Boolean(st?.isInstalled);
          case 'not_installed':
            return !st?.isInstalled;
          case 'web':
            return g.supportedPlatforms.includes('web');
          case 'desktop':
            return g.supportedPlatforms.includes('windows') || g.supportedPlatforms.includes('linux');
          case 'recently_played':
            return Boolean(st?.lastPlayedAt);
          case 'favorites':
            return isFav;
          case 'completed':
            return Boolean(st?.isCompleted);
          case 'in_progress':
            return Boolean(st?.reallyPlayed && !st?.isCompleted);
          case 'recommended':
            return g.averageRating >= 4.8;
          case 'downloaded':
            return isDownloaded;
          case 'recently_updated':
            return g.currentVersion !== '1.0.0';
          case 'all':
          default:
            return true;
        }
      });
    }

    return list;
  }, [games, activeCollectionId, bundle, smartCategory, perGameStatsMap, favoriteIds, location.pathname]);

  const handleCreateCollection = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    await createCollection({
      name: newCollectionName.trim(),
      gameIds: games.slice(0, 2).map((g) => g.id),
    });
    setNewCollectionName('');
    setShowNewCollectionForm(false);
  };

  const handleToggleGameInCollection = async (collectionId: string, gameId: string) => {
    const col = bundle?.collections.find((c) => c.id === collectionId);
    if (!col) return;
    const exists = col.gameIds.includes(gameId);
    const nextIds = exists
      ? col.gameIds.filter((id) => id !== gameId)
      : [...col.gameIds, gameId];
    await updateCollection(collectionId, { gameIds: nextIds });
  };

  return (
    <div className="space-y-6">
      {/* Header & View Modes */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            {isLibraryRoute
              ? 'Bibliothèque Intelligente & Collections'
              : 'Découvrir le Catalogue Unifié'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            12 catégories intelligentes automatiques, collections personnalisées, suivi du temps de jeu et 4 modes d’affichage.
          </p>
        </div>

        {/* 4 Display Mode Switcher */}
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Mode d'affichage de la bibliothèque"
            className="inline-flex rounded-xl border border-white/14 bg-surface p-1"
          >
            {(
              [
                { mode: 'grid', label: 'Grille', icon: Grid },
                { mode: 'list', label: 'Liste', icon: List },
                { mode: 'compact', label: 'Compact', icon: Rows3 },
                { mode: 'detailed', label: 'Détaillé', icon: LayoutList },
              ] as const
            ).map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === mode
                    ? 'bg-white/[0.16] text-ink-primary font-semibold'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 12 Smart Categories Bar + Custom Personal Collections */}
      <div className="liquid-glass-card space-y-3 rounded-2xl border border-white/14 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {SMART_CATEGORIES.map((cat) => {
            const active = !activeCollectionId && smartCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCollectionId(null);
                  setSmartCategory(cat.id);
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-white/30 bg-white/[0.16] text-ink-primary font-semibold'
                    : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:border-white/20 hover:text-ink-primary'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Custom Personal Collections Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted">
              <FolderHeart className="h-3.5 w-3.5" />
              Collections personnelles :
            </span>
            {bundle?.collections.map((col) => {
              const active = activeCollectionId === col.id;
              return (
                <div key={col.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCollectionId((cur) => (cur === col.id ? null : col.id))
                    }
                    className={`rounded-xl border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-white/32 bg-white/[0.18] text-ink-primary font-semibold'
                        : 'border-white/12 bg-white/[0.04] text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {col.name} ({col.gameIds.length})
                  </button>
                  {active && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCollectionId(null);
                        void deleteCollection(col.id);
                      }}
                      title="Supprimer cette collection"
                      className="rounded-lg border border-white/12 p-1 text-ink-muted hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowNewCollectionForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.06] px-3 py-1 text-xs font-medium text-ink-primary hover:bg-white/[0.14]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Nouvelle collection</span>
          </button>
        </div>

        {showNewCollectionForm && (
          <form
            onSubmit={(e) => void handleCreateCollection(e)}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-white/12 bg-black/25 p-3"
          >
            <input
              type="text"
              required
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="Nom de la collection (ex: Favoris Coop, Sci-Fi 60 FPS...)"
              className="h-8 flex-1 rounded-lg border border-white/16 bg-surface px-3 text-xs text-ink-primary"
            />
            <button
              type="submit"
              className="rounded-lg border border-white/25 bg-white/[0.14] px-3.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
            >
              Créer la collection
            </button>
          </form>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-2xl border border-white/14 bg-surface p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <label htmlFor="catalog-search" className="sr-only">
              Rechercher un jeu
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id="catalog-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Filtrer par titre, studio, moteur..."
              className="h-9 w-full rounded-lg border border-border-subtle bg-base pr-3 pl-9 text-sm text-ink-primary placeholder:text-ink-muted"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filter-category" className="sr-only">
              Catégorie
            </label>
            <select
              id="filter-category"
              value={filters.category}
              onChange={(e) => void fetchCatalog({ category: e.target.value, page: 1 })}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
            >
              <option value="">Toutes catégories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug || cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filter-platform" className="sr-only">
              Plateforme
            </label>
            <select
              id="filter-platform"
              value={filters.platform}
              onChange={(e) => void fetchCatalog({ platform: e.target.value, page: 1 })}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
            >
              <option value="">Toutes plateformes</option>
              <option value="web">Web</option>
              <option value="windows">Windows</option>
              <option value="linux">Linux</option>
              <option value="macos">macOS</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filter-runtime" className="sr-only">
              Runtime
            </label>
            <select
              id="filter-runtime"
              value={filters.runtime}
              onChange={(e) => void fetchCatalog({ runtime: e.target.value, page: 1 })}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
            >
              <option value="">Tous runtimes</option>
              <option value="web">Web</option>
              <option value="html5">HTML5 / Canvas</option>
              <option value="native">Natif</option>
              <option value="dotnet">.NET</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filter-sort" className="sr-only">
              Tri
            </label>
            <select
              id="filter-sort"
              value={filters.sort}
              onChange={(e) =>
                void fetchCatalog({
                  sort: e.target.value as 'popular' | 'newest' | 'rating' | 'title',
                  page: 1,
                })
              }
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
            >
              <option value="popular">Tri : Populaires</option>
              <option value="newest">Tri : Plus récents</option>
              <option value="rating">Tri : Mieux notés</option>
              <option value="title">Tri : Ordre A–Z</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            <span className="text-xs text-ink-muted">Langage :</span>
            {['', 'TypeScript', 'JavaScript', 'C#'].map((lang) => (
              <button
                key={lang || 'all'}
                type="button"
                onClick={() => void fetchCatalog({ language: lang, page: 1 })}
                className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                  filters.language === lang
                    ? 'bg-accent-soft text-accent-hover border border-accent/30 font-medium'
                    : 'bg-base text-ink-secondary hover:text-ink-primary border border-border-subtle'
                }`}
              >
                {lang || 'Tous'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-base px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Réinitialiser</span>
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      {/* Content Display Modes */}
      {isLoadingCatalog ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl bg-surface border border-border-subtle" />
          ))}
        </div>
      ) : filteredGames.length === 0 ? (
        <div className="rounded-2xl border border-white/12 bg-surface p-10 text-center">
          <p className="text-sm font-semibold text-ink-primary">
            Aucun jeu dans cette catégorie intelligente ou collection
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Sélectionnez « Tous » ou réinitialisez vos filtres pour afficher l’ensemble du catalogue.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {filteredGames.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      ) : viewMode === 'compact' ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredGames.map((game) => {
            const st = perGameStatsMap.get(game.id);
            return (
              <div
                key={game.id}
                className="liquid-glass-card flex items-center justify-between gap-3 rounded-xl border border-white/14 p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CoverImage
                    src={game.coverImageUrl}
                    alt={game.title}
                    fallbackTitle={game.title}
                    className="h-11 w-11 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0">
                    <Link
                      to={`/games/${game.slug}`}
                      className="block truncate text-xs font-bold text-ink-primary hover:underline"
                    >
                      {game.title}
                    </Link>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {formatDurationHuman(st?.playTimeSeconds ?? 0)} · {st?.sessionsCount ?? 0} sess.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void launchWebGame(
                      {
                        id: game.id,
                        slug: game.slug,
                        title: game.title,
                        runtime: 'html5',
                      },
                      Boolean(user),
                    )
                  }
                  className="rounded-lg border border-white/20 bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.18]"
                >
                  Jouer
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        /* List & Detailed modes */
        <div className="space-y-3">
          {filteredGames.map((game) => {
            const st = perGameStatsMap.get(game.id);
            const isFav = favoriteIds.includes(game.id) || Boolean(game.isFavorite);
            return (
              <div
                key={game.id}
                className="liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border border-white/14 p-4 lg:flex-row lg:items-center"
              >
                <div className="flex items-start gap-4">
                  <CoverImage
                    src={game.coverImageUrl}
                    alt={game.title}
                    fallbackTitle={game.title}
                    className="h-20 w-32 shrink-0 rounded-xl border border-white/14 object-cover"
                  />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/games/${game.slug}`}
                        className="text-base font-bold text-ink-primary hover:underline"
                      >
                        {game.title}
                      </Link>
                      <span className="font-mono text-xs text-ink-muted">v{game.currentVersion}</span>
                      {st?.isCompleted && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-white/24 bg-white/[0.12] px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-primary">
                          <CheckCircle2 className="h-3 w-3" />
                          TERMINÉ
                        </span>
                      )}
                      {st?.isInstalled && (
                        <span className="rounded-md border border-white/16 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                          INSTALLÉ
                        </span>
                      )}
                    </div>

                    {viewMode === 'detailed' && (
                      <p className="max-w-2xl text-xs text-ink-secondary">
                        {game.shortDescription}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1 font-mono text-ink-secondary">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDurationHuman(st?.playTimeSeconds ?? 0)} ({st?.sessionsCount ?? 0} sessions)
                      </span>
                      <PlatformBadges platforms={game.supportedPlatforms} />
                      {game.supportedRuntimes.slice(0, 2).map((rt) => (
                        <RuntimeBadge key={rt} runtime={rt} />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeCollectionId && (
                    <button
                      type="button"
                      onClick={() => void handleToggleGameInCollection(activeCollectionId, game.id)}
                      className="rounded-xl border border-white/14 bg-white/[0.05] px-3 py-1.5 text-xs text-ink-secondary hover:text-ink-primary"
                    >
                      Retirer de la collection
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void startDownloadTask(game.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.12]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Télécharger</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(game)}
                    className={`rounded-xl border p-2 text-xs ${
                      isFav
                        ? 'border-white/30 bg-white/[0.15] text-ink-primary'
                        : 'border-white/12 bg-white/[0.04] text-ink-muted'
                    }`}
                    aria-label="Basculer favori"
                  >
                    <Heart className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void launchWebGame(
                        {
                          id: game.id,
                          slug: game.slug,
                          title: game.title,
                          runtime: 'html5',
                        },
                        Boolean(user),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-4 py-2 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Jouer</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-border-subtle pt-4">
          <span className="text-xs text-ink-muted tabular-nums">
            Page {filters.page} sur {totalPages} ({totalCount} jeux)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={filters.page <= 1}
              onClick={() => void fetchCatalog({ page: filters.page - 1 })}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Précédent</span>
            </button>
            <button
              type="button"
              disabled={filters.page >= totalPages}
              onClick={() => void fetchCatalog({ page: filters.page + 1 })}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary disabled:opacity-40"
            >
              <span>Suivant</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
