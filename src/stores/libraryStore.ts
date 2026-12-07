import { create } from 'zustand';
import type { CategoryDto, GameSummaryDto } from '@shared/contracts';
import { categoriesApi, favoritesApi, gamesApi, type GamesQueryParams } from '@/api/endpoints';

export interface LibraryFilters {
  search: string;
  category: string;
  platform: string;
  runtime: string;
  language: string;
  sort: 'popular' | 'newest' | 'rating' | 'title';
  page: number;
  pageSize: number;
}

const DEFAULT_FILTERS: LibraryFilters = {
  search: '',
  category: '',
  platform: '',
  runtime: '',
  language: '',
  sort: 'popular',
  page: 1,
  pageSize: 12,
};

interface LibraryState {
  featuredGames: GameSummaryDto[];
  recommendedGames: GameSummaryDto[];
  recentlyLaunchedGames: GameSummaryDto[];
  games: GameSummaryDto[];
  totalCount: number;
  totalPages: number;
  categories: CategoryDto[];
  favoriteGames: GameSummaryDto[];
  favoriteIds: string[];
  filters: LibraryFilters;
  isLoadingHome: boolean;
  isLoadingCatalog: boolean;
  isLoadingFavorites: boolean;
  error: string | null;

  fetchHomeData: (isAuthenticated?: boolean) => Promise<void>;
  fetchCatalog: (override?: Partial<LibraryFilters>) => Promise<void>;
  fetchCategories: () => Promise<void>;
  fetchFavorites: () => Promise<void>;
  setFilters: (partial: Partial<LibraryFilters>) => void;
  resetFilters: () => void;
  toggleFavorite: (game: GameSummaryDto) => Promise<boolean>;
  isFavorite: (gameId: string) => boolean;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  featuredGames: [],
  recommendedGames: [],
  recentlyLaunchedGames: [],
  games: [],
  totalCount: 0,
  totalPages: 1,
  categories: [],
  favoriteGames: [],
  favoriteIds: [],
  filters: { ...DEFAULT_FILTERS },
  isLoadingHome: false,
  isLoadingCatalog: false,
  isLoadingFavorites: false,
  error: null,

  fetchHomeData: async (isAuthenticated = false) => {
    set({ isLoadingHome: true, error: null });
    try {
      const [featuredRes, recommendedRes, newestRes, categoriesRes, recentRes] = await Promise.allSettled([
        gamesApi.getFeatured(),
        gamesApi.getRecommended(),
        gamesApi.list({ sort: 'newest', page: 1, pageSize: 8 }),
        categoriesApi.list(),
        isAuthenticated ? gamesApi.getRecentlyLaunched() : Promise.resolve([]),
      ]);

      const featuredGames =
        featuredRes.status === 'fulfilled' && Array.isArray(featuredRes.value)
          ? featuredRes.value
          : [];
      const recommendedGames =
        recommendedRes.status === 'fulfilled' && Array.isArray(recommendedRes.value)
          ? recommendedRes.value
          : [];
      const catalogPage =
        newestRes.status === 'fulfilled' && newestRes.value?.items ? newestRes.value : null;
      const categories =
        categoriesRes.status === 'fulfilled' && Array.isArray(categoriesRes.value)
          ? categoriesRes.value
          : [];
      const recentlyLaunchedGames =
        recentRes.status === 'fulfilled' && Array.isArray(recentRes.value) ? recentRes.value : [];

      if (featuredRes.status === 'rejected' && newestRes.status === 'rejected') {
        const reason = featuredRes.reason;
        throw reason instanceof Error ? reason : new Error('Impossible de charger le catalogue.');
      }

      set((state) => ({
        featuredGames,
        recommendedGames,
        recentlyLaunchedGames,
        categories: categories.length > 0 ? categories : state.categories,
        games: catalogPage ? catalogPage.items : state.games,
        totalCount: catalogPage ? catalogPage.totalCount : state.totalCount,
        totalPages: catalogPage ? Math.max(1, catalogPage.totalPages) : state.totalPages,
        isLoadingHome: false,
      }));
    } catch (err) {
      set({
        isLoadingHome: false,
        error: err instanceof Error ? err.message : 'Erreur de chargement de l’accueil',
      });
    }
  },

  fetchCatalog: async (override) => {
    const mergedFilters: LibraryFilters = {
      ...get().filters,
      ...override,
    };
    set({ filters: mergedFilters, isLoadingCatalog: true, error: null });

    const params: GamesQueryParams = {
      search: mergedFilters.search || undefined,
      category: mergedFilters.category || undefined,
      platform: mergedFilters.platform || undefined,
      runtime: mergedFilters.runtime || undefined,
      language: mergedFilters.language || undefined,
      sort: mergedFilters.sort,
      page: mergedFilters.page,
      pageSize: mergedFilters.pageSize,
    };

    try {
      const result = await gamesApi.list(params);
      const items = Array.isArray(result?.items) ? result.items : [];
      const favIdsFromItems = items.filter((g) => g.isFavorite).map((g) => g.id);
      set((state) => ({
        games: items,
        totalCount: result?.totalCount ?? items.length,
        totalPages: Math.max(1, result?.totalPages ?? 1),
        favoriteIds: Array.from(new Set([...state.favoriteIds, ...favIdsFromItems])),
        isLoadingCatalog: false,
      }));
    } catch (err) {
      set({
        isLoadingCatalog: false,
        error: err instanceof Error ? err.message : 'Impossible de charger la bibliothèque',
      });
    }
  },

  fetchCategories: async () => {
    try {
      const list = await categoriesApi.list();
      if (Array.isArray(list)) {
        set({ categories: list });
      }
    } catch {
      // Non-blocking
    }
  },

  fetchFavorites: async () => {
    set({ isLoadingFavorites: true });
    try {
      const list = await favoritesApi.list();
      const safeList = Array.isArray(list) ? list : [];
      set({
        favoriteGames: safeList,
        favoriteIds: safeList.map((g) => g.id),
        isLoadingFavorites: false,
      });
    } catch {
      set({ isLoadingFavorites: false });
    }
  },

  setFilters: (partial) => {
    set((s) => ({
      filters: {
        ...s.filters,
        ...partial,
        page: partial.page ?? 1,
      },
    }));
  },

  resetFilters: () => {
    set({ filters: { ...DEFAULT_FILTERS } });
  },

  toggleFavorite: async (game) => {
    const prevIds = get().favoriteIds;
    const prevFavGames = get().favoriteGames;
    const alreadyFav = prevIds.includes(game.id) || Boolean(game.isFavorite);

    if (alreadyFav) {
      set({
        favoriteIds: prevIds.filter((id) => id !== game.id),
        favoriteGames: prevFavGames.filter((g) => g.id !== game.id),
        games: get().games.map((g) => (g.id === game.id ? { ...g, isFavorite: false } : g)),
      });
      try {
        await favoritesApi.remove(game.id);
        return false;
      } catch (err) {
        set({ favoriteIds: prevIds, favoriteGames: prevFavGames });
        throw err;
      }
    } else {
      const updatedGame = { ...game, isFavorite: true };
      set({
        favoriteIds: [...prevIds, game.id],
        favoriteGames: [updatedGame, ...prevFavGames.filter((g) => g.id !== game.id)],
        games: get().games.map((g) => (g.id === game.id ? updatedGame : g)),
      });
      try {
        await favoritesApi.add(game.id);
        return true;
      } catch (err) {
        set({ favoriteIds: prevIds, favoriteGames: prevFavGames });
        throw err;
      }
    }
  },

  isFavorite: (gameId) => get().favoriteIds.includes(gameId),
}));
