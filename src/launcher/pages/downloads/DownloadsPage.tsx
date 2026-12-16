import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CloudDownload,
  FolderPlus,
  Gamepad2,
  Info,
  Library,
  Radar,
  Search,
  Server,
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
import { useLauncherStore } from '@/launcher/store';
import { useCatalogEntries } from '@/launcher/catalog/lookup';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';
import type { LocalGame, Platform } from '@/launcher/types';

const PAGE_SIZE = 10;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

function GameThumb({ game }: { game: LocalGame }) {
  return (
    <span className="block h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/25">
      <CoverImage
        src={game.coverUrl}
        alt={game.title}
        fallbackTitle={game.title}
        className="h-full w-full object-cover"
      />
    </span>
  );
}

export function DownloadsPage() {
  const games = useLauncherStore((state) => state.games);
  const entries = useCatalogEntries();
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const studioCount = useMemo(
    () => entries.filter((entry) => entry.source === 'studio').length,
    [entries],
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query]);

  const sorted = useMemo(
    () =>
      [...games].sort((left, right) => {
        const leftDate = new Date(left.lastLaunchedAt || left.addedAt).getTime();
        const rightDate = new Date(right.lastLaunchedAt || right.addedAt).getTime();
        return rightDate - leftDate;
      }),
    [games],
  );

  const filtered = useMemo(() => {
    const search = normalize(query.trim());
    if (!search) return sorted;
    return sorted.filter((game) =>
      normalize(`${game.title} ${platformLabel(game.platform)}`).includes(search),
    );
  }, [query, sorted]);

  const visible = filtered.slice(0, visibleCount);
  const totalPlaytime = games.reduce((sum, game) => sum + game.playtimeSeconds, 0);

  return (
    <div>
      <PageHeader
        title="Téléchargements"
        description="Les jeux de cet appareil sont installés manuellement ou détectés par le scan. Aucune file de téléchargement distante n’est simulée ici."
        actions={
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <Library className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Parcourir le catalogue
          </Link>
        }
      />

      {games.length > 0 ? <OnyxHint context="downloads" className="mb-4" /> : null}

      <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink-primary">
              <Gamepad2 className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Installés sur cet appareil
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              {games.length} jeu{games.length > 1 ? 'x' : ''} · {formatDuration(totalPlaytime)} cumulées
            </p>
          </div>
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Rechercher un jeu installé</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un jeu installé…"
              aria-label="Rechercher un jeu installé"
              className="w-full rounded-lg border border-white/12 bg-black/20 py-2 pl-8 pr-8 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              </button>
            ) : null}
          </label>
        </div>

        {games.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<CloudDownload className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
              title="Aucun jeu installé sur cet appareil"
              description="Ajoute un jeu depuis son fichier ou lance un scan pour détecter ceux qui sont déjà installés."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link
                    to="/add"
                    className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
                  >
                    Ajouter un jeu
                  </Link>
                  <Link
                    to="/known"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary"
                  >
                    <Radar className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    Scanner l’appareil
                  </Link>
                </div>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-xs text-ink-muted">
            Aucun jeu installé ne correspond à « {query.trim()} ».
          </p>
        ) : (
          <>
            <ul className="mt-4 space-y-2">
              {visible.map((game) => (
                <li key={game.id}>
                  <Link
                    to={`/catalog/${encodeURIComponent(game.id)}`}
                    className="group flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-black/15 p-2.5 transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                  >
                    <GameThumb game={game} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-semibold text-ink-primary sm:line-clamp-1">
                        {game.title}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] text-ink-muted">
                        <span className="rounded-md border border-white/12 bg-white/[0.04] px-1.5 py-0.5 text-[0.625rem] font-medium text-ink-secondary">
                          {platformLabel(game.platform)}
                        </span>
                        <span>{formatDuration(game.playtimeSeconds)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Dernier lancement : {formatRelativeDate(game.lastLaunchedAt).toLowerCase()}
                        </span>
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-[0.6875rem] text-ink-muted sm:inline">
                      Installé
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
            {visible.length < filtered.length ? (
              <div className="mt-4 flex flex-col items-center gap-1.5">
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
      </section>

      <section className="mt-5">
        <div className="liquid-glass-panel rounded-2xl border border-dashed border-white/14 bg-white/[0.025] p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-ink-secondary">
              <Server className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold tracking-tight text-ink-primary">
                File de téléchargement
              </h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-secondary">
                Aucun téléchargement distant n’est en cours dans cette version locale. Les builds publiés
                par les studios seront téléchargeables quand le serveur central sera connecté : aucune
                ligne fictive n’est ajoutée en attendant.
              </p>
              {studioCount > 0 ? (
                <p className="mt-2 text-[0.6875rem] text-ink-muted">
                  {studioCount} jeu{studioCount > 1 ? 'x' : ''} publié{studioCount > 1 ? 's' : ''} par
                  des studios {studioCount > 1 ? 'sont consultables' : 'est consultable'} dès maintenant
                  dans le catalogue.
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to="/catalog"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
                >
                  <Library className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Voir le catalogue
                </Link>
                <Link
                  to="/library"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
                >
                  <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Ma bibliothèque
                </Link>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[0.6875rem] leading-relaxed text-ink-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                Un téléchargement enregistré ne sera jamais présenté comme une installation sur cet
                appareil.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
