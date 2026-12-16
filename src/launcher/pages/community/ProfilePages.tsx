import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Gamepad2,
  Heart,
  ImagePlus,
  Library,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Star,
  Timer,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { PageHeader, EmptyState, formatDuration } from '@/launcher/components';
import {
  catalogMap,
  catalogSourceLabel,
  placeholderEntry,
  useCatalogEntries,
  type CatalogEntry,
} from '@/launcher/catalog/lookup';
import {
  AUTO_BADGES,
  BADGE_BY_ID,
  MANUAL_BADGES,
  badgeProgress,
  type BadgeDefinition,
} from '@/launcher/community/badges';
import { useCommunityStore } from '@/launcher/community/store';
import { compareLibraries } from '@/launcher/community/compare';
import type {
  ActivityEvent,
  OwnProfile,
  ProfilePrivacy,
  PublicProfile,
  SocialLink,
  Visibility,
} from '@/launcher/community/types';
import {
  AVATAR_SHAPES,
  BadgeCard,
  BadgeChip,
  ImageCropper,
  OnlineLabel,
  PRIVACY_LABELS,
  Pagination,
  PrivacyNote,
  ProfileAvatar,
  ProfileBanner,
  RoleChip,
  SearchInput,
  SectionCard,
  Tabs,
  formatMemberSince,
  matchesSearch,
  useAvatarShapeStore,
} from '@/launcher/community/ui';
import {
  ACCENT_PRESETS,
  BIO_MAX,
  DISPLAY_NAME_MAX,
  MAX_FAVORITE_GAMES,
  MAX_FEATURED_BADGES,
  MAX_SOCIALS,
  normalizeUsername,
  validateBio,
  validateDisplayName,
  validateSocials,
  validateUsername,
} from '@/launcher/community/validation';
import { useToastStore } from '@/stores/toastStore';
import type { Platform } from '@/launcher/types';
import { PLATFORM_LABELS } from '@/launcher/components';
import { ActivityList } from './ActivityRow';

/* -------------------------------------------------------------------------- */
/*  Chargement & onglets                                                      */
/* -------------------------------------------------------------------------- */

function useEnsureCommunity(): void {
  const loaded = useCommunityStore((state) => state.loaded);
  const loading = useCommunityStore((state) => state.loading);
  const load = useCommunityStore((state) => state.load);
  useEffect(() => {
    if (!loaded && !loading) void load();
  }, [loaded, loading, load]);
}

function useTabParam<T extends string>(allowed: readonly T[], fallback: T) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = allowed.includes(raw as T) ? (raw as T) : fallback;
  const setTab = (next: T) => {
    const nextParams = new URLSearchParams(params);
    if (next === fallback) nextParams.delete('tab');
    else nextParams.set('tab', next);
    setParams(nextParams, { replace: true });
  };
  return [tab, setTab] as const;
}

function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-ink-secondary">
      <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.8} aria-hidden="true" />
      <p className="text-xs">{label}</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Cartes de jeux (catalogue par identifiant)                                */
/* -------------------------------------------------------------------------- */

function GameCover({ entry, className = '' }: { entry: CatalogEntry; className?: string }) {
  if (entry.coverUrl) {
    return (
      <img
        src={entry.coverUrl}
        alt=""
        loading="lazy"
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex h-full w-full items-center justify-center text-lg font-semibold tracking-wide text-white ${className}`}
      style={{ background: `linear-gradient(135deg, ${entry.color}, ${entry.accent})` }}
    >
      {entry.logoInitial}
    </span>
  );
}

function GameLinkCard({ entry, subtitle }: { entry: CatalogEntry; subtitle?: string }) {
  const platformLabel = entry.platform
    ? PLATFORM_LABELS[entry.platform as Platform] ?? entry.platform
    : null;
  const caption =
    subtitle ??
    entry.studioName ??
    (platformLabel ? `${platformLabel} · Appareil` : catalogSourceLabel(entry));
  return (
    <Link
      to={`/catalog/${encodeURIComponent(entry.id)}`}
      className="liquid-glass-panel group flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition-colors hover:bg-white/[0.07] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="aspect-[3/4] w-full overflow-hidden bg-black/30">
        <GameCover entry={entry} className="transition-transform duration-300 group-hover:scale-[1.03]" />
      </div>
      <div className="min-w-0 p-2.5">
        <p className="line-clamp-2 text-xs font-semibold leading-snug text-ink-primary">{entry.title}</p>
        <p className="mt-0.5 truncate text-[0.625rem] text-ink-muted">{caption}</p>
      </div>
    </Link>
  );
}

function LibraryGameCard({
  entry,
  favorite,
  onToggleFavorite,
}: {
  entry: CatalogEntry;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  return (
    <div className="relative">
      <GameLinkCard
        entry={entry}
        subtitle={favorite ? 'Favori du profil' : 'Bibliothèque du profil'}
      />
      <button
        type="button"
        onClick={onToggleFavorite}
        aria-pressed={favorite}
        aria-label={
          favorite ? `Retirer ${entry.title} des favoris` : `Ajouter ${entry.title} aux favoris`
        }
        title={favorite ? 'Retirer des favoris' : 'Mettre en favori'}
        className={`absolute left-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
          favorite
            ? 'border-amber-300/50 bg-amber-300/25 text-amber-100'
            : 'border-white/15 bg-black/45 text-white/75 hover:bg-black/65 hover:text-white'
        }`}
      >
        <Star className={`h-4 w-4 ${favorite ? 'fill-current' : ''}`} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );
}

function GameGrid({ entries }: { entries: CatalogEntry[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {entries.map((entry) => (
        <GameLinkCard key={entry.id} entry={entry} />
      ))}
    </div>
  );
}

function StatBox({
  label,
  value,
  icon,
  isPrivate = false,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  isPrivate?: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/15 p-3">
      <div className="flex items-center justify-between gap-2 text-ink-muted">
        <span className="text-[0.625rem] font-semibold uppercase tracking-widest">{label}</span>
        <span className="text-ink-secondary" aria-hidden="true">
          {isPrivate ? <Lock className="h-3.5 w-3.5" strokeWidth={1.8} /> : icon}
        </span>
      </div>
      <p className={`mt-1.5 truncate text-lg font-semibold tracking-tight ${isPrivate ? 'text-ink-muted' : 'text-ink-primary'}`}>
        {isPrivate ? 'Privé' : value}
      </p>
    </div>
  );
}

function SocialLinks({ socials }: { socials: SocialLink[] }) {
  if (socials.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {socials.map((social) => (
        <a
          key={social.id}
          href={social.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[0.6875rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.09] hover:text-ink-primary"
        >
          <Link2 className="h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span className="truncate">{social.label}</span>
          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-60" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page profil personnel                                                     */
/* -------------------------------------------------------------------------- */

const OWN_TABS = ['apercu', 'bibliotheque', 'badges', 'activite', 'personnalisation'] as const;
type OwnTab = (typeof OWN_TABS)[number];

export function OwnProfilePage() {
  useEnsureCommunity();
  const snapshot = useCommunityStore((state) => state.snapshot);
  const loading = useCommunityStore((state) => state.loading);
  const error = useCommunityStore((state) => state.error);
  const [tab, setTab] = useTabParam<OwnTab>(OWN_TABS, 'apercu');
  const catalog = useCatalogEntries();
  const catalogById = useMemo(() => catalogMap(catalog), [catalog]);

  if (!snapshot) {
    if (loading || !error) return <LoadingBlock label="Chargement de ton profil…" />;
    return (
      <EmptyState
        title="Profil indisponible"
        description={error}
        action={
          <button
            type="button"
            onClick={() => void useCommunityStore.getState().load()}
            className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
          >
            Réessayer
          </button>
        }
      />
    );
  }

  const me = snapshot.me;
  const resolve = (id: string) => catalogById.get(id) ?? placeholderEntry(id);
  const ownEvents = snapshot.activity.filter((event) => event.profileId === me.id);
  const featuredAwards = me.badges.filter((award) => award.featured && !award.hidden);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mon profil"
        description="Ton identité communautaire, ta bibliothèque, tes badges et tes réglages de confidentialité."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/profile/${encodeURIComponent(me.username)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.09]"
            >
              <Eye className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Voir mon profil public
            </Link>
            <button
              type="button"
              onClick={() => setTab('personnalisation')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              Personnaliser
            </button>
          </div>
        }
      />

      <section className="liquid-glass-panel overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <ProfileBanner bannerUrl={me.bannerUrl} accent={me.accent} className="h-36 sm:h-48" />
        <div className="px-4 pb-4 sm:px-6 sm:pb-5">
          <div className="-mt-12 flex flex-col gap-3 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex min-w-0 items-end gap-3">
              <ProfileAvatar profile={me} size="2xl" className="drop-shadow-2xl" />
              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="truncate text-lg font-semibold tracking-tight text-ink-primary sm:text-xl">
                    {me.displayName}
                  </h1>
                  <RoleChip role={me.role} />
                </div>
                <p className="text-xs text-ink-muted">@{me.username}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <OnlineLabel online={true} />
                  <span className="text-[0.6875rem] text-ink-muted">
                    Membre depuis {formatMemberSince(me.createdAt)}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {featuredAwards.length > 0 ? (
                featuredAwards.slice(0, MAX_FEATURED_BADGES).map((award) => (
                  <BadgeChip key={award.badgeId} badgeId={award.badgeId} featured />
                ))
              ) : (
                <span className="text-[0.6875rem] text-ink-muted">
                  Mets en avant jusqu’à {MAX_FEATURED_BADGES} badges sur ton profil.
                </span>
              )}
            </div>
          </div>
          {me.bio ? (
            <p className="mt-3 max-w-3xl whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
              {me.bio}
            </p>
          ) : (
            <p className="mt-3 text-xs text-ink-muted">
              Aucune description pour le moment.{' '}
              <button
                type="button"
                onClick={() => setTab('personnalisation')}
                className="font-medium text-accent underline decoration-accent/40 underline-offset-4"
              >
                Ajouter une description
              </button>
            </p>
          )}
          {me.socials.length > 0 ? (
            <div className="mt-3">
              <SocialLinks socials={me.socials} />
            </div>
          ) : null}
        </div>
      </section>

      <Tabs<OwnTab>
        ariaLabel="Sections de mon profil"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'apercu', label: 'Aperçu' },
          { id: 'bibliotheque', label: 'Bibliothèque', count: me.libraryGameIds.length },
          { id: 'badges', label: 'Badges', count: me.badges.length },
          { id: 'activite', label: 'Activité', count: ownEvents.length },
          { id: 'personnalisation', label: 'Personnalisation' },
        ]}
      />

      {tab === 'apercu' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <SectionCard
              title="Jeux favoris"
              description={`${me.favoriteGameIds.length} / ${MAX_FAVORITE_GAMES} jeux mis en avant sur ton profil.`}
              actions={
                <button
                  type="button"
                  onClick={() => setTab('bibliotheque')}
                  className="text-[0.6875rem] font-medium text-accent hover:underline"
                >
                  Gérer mes favoris
                </button>
              }
            >
              {me.favoriteGameIds.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-6 text-center text-xs text-ink-muted">
                  Aucun favori pour le moment. Choisis jusqu’à {MAX_FAVORITE_GAMES} jeux dans ta
                  bibliothèque pour les mettre en avant.
                </p>
              ) : (
                <GameGrid entries={me.favoriteGameIds.map(resolve)} />
              )}
            </SectionCard>

            <SectionCard
              title="Badges mis en avant"
              description="Les badges choisis apparaissent en tête de ton profil public."
              actions={
                <button
                  type="button"
                  onClick={() => setTab('badges')}
                  className="text-[0.6875rem] font-medium text-accent hover:underline"
                >
                  Gérer mes badges
                </button>
              }
            >
              {featuredAwards.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Aucun badge mis en avant. Ouvre l’onglet Badges pour en sélectionner.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {featuredAwards.map((award) => {
                    const definition = BADGE_BY_ID[award.badgeId];
                    return definition ? (
                      <BadgeCard key={award.badgeId} definition={definition} award={award} />
                    ) : null;
                  })}
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Aperçu de la bibliothèque"
              description={`${me.libraryGameIds.length} jeu(x) dans ta bibliothèque de profil.`}
              actions={
                <button
                  type="button"
                  onClick={() => setTab('bibliotheque')}
                  className="text-[0.6875rem] font-medium text-accent hover:underline"
                >
                  Toute la bibliothèque
                </button>
              }
            >
              {me.libraryGameIds.length === 0 ? (
                <p className="text-xs text-ink-muted">Ta bibliothèque de profil est vide.</p>
              ) : (
                <GameGrid entries={me.libraryGameIds.slice(0, 5).map(resolve)} />
              )}
            </SectionCard>
          </div>

          <div className="min-w-0 space-y-4">
            <SectionCard title="Statistiques">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink-primary">
                  Niveau {me.stats.level}
                </p>
                <p className="text-[0.6875rem] text-ink-muted">
                  {me.stats.xp} XP · {me.stats.xp % 500} / 500
                </p>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-label="Progression vers le niveau suivant"
                aria-valuemin={0}
                aria-valuemax={500}
                aria-valuenow={me.stats.xp % 500}
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500"
                  style={{ width: `${Math.round(((me.stats.xp % 500) / 500) * 100)}%` }}
                />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                {[
                  ['Jeux', String(me.stats.libraryCount)],
                  ['Favoris', String(me.stats.favoriteCount)],
                  ['Temps de jeu', formatDuration(me.stats.totalPlaytimeSeconds)],
                  ['Jeux lancés', String(me.stats.launchedGames)],
                  ['Amis', String(me.stats.friendsCount)],
                  [
                    'Ancienneté',
                    `${me.stats.accountAgeDays} jour${me.stats.accountAgeDays > 1 ? 's' : ''}`,
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-white/10 bg-black/15 px-2.5 py-2">
                    <dt className="text-[0.625rem] uppercase tracking-wide text-ink-muted">{label}</dt>
                    <dd className="mt-0.5 truncate font-semibold text-ink-primary">{value}</dd>
                  </div>
                ))}
              </dl>
            </SectionCard>

            <SectionCard
              title="Activité récente"
              actions={
                <button
                  type="button"
                  onClick={() => setTab('activite')}
                  className="text-[0.6875rem] font-medium text-accent hover:underline"
                >
                  Tout voir
                </button>
              }
            >
              <ActivityList
                events={ownEvents.slice(0, 5)}
                emptyLabel="Aucune activité enregistrée pour le moment."
                gameTitleFor={(gameId) => resolve(gameId).title}
              />
            </SectionCard>
          </div>
        </div>
      ) : null}

      {tab === 'bibliotheque' ? <OwnLibraryTab me={me} resolve={resolve} /> : null}

      {tab === 'badges' ? <OwnBadgesTab me={me} /> : null}

      {tab === 'activite' ? (
        <SectionCard
          title="Mon activité"
          description="Tes ajouts de jeux, badges obtenus et nouvelles amitiés. Seule la partie autorisée par ta confidentialité est visible par les autres."
        >
          <OwnActivityList events={ownEvents} resolve={resolve} />
        </SectionCard>
      ) : null}

      {tab === 'personnalisation' ? <ProfileEditor me={me} /> : null}
    </div>
  );
}

function OwnActivityList({
  events,
  resolve,
}: {
  events: ActivityEvent[];
  resolve: (id: string) => CatalogEntry;
}) {
  const [limit, setLimit] = useState(15);
  return (
    <>
      <ActivityList
        events={events.slice(0, limit)}
        emptyLabel="Aucune activité enregistrée pour le moment."
        gameTitleFor={(gameId) => resolve(gameId).title}
      />
      {events.length > limit ? (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={() => setLimit((value) => value + 15)}
            className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            Afficher plus ({events.length - limit} restants)
          </button>
        </div>
      ) : null}
    </>
  );
}

function OwnLibraryTab({
  me,
  resolve,
}: {
  me: OwnProfile;
  resolve: (id: string) => CatalogEntry;
}) {
  const actor = useCommunityStore((state) => state.actor) ?? '';
  const toggleFavoriteGame = useCommunityStore((state) => state.toggleFavoriteGame);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const favorites = new Set(me.favoriteGameIds);
  const entries = me.libraryGameIds.map(resolve);
  const filtered = entries.filter((entry) =>
    matchesSearch(`${entry.title} ${entry.studioName ?? ''} ${entry.category ?? ''}`, query),
  );
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <SectionCard
      title="Ma bibliothèque de profil"
      description={`Les jeux de cet appareil rejoignent automatiquement ta bibliothèque. Tu peux aussi ajouter des jeux publiés depuis le catalogue. Favoris : ${me.favoriteGameIds.length} / ${MAX_FAVORITE_GAMES}.`}
      actions={
        <>
          <Link
            to="/catalog"
            className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            Parcourir le catalogue
          </Link>
          <Link
            to="/library"
            className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            Ma bibliothèque locale
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPage(0);
          }}
          placeholder="Rechercher dans ma bibliothèque…"
          label="Rechercher dans ma bibliothèque de profil"
          className="w-full sm:max-w-sm"
        />
        <span className="text-[0.6875rem] text-ink-muted">
          {filtered.length} jeu(x) affiché(s) sur {entries.length}
        </span>
      </div>
      {entries.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="Bibliothèque de profil vide"
            description="Ajoute un jeu à l’appareil ou choisis un jeu publié dans le catalogue."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/add" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
                  Ajouter un jeu
                </Link>
                <Link to="/catalog" className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary">
                  Ouvrir le catalogue
                </Link>
              </div>
            }
          />
        </div>
      ) : visible.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/12 px-3 py-6 text-center text-xs text-ink-muted">
          Aucun jeu ne correspond à « {query} ».
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((entry) => (
              <LibraryGameCard
                key={entry.id}
                entry={entry}
                favorite={favorites.has(entry.id)}
                onToggleFavorite={() => void toggleFavoriteGame(actor, entry.id)}
              />
            ))}
          </div>
          <Pagination page={safePage} pageCount={pageCount} onChange={setPage} />
        </>
      )}
      {favorites.size > 0 ? (
        <p className="mt-3 flex items-center gap-1.5 text-[0.6875rem] text-ink-muted">
          <Star className="h-3 w-3 fill-current text-amber-200" strokeWidth={1.8} aria-hidden="true" />
          Les jeux favoris sont mis en avant sur ton profil public et dans l’aperçu.
        </p>
      ) : null}
    </SectionCard>
  );
}

function progressLabel(badge: BadgeDefinition, progress: { current: number; target: number }): string {
  if (badge.id.startsWith('heures-')) {
    return `${formatDuration(progress.current)} / ${formatDuration(progress.target)}`;
  }
  if (badge.id.startsWith('anciennete-')) {
    return `${progress.current} / ${progress.target} jours`;
  }
  return `${progress.current} / ${progress.target}`;
}

function OwnBadgesTab({ me }: { me: OwnProfile }) {
  const actor = useCommunityStore((state) => state.actor) ?? '';
  const setFeaturedBadges = useCommunityStore((state) => state.setFeaturedBadges);
  const setBadgeHidden = useCommunityStore((state) => state.setBadgeHidden);
  const pushToast = useToastStore((state) => state.pushToast);
  const earned = new Map(me.badges.map((award) => [award.badgeId, award]));
  const metrics = {
    accountAgeDays: me.stats.accountAgeDays,
    libraryCount: me.stats.libraryCount,
    launchedGames: me.stats.launchedGames,
    playtimeSeconds: me.stats.totalPlaytimeSeconds,
    favoriteCount: me.stats.favoriteCount,
    friendCount: me.stats.friendsCount,
    profileComplete: me.bio.trim().length > 0 && Boolean(me.avatarUrl) && Boolean(me.bannerUrl),
  };
  const lockedAuto = AUTO_BADGES.filter((badge) => !earned.has(badge.id));
  const lockedManual = MANUAL_BADGES.filter((badge) => !earned.has(badge.id));

  const toggleFeatured = async (badgeId: string) => {
    const current = me.featuredBadgeIds;
    const has = current.includes(badgeId);
    if (!has && current.length >= MAX_FEATURED_BADGES) {
      pushToast({
        tone: 'info',
        title: 'Limite atteinte',
        description: `${MAX_FEATURED_BADGES} badges mis en avant au maximum. Retire-en un d’abord.`,
      });
      return;
    }
    await setFeaturedBadges(
      actor,
      has ? current.filter((id) => id !== badgeId) : [...current, badgeId],
    );
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Mes badges obtenus"
        description={`Mets en avant jusqu’à ${MAX_FEATURED_BADGES} badges (${me.featuredBadgeIds.length} sélectionné(s)). Un badge masqué n’apparaît jamais sur ton profil public.`}
        actions={
          me.role === 'super-admin' ? (
            <Link
              to="/admin/badges"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-amber-100 hover:bg-amber-300/15"
            >
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Administration des badges
            </Link>
          ) : null
        }
      >
        {me.badges.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-6 text-center text-xs text-ink-muted">
            Aucun badge pour le moment. Consulte les conditions ci-dessous : tes badges sont
            attribués automatiquement dès qu’elles sont remplies.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {me.badges.map((award) => {
              const definition = BADGE_BY_ID[award.badgeId];
              if (!definition) return null;
              return (
                <BadgeCard
                  key={award.badgeId}
                  definition={definition}
                  award={award}
                  actions={
                    <>
                      <button
                        type="button"
                        disabled={award.hidden}
                        onClick={() => void toggleFeatured(award.badgeId)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[0.625rem] font-medium transition-colors disabled:opacity-40 ${
                          award.featured
                            ? 'border-amber-300/40 bg-amber-300/15 text-amber-100 hover:bg-amber-300/20'
                            : 'border-white/12 bg-white/[0.04] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary'
                        }`}
                      >
                        <Star
                          className={`h-3 w-3 ${award.featured ? 'fill-current' : ''}`}
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        {award.featured ? 'Retirer de la vitrine' : 'Mettre en avant'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void setBadgeHidden(actor, award.badgeId, !award.hidden)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1 text-[0.625rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                      >
                        {award.hidden ? (
                          <Eye className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                        )}
                        {award.hidden ? 'Afficher' : 'Masquer'}
                      </button>
                    </>
                  }
                />
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Badges à débloquer"
        description="Ces badges automatiques sont attribués par le moteur dès que leur condition est remplie."
      >
        {lockedAuto.length === 0 ? (
          <p className="text-xs text-ink-muted">Tous les badges automatiques sont déjà obtenus.</p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {lockedAuto.map((definition) => {
              const progress = badgeProgress(definition, metrics);
              return (
                <BadgeCard
                  key={definition.id}
                  definition={definition}
                  locked
                  progress={
                    progress
                      ? { ...progress, label: progressLabel(definition, progress) }
                      : null
                  }
                />
              );
            })}
          </div>
        )}
      </SectionCard>

      {lockedManual.length > 0 ? (
        <SectionCard
          title="Distinctions de l’administration"
          description="Ces badges ne s’obtiennent pas automatiquement : seul un super administrateur autorisé peut les attribuer."
        >
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {lockedManual.map((definition) => (
              <BadgeCard key={definition.id} definition={definition} locked />
            ))}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Éditeur de profil                                                         */
/* -------------------------------------------------------------------------- */

const INPUT_CLASS =
  'w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60';
const LABEL_CLASS = 'mb-1 block text-[0.6875rem] font-medium text-ink-secondary';

const PRIVACY_FIELDS: { key: keyof ProfilePrivacy; label: string; hint: string }[] = [
  {
    key: 'library',
    label: 'Bibliothèque de jeux',
    hint: 'Contrôle la visibilité de tes jeux, favoris et de la comparaison en commun.',
  },
  {
    key: 'activity',
    label: 'Activité récente',
    hint: 'Contrôle les événements affichés dans le flux communautaire.',
  },
  { key: 'badges', label: 'Badges', hint: 'Contrôle la visibilité de tes badges sur ton profil.' },
  {
    key: 'playtime',
    label: 'Temps de jeu et niveau',
    hint: 'Contrôle le temps de jeu, les jeux lancés, l’XP et le niveau.',
  },
  { key: 'friends', label: 'Liste d’amis', hint: 'Contrôle le nombre d’amis affiché sur ton profil.' },
];

function ProfileEditor({ me }: { me: OwnProfile }) {
  const actor = useCommunityStore((state) => state.actor) ?? '';
  const updateProfile = useCommunityStore((state) => state.updateProfile);
  const shape = useAvatarShapeStore((state) => state.shape);
  const setShape = useAvatarShapeStore((state) => state.setShape);
  const [displayName, setDisplayName] = useState(me.displayName);
  const [username, setUsername] = useState(me.username);
  const [bio, setBio] = useState(me.bio);
  const [accent, setAccent] = useState(me.accent);
  const [socials, setSocials] = useState<SocialLink[]>(me.socials);
  const [privacy, setPrivacy] = useState<ProfilePrivacy>(me.privacy);
  const [hideStatus, setHideStatus] = useState(me.hideStatus);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [cropper, setCropper] = useState<'avatar' | 'banner' | null>(null);
  const [busyImage, setBusyImage] = useState(false);

  const reset = () => {
    setDisplayName(me.displayName);
    setUsername(me.username);
    setBio(me.bio);
    setAccent(me.accent);
    setSocials(me.socials);
    setPrivacy(me.privacy);
    setHideStatus(me.hideStatus);
    setError(null);
  };

  const applyImage = async (kind: 'avatar' | 'banner', dataUrl: string) => {
    setBusyImage(true);
    setError(null);
    try {
      const ok = await updateProfile(
        actor,
        kind === 'avatar' ? { avatarUrl: dataUrl } : { bannerUrl: dataUrl },
      );
      if (!ok) setError('Modification de l’image impossible.');
    } finally {
      setBusyImage(false);
    }
  };

  const removeImage = async (kind: 'avatar' | 'banner') => {
    setBusyImage(true);
    setError(null);
    try {
      const ok = await updateProfile(actor, kind === 'avatar' ? { avatarUrl: '' } : { bannerUrl: '' });
      if (!ok) setError('Suppression de l’image impossible.');
    } finally {
      setBusyImage(false);
    }
  };

  const save = async () => {
    setError(null);
    const cleanUsername = normalizeUsername(username);
    const cleanSocials = socials
      .map((social) => ({ ...social, label: social.label.trim(), url: social.url.trim() }))
      .filter((social) => social.label.length > 0 || social.url.length > 0);
    const validation =
      validateDisplayName(displayName) ??
      validateUsername(cleanUsername) ??
      validateBio(bio) ??
      validateSocials(cleanSocials);
    if (validation) {
      setError(validation);
      return;
    }
    setSaving(true);
    try {
      const ok = await updateProfile(actor, {
        displayName: displayName.trim(),
        username: cleanUsername,
        bio: bio.trim(),
        accent,
        socials: cleanSocials,
        privacy,
        hideStatus,
      });
      if (ok) {
        setUsername(cleanUsername);
        setSocials(cleanSocials);
      } else {
        setError('Enregistrement impossible. Vérifie les champs et réessaie.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Photos et apparence"
        description="PNG, JPEG ou WebP · 6 Mo maximum avant recadrage. L’avatar est recadré en 512 × 512 et la bannière en 1200 × 450."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-white/10 bg-black/15 p-3">
            <p className="text-xs font-semibold text-ink-primary">Photo de profil</p>
            <div className="flex flex-wrap items-center gap-3">
              <ProfileAvatar profile={{ ...me, avatarUrl: me.avatarUrl }} size="xl" />
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={busyImage}
                  onClick={() => setCropper('avatar')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  {me.avatarUrl ? 'Modifier la photo' : 'Ajouter une photo'}
                </button>
                {me.avatarUrl ? (
                  <button
                    type="button"
                    disabled={busyImage}
                    onClick={() => void removeImage('avatar')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Supprimer la photo
                  </button>
                ) : null}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[0.6875rem] font-medium text-ink-secondary">
                Forme d’affichage de l’avatar
              </p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Forme d’affichage de l’avatar">
                {AVATAR_SHAPES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={shape === option.id}
                    onClick={() => setShape(option.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors ${
                      shape === option.id
                        ? 'border-accent/60 bg-accent/15 text-ink-primary'
                        : 'border-white/12 bg-white/[0.04] text-ink-secondary hover:bg-white/[0.08]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-black/15 p-3">
            <p className="text-xs font-semibold text-ink-primary">Bannière</p>
            <ProfileBanner
              bannerUrl={me.bannerUrl}
              accent={me.accent}
              className="h-28 w-full rounded-xl border border-white/10 sm:h-32"
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={busyImage}
                onClick={() => setCropper('banner')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast disabled:opacity-50"
              >
                <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                {me.bannerUrl ? 'Modifier la bannière' : 'Ajouter une bannière'}
              </button>
              {me.bannerUrl ? (
                <button
                  type="button"
                  disabled={busyImage}
                  onClick={() => void removeImage('banner')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Supprimer la bannière
                </button>
              ) : null}
            </div>
            <p className="text-[0.625rem] text-ink-muted">
              Sans bannière, un dégradé dérivé de ta couleur d’accent est utilisé.
            </p>
          </div>
        </div>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Identité" description="Ton pseudo unique et ton pseudo d’affichage sont deux champs distincts.">
          <div className="space-y-3">
            <label className="block">
              <span className={LABEL_CLASS}>Pseudo d’affichage</span>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={DISPLAY_NAME_MAX}
                className={INPUT_CLASS}
                placeholder="Nom visible sur ton profil"
                aria-label="Pseudo d’affichage"
              />
              <span className="mt-1 block text-[0.625rem] text-ink-muted">
                1 à {DISPLAY_NAME_MAX} caractères, libre et modifiable à tout moment. {displayName.trim().length}/{DISPLAY_NAME_MAX}
              </span>
            </label>
            <label className="block">
              <span className={LABEL_CLASS}>Pseudo unique</span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-ink-muted">@</span>
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value.toLowerCase())}
                  maxLength={24}
                  className={INPUT_CLASS}
                  placeholder="pseudo_unique"
                  aria-label="Pseudo unique"
                  aria-describedby="username-help"
                />
              </div>
              <span id="username-help" className="mt-1 block text-[0.625rem] leading-relaxed text-ink-muted">
                2 à 24 caractères : lettres minuscules, chiffres, point, tiret ou underscore. Unique
                et utilisé pour la recherche et les demandes d’amis. Le changer ne supprime ni tes
                amis, ni tes badges, ni ta bibliothèque.
              </span>
            </label>
            <label className="block">
              <span className={LABEL_CLASS}>Description personnelle</span>
              <textarea
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                rows={4}
                maxLength={BIO_MAX}
                className={`${INPUT_CLASS} resize-y`}
                placeholder="Parle de tes jeux préférés, de ton style de jeu…"
                aria-label="Description personnelle"
              />
              <span className="mt-1 block text-right text-[0.625rem] text-ink-muted">
                {bio.length}/{BIO_MAX}
              </span>
            </label>
            <div>
              <p className={LABEL_CLASS}>Couleur d’accent</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-label={`Couleur ${preset}`}
                    aria-pressed={accent.toLowerCase() === preset}
                    onClick={() => setAccent(preset)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${
                      accent.toLowerCase() === preset ? 'border-white' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: preset }}
                  />
                ))}
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(accent) ? accent : '#6ea8ff'}
                  onChange={(event) => setAccent(event.target.value)}
                  aria-label="Couleur d’accent personnalisée"
                  className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent p-0.5"
                />
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Liens sociaux" description={`Liens facultatifs (${MAX_SOCIALS} maximum), adresses http:// ou https:// uniquement.`}>
          <div className="space-y-2">
            {socials.length === 0 ? (
              <p className="text-xs text-ink-muted">Aucun lien pour le moment.</p>
            ) : (
              socials.map((social, index) => (
                <div key={social.id} className="grid gap-1.5 rounded-lg border border-white/10 bg-black/15 p-2 sm:grid-cols-[130px_minmax(0,1fr)_auto]">
                  <input
                    value={social.label}
                    onChange={(event) =>
                      setSocials((items) =>
                        items.map((item) =>
                          item.id === social.id ? { ...item, label: event.target.value } : item,
                        ),
                      )
                    }
                    maxLength={24}
                    placeholder="Libellé (ex. Discord)"
                    aria-label={`Libellé du lien ${index + 1}`}
                    className={INPUT_CLASS}
                  />
                  <input
                    value={social.url}
                    onChange={(event) =>
                      setSocials((items) =>
                        items.map((item) =>
                          item.id === social.id ? { ...item, url: event.target.value } : item,
                        ),
                      )
                    }
                    maxLength={300}
                    placeholder="https://…"
                    aria-label={`Adresse du lien ${index + 1}`}
                    className={INPUT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => setSocials((items) => items.filter((item) => item.id !== social.id))}
                    aria-label={`Supprimer le lien ${index + 1}`}
                    className="inline-flex h-8 w-8 items-center justify-center justify-self-end rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary sm:justify-self-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
            <button
              type="button"
              disabled={socials.length >= MAX_SOCIALS}
              onClick={() =>
                setSocials((items) => [
                  ...items,
                  { id: `lien-${Date.now()}-${items.length}`, label: '', url: '' },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.08] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              Ajouter un lien
            </button>
          </div>
        </SectionCard>

        <SectionCard
          title="Confidentialité"
          description="Chaque réglage est vérifié côté backend avant d’être appliqué. Les données masquées ne sont jamais envoyées aux autres profils."
          className="lg:col-span-2"
        >
          <div className="grid gap-2 md:grid-cols-2">
            {PRIVACY_FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/15 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-ink-primary">{field.label}</span>
                  <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-ink-muted">
                    {field.hint}
                  </span>
                </span>
                <select
                  value={privacy[field.key]}
                  onChange={(event) =>
                    setPrivacy((current) => ({
                      ...current,
                      [field.key]: event.target.value as Visibility,
                    }))
                  }
                  aria-label={`Visibilité : ${field.label}`}
                  className="w-full shrink-0 rounded-lg border border-white/14 bg-black/30 px-2.5 py-1.5 text-[0.6875rem] text-ink-primary outline-none focus:border-accent/60 sm:w-40"
                >
                  {(Object.keys(PRIVACY_LABELS) as Visibility[]).map((visibility) => (
                    <option key={visibility} value={visibility}>
                      {PRIVACY_LABELS[visibility]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/15 p-3 md:col-span-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-primary">Masquer mon statut en ligne</p>
                <p className="mt-0.5 text-[0.625rem] leading-relaxed text-ink-muted">
                  Lorsque cette option est active, les autres voient « Statut masqué » au lieu de
                  En ligne ou Hors ligne.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hideStatus}
                aria-label="Masquer mon statut en ligne"
                onClick={() => setHideStatus((value) => !value)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  hideStatus ? 'border-accent/60 bg-accent/70' : 'border-white/15 bg-white/[0.08]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    hideStatus ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </SectionCard>
      </div>

      {error ? (
        <p className="flex items-center gap-2 rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-white/12 bg-base/85 p-3 backdrop-blur-xl">
        <button
          type="button"
          disabled={saving}
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Réinitialiser
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Save className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
          )}
          Enregistrer les modifications
        </button>
      </div>

      <ImageCropper
        open={cropper !== null}
        kind={cropper ?? 'avatar'}
        onClose={() => setCropper(null)}
        onApply={(dataUrl) => {
          if (cropper) void applyImage(cropper, dataUrl);
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page profil public                                                        */
/* -------------------------------------------------------------------------- */

const PUBLIC_TABS = ['apercu', 'common', 'bibliotheque', 'badges', 'activite'] as const;
type PublicTab = (typeof PUBLIC_TABS)[number];

function canView(visibility: Visibility, relation: PublicProfile['friendship']): boolean {
  if (visibility === 'public') return true;
  if (visibility === 'friends') return relation === 'friends';
  return false;
}

export function PublicProfilePage() {
  useEnsureCommunity();
  const params = useParams<{ username: string }>();
  const navigate = useNavigate();
  const snapshot = useCommunityStore((state) => state.snapshot);
  const actor = useCommunityStore((state) => state.actor);
  const loading = useCommunityStore((state) => state.loading);
  const friendRequest = useCommunityStore((state) => state.friendRequest);
  const friendRespond = useCommunityStore((state) => state.friendRespond);
  const friendCancel = useCommunityStore((state) => state.friendCancel);
  const friendRemove = useCommunityStore((state) => state.friendRemove);
  const [tab, setTab] = useTabParam<PublicTab>(PUBLIC_TABS, 'apercu');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const catalog = useCatalogEntries();
  const catalogById = useMemo(() => catalogMap(catalog), [catalog]);
  const requestedUsername = decodeURIComponent(params.username ?? '').toLowerCase();
  const me = snapshot?.me ?? null;
  const profile = snapshot?.profiles.find((item) => item.username.toLowerCase() === requestedUsername) ?? null;
  const isOwnUsername = Boolean(me && me.username.toLowerCase() === requestedUsername);

  if (!snapshot) {
    if (loading) return <LoadingBlock label="Chargement du profil…" />;
    return (
      <EmptyState
        title="Profil indisponible"
        description="Le profil communautaire n’a pas pu être chargé."
        action={
          <Link to="/community" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
            Retour à la communauté
          </Link>
        }
      />
    );
  }

  if (isOwnUsername) return <Navigate to="/profile" replace />;

  if (!profile) {
    return (
      <div className="space-y-4">
        <Link to="/community" className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Retour à la communauté
        </Link>
        <EmptyState
          title="Profil introuvable"
          description={`Aucun profil ne correspond au pseudo unique @${requestedUsername}. Vérifie l’orthographe ou lance une recherche dans la communauté.`}
          action={
            <Link to="/community" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
              Rechercher un joueur
            </Link>
          }
        />
      </div>
    );
  }

  const resolve = (id: string) => catalogById.get(id) ?? placeholderEntry(id);
  const ownLibrary = me?.libraryGameIds ?? [];
  const otherLibrary = profile.libraryGameIds;
  const comparison = compareLibraries(ownLibrary, otherLibrary);
  const commonIds = comparison.visible ? comparison.common : [];
  const mineOnlyIds = comparison.visible ? comparison.mineOnly : [];
  const theirsOnlyIds = comparison.visible ? comparison.theirsOnly : [];
  const profileEvents = snapshot.activity.filter((event) => event.profileId === profile.id);
  const activityViewable = canView(profile.privacy.activity, profile.friendship);
  const featuredBadges = (profile.badges ?? []).filter((award) => award.featured).slice(0, MAX_FEATURED_BADGES);

  const runAction = async (action: () => Promise<boolean>) => {
    if (!actor) return;
    setBusyAction(true);
    try {
      await action();
    } finally {
      setBusyAction(false);
    }
  };

  const stats: { label: string; value: string; icon: ReactNode; isPrivate: boolean }[] = [
    {
      label: 'Jeux',
      value: String(profile.stats.libraryCount ?? 0),
      icon: <Library className="h-3.5 w-3.5" strokeWidth={1.8} />,
      isPrivate: profile.stats.libraryCount === null,
    },
    {
      label: 'Temps de jeu',
      value: formatDuration(profile.stats.totalPlaytimeSeconds ?? 0),
      icon: <Timer className="h-3.5 w-3.5" strokeWidth={1.8} />,
      isPrivate: profile.stats.totalPlaytimeSeconds === null,
    },
    {
      label: 'Niveau',
      value: profile.stats.level !== null ? `Niveau ${profile.stats.level}` : '',
      icon: <Award className="h-3.5 w-3.5" strokeWidth={1.8} />,
      isPrivate: profile.stats.level === null,
    },
    {
      label: 'Amis',
      value: String(profile.stats.friendsCount ?? 0),
      icon: <Users className="h-3.5 w-3.5" strokeWidth={1.8} />,
      isPrivate: profile.stats.friendsCount === null,
    },
    {
      label: 'Favoris',
      value: String(profile.stats.favoriteCount ?? 0),
      icon: <Heart className="h-3.5 w-3.5" strokeWidth={1.8} />,
      isPrivate: profile.stats.favoriteCount === null,
    },
    {
      label: 'Ancienneté',
      value: `${profile.stats.accountAgeDays} jour${profile.stats.accountAgeDays > 1 ? 's' : ''}`,
      icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.8} />,
      isPrivate: false,
    },
  ];

  return (
    <div className="space-y-5">
      <Link to="/community" className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        Retour à la communauté
      </Link>

      <section className="liquid-glass-panel overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <ProfileBanner bannerUrl={profile.bannerUrl} accent={profile.accent} className="h-36 sm:h-48" />
        <div className="px-4 pb-4 sm:px-6 sm:pb-5">
          <div className="-mt-12 flex flex-col gap-3 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex min-w-0 items-end gap-3">
              <ProfileAvatar profile={profile} size="2xl" className="drop-shadow-2xl" />
              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="truncate text-lg font-semibold tracking-tight text-ink-primary sm:text-xl">
                    {profile.displayName}
                  </h1>
                  <RoleChip role={profile.role} />
                </div>
                <p className="text-xs text-ink-muted">@{profile.username}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <OnlineLabel online={profile.online} />
                  <span className="text-[0.6875rem] text-ink-muted">
                    Membre depuis {formatMemberSince(profile.createdAt)}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {profile.friendship === 'none' ? (
                <button
                  type="button"
                  disabled={busyAction || !actor}
                  onClick={() => void runAction(() => friendRequest(actor!, profile.id))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <UserPlus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                  Ajouter en ami
                </button>
              ) : null}
              {profile.friendship === 'outgoing' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-secondary">
                    <Clock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Demande envoyée
                  </span>
                  <button
                    type="button"
                    disabled={busyAction || !actor}
                    onClick={() => void runAction(() => friendCancel(actor!, profile.id))}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    Annuler
                  </button>
                </>
              ) : null}
              {profile.friendship === 'incoming' ? (
                <>
                  <button
                    type="button"
                    disabled={busyAction || !actor}
                    onClick={() => void runAction(() => friendRespond(actor!, profile.id, true))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    Accepter la demande
                  </button>
                  <button
                    type="button"
                    disabled={busyAction || !actor}
                    onClick={() => void runAction(() => friendRespond(actor!, profile.id, false))}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    Refuser
                  </button>
                </>
              ) : null}
              {profile.friendship === 'friends' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-xs font-medium text-emerald-100">
                    <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    Ami(e)
                  </span>
                  <button
                    type="button"
                    disabled={busyAction || !actor}
                    onClick={() => setConfirmRemove(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    <UserMinus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Retirer des amis
                  </button>
                </>
              ) : null}
            </div>
          </div>
          {profile.bio ? (
            <p className="mt-3 max-w-3xl whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
              {profile.bio}
            </p>
          ) : (
            <p className="mt-3 text-xs text-ink-muted">Aucune description renseignée.</p>
          )}
          {featuredBadges.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Badges mis en avant">
              {featuredBadges.map((award) => (
                <BadgeChip key={award.badgeId} badgeId={award.badgeId} featured />
              ))}
            </div>
          ) : null}
          {profile.socials.length > 0 ? (
            <div className="mt-3">
              <SocialLinks socials={profile.socials} />
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat) => (
          <StatBox key={stat.label} {...stat} />
        ))}
      </div>

      <Tabs<PublicTab>
        ariaLabel={`Sections du profil de ${profile.displayName}`}
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'apercu', label: 'Aperçu' },
          {
            id: 'common',
            label: 'Jeux en commun',
            count: otherLibrary ? commonIds.length : undefined,
          },
          {
            id: 'bibliotheque',
            label: 'Bibliothèque',
            count: otherLibrary ? otherLibrary.length : undefined,
          },
          { id: 'badges', label: 'Badges', count: profile.badges?.length },
          { id: 'activite', label: 'Activité' },
        ]}
      />

      {tab === 'apercu' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-4">
            <SectionCard
              title="Jeux en commun"
              description="Les jeux que vous possédez tous les deux, comparés par identifiant unique."
              actions={
                otherLibrary && commonIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setTab('common')}
                    className="text-[0.6875rem] font-medium text-accent hover:underline"
                  >
                    Voir les {commonIds.length} jeux en commun
                  </button>
                ) : null
              }
            >
              {otherLibrary === null ? (
                <PrivacyNote privacy={profile.privacy.library} resource="library" friendship={profile.friendship} />
              ) : commonIds.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-6 text-center text-xs text-ink-muted">
                  Aucun jeu en commun pour le moment.
                </p>
              ) : (
                <GameGrid entries={commonIds.slice(0, 5).map(resolve)} />
              )}
            </SectionCard>

            <SectionCard
              title="Favoris"
              actions={
                otherLibrary && otherLibrary.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setTab('bibliotheque')}
                    className="text-[0.6875rem] font-medium text-accent hover:underline"
                  >
                    Toute la bibliothèque
                  </button>
                ) : null
              }
            >
              {otherLibrary === null ? (
                <p className="text-xs text-ink-muted">
                  Les favoris sont masqués en même temps que la bibliothèque.
                </p>
              ) : (profile.favoriteGameIds ?? []).length === 0 ? (
                <p className="text-xs text-ink-muted">Aucun favori affiché.</p>
              ) : (
                <GameGrid entries={(profile.favoriteGameIds ?? []).slice(0, 5).map(resolve)} />
              )}
            </SectionCard>
          </div>
          <div className="min-w-0 space-y-4">
            <SectionCard title="Activité récente">
              <ActivityList
                events={profileEvents.slice(0, 5)}
                emptyLabel={
                  activityViewable
                    ? 'Aucune activité récente à afficher.'
                    : 'Cette activité est réservée aux amis ou privée.'
                }
                gameTitleFor={(gameId) => resolve(gameId).title}
              />
              {profileEvents.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setTab('activite')}
                  className="mt-2 text-[0.6875rem] font-medium text-accent hover:underline"
                >
                  Toute l’activité
                </button>
              ) : null}
            </SectionCard>
            <SectionCard title="Confidentialité du profil">
              <ul className="space-y-1.5 text-[0.6875rem] text-ink-secondary">
                <li className="flex items-center justify-between gap-2">
                  <span>Bibliothèque</span>
                  <span className="text-ink-muted">{PRIVACY_LABELS[profile.privacy.library]}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>Activité</span>
                  <span className="text-ink-muted">{PRIVACY_LABELS[profile.privacy.activity]}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>Badges</span>
                  <span className="text-ink-muted">{PRIVACY_LABELS[profile.privacy.badges]}</span>
                </li>
              </ul>
            </SectionCard>
          </div>
        </div>
      ) : null}

      {tab === 'common' ? (
        otherLibrary === null ? (
          <SectionCard title="Jeux en commun">
            <PrivacyNote privacy={profile.privacy.library} resource="library" friendship={profile.friendship} />
          </SectionCard>
        ) : (
          <CommonGamesPanel
            profile={profile}
            commonIds={commonIds}
            mineOnlyIds={mineOnlyIds}
            theirsOnlyIds={theirsOnlyIds}
            ownTotal={ownLibrary.length}
            resolve={resolve}
            onOpenLibrary={() => navigate('/library')}
          />
        )
      ) : null}

      {tab === 'bibliotheque' ? (
        <SectionCard
          title={`Bibliothèque de ${profile.displayName}`}
          description={
            otherLibrary
              ? `${otherLibrary.length} jeu(x) visible(s) selon ses paramètres de confidentialité.`
              : undefined
          }
          actions={
            otherLibrary && otherLibrary.length > 0 ? (
              <button
                type="button"
                onClick={() => setTab('common')}
                className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.08]"
              >
                Comparer avec ma bibliothèque
              </button>
            ) : null
          }
        >
          {otherLibrary === null ? (
            <PrivacyNote privacy={profile.privacy.library} resource="library" friendship={profile.friendship} />
          ) : (
            <PublicLibraryList
              ids={otherLibrary}
              favoriteIds={profile.favoriteGameIds ?? []}
              resolve={resolve}
            />
          )}
        </SectionCard>
      ) : null}

      {tab === 'badges' ? (
        <SectionCard
          title="Badges"
          description={
            profile.badges
              ? `${profile.badges.length} badge(s) visible(s). Les badges masqués par ${profile.displayName} n’apparaissent jamais ici.`
              : undefined
          }
        >
          {profile.badges === null ? (
            <PrivacyNote privacy={profile.privacy.badges} resource="badges" friendship={profile.friendship} />
          ) : profile.badges.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-6 text-center text-xs text-ink-muted">
              Aucun badge public pour le moment.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {profile.badges.map((award) => {
                const definition = BADGE_BY_ID[award.badgeId];
                return definition ? <BadgeCard key={award.badgeId} definition={definition} award={award} /> : null;
              })}
            </div>
          )}
        </SectionCard>
      ) : null}

      {tab === 'activite' ? (
        <SectionCard
          title="Activité"
          description="Seuls les événements autorisés par la confidentialité de ce profil sont affichés."
        >
          {!activityViewable && profileEvents.length === 0 ? (
            <PrivacyNote privacy={profile.privacy.activity} resource="activity" friendship={profile.friendship} />
          ) : (
            <ActivityList
              events={profileEvents}
              emptyLabel="Aucune activité visible pour le moment."
              gameTitleFor={(gameId) => resolve(gameId).title}
            />
          )}
        </SectionCard>
      ) : null}

      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => {
          if (actor) void runAction(() => friendRemove(actor, profile.id));
          setConfirmRemove(false);
        }}
        title={`Retirer ${profile.displayName} de tes amis ?`}
        description="Vous ne verrez plus les sections réservées aux amis de son profil. Tu pourras renvoyer une demande plus tard."
        confirmLabel="Retirer"
        destructive
      />
    </div>
  );
}

function CommonGamesPanel({
  profile,
  commonIds,
  mineOnlyIds,
  theirsOnlyIds,
  ownTotal,
  resolve,
  onOpenLibrary,
}: {
  profile: PublicProfile;
  commonIds: string[];
  mineOnlyIds: string[];
  theirsOnlyIds: string[];
  ownTotal: number;
  resolve: (id: string) => CatalogEntry;
  onOpenLibrary: () => void;
}) {
  const [filter, setFilter] = useState<'common' | 'mine' | 'theirs'>('common');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 12;
  const sourceIds = filter === 'common' ? commonIds : filter === 'mine' ? mineOnlyIds : theirsOnlyIds;
  const entries = sourceIds
    .map(resolve)
    .filter((entry) => matchesSearch(`${entry.title} ${entry.studioName ?? ''}`, query));
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = entries.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const filters: { id: typeof filter; label: string; count: number }[] = [
    { id: 'common', label: 'En commun', count: commonIds.length },
    { id: 'mine', label: 'Uniquement chez moi', count: mineOnlyIds.length },
    { id: 'theirs', label: `Uniquement chez ${profile.displayName}`, count: theirsOnlyIds.length },
  ];
  const emptyLabels: Record<typeof filter, string> = {
    common: 'Aucun jeu en commun pour le moment.',
    mine: 'Tu ne possèdes aucun jeu en plus de sa bibliothèque visible.',
    theirs: `${profile.displayName} ne possède aucun jeu en plus des tiens dans sa bibliothèque visible.`,
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatBox label="Ma bibliothèque" value={`${ownTotal} jeu(x)`} icon={<Library className="h-3.5 w-3.5" strokeWidth={1.8} />} />
        <StatBox
          label={`Bibliothèque de ${profile.displayName}`}
          value={`${profile.stats.libraryCount ?? sourceIds.length} jeu(x)`}
          icon={<Library className="h-3.5 w-3.5" strokeWidth={1.8} />}
        />
        <div className="rounded-xl border border-accent/30 bg-accent/[0.08] p-3">
          <div className="flex items-center justify-between gap-2 text-accent">
            <span className="text-[0.625rem] font-semibold uppercase tracking-widest">Jeux en commun</span>
            <Gamepad2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-semibold tracking-tight text-ink-primary">
            {commonIds.length} jeu(x)
          </p>
        </div>
      </div>

      <SectionCard
        title="Comparer les bibliothèques"
        description={`Comparaison par identifiants uniques de jeux. Seuls les jeux rendus visibles par ${profile.displayName} sont pris en compte ; ses jeux privés ne sont jamais révélés.`}
        actions={
          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            Ma bibliothèque
            <ArrowRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtres de comparaison">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              onClick={() => {
                setFilter(item.id);
                setPage(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors ${
                filter === item.id
                  ? 'border-accent/60 bg-accent/15 text-ink-primary'
                  : 'border-white/12 bg-white/[0.04] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary'
              }`}
            >
              {item.label}
              <span className="rounded-full border border-white/10 bg-black/20 px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                {item.count}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(0);
            }}
            placeholder="Rechercher un jeu…"
            label="Rechercher dans la comparaison"
            className="w-full sm:max-w-xs"
          />
          <span className="text-[0.6875rem] text-ink-muted">{entries.length} jeu(x)</span>
        </div>
        {visible.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/12 px-3 py-8 text-center text-xs text-ink-muted">
            {query.trim() ? `Aucun jeu ne correspond à « ${query} ».` : emptyLabels[filter]}
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((entry) => (
              <GameLinkCard
                key={entry.id}
                entry={entry}
                subtitle={
                  filter === 'common'
                    ? 'En commun'
                    : filter === 'mine'
                      ? 'Uniquement chez moi'
                      : `Chez ${profile.displayName}`
                }
              />
            ))}
          </div>
        )}
        <Pagination page={safePage} pageCount={pageCount} onChange={setPage} />
      </SectionCard>
    </div>
  );
}

function PublicLibraryList({
  ids,
  favoriteIds,
  resolve,
}: {
  ids: string[];
  favoriteIds: string[];
  resolve: (id: string) => CatalogEntry;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 12;
  const favorites = new Set(favoriteIds);
  const favoriteEntries = favoriteIds.map(resolve);
  const entries = ids.map(resolve).filter((entry) => matchesSearch(`${entry.title} ${entry.studioName ?? ''}`, query));
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = entries.slice(safePage * pageSize, (safePage + 1) * pageSize);
  return (
    <div className="space-y-4">
      {favoriteEntries.length > 0 ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold text-ink-primary">Favoris</h3>
          <GameGrid entries={favoriteEntries} />
        </div>
      ) : null}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(0);
            }}
            placeholder="Rechercher dans sa bibliothèque…"
            label="Rechercher dans la bibliothèque du profil"
            className="w-full sm:max-w-xs"
          />
          <span className="text-[0.6875rem] text-ink-muted">{entries.length} jeu(x)</span>
        </div>
        {visible.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/12 px-3 py-8 text-center text-xs text-ink-muted">
            {ids.length === 0 ? 'Cette bibliothèque est vide.' : `Aucun jeu ne correspond à « ${query} ».`}
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((entry) => (
              <GameLinkCard
                key={entry.id}
                entry={entry}
                subtitle={favorites.has(entry.id) ? 'Favori du profil' : 'Bibliothèque du profil'}
              />
            ))}
          </div>
        )}
        <Pagination page={safePage} pageCount={pageCount} onChange={setPage} />
      </div>
    </div>
  );
}
