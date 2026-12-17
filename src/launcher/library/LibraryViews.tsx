import { useState, type MouseEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  List,
  Pin,
  PinOff,
  Play,
  Save,
  Star,
  Trash2,
  Images,
} from 'lucide-react';
import { CoverImage } from '@/components/ui/CoverImage';
import { PlatformBadge, formatDuration, formatRelativeDate } from '@/launcher/components';
import type { LocalGame } from '@/launcher/types';
import type {
  CardSize,
  LibraryInfoToggles,
  LibraryLayout,
  LibraryLayoutView,
} from './layoutStore';

const COVER_GRID: Record<CardSize, string> = {
  sm: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7',
  md: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5',
  lg: 'grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4',
};

const CARD_GRID: Record<CardSize, string> = {
  sm: 'xl:grid-cols-3 2xl:grid-cols-4',
  md: 'xl:grid-cols-2 2xl:grid-cols-3',
  lg: 'xl:grid-cols-1 2xl:grid-cols-2',
};

export function coverGridClass(size: CardSize): string {
  return COVER_GRID[size];
}

export function cardGridClass(size: CardSize): string {
  return CARD_GRID[size];
}

/** Carte pochette verticale compacte, pensée pour parcourir beaucoup de jeux. */
export function CoverCard({
  game,
  layout,
  hidden,
  pinned,
  organizing,
  canMoveUp,
  canMoveDown,
  onLaunch,
  onToggleFavorite,
  onTogglePin,
  onHide,
  onUnhide,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDrop,
  onContextMenu,
}: {
  game: LocalGame;
  layout: LibraryLayout;
  hidden: boolean;
  pinned: boolean;
  organizing: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onLaunch: () => void;
  onToggleFavorite: () => void;
  onTogglePin: () => void;
  onHide: () => void;
  onUnhide: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDragStart: () => void;
  onDrop: () => void;
  onContextMenu?: (event: MouseEvent) => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const info = layout.info;
  return (
    <article
      data-game-id={game.id}
      aria-label={game.title}
      draggable={!organizing}
      onDragStart={(event) => {
        event.dataTransfer?.setData('text/plain', game.id);
        onDragStart();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        onDrop();
      }}
      onContextMenu={onContextMenu}
      className={`library-cover-card group relative min-w-0 overflow-hidden rounded-xl border bg-black/30 transition-all ${
        dragOver ? 'border-accent ring-2 ring-accent/50' : 'border-white/10 hover:border-white/25'
      } ${hidden ? 'opacity-55' : ''}`}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden">
        <CoverImage
          src={game.coverUrl}
          alt={game.title}
          fallbackTitle={game.title}
          fallbackSubtitle=""
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/25" />
        <div className="absolute left-1.5 top-1.5 flex items-center gap-1">
          {pinned ? (
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-accent/40 bg-black/55 text-accent backdrop-blur-sm" title="Épinglé">
              <Pin className="h-3 w-3 fill-current" strokeWidth={1.8} aria-hidden="true" />
              <span className="sr-only">Épinglé</span>
            </span>
          ) : null}
          {hidden ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-md border border-white/20 bg-black/60 px-1.5 text-[9px] font-semibold text-ink-secondary backdrop-blur-sm">
              <EyeOff className="h-3 w-3" aria-hidden="true" /> Masqué
            </span>
          ) : null}
        </div>
        {info.favorite && game.favorite ? (
          <span className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300/40 bg-black/55 text-amber-200 backdrop-blur-sm" title="Favori">
            <Star className="h-3 w-3 fill-current" strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">Favori</span>
          </span>
        ) : null}

        <div className="absolute inset-x-0 bottom-0 p-2">
          <h3 className="line-clamp-2 text-xs font-semibold leading-tight text-white drop-shadow" title={game.title}>
            {game.title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.625rem] text-white/75">
            {info.platform ? <PlatformBadge platform={game.platform} /> : null}
            {info.playtime ? <span className="tabular-nums">{formatDuration(game.playtimeSeconds)}</span> : null}
            {info.lastPlayed ? (
              <span className="truncate">{formatRelativeDate(game.lastLaunchedAt || game.addedAt)}</span>
            ) : null}
          </div>
        </div>

        <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            onClick={onLaunch}
            aria-label={`Lancer ${game.title}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-contrast shadow-lg transition-transform hover:scale-105"
          >
            <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTogglePin}
            aria-label={pinned ? `Désépingler ${game.title}` : `Épingler ${game.title}`}
            title={pinned ? 'Désépingler' : 'Épingler'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
          >
            {pinned ? <PinOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Pin className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={game.favorite ? `Retirer ${game.title} des favoris` : `Ajouter ${game.title} aux favoris`}
            title={game.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/60 backdrop-blur-sm hover:bg-black/80 ${
              game.favorite ? 'text-amber-200' : 'text-white'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${game.favorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={hidden ? onUnhide : onHide}
            aria-label={hidden ? `Afficher ${game.title}` : `Masquer ${game.title}`}
            title={hidden ? 'Afficher' : 'Masquer'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
          >
            {hidden ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {organizing ? (
        <div className="flex items-center justify-between gap-1 border-t border-white/10 bg-black/40 px-1.5 py-1">
          <GripVertical className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={onMoveUp}
              aria-label={`Monter ${game.title}`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/12 text-ink-secondary disabled:opacity-30"
            >
              <ArrowUp className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={onMoveDown}
              aria-label={`Descendre ${game.title}`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/12 text-ink-secondary disabled:opacity-30"
            >
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

const VIEW_OPTIONS: { id: LibraryLayoutView; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'covers', label: 'Pochettes', icon: Images },
  { id: 'cards', label: 'Cartes', icon: LayoutGrid },
  { id: 'list', label: 'Liste', icon: List },
];

const INFO_LABELS: { key: keyof LibraryInfoToggles; label: string }[] = [
  { key: 'platform', label: 'Plateforme' },
  { key: 'playtime', label: 'Temps de jeu' },
  { key: 'lastPlayed', label: 'Dernier lancement' },
  { key: 'favorite', label: 'Favori' },
];

/** Barre de personnalisation de la bibliothèque : disposition, taille, infos. */
export function LibraryLayoutBar({
  layout,
  layouts,
  hiddenCount,
  showHidden,
  organizing,
  onSelectLayout,
  onCreateLayout,
  onDeleteLayout,
  onSetView,
  onSetCardSize,
  onToggleInfo,
  onToggleShowHidden,
  onToggleOrganizing,
}: {
  layout: LibraryLayout;
  layouts: LibraryLayout[];
  hiddenCount: number;
  showHidden: boolean;
  organizing: boolean;
  onSelectLayout: (id: string) => void;
  onCreateLayout: (name: string) => boolean;
  onDeleteLayout: (id: string) => void;
  onSetView: (view: LibraryLayoutView) => void;
  onSetCardSize: (size: CardSize) => void;
  onToggleInfo: (key: keyof LibraryInfoToggles) => void;
  onToggleShowHidden: () => void;
  onToggleOrganizing: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!onCreateLayout(name)) {
      setError('Ce nom de disposition existe déjà.');
      return;
    }
    setName('');
    setError(null);
    setSaving(false);
  };

  return (
    <div data-testid="library-layout-bar" className="mb-3 space-y-2 rounded-xl border border-white/10 bg-white/[0.025] p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-white/12 bg-black/20 p-0.5" role="group" aria-label="Disposition de la bibliothèque">
          {VIEW_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = layout.view === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSetView(option.id)}
                aria-pressed={active}
                aria-label={`Vue ${option.label}`}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  active ? 'bg-accent/15 text-accent' : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Taille des cartes">
          {(['sm', 'md', 'lg'] as CardSize[]).map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => onSetCardSize(size)}
              aria-pressed={layout.cardSize === size}
              aria-label={`Taille ${size === 'sm' ? 'petite' : size === 'md' ? 'moyenne' : 'grande'}`}
              className={`h-7 rounded-md border px-2 text-[10px] font-semibold uppercase transition-colors ${
                layout.cardSize === size
                  ? 'border-accent/45 bg-accent/15 text-accent'
                  : 'border-white/12 text-ink-muted hover:text-ink-primary'
              }`}
            >
              {size === 'sm' ? 'S' : size === 'md' ? 'M' : 'L'}
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="library-layout-select">Disposition enregistrée</label>
          <select
            id="library-layout-select"
            value={layout.id}
            onChange={(event) => onSelectLayout(event.target.value)}
            className="h-8 max-w-[11rem] rounded-lg border border-white/12 bg-base px-2 text-[11px] text-ink-primary outline-none"
          >
            {layouts.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSaving((open) => !open)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 px-2 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer
          </button>
          <button
            type="button"
            disabled={layouts.length <= 1}
            onClick={() => onDeleteLayout(layout.id)}
            aria-label="Supprimer la disposition"
            title="Supprimer la disposition"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-ink-muted hover:text-rose-200 disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleOrganizing}
            aria-pressed={organizing}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${
              organizing
                ? 'border-accent/45 bg-accent/15 text-accent'
                : 'border-white/12 text-ink-secondary hover:bg-white/[0.06]'
            }`}
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" /> Réorganiser
          </button>
        </div>
      </div>

      {saving ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                save();
              }
            }}
            placeholder="Nom de la nouvelle disposition…"
            aria-label="Nom de la nouvelle disposition"
            className="h-8 min-w-[12rem] flex-1 rounded-lg border border-white/12 bg-black/20 px-2.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            autoFocus
          />
          <button type="button" onClick={save} className="h-8 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-contrast">
            Enregistrer la disposition
          </button>
          {error ? <span className="text-[11px] text-rose-200">{error}</span> : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Afficher</span>
        {INFO_LABELS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onToggleInfo(item.key)}
            aria-pressed={layout.info[item.key]}
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
              layout.info[item.key]
                ? 'border-accent/40 bg-accent/12 text-accent'
                : 'border-white/12 text-ink-muted hover:text-ink-primary'
            }`}
          >
            {item.label}
          </button>
        ))}
        {hiddenCount > 0 ? (
          <button
            type="button"
            onClick={onToggleShowHidden}
            aria-pressed={showHidden}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-white/12 px-2 py-0.5 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
          >
            {showHidden ? <EyeOff className="h-3 w-3" aria-hidden="true" /> : <Eye className="h-3 w-3" aria-hidden="true" />}
            {showHidden ? 'Masquer les jeux cachés' : `Afficher les jeux masqués (${hiddenCount})`}
          </button>
        ) : null}
      </div>
    </div>
  );
}
