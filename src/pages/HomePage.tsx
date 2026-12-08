import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Play,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { GameCard } from '@/components/game/GameCard';
import { CoverImage } from '@/components/ui/CoverImage';
import { DemoBadge, PlatformBadges } from '@/components/ui/PlatformBadges';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToastStore } from '@/stores/toastStore';

export function HomePage() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const featuredGames = useLibraryStore((s) => s.featuredGames);
  const recommendedGames = useLibraryStore((s) => s.recommendedGames);
  const recentlyLaunchedGames = useLibraryStore((s) => s.recentlyLaunchedGames);
  const games = useLibraryStore((s) => s.games);
  const categories = useLibraryStore((s) => s.categories);
  const isLoadingHome = useLibraryStore((s) => s.isLoadingHome);
  const error = useLibraryStore((s) => s.error);
  const fetchHomeData = useLibraryStore((s) => s.fetchHomeData);

  const launchWebGame = useDesktopStore((s) => s.launchWebGame);
  const pushToast = useToastStore((s) => s.pushToast);

  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    void fetchHomeData(Boolean(user && accessToken));
  }, [fetchHomeData, user, accessToken]);

  const heroPool = featuredGames.length > 0 ? featuredGames : games.slice(0, 4);
  const activeHero = heroPool[heroIndex % Math.max(1, heroPool.length)] ?? null;

  const canPlayHeroWeb =
    activeHero &&
    (activeHero.supportedPlatforms.includes('web') ||
      activeHero.supportedRuntimes.some((r) => r === 'web' || r === 'html5'));

  const handleLaunchHero = async () => {
    if (!activeHero) return;
    try {
      await launchWebGame(
        {
          id: activeHero.id,
          slug: activeHero.slug,
          title: activeHero.title,
          runtime: activeHero.supportedRuntimes.includes('html5') ? 'html5' : 'web',
        },
        Boolean(user),
      );
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Lancement impossible',
        description: err instanceof Error ? err.message : 'Erreur WebRuntime',
      });
    }
  };

  return (
    <div className="space-y-10">
      {/* Hero Banner — Liquid Glass Gris */}
      <section className="liquid-glass-panel relative overflow-hidden rounded-2xl">
        <div className="absolute inset-0">
          <CoverImage
            src={activeHero?.bannerImageUrl || activeHero?.coverImageUrl || '/assets/covers/hero-banner.png'}
            alt={activeHero ? activeHero.title : 'Bannière GameLauncher'}
            fallbackTitle={activeHero?.title || 'GameLauncher'}
            loading="eager"
            className="hero-image h-full w-full object-cover object-center saturate-[0.2] contrast-[1.08] opacity-65"
          />
          <div
            aria-hidden="true"
            className="hero-overlay absolute inset-0 bg-gradient-to-r from-[#0b0c0e]/95 via-[#0f1115]/86 to-[#0b0c0e]/45"
          />
          {/* Reflet supérieur spéculaire Liquid Glass */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />
        </div>

        <div className="relative z-10 flex min-h-[340px] sm:min-h-[380px] flex-col justify-between p-6 sm:p-8 lg:p-10">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-secondary">
              <span className="font-medium tracking-wide text-ink-primary">
                Sélection à la une
              </span>
              {activeHero ? (
                <>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <DemoBadge isDemo={activeHero.isDemoContent} />
                </>
              ) : null}
            </div>

            <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-ink-primary [text-wrap:balance]">
              {activeHero ? activeHero.title : 'Découvrez et lancez vos jeux sur Web et Desktop'}
            </h1>

            <p className="max-w-xl text-sm sm:text-[15px] leading-relaxed text-ink-secondary">
              {activeHero
                ? activeHero.shortDescription
                : 'Bibliothèque unifiée, téléchargements résilients vérifiés par SHA-256 sur Desktop Tauri 2 et exécution instantanée WebRuntime.'}
            </p>

            {activeHero ? (
              <div className="pt-1">
                <PlatformBadges platforms={activeHero.supportedPlatforms} />
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {activeHero && canPlayHeroWeb ? (
              <button
                type="button"
                onClick={() => void handleLaunchHero()}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Lancer le jeu</span>
              </button>
            ) : null}

            {activeHero ? (
              <Link
                to={`/games/${encodeURIComponent(activeHero.slug)}`}
                className="liquid-glass-button inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium text-ink-primary transition-colors"
              >
                <span>Consulter la fiche</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : null}

            <Link
              to="/discover"
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm transition-colors ${
                activeHero
                  ? 'liquid-glass-button font-medium text-ink-secondary hover:text-ink-primary'
                  : 'bg-accent font-semibold text-accent-contrast hover:bg-accent-hover'
              }`}
            >
              <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Explorer la bibliothèque</span>
            </Link>

            {heroPool.length > 1 ? (
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Jeu à la une précédent"
                  onClick={() =>
                    setHeroIndex((i) => (i - 1 + heroPool.length) % heroPool.length)
                  }
                  className="liquid-glass-button inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Jeu à la une suivant"
                  onClick={() => setHeroIndex((i) => (i + 1) % heroPool.length)}
                  className="liquid-glass-button inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Error State */}
      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchHomeData(Boolean(user && accessToken))}
            className="inline-flex items-center gap-2 rounded-lg border border-red-400/30 bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-elevated"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : null}

      {/* Categories Strip */}
      {categories.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-secondary">Catégories</h2>
            <Link to="/discover" className="text-xs font-medium text-accent-hover hover:underline">
              Tout parcourir
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/discover?category=${encodeURIComponent(cat.slug || cat.name)}`}
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-xs font-medium text-ink-primary transition-colors hover:border-border-strong hover:bg-elevated"
              >
                <span>{cat.name}</span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {cat.gamesCount}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Recently Launched */}
      {recentlyLaunchedGames.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-lg font-semibold text-ink-primary">Récemment lancés</h2>
            </div>
            <Link to="/library" className="text-xs font-medium text-accent-hover hover:underline">
              Ma bibliothèque
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyLaunchedGames.slice(0, 4).map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Featured & Popular */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink-primary">Jeux populaires et nouveautés</h2>
          </div>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1 text-xs font-medium text-accent-hover hover:underline"
          >
            <span>Voir tout le catalogue</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        {isLoadingHome && games.length === 0 ? (
          <div
            aria-busy="true"
            aria-label="Chargement des jeux"
            className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-xl border border-border-subtle bg-surface"
              />
            ))}
          </div>
        ) : (games.length > 0 ? games : featuredGames).length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(games.length > 0 ? games : featuredGames).slice(0, 8).map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center">
            <p className="text-sm font-medium text-ink-primary">Aucun jeu publié pour le moment</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Les jeux validés apparaîtront automatiquement dans cette section.
            </p>
          </div>
        )}
      </section>

      {/* Recommendations */}
      {recommendedGames.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-lg font-semibold text-ink-primary">Recommandations dynamiques</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recommendedGames.slice(0, 4).map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
