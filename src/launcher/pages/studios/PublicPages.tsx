import { useMemo, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Download,
  ExternalLink,
  Factory,
  Flag,
  FlaskConical,
  Gamepad2,
  Globe2,
  Medal,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { EmptyState, PageHeader } from '@/launcher/components';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useStudiosStore } from '@/launcher/studios/store';
import {
  aggregateStats,
  COLLABORATION_LABELS,
  formatBytes,
  formatDate,
  formatNumber,
  gameRating,
  levelProgress,
  publishedGames,
  relativeTime,
  roleLabel,
  studioScore,
} from '@/launcher/studios/model';
import { STUDIO_ROLES } from '@/launcher/studios/permissions';
import type {
  BugSeverity,
  OfferCollaboration,
  Studio,
  StudioGame,
} from '@/launcher/studios/types';
import { useToastStore } from '@/stores/toastStore';
import { GameStatsPanel } from '@/launcher/platform/GameStatsPanel';
import { GameDlcSection } from '@/launcher/platform/GameDlcSection';
import {
  BadgeCollection,
  BadgePill,
  EditorBadge,
  Field,
  GameCover,
  GameStatusPill,
  GhostButton,
  LevelMeter,
  Metric,
  Panel,
  Pill,
  PrimaryButton,
  SectionHeading,
  SecurityBadge,
  Stars,
  StudioBanner,
  StudioLogo,
  StudioNotice,
  Tabs,
  inputClass,
  selectClass,
  useActiveStudio,
  useRunStudioAction,
  useStudioActor,
} from './components';

const LOCAL_NOTE =
  'Les studios et les jeux affichés ici sont des données de démonstration locales. Le serveur central fournira les vrais comptes, les fichiers et la distribution.';

function useUnread() {
  const actor = useStudioActor();
  const notifications = useStudiosStore((state) => state.notifications);
  const normalized = actor.pseudo.trim().toLowerCase();
  return (scope: { studioId?: string; admin?: boolean }) =>
    notifications.filter((item) => {
      if (scope.admin && !item.admin) return false;
      if (scope.studioId && item.studioId !== scope.studioId) return false;
      return !item.readBy.some((pseudo) => pseudo.trim().toLowerCase() === normalized);
    }).length;
}

export function StudiosLayout() {
  const actor = useStudioActor();
  const { studio } = useActiveStudio();
  const unread = useUnread();
  const studioCount = studio ? unread({ studioId: studio.id }) : 0;
  const adminCount = actor.isAdmin ? unread({ admin: true }) : 0;
  const tabs = [
    { to: '/studios', label: 'Découvrir', icon: Building2, end: true, count: 0 },
    { to: '/studios/recruitment', label: 'Recrutement', icon: BriefcaseBusiness, count: 0 },
    { to: '/studios/rankings', label: 'Classements', icon: Trophy, count: 0 },
    { to: '/studios/manage', label: 'Mon studio', icon: Factory, count: studioCount },
    ...(actor.isAdmin
      ? [{ to: '/studios/admin', label: 'Super Admin', icon: ShieldCheck, count: adminCount }]
      : []),
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            Développement & édition
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Studios de jeux</h1>
            <EditorBadge />
          </div>
        </div>
        <Pill tone="warning">
          <Globe2 className="h-3 w-3" aria-hidden="true" /> Aperçu local · démonstration
        </Pill>
      </div>

      <StudioNotice compact />

      <nav
        aria-label="Sections des studios"
        className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/15 p-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-white/[0.11] text-ink-primary'
                    : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              {tab.label}
              {tab.count > 0 ? (
                <span className="rounded-full bg-amber-300/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
                  {tab.count}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>

      <Outlet />
    </div>
  );
}

function StudioCard({ studio, games }: { studio: Studio; games: StudioGame[] }) {
  const stats = aggregateStats(games);
  const level = levelProgress(studio.xp);
  return (
    <Link
      to={`/studios/${studio.slug}`}
      className="group liquid-glass-panel flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition-colors hover:border-white/25 hover:bg-white/[0.05]"
    >
      <StudioBanner color={studio.color} accent={studio.accent} style={studio.bannerStyle} className="h-24">
        <span className="absolute right-2 top-2 rounded-full border border-white/20 bg-black/30 px-2 py-0.5 text-[9px] font-semibold text-white/90 backdrop-blur">
          Niv. {level.level} · {level.name}
        </span>
      </StudioBanner>
      <div className="relative z-10 -mt-6 w-fit px-3.5">
        <StudioLogo initial={studio.logoInitial} color={studio.color} accent={studio.accent} size="md" />
      </div>
      <div className="flex flex-1 flex-col px-3.5 pb-3.5 pt-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-sm font-semibold text-ink-primary">{studio.name}</h3>
          <ArrowRight
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink-primary"
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </div>
        <p className="mt-0.5 line-clamp-2 min-h-[2rem] text-[11px] leading-relaxed text-ink-secondary">
          {studio.tagline || studio.description}
        </p>
        {studio.badges.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {studio.badges.slice(0, 1).map((award) => (
              <BadgePill key={award.badgeId} badgeId={award.badgeId} compact />
            ))}
            {studio.badges.length > 1 ? (
              <span className="text-[10px] text-ink-muted">+{studio.badges.length - 1}</span>
            ) : null}
          </div>
        ) : null}
        <div className="mt-auto grid grid-cols-3 gap-1.5 pt-3 text-[10px]">
          <span className="rounded-lg border border-white/8 bg-black/15 px-1.5 py-1 text-ink-secondary">
            <strong className="block text-xs text-ink-primary">{stats.published.length}</strong>
            jeu(x)
          </span>
          <span className="rounded-lg border border-white/8 bg-black/15 px-1.5 py-1 text-ink-secondary">
            <strong className="block text-xs text-ink-primary">{formatNumber(stats.downloads)}</strong>
            téléch.
          </span>
          <span className="rounded-lg border border-white/8 bg-black/15 px-1.5 py-1 text-ink-secondary">
            <strong className="block text-xs text-ink-primary">{formatNumber(stats.players)}</strong>
            joueurs
          </span>
        </div>
      </div>
    </Link>
  );
}

type DiscoverFilter = 'all' | 'popular' | 'new' | 'active' | 'recommended';
type DiscoverSort = 'score' | 'downloads' | 'growth' | 'new' | 'name';

export function StudioDiscoverPage() {
  const studios = useStudiosStore((state) => state.studios);
  const games = useStudiosStore((state) => state.games);
  const activity = useStudiosStore((state) => state.activity);
  const [filter, setFilter] = useState<DiscoverFilter>('all');
  const [sort, setSort] = useState<DiscoverSort>('score');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const now = Date.now();
    const list = studios
      .filter((studio) => studio.status === 'active')
      .map((studio) => {
        const studioGames = games.filter((game) => game.studioId === studio.id);
        const stats = aggregateStats(studioGames);
        const score = studioScore(studio, studioGames);
        const latest = activity
          .filter((entry) => entry.studioId === studio.id)
          .reduce((max, entry) => Math.max(max, new Date(entry.at).getTime()), 0);
        return { studio, games: studioGames, stats, score, latest, created: new Date(studio.createdAt).getTime() };
      })
      .filter((row) => row.stats.published.length > 0 || row.score > 0 || row.studio.members.length > 0);
    if (filter === 'new') {
      const recent = list.filter((row) => now - row.created <= 120 * 86_400_000);
      if (recent.length > 0) return recent;
    }
    if (filter === 'active') {
      const active = list.filter((row) => now - row.latest <= 21 * 86_400_000);
      if (active.length > 0) return active;
    }
    return list;
  }, [activity, filter, games, studios]);

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return rows
      .filter((row) =>
        search
          ? `${row.studio.name} ${row.studio.tagline} ${row.studio.description}`.toLowerCase().includes(search)
          : true,
      )
      .sort((a, b) => {
        if (filter === 'popular' || sort === 'downloads') return b.stats.downloads - a.stats.downloads;
        if (filter === 'recommended') return b.score - a.score;
        if (filter === 'new' || sort === 'new') return b.created - a.created;
        if (filter === 'active') return b.latest - a.latest;
        if (sort === 'growth') return b.studio.metrics.growthPercent - a.studio.metrics.growthPercent;
        if (sort === 'name') return a.studio.name.localeCompare(b.studio.name);
        return b.score - a.score;
      });
  }, [filter, query, rows, sort]);

  const featured = useMemo(
    () =>
      [...studios]
        .filter((studio) => studio.status === 'active')
        .sort((a, b) => studioScore(b, games.filter((game) => game.studioId === b.id)) - studioScore(a, games.filter((game) => game.studioId === a.id)))
        .slice(0, 2),
    [games, studios],
  );

  const filters: { id: DiscoverFilter; label: string }[] = [
    { id: 'all', label: 'Tous' },
    { id: 'popular', label: 'Populaires' },
    { id: 'recommended', label: 'Recommandés' },
    { id: 'new', label: 'Récemment créés' },
    { id: 'active', label: 'Actifs' },
  ];

  return (
    <div>
      <PageHeader
        title="Découvrir les studios"
        description="Des équipes indépendantes, leurs jeux validés et leurs coulisses. Tous les studios publics du launcher."
        actions={
          <Link
            to="/studios/manage"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast"
          >
            <Factory className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Mon studio
          </Link>
        }
      />

      {featured.length > 0 ? (
        <div className="mb-6 grid gap-3 lg:grid-cols-2">
          {featured.map((studio) => {
            const studioGames = games.filter((game) => game.studioId === studio.id);
            const stats = aggregateStats(studioGames);
            const level = levelProgress(studio.xp);
            return (
              <Link
                key={studio.id}
                to={`/studios/${studio.slug}`}
                className="group relative overflow-hidden rounded-2xl border border-white/14"
              >
                <StudioBanner color={studio.color} accent={studio.accent} style={studio.bannerStyle} className="h-44">
                  <div className="relative flex h-full flex-col justify-between p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Pill tone="gold">
                        <Sparkles className="h-3 w-3" aria-hidden="true" /> À la une
                      </Pill>
                      <span className="rounded-full border border-white/20 bg-black/30 px-2 py-0.5 text-[10px] text-white/90 backdrop-blur">
                        Niveau {level.level} · {level.name}
                      </span>
                    </div>
                    <div className="flex items-end gap-3">
                      <StudioLogo initial={studio.logoInitial} color={studio.color} accent={studio.accent} size="lg" />
                      <div className="min-w-0">
                        <p className="truncate text-xl font-semibold tracking-tight text-white drop-shadow-md">
                          {studio.name}
                        </p>
                        <p className="line-clamp-2 text-[11px] text-white/80">{studio.tagline}</p>
                        <p className="mt-1 text-[10px] text-white/65">
                          {stats.published.length} jeu(x) · {formatNumber(stats.downloads)} téléchargements ·{' '}
                          {formatNumber(stats.activePlayers)} joueurs actifs
                        </p>
                      </div>
                    </div>
                  </div>
                </StudioBanner>
              </Link>
            );
          })}
        </div>
      ) : null}

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher un studio…"
          className={`${inputClass} flex-1`}
          aria-label="Rechercher un studio"
        />
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as DiscoverSort)}
          className={selectClass}
          aria-label="Trier les studios"
        >
          <option value="score">Recommandation</option>
          <option value="downloads">Téléchargements</option>
          <option value="growth">Progression</option>
          <option value="new">Plus récents</option>
          <option value="name">Nom</option>
        </select>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              filter === item.id
                ? 'border-accent/40 bg-accent/15 text-accent'
                : 'border-white/12 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.07]'
            }`}
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto self-center text-[10px] text-ink-muted">
          {visible.length} studio(x)
        </span>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
          title="Aucun studio trouvé"
          description="Essaie une autre recherche ou retire le filtre."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((row) => (
            <StudioCard key={row.studio.id} studio={row.studio} games={row.games} />
          ))}
        </div>
      )}

      <p className="mt-5 text-[10px] leading-relaxed text-ink-muted">{LOCAL_NOTE}</p>
    </div>
  );
}

function PublicGameCard({
  game,
  onDetails,
  onBug,
}: {
  game: StudioGame;
  onDetails: () => void;
  onBug: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <GameCover game={game} className="h-28" />
      <div className="p-2.5">
        <div className="flex items-start justify-between gap-1.5">
          <p className="truncate text-xs font-semibold text-ink-primary">{game.name}</p>
          <span className="shrink-0 text-[9px] text-ink-muted">v{game.version}</span>
        </div>
        <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">{game.tagline}</p>
        <div className="mt-1.5 flex items-center justify-between gap-1">
          <Stars rating={game.rating} count={game.ratingCount} />
          <span className="text-[9px] text-ink-muted">{formatNumber(game.downloads)} téléch.</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            onClick={onDetails}
            className="flex-1 rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            Voir la fiche
          </button>
          <button
            type="button"
            onClick={onBug}
            className="rounded-md border border-white/12 px-2 py-1 text-[10px] text-ink-secondary hover:bg-white/[0.06]"
            title="Signaler un bug"
            aria-label={`Signaler un bug sur ${game.name}`}
          >
            <Flag className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

function BetaTesterPanel({ games }: { games: StudioGame[] }) {
  const actor = useStudioActor();
  const addBetaFeedback = useStudiosStore((state) => state.addBetaFeedback);
  const run = useRunStudioAction();
  const [bodies, setBodies] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [kinds, setKinds] = useState<Record<string, 'feedback' | 'bug'>>({});
  const pseudo = actor.pseudo.trim().toLowerCase();
  const betas = games.filter((game) =>
    game.beta?.testers.some((tester) => tester.pseudo.trim().toLowerCase() === pseudo),
  );
  if (!pseudo || betas.length === 0) return null;

  return (
    <Panel className="p-4">
      <SectionHeading
        title="Bêta privée"
        description="Tu fais partie des testeurs invités. Les builds bêta restent privés et ne sont jamais distribués comme des versions officielles."
        icon={<FlaskConical className="h-4 w-4" strokeWidth={1.8} />}
      />
      <div className="space-y-3">
        {betas.map((game) => {
          const beta = game.beta;
          if (!beta) return null;
          const body = bodies[game.id] ?? '';
          const rating = ratings[game.id] ?? 4;
          const kind = kinds[game.id] ?? 'feedback';
          return (
            <div key={game.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink-primary">{game.name} · bêta {beta.version}</p>
                  <p className="mt-0.5 text-[10px] text-ink-muted">
                    {beta.build.name} · {formatBytes(beta.build.sizeBytes)} · accès privé
                  </p>
                </div>
                <Pill tone="info">Testeur invité</Pill>
              </div>
              {beta.feedback.length > 0 ? (
                <div className="mt-2 space-y-1">
                  {beta.feedback.slice(0, 3).map((item) => (
                    <p key={item.id} className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1 text-[10px] text-ink-secondary">
                      <span className="font-medium text-ink-primary">@{item.pseudo}</span> · {item.rating}/5 · {item.body}
                    </p>
                  ))}
                </div>
              ) : null}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  run(() => {
                    addBetaFeedback(actor.pseudo, game.id, { kind, body, rating });
                    setBodies((current) => ({ ...current, [game.id]: '' }));
                  }, 'Retour bêta envoyé');
                }}
                className="mt-2 flex flex-wrap gap-1.5"
              >
                <select
                  value={kind}
                  onChange={(event) =>
                    setKinds((current) => ({ ...current, [game.id]: event.target.value as 'feedback' | 'bug' }))
                  }
                  className={selectClass}
                  aria-label={`Type de retour pour ${game.name}`}
                >
                  <option value="feedback">Retour</option>
                  <option value="bug">Bug</option>
                </select>
                <input
                  value={body}
                  onChange={(event) => setBodies((current) => ({ ...current, [game.id]: event.target.value }))}
                  placeholder="Ton retour sur cette bêta…"
                  className={`${inputClass} min-w-40 flex-1`}
                  aria-label={`Retour sur ${game.name}`}
                />
                <select
                  value={rating}
                  onChange={(event) =>
                    setRatings((current) => ({ ...current, [game.id]: Number(event.target.value) }))
                  }
                  className={selectClass}
                  aria-label={`Note pour ${game.name}`}
                >
                  {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}/5</option>)}
                </select>
                <GhostButton type="submit" disabled={!body.trim()}>Envoyer</GhostButton>
              </form>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function CandidateInbox() {
  const actor = useStudioActor();
  const applications = useStudiosStore((state) => state.applications);
  const offers = useStudiosStore((state) => state.offers);
  const studios = useStudiosStore((state) => state.studios);
  const channels = useStudiosStore((state) => state.channels);
  const messages = useStudiosStore((state) => state.messages);
  const pseudo = actor.pseudo.trim().toLowerCase();
  const mine = applications.filter((application) => application.pseudo.trim().toLowerCase() === pseudo);
  if (!pseudo || mine.length === 0) return null;

  return (
    <Panel className="mt-4 p-4">
      <SectionHeading
        title="Mes candidatures"
        description="Suis tes candidatures et lis les messages envoyés par les studios."
        icon={<BriefcaseBusiness className="h-4 w-4" strokeWidth={1.8} />}
      />
      <div className="space-y-2">
        {mine.map((application) => {
          const offer = offers.find((item) => item.id === application.offerId);
          const studio = studios.find((item) => item.id === application.studioId);
          // Un studio peut contacter le candidat depuis plusieurs comptes : on
          // garde le fil direct avec le message le plus récent.
          const channel = channels
            .filter(
              (item) =>
                item.studioId === application.studioId &&
                item.kind === 'direct' &&
                item.memberPseudos.some((member) => member.trim().toLowerCase() === pseudo),
            )
            .map((item) => ({
              channel: item,
              lastAt: messages.filter((message) => message.channelId === item.id).at(-1)?.at ?? '',
            }))
            .sort((left, right) => right.lastAt.localeCompare(left.lastAt))[0]?.channel;
          const thread = channel
            ? messages.filter((message) => message.channelId === channel.id).slice(-3)
            : [];
          return (
            <div key={application.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink-primary">{offer?.title ?? 'Offre supprimée'}</p>
                  <p className="text-[10px] text-ink-muted">{studio?.name ?? 'Studio'} · envoyée {relativeTime(application.at)}</p>
                </div>
                <Pill tone={application.status === 'accepted' ? 'success' : application.status === 'rejected' ? 'danger' : application.status === 'contacted' ? 'info' : 'warning'}>
                  {application.status === 'accepted' ? 'Acceptée' : application.status === 'rejected' ? 'Refusée' : application.status === 'contacted' ? 'Contacté' : 'Nouvelle'}
                </Pill>
              </div>
              {thread.length > 0 ? (
                <div className="mt-2 space-y-1">
                  {thread.map((message) => (
                    <p key={message.id} className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1 text-[10px] text-ink-secondary">
                      <span className="font-medium text-ink-primary">@{message.author}</span> · {message.body}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[10px] text-ink-muted">Aucun message pour le moment.</p>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function StudioPublicPage() {
  const { slug } = useParams<{ slug: string }>();
  const studios = useStudiosStore((state) => state.studios);
  const games = useStudiosStore((state) => state.games);
  const offers = useStudiosStore((state) => state.offers);
  const levels = useStudiosStore((state) => state.levels);
  const studio = studios.find((item) => item.slug === slug);
  const [details, setDetails] = useState<StudioGame | null>(null);
  const [bugGame, setBugGame] = useState<StudioGame | null>(null);

  if (!studio) {
    return (
      <EmptyState
        icon={<Building2 className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
        title="Studio introuvable"
        description="Ce studio n’existe pas ou n’est plus public."
        action={
          <Link to="/studios" className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast">
            Retour aux studios
          </Link>
        }
      />
    );
  }

  const studioGames = games.filter((game) => game.studioId === studio.id);
  const publicGames = publishedGames(studioGames);
  const stats = aggregateStats(studioGames);
  const level = levelProgress(studio.xp);
  const openOffers = offers.filter((offer) => offer.studioId === studio.id && offer.status === 'open');

  return (
    <div className="space-y-4">
      <Link
        to="/studios"
        className="inline-flex items-center gap-1 text-[11px] text-ink-secondary hover:text-ink-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        Tous les studios
      </Link>

      <Panel className="overflow-hidden">
        <StudioBanner color={studio.color} accent={studio.accent} style={studio.bannerStyle} className="h-40 sm:h-48">
          <div className="relative flex h-full flex-col justify-end p-4 sm:p-5">
            <div className="flex flex-wrap items-end gap-3">
              <StudioLogo initial={studio.logoInitial} color={studio.color} accent={studio.accent} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-white drop-shadow-md sm:text-3xl">
                    {studio.name}
                  </h1>
                  {studio.status === 'suspended' ? <Pill tone="danger">Studio suspendu</Pill> : null}
                </div>
                <p className="mt-0.5 max-w-2xl text-xs text-white/85">{studio.tagline}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-white/70">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" aria-hidden="true" /> Créé le {formatDate(studio.createdAt)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" aria-hidden="true" /> {studio.members.length} membre(s)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Gamepad2 className="h-3 w-3" aria-hidden="true" /> {stats.published.length} jeu(x) publié(s)
                  </span>
                </p>
              </div>
            </div>
          </div>
        </StudioBanner>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="w-full max-w-sm">
              <LevelMeter xp={studio.xp} levels={levels} compact />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {openOffers.length > 0 ? (
                <Link
                  to="/studios/recruitment"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-contrast"
                >
                  <BriefcaseBusiness className="h-3 w-3" aria-hidden="true" />
                  {openOffers.length} offre(s) ouverte(s)
                </Link>
              ) : null}
              {studio.socials.website ? (
                <a
                  href={studio.socials.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.06]"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" /> Site
                </a>
              ) : null}
              {studio.socials.discord ? (
                <span className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-muted">
                  Discord · {studio.socials.discord}
                </span>
              ) : null}
              {studio.socials.x ? (
                <span className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-muted">
                  X · {studio.socials.x}
                </span>
              ) : null}
            </div>
          </div>
          <p className="max-w-3xl whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
            {studio.description}
          </p>
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Metric label="Téléchargements" value={formatNumber(stats.downloads)} icon={<Download className="h-4 w-4" />} />
        <Metric label="Joueurs uniques" value={formatNumber(stats.players)} icon={<Users className="h-4 w-4" />} />
        <Metric label="Joueurs actifs" value={formatNumber(stats.activePlayers)} icon={<TrendingUp className="h-4 w-4" />} />
        <Metric
          label="Évaluation"
          value={stats.rating > 0 ? `${stats.rating.toFixed(1)} / 5` : '—'}
          detail={`${formatNumber(stats.ratingCount)} avis`}
          icon={<Star className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel className="p-4">
          <SectionHeading
            title="Jeux publiés"
            description="Seuls les jeux validés par le Super Admin sont visibles ici."
            icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.8} />}
          />
          {publicGames.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-xs text-ink-muted">
              Aucun jeu publié pour le moment. Les soumissions en attente restent privées.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {publicGames.map((game) => (
                <PublicGameCard
                  key={game.id}
                  game={game}
                  onDetails={() => setDetails(game)}
                  onBug={() => setBugGame(game)}
                />
              ))}
            </div>
          )}

          {openOffers.length > 0 ? (
            <div className="mt-5">
              <SectionHeading
                title="Le studio recrute"
                icon={<BriefcaseBusiness className="h-4 w-4" strokeWidth={1.8} />}
                actions={
                  <Link to="/studios/recruitment" className="text-[10px] text-ink-secondary hover:text-ink-primary">
                    Toutes les offres
                  </Link>
                }
              />
              <div className="space-y-2">
                {openOffers.map((offer) => (
                  <div key={offer.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-ink-primary">{offer.title}</p>
                        <p className="mt-0.5 text-[10px] text-ink-muted">
                          {roleLabel(offer.role)} · {COLLABORATION_LABELS[offer.collaboration]} · {offer.places} place(s)
                        </p>
                      </div>
                      <Link
                        to="/studios/recruitment"
                        className="rounded-lg border border-white/14 px-2.5 py-1 text-[10px] font-medium text-ink-primary hover:bg-white/[0.06]"
                      >
                        Candidater
                      </Link>
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-secondary">{offer.description}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Panel>

        <div className="space-y-4">
          <Panel className="p-4">
            <SectionHeading title="Récompenses" icon={<Award className="h-4 w-4" strokeWidth={1.8} />} />
            <BadgeCollection badges={studio.badges} />
            <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-ink-muted">
              <span className="rounded-lg border border-white/10 bg-black/15 p-2">
                <strong className="block text-xs text-ink-primary">{formatNumber(studio.metrics.followers)}</strong>
                abonnés
              </span>
              <span className="rounded-lg border border-white/10 bg-black/15 p-2">
                <strong className="block text-xs text-ink-primary">+{studio.metrics.growthPercent} %</strong>
                progression
              </span>
            </div>
          </Panel>

          <Panel className="p-4">
            <SectionHeading
              title="L’équipe"
              description={`${studio.members.length} membre(s) public(s).`}
              icon={<Users className="h-4 w-4" strokeWidth={1.8} />}
            />
            <div className="space-y-2">
              {studio.members.map((member) => (
                <div key={member.pseudo} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/15 p-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[10px] font-semibold text-ink-primary">
                    {member.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink-primary">{member.displayName}</p>
                    <p className="text-[10px] text-ink-muted">
                      {roleLabel(member.role)} · {member.title}
                    </p>
                    {member.skills.length > 0 ? (
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-secondary">
                        {member.skills.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-4">
            <SectionHeading title="Présentation" icon={<Globe2 className="h-4 w-4" strokeWidth={1.8} />} />
            <dl className="space-y-1.5 text-[11px]">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Fondateur</dt>
                <dd className="text-ink-primary">@{studio.founderPseudo}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Niveau</dt>
                <dd className="text-ink-primary">{level.level} · {level.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Création</dt>
                <dd className="text-ink-primary">{formatDate(studio.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Statut</dt>
                <dd className="text-ink-primary">{studio.status === 'active' ? 'Actif' : 'Suspendu'}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>

      <BetaTesterPanel games={studioGames} />

      <GameDetailsDialog game={details} studio={studio} onClose={() => setDetails(null)} onBug={() => details && setBugGame(details)} />
      <BugReportDialog game={bugGame} onClose={() => setBugGame(null)} />
      <p className="text-[10px] text-ink-muted">
        Les jeux en cours d’examen ne sont jamais affichés dans le catalogue public.
      </p>
    </div>
  );
}

function GameDetailsDialog({
  game,
  studio,
  onClose,
  onBug,
}: {
  game: StudioGame | null;
  studio: Studio;
  onClose: () => void;
  onBug: () => void;
}) {
  if (!game) return null;
  const latestChangelog = game.changelogs[0];
  return (
    <ModalDialog
      open={game !== null}
      onClose={onClose}
      title={`${game.name} · v${game.version}`}
      description={`${studio.name} · ${game.category}`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <GameCover game={game} className="h-36 rounded-xl" />
        <div className="flex flex-wrap items-center gap-2">
          <GameStatusPill status={game.status} />
          <Stars rating={game.rating} count={game.ratingCount} />
          <Pill tone="info">{formatNumber(game.downloads)} téléchargements</Pill>
          <Pill>{formatNumber(game.activePlayers)} joueurs actifs</Pill>
        </div>
        <p className="text-xs leading-relaxed text-ink-secondary">{game.description}</p>
        {game.screenshots.length > 0 ? (
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Captures d’écran</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {game.screenshots.map((shot) => (
                <div key={shot.id} className="overflow-hidden rounded-lg border border-white/10">
                  <div className="h-20" style={{ background: `linear-gradient(135deg, ${shot.from}, ${shot.to})` }} />
                  <p className="truncate bg-black/20 px-2 py-1 text-[9px] text-ink-muted">{shot.label}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-black/15 p-2.5 text-[11px]">
            <p className="text-[9px] uppercase tracking-wider text-ink-muted">Configuration minimale</p>
            <p className="mt-0.5 text-ink-secondary">{game.minSpec || '—'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/15 p-2.5 text-[11px]">
            <p className="text-[9px] uppercase tracking-wider text-ink-muted">Configuration recommandée</p>
            <p className="mt-0.5 text-ink-secondary">{game.recSpec || '—'}</p>
          </div>
        </div>
        {latestChangelog ? (
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Notes de mise à jour · {latestChangelog.version}
            </p>
            <ul className="list-inside list-disc space-y-0.5 text-[11px] text-ink-secondary">
              {[...latestChangelog.features, ...latestChangelog.improvements, ...latestChangelog.fixes]
                .slice(0, 6)
                .map((line) => (
                  <li key={line}>{line}</li>
                ))}
            </ul>
          </div>
        ) : null}
        <GameStatsPanel game={game} compact />
        <GameDlcSection game={game} compact />
        <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-3 text-[10px] leading-relaxed text-ink-secondary">
          Le téléchargement d’un build réel nécessite le serveur central. Cet aperçu local ne distribue aucun
          fichier exécutable.
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <GhostButton onClick={onBug}>
            <Flag className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Signaler un bug
          </GhostButton>
          <GhostButton disabled>
            <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Télécharger · serveur requis
          </GhostButton>
        </div>
      </div>
    </ModalDialog>
  );
}

function BugReportDialog({ game, onClose }: { game: StudioGame | null; onClose: () => void }) {
  const actor = useStudioActor();
  const addBugReport = useStudiosStore((state) => state.addBugReport);
  const run = useRunStudioAction();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [severity, setSeverity] = useState<BugSeverity>('medium');

  if (!game) return null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      addBugReport(actor.pseudo, game.id, { title, body, severity });
      setTitle('');
      setBody('');
      setSeverity('medium');
      onClose();
    }, 'Rapport de bug envoyé au studio');
  };
  return (
    <ModalDialog
      open={game !== null}
      onClose={onClose}
      title={`Signaler un bug sur ${game.name}`}
      description="Le studio reçoit le signalement dans son espace de suivi. Le rapport est enregistré sur cet appareil."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border border-white/12 bg-white/[0.03] p-2.5">
          <SecurityBadge verdict="review" />
          <p className="text-[10px] leading-relaxed text-ink-muted">
            Ne joins pas de données personnelles. Le signalement est visible par le studio et par toi.
          </p>
        </div>
        <Field label="Titre du problème">
          <input value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} maxLength={90} required />
        </Field>
        <Field label="Description">
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${inputClass} min-h-24`}
            placeholder="Que s’est-il passé ? Comment le reproduire ?"
            maxLength={1200}
            required
          />
        </Field>
        <Field label="Gravité">
          <select value={severity} onChange={(event) => setSeverity(event.target.value as BugSeverity)} className={selectClass}>
            <option value="low">Basse</option>
            <option value="medium">Moyenne</option>
            <option value="high">Haute</option>
            <option value="critical">Critique</option>
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">Envoyer le rapport</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

export function StudioRecruitmentPage() {
  const actor = useStudioActor();
  const offers = useStudiosStore((state) => state.offers);
  const studios = useStudiosStore((state) => state.studios);
  const applications = useStudiosStore((state) => state.applications);
  const applyToOffer = useStudiosStore((state) => state.applyToOffer);
  const run = useRunStudioAction();
  const [role, setRole] = useState<'all' | string>('all');
  const [collaboration, setCollaboration] = useState<'all' | OfferCollaboration>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<{ offerId: string; studioName: string; title: string } | null>(null);
  const [skills, setSkills] = useState('');
  const [motivation, setMotivation] = useState('');

  const studioById = useMemo(() => new Map(studios.map((studio) => [studio.id, studio])), [studios]);
  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return offers
      .filter((offer) => {
        const studio = studioById.get(offer.studioId);
        if (!studio || studio.status !== 'active' || offer.status !== 'open') return false;
        if (role !== 'all' && offer.role !== role) return false;
        if (collaboration !== 'all' && offer.collaboration !== collaboration) return false;
        if (search && !`${offer.title} ${offer.description} ${studio.name} ${offer.skills.join(' ')}`.toLowerCase().includes(search)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [collaboration, offers, query, role, studioById]);

  const submitApplication = (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    run(() => {
      applyToOffer(
        actor.pseudo,
        actor.displayName,
        selected.offerId,
        skills.split(',').map((item) => item.trim()),
        motivation,
      );
      setSelected(null);
      setSkills('');
      setMotivation('');
    }, 'Candidature envoyée');
  };

  return (
    <div>
      <PageHeader
        title="Recrutement des studios"
        description="Rejoins une équipe, propose tes compétences et participe à un jeu dès sa conception."
        actions={
          <Pill tone="info">
            <BriefcaseBusiness className="h-3 w-3" aria-hidden="true" /> {visible.length} offre(s)
          </Pill>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Poste, studio ou compétence…"
          className={`${inputClass} flex-1`}
          aria-label="Rechercher une offre"
        />
        <select value={role} onChange={(event) => setRole(event.target.value)} className={selectClass} aria-label="Filtrer par rôle">
          <option value="all">Tous les rôles</option>
          {STUDIO_ROLES.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
        <select
          value={collaboration}
          onChange={(event) => setCollaboration(event.target.value as 'all' | OfferCollaboration)}
          className={selectClass}
          aria-label="Filtrer par collaboration"
        >
          <option value="all">Tous les types</option>
          {Object.entries(COLLABORATION_LABELS).map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
          title="Aucune offre ouverte"
          description="Les studios n’ont pas d’offre qui correspond à ces filtres."
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((offer) => {
            const studio = studioById.get(offer.studioId);
            if (!studio) return null;
            const alreadyApplied = applications.some(
              (application) => application.offerId === offer.id && application.pseudo.toLowerCase() === actor.pseudo.toLowerCase(),
            );
            const isMember = studio.members.some(
              (member) => member.pseudo.toLowerCase() === actor.pseudo.toLowerCase(),
            );
            const level = levelProgress(studio.xp);
            return (
              <Panel key={offer.id} className="flex flex-col p-4">
                <div className="flex items-start gap-3">
                  <StudioLogo initial={studio.logoInitial} color={studio.color} accent={studio.accent} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-ink-primary">{offer.title}</p>
                      <Pill tone="neutral">Niv. {level.level}</Pill>
                    </div>
                    <Link to={`/studios/${studio.slug}`} className="text-[10px] text-ink-muted hover:text-ink-primary">
                      {studio.name} · {studio.tagline}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <Pill tone="info">{roleLabel(offer.role)}</Pill>
                      <Pill>{COLLABORATION_LABELS[offer.collaboration]}</Pill>
                      <Pill tone={offer.places > 0 ? 'success' : 'neutral'}>{offer.places} place(s)</Pill>
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-ink-secondary">{offer.description}</p>
                {offer.skills.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {offer.skills.map((skill) => (
                      <span key={skill} className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] text-ink-secondary">
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                  <span className="text-[10px] text-ink-muted">Publiée {relativeTime(offer.createdAt)}</span>
                  {alreadyApplied ? (
                    <Pill tone="success">Candidature envoyée</Pill>
                  ) : isMember ? (
                    <Pill tone="info">Déjà membre du studio</Pill>
                  ) : (
                    <PrimaryButton onClick={() => setSelected({ offerId: offer.id, studioName: studio.name, title: offer.title })}>
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> Candidater
                    </PrimaryButton>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <CandidateInbox />

      <ModalDialog
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Candidater à « ${selected.title} »` : 'Candidature'}
        description={selected ? `${selected.studioName} reçoit ta candidature dans son espace de recrutement.` : undefined}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={submitApplication} className="space-y-3">
          <div className="rounded-lg border border-white/12 bg-white/[0.03] p-2.5 text-[10px] text-ink-muted">
            Profil : <span className="text-ink-primary">{actor.displayName}</span> (@{actor.pseudo})
          </div>
          <Field label="Compétences" hint="Sépare les compétences par des virgules.">
            <input
              value={skills}
              onChange={(event) => setSkills(event.target.value)}
              className={inputClass}
              placeholder="Unity, C#, level design"
            />
          </Field>
          <Field label="Motivation">
            <textarea
              value={motivation}
              onChange={(event) => setMotivation(event.target.value)}
              className={`${inputClass} min-h-28`}
              placeholder="Pourquoi ce studio ? Que peux-tu apporter ?"
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <GhostButton onClick={() => setSelected(null)}>Annuler</GhostButton>
            <PrimaryButton type="submit">Envoyer ma candidature</PrimaryButton>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

type RankingMode = 'general' | 'month' | 'year' | 'growth';

export function StudioRankingsPage() {
  const studios = useStudiosStore((state) => state.studios);
  const games = useStudiosStore((state) => state.games);
  const [mode, setMode] = useState<RankingMode>('general');

  const ranked = useMemo(() => {
    return studios
      .filter((studio) => studio.status === 'active')
      .map((studio) => {
        const studioGames = games.filter((game) => game.studioId === studio.id);
        const stats = aggregateStats(studioGames);
        const score = studioScore(studio, studioGames);
        return { studio, studioGames, stats, score };
      })
      .sort((a, b) => {
        if (mode === 'month') return b.studio.metrics.monthlyScore - a.studio.metrics.monthlyScore;
        if (mode === 'year') return b.studio.metrics.yearlyScore - a.studio.metrics.yearlyScore;
        if (mode === 'growth') return b.studio.metrics.growthPercent - a.studio.metrics.growthPercent;
        return b.score - a.score;
      });
  }, [games, mode, studios]);

  const published = useMemo(
    () =>
      games
        .filter((game) => game.status === 'published')
        .map((game) => ({
          game,
          studio: studios.find((studio) => studio.id === game.studioId),
        }))
        .filter((row): row is { game: StudioGame; studio: Studio } => Boolean(row.studio) && row.studio!.status === 'active'),
    [games, studios],
  );

  const bestRated = [...published]
    .filter((row) => row.game.ratingCount >= 20)
    .sort((a, b) => b.game.rating - a.game.rating || b.game.ratingCount - a.game.ratingCount)
    .slice(0, 5);
  const mostDownloaded = [...published]
    .sort((a, b) => b.game.downloads - a.game.downloads)
    .slice(0, 5);
  const mostPlayed = [...published]
    .sort((a, b) => b.game.activePlayers - a.game.activePlayers)
    .slice(0, 5);
  const newcomers = [...published]
    .filter((row) => Date.now() - new Date(row.game.createdAt).getTime() <= 120 * 86_400_000)
    .sort((a, b) => b.game.rating - a.game.rating)
    .slice(0, 5);

  const gameLists: { title: string; icon: typeof Trophy; rows: { game: StudioGame; studio: Studio }[]; value: (game: StudioGame) => string }[] = [
    { title: 'Mieux notés', icon: Star, rows: bestRated, value: (game) => `${game.rating.toFixed(1)} / 5` },
    { title: 'Plus téléchargés', icon: Download, rows: mostDownloaded, value: (game) => formatNumber(game.downloads) },
    { title: 'Plus joués', icon: Users, rows: mostPlayed, value: (game) => `${formatNumber(game.activePlayers)} actifs` },
    { title: 'Meilleures nouveautés', icon: Sparkles, rows: newcomers, value: (game) => `${game.rating.toFixed(1)} / 5` },
  ];

  return (
    <div>
      <PageHeader
        title="Classements des studios"
        description="Un score équilibré : téléchargements, joueurs, notes, mises à jour et activité. Les clics locaux ne donnent pas d’XP."
        actions={<Pill tone="warning">Mise à jour automatique · aperçu local</Pill>}
      />

      <div className="mb-4">
        <Tabs
          tabs={[
            { id: 'general', label: 'Général' },
            { id: 'month', label: 'Ce mois' },
            { id: 'year', label: 'Cette année' },
            { id: 'growth', label: 'Meilleure progression' },
          ]}
          active={mode}
          onChange={setMode}
          ariaLabel="Période du classement"
        />
      </div>

      <Panel className="overflow-hidden">
        <div className="divide-y divide-white/8">
          {ranked.map((row, index) => {
            const level = levelProgress(row.studio.xp);
            const primary =
              mode === 'month'
                ? row.studio.metrics.monthlyScore
                : mode === 'year'
                  ? row.studio.metrics.yearlyScore
                  : mode === 'growth'
                    ? row.studio.metrics.growthPercent
                    : row.score;
            return (
              <div key={row.studio.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                    index === 0
                      ? 'border-amber-300/40 bg-amber-300/15 text-amber-100'
                      : index < 3
                        ? 'border-white/20 bg-white/[0.08] text-ink-primary'
                        : 'border-white/10 bg-white/[0.03] text-ink-muted'
                  }`}
                >
                  {index + 1}
                </span>
                <StudioLogo initial={row.studio.logoInitial} color={row.studio.color} accent={row.studio.accent} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link to={`/studios/${row.studio.slug}`} className="truncate text-xs font-semibold text-ink-primary hover:underline">
                    {row.studio.name}
                  </Link>
                  <p className="truncate text-[10px] text-ink-muted">
                    Niv. {level.level} · {level.name} · {row.stats.published.length} jeu(x) · {row.stats.rating.toFixed(1)}/5
                  </p>
                </div>
                <div className="hidden min-w-24 text-right sm:block">
                  <p className="text-[9px] uppercase tracking-wider text-ink-muted">
                    {mode === 'growth' ? 'Progression' : mode === 'month' ? 'Score du mois' : mode === 'year' ? 'Score annuel' : 'Score'}
                  </p>
                  <p className="text-xs font-semibold text-ink-primary">
                    {mode === 'growth' ? `+${primary} %` : formatNumber(primary)}
                  </p>
                </div>
                <div className="hidden w-24 items-center gap-1 text-[10px] text-ink-muted md:flex">
                  <Download className="h-3 w-3" aria-hidden="true" />
                  {formatNumber(row.stats.downloads)}
                </div>
                {row.studio.badges[0] ? (
                  <BadgePill badgeId={row.studio.badges[0].badgeId} compact />
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>
      {ranked.length === 0 ? (
        <p className="mt-3 text-xs text-ink-muted">Aucun studio classé pour le moment.</p>
      ) : null}

      <div className="mt-7">
        <div className="mb-3 flex items-center gap-2">
          <Medal className="h-4 w-4 text-amber-200" strokeWidth={1.8} aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">Palmarès des jeux</h2>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {gameLists.map((list) => {
            const Icon = list.icon;
            return (
              <Panel key={list.title} className="p-4">
                <SectionHeading title={list.title} icon={<Icon className="h-4 w-4" strokeWidth={1.8} />} />
                {list.rows.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">Pas encore assez de données.</p>
                ) : (
                  <div className="space-y-1.5">
                    {list.rows.map((row, index) => (
                      <div key={row.game.id} className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/15 px-2 py-1.5">
                        <span className="w-4 text-center text-[10px] font-semibold text-ink-muted">{index + 1}</span>
                        <GameCover game={row.game} className="h-8 w-12 shrink-0 rounded" label={false} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-medium text-ink-primary">{row.game.name}</p>
                          <Link
                            to={`/studios/${row.studio.slug}`}
                            className="block truncate text-[9px] text-ink-muted hover:text-ink-secondary"
                          >
                            {row.studio.name}
                          </Link>
                        </div>
                        <span className="shrink-0 text-[10px] text-ink-secondary">{list.value(row.game)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      </div>

      <p className="mt-5 text-[10px] text-ink-muted">
        Le score évite de récompenser les téléchargements artificiels : il combine plusieurs signaux et
        l’XP ne vient que des publications et mises à jour validées par le Super Admin.
      </p>
    </div>
  );
}
