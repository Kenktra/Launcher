import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Filter, Heart, RotateCcw, Search } from 'lucide-react';
import { GameCard } from '@/components/game/GameCard';
import { useAuthStore } from '@/stores/authStore';
import { useLibraryStore } from '@/stores/libraryStore';

export function LibraryDiscoverPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);

  const games = useLibraryStore((s) => s.games);
  const totalCount = useLibraryStore((s) => s.totalCount);
  const totalPages = useLibraryStore((s) => s.totalPages);
  const categories = useLibraryStore((s) => s.categories);
  const favoriteGames = useLibraryStore((s) => s.favoriteGames);
  const filters = useLibraryStore((s) => s.filters);
  const isLoadingCatalog = useLibraryStore((s) => s.isLoadingCatalog);
  const isLoadingFavorites = useLibraryStore((s) => s.isLoadingFavorites);
  const error = useLibraryStore((s) => s.error);
  const fetchCatalog = useLibraryStore((s) => s.fetchCatalog);
  const fetchCategories = useLibraryStore((s) => s.fetchCategories);
  const fetchFavorites = useLibraryStore((s) => s.fetchFavorites);
  const resetFilters = useLibraryStore((s) => s.resetFilters);

  const isLibraryRoute = location.pathname.startsWith('/library');
  const [activeTab, setActiveTab] = useState<'all' | 'favorites'>(
    searchParams.get('tab') === 'favorites' ? 'favorites' : 'all',
  );
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? filters.search);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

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

  // Debounced live search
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

  const displayedFavorites = favoriteGames.filter((g) => {
    if (!searchInput.trim()) return true;
    const q = searchInput.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.developerName.toLowerCase().includes(q) ||
      g.primaryCategory.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            {isLibraryRoute ? 'Bibliothèque & Favoris' : 'Découvrir le catalogue'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Recherchez et filtrez par catégorie, système d'exploitation, moteur d'exécution ou langage.
          </p>
        </div>

        <div role="tablist" aria-label="Vue de la bibliothèque" className="flex rounded-lg border border-border-subtle bg-surface p-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'all'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Catalogue ({totalCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'favorites'}
            onClick={() => {
              setActiveTab('favorites');
              if (user) void fetchFavorites();
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'favorites'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Heart className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Favoris ({favoriteGames.length})</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-4">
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
              <option value="unity">Unity</option>
              <option value="godot">Godot</option>
              <option value="java">Java</option>
              <option value="python">Python</option>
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
            {['', 'TypeScript', 'JavaScript', 'C#', 'Rust', 'C++', 'Python', 'GDScript'].map((lang) => (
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

      {/* Content Grid */}
      {activeTab === 'favorites' ? (
        !user ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center">
            <p className="text-sm font-medium text-ink-primary">
              Connectez-vous pour synchroniser vos jeux favoris
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Vos favoris sont partagés entre la version Web et le client Desktop.
            </p>
          </div>
        ) : isLoadingFavorites ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-72 animate-pulse rounded-xl bg-surface border border-border-subtle" />
            ))}
          </div>
        ) : displayedFavorites.length === 0 ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center">
            <p className="text-sm font-medium text-ink-primary">Aucun jeu en favori</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Cliquez sur le bouton favori d'une fiche de jeu pour le retrouver rapidement ici.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {displayedFavorites.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        )
      ) : isLoadingCatalog ? (
        <div
          aria-busy="true"
          aria-label="Chargement du catalogue"
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl bg-surface border border-border-subtle" />
          ))}
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center">
          <p className="text-sm font-medium text-ink-primary">Aucun jeu ne correspond à ces filtres</p>
          <p className="mt-1 text-xs text-ink-secondary">
            Modifiez vos critères de recherche ou réinitialisez les filtres actifs.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {games.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>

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
        </>
      )}
    </div>
  );
}
