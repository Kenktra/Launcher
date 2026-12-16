import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Compass,
  HardDrive,
  Library,
  ListFilter,
  Play,
  PlusCircle,
  Search,
  Star,
  UserRound,
  X,
} from 'lucide-react';
import { CoverImage } from '@/components/ui/CoverImage';
import {
  EmptyState,
  PageHeader,
  PLATFORM_LABELS,
  formatDuration,
  formatRelativeDate,
} from '@/launcher/components';
import {
  catalogMap,
  catalogSourceLabel,
  resolveEntry,
  useCatalogEntries,
  type CatalogEntry,
} from '@/launcher/catalog/lookup';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { requestGameLaunch } from '@/launcher/LaunchCountdown';
import { GameStatsPanel } from '@/launcher/platform/GameStatsPanel';
import { GameDlcSection } from '@/launcher/platform/GameDlcSection';
import type { Platform } from '@/launcher/types';

type SourceFilter = 'all' | 'local' | 'studio';
type SortOption = 'title' | 'recent' | 'playtime';

const PAGE_SIZE = 20;

const SORT_LABELS: Record<SortOption, string> = {
  title: 'Titre A–Z',
  recent: 'Ajout récent',
  playtime: 'Temps de jeu',
};

const SOURCE_FILTERS: { id: SourceFilter; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'local', label: 'Appareil' },
  { id: 'studio', label: 'Studios' },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function platformLabel(platform: string | null): string {
  if (!platform) return '—';
  return PLATFORM_LABELS[platform as Platform] ?? platform;
}

function timeOf(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Visuel d'une fiche : jaquette réelle ou tuile dégradée stable par jeu. */
export function CatalogCover({
  entry,
  className = '',
  showTitle = true,
}: {
  entry: CatalogEntry;
  className?: string;
  showTitle?: boolean;
}) {
  if (entry.coverUrl) {
    return (
      <CoverImage
        src={entry.coverUrl}
        alt={entry.title}
        fallbackTitle={entry.title}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(circle at 28% 16%, ${entry.accent}66, transparent 56%), linear-gradient(140deg, ${entry.color}, #0b1220 88%)`,
      }}
    >
      <span
        className="absolute inset-0 opacity-30"
        style={{ background: 'radial-gradient(circle at 82% 92%, rgba(255,255,255,0.24), transparent 44%)' }}
        aria-hidden="true"
      />
      <span className="relative inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-lg font-bold tracking-tight text-white shadow-lg backdrop-blur-sm">
        {entry.logoInitial}
      </span>
      {showTitle ? (
        <span className="relative mt-2 line-clamp-2 px-3 text-center text-[0.6875rem] font-semibold text-white/90">
          {entry.title}
        </span>
      ) : null}
    </div>
  );
}

function SourcePill({ entry, compact = false }: { entry: CatalogEntry; compact?: boolean }) {
  const studio = entry.source === 'studio';
  const Icon = studio ? Building2 : HardDrive;
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-medium ${
        studio
          ? 'border-sky-300/30 bg-sky-300/10 text-sky-100'
          : 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
      }`}
    >
      <Icon className="h-2.5 w-2.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
      <span className="truncate">
        {compact
          ? studio
            ? entry.studioName ?? 'Studio'
            : 'Appareil'
          : catalogSourceLabel(entry)}
      </span>
    </span>
  );
}

function CatalogCard({
  entry,
  inProfileLibrary,
  profileFavorite,
}: {
  entry: CatalogEntry;
  inProfileLibrary: boolean;
  profileFavorite: boolean;
}) {
  return (
    <Link
      to={`/catalog/${encodeURIComponent(entry.id)}`}
      className="liquid-glass-panel group flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] p-2.5 transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      <div className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/25 sm:w-24">
        <CatalogCover entry={entry} className="h-full w-full" showTitle={false} />
        {profileFavorite ? (
          <span
            title="Dans les favoris de ton profil"
            className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-300/40 bg-black/50 text-amber-100 backdrop-blur-sm"
          >
            <Star className="h-2.5 w-2.5 fill-current" strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">Favori du profil</span>
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <SourcePill entry={entry} compact />
          {inProfileLibrary ? (
            <span
              title="Présent dans la bibliothèque de ton profil"
              className="inline-flex h-5 items-center gap-1 rounded-full border border-white/20 bg-white/[0.06] px-1.5 text-[0.5625rem] font-medium text-ink-secondary"
            >
              <UserRound className="mr-0.5 h-2.5 w-2.5" strokeWidth={1.9} aria-hidden="true" />
              Profil
            </span>
          ) : null}
        </div>
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-primary">{entry.title}</h3>
        <p className="truncate text-[0.6875rem] text-ink-secondary">
          {entry.source === 'local'
            ? `${platformLabel(entry.platform)} · ${formatDuration(entry.playtimeSeconds ?? 0)}`
            : [entry.category, entry.rating !== null ? `★ ${entry.rating.toFixed(1)}` : null]
                .filter(Boolean)
                .join(' · ') || 'Jeu publié'}
        </p>
        <p className="truncate text-[0.625rem] text-ink-muted" title={catalogSourceLabel(entry)}>
          {catalogSourceLabel(entry)}
        </p>
      </div>
      <ArrowRight
        className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
        strokeWidth={1.8}
        aria-hidden="true"
      />
    </Link>
  );
}

export function CatalogPage() {
  const entries = useCatalogEntries();
  const snapshot = useCommunityStore((state) => state.snapshot);
  const [searchParams, setSearchParams] = useSearchParams();
  const [sort, setSort] = useState<SortOption>('title');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const query = searchParams.get('q') ?? '';
  const sourceParam = searchParams.get('source');
  const source: SourceFilter =
    sourceParam === 'local' || sourceParam === 'studio' ? sourceParam : 'all';

  const updateParams = (nextQuery: string, nextSource: SourceFilter) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set('q', nextQuery);
    if (nextSource !== 'all') params.set('source', nextSource);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, source, sort]);

  const counts = useMemo(
    () => ({
      all: entries.length,
      local: entries.filter((entry) => entry.source === 'local').length,
      studio: entries.filter((entry) => entry.source === 'studio').length,
    }),
    [entries],
  );

  const filtered = useMemo(() => {
    const search = normalize(query.trim());
    const list = entries.filter((entry) => {
      if (source !== 'all' && entry.source !== source) return false;
      if (!search) return true;
      const haystack = normalize(
        `${entry.title} ${entry.studioName ?? ''} ${entry.category ?? ''} ${entry.tagline}`,
      );
      return haystack.includes(search);
    });
    const sorted = [...list];
    if (sort === 'title') {
      sorted.sort((left, right) => left.title.localeCompare(right.title, 'fr', { sensitivity: 'base' }));
    } else if (sort === 'recent') {
      sorted.sort(
        (left, right) =>
          timeOf(right.addedAt) - timeOf(left.addedAt) ||
          timeOf(right.lastLaunchedAt) - timeOf(left.lastLaunchedAt) ||
          left.title.localeCompare(right.title, 'fr'),
      );
    } else {
      sorted.sort(
        (left, right) =>
          (right.playtimeSeconds ?? -1) - (left.playtimeSeconds ?? -1) ||
          left.title.localeCompare(right.title, 'fr'),
      );
    }
    return sorted;
  }, [entries, query, sort, source]);

  const visible = filtered.slice(0, visibleCount);
  const libraryIds = useMemo(
    () => new Set(snapshot?.me.libraryGameIds ?? []),
    [snapshot],
  );
  const favoriteIds = useMemo(
    () => new Set(snapshot?.me.favoriteGameIds ?? []),
    [snapshot],
  );
  const filtersActive = Boolean(query.trim()) || source !== 'all' || sort !== 'title';

  return (
    <div>
      <PageHeader
        title="Catalogue"
        description="Retrouve les jeux enregistrés sur cet appareil et les jeux publiés par les studios. Chaque fiche est identifiée par son identifiant unique, celui utilisé pour comparer les bibliothèques entre profils."
        actions={
          <>
            <Link
              to="/library"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
            >
              <Library className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Ma bibliothèque
            </Link>
            <Link
              to="/add"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <PlusCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              Ajouter un jeu
            </Link>
          </>
        }
      />

      <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-3 sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Rechercher un jeu dans le catalogue</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => updateParams(event.target.value, source)}
              placeholder="Rechercher un titre, un studio ou une catégorie…"
              className="w-full rounded-lg border border-white/12 bg-black/20 py-2.5 pl-9 pr-9 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              aria-label="Rechercher un jeu dans le catalogue"
            />
            {query ? (
              <button
                type="button"
                onClick={() => updateParams('', source)}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              </button>
            ) : null}
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Source des jeux"
              className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/15 p-1"
            >
              {SOURCE_FILTERS.map((filter) => {
                const active = source === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateParams(query, filter.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-white/[0.12] text-ink-primary'
                        : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                    }`}
                  >
                    {filter.label}
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                      {counts[filter.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-xs text-ink-secondary">
              <ListFilter className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className="sr-only">Trier le catalogue</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortOption)}
                aria-label="Trier le catalogue"
                className="bg-transparent text-xs text-ink-primary outline-none"
              >
                {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
                  <option key={option} value={option} className="bg-base text-ink-primary">
                    {SORT_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-ink-muted">
          <span>
            {filtered.length} jeu{filtered.length > 1 ? 'x' : ''} affiché
            {filtered.length > 1 ? 's' : ''} sur {entries.length}
          </span>
          {filtersActive ? (
            <button
              type="button"
              onClick={() => {
                updateParams('', 'all');
                setSort('title');
              }}
              className="text-xs font-medium text-accent underline decoration-accent/40 underline-offset-4 hover:text-ink-primary"
            >
              Réinitialiser les filtres
            </button>
          ) : null}
        </div>
      </section>

      {entries.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<Compass className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
            title="Le catalogue est vide"
            description="Ajoute un jeu installé sur cet appareil ou publie un jeu depuis un studio pour le retrouver ici."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/add" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
                  Ajouter un jeu
                </Link>
                <Link
                  to="/studios"
                  className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary"
                >
                  Découvrir les studios
                </Link>
              </div>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<Search className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
            title="Aucun jeu ne correspond"
            description="Essaie un autre titre, un autre studio ou retire les filtres actifs."
            action={
              <button
                type="button"
                onClick={() => {
                  updateParams('', 'all');
                  setSort('title');
                }}
                className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.08]"
              >
                Effacer les filtres
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-2.5 md:grid-cols-2 2xl:grid-cols-3">
            {visible.map((entry) => (
              <CatalogCard
                key={entry.id}
                entry={entry}
                inProfileLibrary={libraryIds.has(entry.id)}
                profileFavorite={favoriteIds.has(entry.id)}
              />
            ))}
          </div>
          {visible.length < filtered.length ? (
            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
              >
                Afficher plus de jeux
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </button>
              <p className="text-[0.6875rem] text-ink-muted">
                {visible.length} sur {filtered.length} affichés
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/15 px-3 py-2.5">
      <dt className="text-[0.625rem] font-semibold uppercase tracking-wider text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-xs font-medium text-ink-primary">{value}</dd>
    </div>
  );
}

function isScriptPath(value: unknown): boolean {
  return typeof value === 'string' && /\.(sh|command|bat|cmd)$/i.test(value);
}

export function GameDetailPage() {
  const { gameId } = useParams();
  const entries = useCatalogEntries();
  const map = useMemo(() => catalogMap(entries), [entries]);
  const entry = gameId ? resolveEntry(map, gameId) : undefined;

  const toggleFavorite = useLauncherStore((state) => state.toggleFavorite);
  const snapshot = useCommunityStore((state) => state.snapshot);
  const actor = useCommunityStore((state) => state.actor);
  const addGameToLibrary = useCommunityStore((state) => state.addGameToLibrary);
  const toggleFavoriteGame = useCommunityStore((state) => state.toggleFavoriteGame);

  if (!entry) {
    return (
      <div>
        <Link
          to="/catalog"
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Catalogue
        </Link>
        <PageHeader
          title="Jeu introuvable"
          description="Aucune fiche du catalogue ne correspond à cet identifiant sur cet appareil."
        />
        <div className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-6">
          <p className="text-sm text-ink-secondary">
            Le jeu a peut-être été retiré de la bibliothèque locale ou du catalogue des studios.
          </p>
          <Link
            to="/catalog"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            Retour au catalogue
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  const localGame = entry.localGame;
  const inProfileLibrary = snapshot?.me.libraryGameIds.includes(entry.id) ?? false;
  const profileFavorite = snapshot?.me.favoriteGameIds.includes(entry.id) ?? false;

  const launchLocal = () => {
    if (!localGame) return;
    const path = typeof localGame.metadata.path === 'string' ? localGame.metadata.path : null;
    const script = isScriptPath(path);
    if (
      script &&
      !window.confirm(
        `« ${localGame.title} » est un script. Il peut exécuter des commandes sur cet appareil. Lancer quand même ?`,
      )
    ) {
      return;
    }
    requestGameLaunch({ id: localGame.id, title: localGame.title, path, allowScripts: script });
  };

  const others = entries
    .filter((item) => item.id !== entry.id)
    .sort(
      (left, right) =>
        Number(right.source === entry.source) - Number(left.source === entry.source) ||
        left.title.localeCompare(right.title, 'fr'),
    )
    .slice(0, 4);

  const metadata: { label: string; value: string }[] = [];
  if (entry.source === 'local') {
    metadata.push({ label: 'Plateforme', value: platformLabel(entry.platform) });
    metadata.push({ label: 'Temps de jeu', value: formatDuration(entry.playtimeSeconds ?? 0) });
    metadata.push({ label: 'Dernier lancement', value: formatRelativeDate(entry.lastLaunchedAt) });
    metadata.push({ label: 'Ajouté', value: formatRelativeDate(entry.addedAt) });
  } else {
    if (entry.studioName) metadata.push({ label: 'Studio', value: entry.studioName });
    if (entry.category) metadata.push({ label: 'Catégorie', value: entry.category });
    if (entry.version) metadata.push({ label: 'Version', value: entry.version });
    if (entry.rating !== null) metadata.push({ label: 'Note', value: `★ ${entry.rating.toFixed(1)}` });
  }
  metadata.push({ label: 'Identifiant', value: entry.id });

  return (
    <div>
      <Link
        to="/catalog"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        Catalogue
      </Link>

      <section className="liquid-glass-panel overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
        <div
          className="h-24 sm:h-32"
          style={{
            background: `radial-gradient(circle at 15% 20%, ${entry.accent}55, transparent 55%), linear-gradient(120deg, ${entry.color}, rgba(11,18,32,0.4))`,
          }}
          aria-hidden="true"
        />
        <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="-mt-20 mx-auto w-full max-w-[230px] overflow-hidden rounded-2xl border border-white/15 bg-black/30 shadow-2xl sm:-mt-24 lg:mx-0">
            <div className="aspect-[3/4]">
              <CatalogCover entry={entry} className="h-full w-full" showTitle={false} />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SourcePill entry={entry} />
              {localGame?.favorite ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-[0.625rem] font-medium text-amber-100">
                  <Star className="h-3 w-3 fill-current" strokeWidth={1.8} aria-hidden="true" />
                  Favori de l’appareil
                </span>
              ) : null}
              {inProfileLibrary ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-white/[0.06] px-2 py-0.5 text-[0.625rem] font-medium text-ink-secondary">
                  <UserRound className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  Dans ta bibliothèque de profil
                </span>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
              {entry.title}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">{entry.tagline}</p>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-secondary">{entry.description}</p>

            <div className="mt-5 flex flex-wrap gap-2">
              {localGame ? (
                <>
                  <button
                    type="button"
                    onClick={launchLocal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                  >
                    <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    Lancer
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(localGame.id)}
                    aria-pressed={localGame.favorite}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
                  >
                    <Star
                      className={`h-4 w-4 ${localGame.favorite ? 'fill-current text-amber-200' : ''}`}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    {localGame.favorite ? 'Retirer des favoris de l’appareil' : 'Favori de l’appareil'}
                  </button>
                  <Link
                    to="/library"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
                  >
                    <Library className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    Ouvrir la bibliothèque
                  </Link>
                </>
              ) : (
                <Link
                  to="/downloads"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
                >
                  <HardDrive className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  Voir les téléchargements
                </Link>
              )}

              {snapshot && actor ? (
                <>
                  {!inProfileLibrary ? (
                    <button
                      type="button"
                      onClick={() => void addGameToLibrary(actor, entry.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-accent/20"
                    >
                      <PlusCircle className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                      Ajouter à ma bibliothèque de profil
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void toggleFavoriteGame(actor, entry.id)}
                    disabled={!inProfileLibrary}
                    aria-pressed={profileFavorite}
                    title={
                      inProfileLibrary
                        ? undefined
                        : 'Ajoute d’abord ce jeu à ta bibliothèque de profil.'
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Star
                      className={`h-4 w-4 ${profileFavorite ? 'fill-current text-amber-200' : ''}`}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    {profileFavorite
                      ? 'Retirer des favoris du profil'
                      : 'Ajouter aux favoris du profil'}
                  </button>
                </>
              ) : null}
            </div>

            <dl className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {metadata.map((item) => (
                <MetaItem key={item.label} label={item.label} value={item.value} />
              ))}
            </dl>
          </div>
        </div>
      </section>

      {entry.studioGame ? (
        <>
          <GameStatsPanel game={entry.studioGame} />
          <GameDlcSection game={entry.studioGame} />
        </>
      ) : null}

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">Autres jeux</h2>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            Tout le catalogue
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </div>
        {others.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-xs text-ink-muted">
            Aucun autre jeu n’est disponible dans le catalogue pour le moment.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {others.map((item) => (
              <Link
                key={item.id}
                to={`/catalog/${encodeURIComponent(item.id)}`}
                className="liquid-glass-panel group flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition-colors hover:bg-white/[0.07]"
              >
                <span className="block h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/25">
                  <CatalogCover entry={item} className="h-full w-full" showTitle={false} />
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-xs font-semibold text-ink-primary">{item.title}</span>
                  <span className="mt-0.5 block truncate text-[0.625rem] text-ink-muted">
                    {catalogSourceLabel(item)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
