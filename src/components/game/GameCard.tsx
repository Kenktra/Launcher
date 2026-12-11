import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Download, ExternalLink, Heart, Monitor, Play, Star } from 'lucide-react';
import type { GameSummaryDto } from '@shared/contracts';
import { CoverImage } from '@/components/ui/CoverImage';
import { DemoBadge, PlatformBadges } from '@/components/ui/PlatformBadges';
import { formatBytes, resolveAssetUrl } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useToastStore } from '@/stores/toastStore';
import { primeHoverTheme } from '@/theme/hoverTheme';
import { themeWaveEngine } from '@/theme/themeWaveEngine';

interface GameCardProps {
  game: GameSummaryDto;
}

export function GameCard({ game }: GameCardProps) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isDesktop = useDesktopStore((s) => s.isDesktop);
  const installations = useDesktopStore((s) => s.installations);
  const launchWebGame = useDesktopStore((s) => s.launchWebGame);
  const requestNativeLaunch = useDesktopStore((s) => s.requestNativeLaunch);
  const favoriteIds = useLibraryStore((s) => s.favoriteIds);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const pushToast = useToastStore((s) => s.pushToast);

  const isFav = favoriteIds.includes(game.id) || Boolean(game.isFavorite);
  const canPlayWeb =
    game.supportedPlatforms?.includes('web') ||
    game.supportedRuntimes?.some((r) => r === 'web' || r === 'html5');
  const localInst = installations.find((i) => i.gameId === game.id);
  const hoverCoverUrl = resolveAssetUrl(game.coverImageUrl, game.title);

  // Extract the palette before the pointer arrives: the wave must start instantly.
  useEffect(() => {
    void primeHoverTheme(hoverCoverUrl, game.title);
  }, [hoverCoverUrl, game.title]);

  const handleFavoriteClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      pushToast({
        tone: 'info',
        title: 'Connexion requise',
        description: 'Connectez-vous pour enregistrer vos jeux favoris.',
      });
      navigate('/login');
      return;
    }
    try {
      const added = await toggleFavorite(game);
      pushToast({
        tone: 'success',
        title: added ? 'Ajouté aux favoris' : 'Retiré des favoris',
        description: game.title,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Action impossible',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    }
  };

  const handlePrimaryAction = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isDesktop && localInst) {
      try {
        await requestNativeLaunch(localInst);
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Échec du lancement Desktop',
          description: err instanceof Error ? err.message : 'Erreur interne Tauri',
        });
      }
      return;
    }

    if (canPlayWeb) {
      try {
        await launchWebGame(
          {
            id: game.id,
            slug: game.slug,
            title: game.title,
            runtime: game.supportedRuntimes.includes('html5') ? 'html5' : 'web',
          },
          Boolean(user),
        );
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Impossible de démarrer WebRuntime',
          description: err instanceof Error ? err.message : 'Erreur de lancement',
        });
      }
      return;
    }

    navigate(`/games/${encodeURIComponent(game.slug)}`);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      data-game-card="true"
      onPointerEnter={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        themeWaveEngine.beginCardHover({ rect, coverUrl: hoverCoverUrl, title: game.title });
      }}
      className="liquid-glass-card group flex flex-col overflow-hidden rounded-2xl"
    >
      <Link
        to={`/games/${encodeURIComponent(game.slug)}`}
        className="relative aspect-[16/9] w-full overflow-hidden bg-base border-b border-white/10"
      >
        <CoverImage
          src={game.coverImageUrl}
          alt={game.title}
          fallbackTitle={game.title}
          fallbackSubtitle={`${game.primaryCategory} • ${game.engineOrFramework}`}
          themeCover
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] saturate-[0.25] contrast-[1.08] group-hover:saturate-[0.45]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0c0e]/85 via-transparent to-[#0b0c0e]/35"
        />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3">
          <DemoBadge isDemo={game.isDemoContent} />
          <button
            type="button"
            onClick={(e) => void handleFavoriteClick(e)}
            aria-label={isFav ? `Retirer ${game.title} des favoris` : `Ajouter ${game.title} aux favoris`}
            aria-pressed={isFav}
            className={`ml-auto inline-flex h-8 w-8 items-center justify-center rounded-xl border backdrop-blur-md transition-colors ${
              isFav
                ? 'border-white/45 bg-white/25 text-white shadow-sm'
                : 'border-white/15 bg-black/55 text-ink-secondary hover:border-white/30 hover:text-ink-primary'
            }`}
          >
            <Heart
              className="h-4 w-4"
              strokeWidth={1.75}
              fill={isFav ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <Link
              to={`/games/${encodeURIComponent(game.slug)}`}
              className="line-clamp-1 text-base font-semibold text-ink-primary transition-colors group-hover:text-white"
            >
              {game.title}
            </Link>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-ink-primary tabular-nums">
              <Star className="h-3.5 w-3.5 fill-zinc-200 text-zinc-200" strokeWidth={1.75} aria-hidden="true" />
              {Number(game.averageRating || 0).toFixed(1)}
            </span>
          </div>

          <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
            {game.shortDescription}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-ink-muted">
            <span className="font-medium text-ink-secondary">
              {game.primaryCategory} • {game.engineOrFramework}
            </span>
            <span>•</span>
            <span className="tabular-nums">{formatBytes(game.totalSizeBytes)}</span>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-3">
          <PlatformBadges platforms={game.supportedPlatforms ?? []} />

          <div className="flex items-center gap-2">
            {isDesktop && localInst ? (
              <button
                type="button"
                onClick={(e) => void handlePrimaryAction(e)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Jouer (Desktop)</span>
              </button>
            ) : canPlayWeb ? (
              <button
                type="button"
                onClick={(e) => void handlePrimaryAction(e)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Lancer (WebRuntime)</span>
              </button>
            ) : isDesktop ? (
              <Link
                to={`/games/${encodeURIComponent(game.slug)}`}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Installer</span>
              </Link>
            ) : (
              <Link
                to={`/games/${encodeURIComponent(game.slug)}`}
                className="liquid-glass-button inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                <Monitor className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Desktop requis</span>
              </Link>
            )}

            <Link
              to={`/games/${encodeURIComponent(game.slug)}`}
              aria-label={`Ouvrir la fiche complète de ${game.title}`}
              className="liquid-glass-button inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:text-ink-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
