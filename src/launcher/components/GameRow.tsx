import type { ReactNode } from 'react';
import {
  Check,
  FolderPlus,
  Image as ImageIcon,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import { CoverImage } from '@/components/ui/CoverImage';
import { PlatformBadge, formatDuration, formatRelativeDate } from '@/launcher/components';
import type { LocalGame } from '@/launcher/types';

/**
 * Carte de jeu horizontale : pochette 16:9 à gauche, informations lisibles
 * immédiatement, actions à droite. Elle remplace les grandes cartes
 * verticales dans la bibliothèque et sur l'accueil.
 */
export function GameRowCard({
  game,
  onLaunch,
  onToggleFavorite,
  onRemove,
  onSetCover,
  compact = false,
  collection,
}: {
  game: LocalGame;
  onLaunch: () => void;
  onToggleFavorite: () => void;
  onRemove: () => void;
  onSetCover: () => void;
  compact?: boolean;
  collection?: {
    active: boolean;
    onToggle: () => void;
  };
}) {
  const coverWidth = compact ? 'w-24 sm:w-28' : 'w-28 sm:w-36 lg:w-40';
  return (
    <article
      data-game-id={game.id}
      aria-label={game.title}
      className={`game-row liquid-glass-panel group flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] transition-colors hover:border-white/20 hover:bg-white/[0.06] ${
        compact ? 'p-2' : 'p-2.5 sm:p-3'
      }`}
    >
      <div
        className={`relative aspect-video shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/40 ${coverWidth}`}
      >
        <CoverImage
          src={game.coverUrl}
          alt={game.title}
          fallbackTitle={game.title}
          fallbackSubtitle=""
          className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
        {game.favorite ? (
          <span
            className="absolute left-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300/40 bg-black/50 text-amber-200 backdrop-blur-sm"
            title="Favori"
          >
            <Star className="h-3 w-3 fill-current" strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">Favori</span>
          </span>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 basis-28">
        <h3
          className={`truncate font-semibold tracking-tight text-ink-primary ${
            compact ? 'text-sm' : 'text-[0.9375rem]'
          }`}
          title={game.title}
        >
          {game.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-ink-muted">
          <PlatformBadge platform={game.platform} />
          <span className="tabular-nums">{formatDuration(game.playtimeSeconds)}</span>
          <span aria-hidden="true" className="text-ink-muted/60">
            ·
          </span>
          <span className="truncate">
            {game.lastLaunchedAt
              ? `Joué ${formatRelativeDate(game.lastLaunchedAt).toLowerCase()}`
              : `Ajouté ${formatRelativeDate(game.addedAt).toLowerCase()}`}
          </span>
        </div>
        {collection ? (
          <button
            type="button"
            onClick={collection.onToggle}
            className={`mt-2 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.625rem] font-semibold transition-colors ${
              collection.active
                ? 'border-accent/45 bg-accent/15 text-accent'
                : 'border-white/15 bg-white/[0.04] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary'
            }`}
          >
            {collection.active ? (
              <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            ) : (
              <FolderPlus className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
            )}
            {collection.active ? 'Dans la collection' : 'Ajouter à la collection'}
          </button>
        ) : null}
      </div>

      <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
        <button
          type="button"
          onClick={onLaunch}
          aria-label={`Lancer ${game.title}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 sm:flex-none"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Lancer
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          title={game.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          aria-label={game.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            game.favorite
              ? 'border-amber-300/40 bg-amber-300/15 text-amber-200'
              : 'border-white/12 text-ink-secondary hover:bg-white/[0.07] hover:text-ink-primary'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${game.favorite ? 'fill-current' : ''}`} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onSetCover}
          title="Changer la jaquette"
          aria-label={`Changer la jaquette de ${game.title}`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-white/[0.07] hover:text-ink-primary"
        >
          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="Retirer de la bibliothèque"
          aria-label={`Retirer ${game.title} de la bibliothèque`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-rose-300/10 hover:text-rose-200"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

/** Rangée horizontale défilante de cartes de jeux. */
export function GameShelf({
  children,
  ariaLabel,
  className = '',
}: {
  children: ReactNode;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className={`grid snap-x snap-mandatory auto-cols-[minmax(17.5rem,23rem)] grid-flow-col gap-2.5 overflow-x-auto pb-2 [scrollbar-width:thin] ${className}`}
    >
      {children}
    </div>
  );
}
