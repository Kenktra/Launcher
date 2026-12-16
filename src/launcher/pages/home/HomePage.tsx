import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  Check,
  Compass,
  Gamepad2,
  Play,
  PlusCircle,
  Radar,
  Settings,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import {
  EmptyState,
  GameCard,
  PageHeader,
  StatCard,
  formatDuration,
  formatRelativeDate,
} from '@/launcher/components';
import { bridge } from '@/launcher/bridge';
import { useLauncherStore } from '@/launcher/store';
import { computeStreak, usePreferences, usePreferencesStore } from '@/launcher/preferences';
import { FlameBadge } from '@/launcher/FlameBadge';
import { requestGameLaunch } from '@/launcher/LaunchCountdown';
import { useCommunityStore } from '@/launcher/community/store';
import { BADGE_BY_ID } from '@/launcher/community/badges';
import type { CommunityProfile, PublicProfile } from '@/launcher/community/types';
import type { LocalGame } from '@/launcher/types';

function isScriptPath(gamePath: unknown): boolean {
  return typeof gamePath === 'string' && /\.(sh|command|bat|cmd)$/i.test(gamePath);
}

const AVATAR_SIZES = {
  sm: 'h-8 w-8 text-[0.6875rem]',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
} as const;

function MiniAvatar({
  name,
  avatarUrl,
  accent,
  size = 'md',
}: {
  name: string;
  avatarUrl: string | null;
  accent: string;
  size?: keyof typeof AVATAR_SIZES;
}) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        className={`${AVATAR_SIZES[size]} shrink-0 rounded-full border border-white/15 object-cover`}
      />
    );
  }
  return (
    <span
      className={`${AVATAR_SIZES[size]} inline-flex shrink-0 items-center justify-center rounded-full border border-white/20 font-semibold text-white`}
      style={{ backgroundColor: accent }}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase() || '?'}
    </span>
  );
}

function OnlineDot({ online }: { online: boolean | null }) {
  if (online === null) return null;
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${
        online ? 'bg-emerald-400' : 'bg-white/25'
      }`}
      title={online ? 'En ligne' : 'Hors ligne'}
      aria-label={online ? 'En ligne' : 'Hors ligne'}
    />
  );
}

function SectionHeading({
  title,
  icon,
  linkTo,
  linkLabel,
}: {
  title: string;
  icon?: ReactNode;
  linkTo?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-1.5 text-base font-semibold tracking-tight text-ink-primary">
        {icon}
        <span className="truncate">{title}</span>
      </h2>
      {linkTo ? (
        <Link
          to={linkTo}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          {linkLabel ?? 'Voir tout'}
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

const QUICK_LINKS = [
  { to: '/catalog', label: 'Catalogue', hint: 'Locaux et publiés', icon: Compass },
  { to: '/add', label: 'Ajouter un jeu', hint: 'Fichier ou dossier', icon: PlusCircle },
  { to: '/known', label: 'Scanner l’appareil', hint: 'Jeux installés', icon: Radar },
  { to: '/settings', label: 'Réglages', hint: 'Thème et confort', icon: Settings },
] as const;

export function HomePage() {
  const games = useLauncherStore((state) => state.games);
  const profile = useLauncherStore((state) => state.profile);
  const toggleFavorite = useLauncherStore((state) => state.toggleFavorite);
  const setCover = useLauncherStore((state) => state.setCover);
  const removeGame = useLauncherStore((state) => state.removeGame);
  const preferences = usePreferences();
  const streak = computeStreak(preferences.data.activityDays);
  const clearSession = usePreferencesStore((state) => state.clearSession);
  const snapshot = useCommunityStore((state) => state.snapshot);
  const actor = useCommunityStore((state) => state.actor);
  const friendRespond = useCommunityStore((state) => state.friendRespond);
  const [pendingScript, setPendingScript] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);

  const lastSession = preferences.data.lastSession;
  const continueGame = lastSession ? games.find((game) => game.id === lastSession.gameId) : null;

  const favoriteGames = useMemo(
    () => games.filter((game) => game.favorite).slice(0, 4),
    [games],
  );
  const favorites = games.filter((game) => game.favorite).length;
  const totalPlaytime = games.reduce((sum, game) => sum + game.playtimeSeconds, 0);
  const launchedCount = games.filter((game) => Boolean(game.lastLaunchedAt)).length;

  const recent = useMemo(
    () =>
      [...games]
        .sort((a, b) => {
          const aDate = new Date(a.lastLaunchedAt || a.addedAt).getTime();
          const bDate = new Date(b.lastLaunchedAt || b.addedAt).getTime();
          return bDate - aDate;
        })
        .slice(0, 4),
    [games],
  );

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const gamesAddedThisMonth = games.filter((game) => {
    const time = new Date(game.addedAt).getTime();
    return Number.isFinite(time) && time >= monthStart;
  }).length;
  const me = snapshot?.me ?? null;
  const badgesThisMonth =
    me?.badges.filter((award) => {
      const time = new Date(award.awardedAt).getTime();
      return Number.isFinite(time) && time >= monthStart;
    }).length ?? 0;

  const incoming = useMemo(
    () => (snapshot ? snapshot.profiles.filter((item) => item.friendship === 'incoming') : []),
    [snapshot],
  );
  const friends = useMemo(
    () => (snapshot ? snapshot.profiles.filter((item) => item.friendship === 'friends') : []),
    [snapshot],
  );
  const friendActivity = useMemo(
    () => (snapshot ? snapshot.activity.filter((event) => event.profileId !== snapshot.me.id) : []),
    [snapshot],
  );
  const otherActivity = useMemo(() => friendActivity.slice(0, 5), [friendActivity]);

  const launch = (game: LocalGame) => {
    if (isScriptPath(game.metadata.path)) {
      setPendingScript(game.id);
    } else {
      requestGameLaunch({ id: game.id, title: game.title });
    }
  };

  const changeCover = async (gameId: string) => {
    const path = await bridge.pickImageFile();
    if (path) await setCover(gameId, path);
  };

  const acceptFriend = (target: PublicProfile) => {
    if (actor) void friendRespond(actor, target.id, true);
  };
  const declineFriend = (target: PublicProfile) => {
    if (actor) void friendRespond(actor, target.id, false);
  };

  const greeting = profile?.displayName ? `Bonjour ${profile.displayName}` : 'Bonjour';
  const fallbackDisplayName = profile?.displayName ?? 'Profil local';
  const fallbackAccent = '#6ea8ff';
  const cardProfile: Pick<
    CommunityProfile,
    'displayName' | 'username' | 'avatarUrl' | 'accent' | 'role'
  > = me
    ? {
        displayName: me.displayName,
        username: me.username,
        avatarUrl: me.avatarUrl,
        accent: me.accent,
        role: me.role,
      }
    : {
        displayName: fallbackDisplayName,
        username: profile?.pseudo ?? '',
        avatarUrl: null,
        accent: fallbackAccent,
        role: profile?.role ?? 'player',
      };
  const featuredBadges = me
    ? me.badges
        .filter((award) => award.featured && !award.hidden)
        .map((award) => ({ id: award.badgeId, name: BADGE_BY_ID[award.badgeId]?.name ?? award.badgeId }))
    : [];
  const visibleFeatured = featuredBadges.slice(0, 4);
  const totalBadges = me?.badges.filter((award) => !award.hidden).length ?? 0;

  const renderGameCard = (game: LocalGame) => (
    <GameCard
      key={game.id}
      game={game}
      onLaunch={() => launch(game)}
      onToggleFavorite={() => void toggleFavorite(game.id)}
      onRemove={() => setPendingRemove(game.id)}
      onSetCover={() => void changeCover(game.id)}
    />
  );

  return (
    <div>
      <PageHeader
        title={greeting}
        description="Ton tableau de bord : reprends une partie, suis ta progression et retrouve tes amis."
        actions={
          <>
            {preferences.progress.flames && streak > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300/25 bg-orange-400/10 px-2.5 py-2">
                <FlameBadge streak={streak} size="sm" />
                <span className="text-[0.6875rem] text-ink-secondary">de série</span>
              </span>
            ) : null}
            <Link
              to="/community"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
            >
              <UserPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Trouver des amis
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

      {preferences.library.continueCard && lastSession ? (
        <section className="mb-4 flex flex-col gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] p-4 sm:flex-row sm:items-center">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
            <Play className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-accent">
              Reprendre où tu t’es arrêté
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-ink-primary">
              {continueGame?.title ?? lastSession.title}
            </p>
            <p className="mt-0.5 text-[0.6875rem] text-ink-muted">
              Dernière session {formatRelativeDate(lastSession.startedAt).toLowerCase()}
              {continueGame ? '' : ' · ce jeu n’est plus dans la bibliothèque'}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {continueGame ? (
              <button
                type="button"
                onClick={() => launch(continueGame)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Relancer
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => clearSession()}
              className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              Ignorer
            </button>
          </div>
        </section>
      ) : null}

      <div data-guide="home-stats" className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Jeux"
          value={String(games.length)}
          detail={`${favorites} favori(s)`}
          icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <StatCard
          label="Temps de jeu"
          value={formatDuration(totalPlaytime)}
          detail="Cumulé sur cet appareil"
          icon={<Timer className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <StatCard
          label="Niveau"
          value={me ? `Niveau ${me.stats.level}` : '—'}
          detail={me ? `${me.stats.xp} XP dans la communauté` : 'Chargement du profil…'}
          icon={<TrendingUp className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <section>
            <SectionHeading
              title="Reprendre"
              icon={<Play className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
              linkTo="/library"
              linkLabel="Toute la bibliothèque"
            />
            {recent.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
                title="Ta bibliothèque est vide"
                description="Ajoute un jeu avec son fichier ou lance un scan pour trouver ce qui est déjà installé."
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
                      className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary"
                    >
                      Scanner
                    </Link>
                  </div>
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {recent.map(renderGameCard)}
              </div>
            )}
          </section>

          <section className="mt-7">
            <SectionHeading
              title="Nouveautés ce mois"
              icon={<Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
            />
            <div className="liquid-glass-panel grid gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-black/15 p-3.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent">
                  <Gamepad2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <p className="mt-2.5 text-2xl font-semibold tabular-nums tracking-tight text-ink-primary">
                  +{gamesAddedThisMonth}
                </p>
                <p className="text-xs font-medium text-ink-secondary">jeu(x) ajouté(s) ce mois</p>
                <p className="mt-0.5 text-[0.6875rem] text-ink-muted">{games.length} au total</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/15 p-3.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-300/10 text-amber-200">
                  <Award className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <p className="mt-2.5 text-2xl font-semibold tabular-nums tracking-tight text-ink-primary">
                  +{badgesThisMonth}
                </p>
                <p className="text-xs font-medium text-ink-secondary">badge(s) obtenu(s) ce mois</p>
                <p className="mt-0.5 text-[0.6875rem] text-ink-muted">{totalBadges} au total</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/15 p-3.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-300/25 bg-emerald-300/10 text-emerald-200">
                  <Timer className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <p className="mt-2.5 text-2xl font-semibold tabular-nums tracking-tight text-ink-primary">
                  {formatDuration(totalPlaytime)}
                </p>
                <p className="text-xs font-medium text-ink-secondary">de temps de jeu cumulé</p>
                <p className="mt-0.5 text-[0.6875rem] text-ink-muted">
                  {launchedCount} jeu(x) lancé(s) au moins une fois
                </p>
              </div>
            </div>
          </section>

          {favoriteGames.length > 0 ? (
            <section className="mt-7">
              <SectionHeading
                title="Tes favoris"
                icon={
                  <Star
                    className="h-4 w-4 fill-current text-amber-200"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                }
                linkTo="/library"
                linkLabel="Voir la bibliothèque"
              />
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {favoriteGames.map(renderGameCard)}
              </div>
            </section>
          ) : null}

          <section className="mt-7">
            <SectionHeading title="Accès rapides" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {QUICK_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="liquid-glass-panel group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3.5 transition-colors hover:bg-white/[0.06]"
                  >
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-ink-secondary">
                      <Icon className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink-primary">
                        {item.label}
                      </span>
                      <span className="block truncate text-[0.6875rem] text-ink-muted">{item.hint}</span>
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
            <div className="flex items-start gap-3">
              <MiniAvatar
                name={cardProfile.displayName}
                avatarUrl={cardProfile.avatarUrl}
                accent={cardProfile.accent}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-primary">
                  {cardProfile.displayName}
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {cardProfile.username ? `@${cardProfile.username}` : 'Profil local'}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {me ? (
                    <span className="rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[0.625rem] font-semibold text-accent">
                      Niveau {me.stats.level}
                    </span>
                  ) : null}
                  {cardProfile.role === 'super-admin' ? (
                    <span className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[0.625rem] font-medium text-ink-secondary">
                      Super administrateur
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {visibleFeatured.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {visibleFeatured.map((badge) => (
                  <span
                    key={badge.id}
                    className="max-w-full truncate rounded-md border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[0.625rem] font-medium text-ink-secondary"
                  >
                    {badge.name}
                  </span>
                ))}
                {featuredBadges.length > visibleFeatured.length ? (
                  <span className="rounded-md border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                    +{featuredBadges.length - visibleFeatured.length}
                  </span>
                ) : null}
              </div>
            ) : null}

            {me ? (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-white/10 bg-black/15 px-2 py-2">
                  <dt className="text-[0.625rem] uppercase tracking-wide text-ink-muted">Amis</dt>
                  <dd className="text-sm font-semibold tabular-nums text-ink-primary">
                    {me.stats.friendsCount}
                  </dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/15 px-2 py-2">
                  <dt className="text-[0.625rem] uppercase tracking-wide text-ink-muted">Jeux</dt>
                  <dd className="text-sm font-semibold tabular-nums text-ink-primary">
                    {me.stats.libraryCount}
                  </dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/15 px-2 py-2">
                  <dt className="text-[0.625rem] uppercase tracking-wide text-ink-muted">Favoris</dt>
                  <dd className="text-sm font-semibold tabular-nums text-ink-primary">
                    {me.stats.favoriteCount}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-[0.6875rem] text-ink-muted">Chargement des statistiques de profil…</p>
            )}

            <Link
              to="/profile"
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              Voir mon profil
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            </Link>
          </section>

          {incoming.length > 0 ? (
            <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
              <SectionHeading
                title={`Demandes d’amis (${incoming.length})`}
                icon={<UserPlus className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
                linkTo="/friends"
                linkLabel="Tout voir"
              />
              <ul className="space-y-2">
                {incoming.slice(0, 3).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/15 p-2.5"
                  >
                    <MiniAvatar
                      name={item.displayName}
                      avatarUrl={item.avatarUrl}
                      accent={item.accent}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/profile/${encodeURIComponent(item.username)}`}
                        className="block truncate text-xs font-medium text-ink-primary hover:underline"
                      >
                        {item.displayName}
                      </Link>
                      <p className="truncate text-[0.625rem] text-ink-muted">@{item.username}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => acceptFriend(item)}
                      aria-label={`Accepter ${item.displayName}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-300/30 bg-emerald-300/10 text-emerald-200 transition-colors hover:bg-emerald-300/20"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => declineFriend(item)}
                      aria-label={`Refuser ${item.displayName}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-ink-secondary transition-colors hover:bg-white/[0.08]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
            <SectionHeading
              title="Activité des amis"
              icon={<Activity className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
              linkTo="/community"
              linkLabel="Communauté"
            />
            {otherActivity.length === 0 ? (
              <p className="text-[0.6875rem] leading-relaxed text-ink-secondary">
                Aucune activité visible pour le moment. Ajoute des amis ou suis la communauté pour
                voir ce qu’ils partagent.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {otherActivity.map((event) => (
                  <li key={event.id} className="flex items-start gap-2.5">
                    <MiniAvatar
                      name={event.displayName}
                      avatarUrl={event.avatarUrl}
                      accent={fallbackAccent}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.6875rem] leading-snug text-ink-secondary">
                        <Link
                          to={`/profile/${encodeURIComponent(event.username)}`}
                          className="font-medium text-ink-primary hover:underline"
                        >
                          {event.displayName}
                        </Link>{' '}
                        {event.detail}
                      </p>
                      <p className="mt-0.5 text-[0.625rem] text-ink-muted">
                        {formatRelativeDate(event.createdAt).toLowerCase()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
            <SectionHeading
              title="Amis"
              icon={<Users className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
              linkTo="/friends"
              linkLabel="Gérer mes amis"
            />
            {friends.length === 0 ? (
              <p className="text-[0.6875rem] leading-relaxed text-ink-secondary">
                Pas encore d’amis. Recherche un pseudo unique dans la communauté pour envoyer une
                demande.
              </p>
            ) : (
              <ul className="space-y-2">
                {friends.slice(0, 4).map((friend) => (
                  <li key={friend.id} className="flex items-center gap-2.5">
                    <MiniAvatar
                      name={friend.displayName}
                      avatarUrl={friend.avatarUrl}
                      accent={friend.accent}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/profile/${encodeURIComponent(friend.username)}`}
                        className="block truncate text-xs font-medium text-ink-primary hover:underline"
                      >
                        {friend.displayName}
                      </Link>
                      <p className="flex items-center gap-1 truncate text-[0.625rem] text-ink-muted">
                        <OnlineDot online={friend.online} />
                        <span className="truncate">
                          {friend.online === null
                            ? 'Statut masqué'
                            : friend.online
                              ? 'En ligne'
                              : 'Hors ligne'}
                          {' · '}@{friend.username}
                        </span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {snapshot && snapshot.me.stats.friendsCount > friends.length ? (
              <p className="mt-2 text-[0.625rem] text-ink-muted">
                {snapshot.me.stats.friendsCount} ami(s) au total.
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) void removeGame(pendingRemove);
          setPendingRemove(null);
        }}
        title="Retirer ce jeu ?"
        description="Le jeu sera retiré de la bibliothèque locale. Les fichiers ne sont pas supprimés du disque."
        confirmLabel="Retirer"
        destructive
      />

      <ConfirmDialog
        open={pendingScript !== null}
        onClose={() => setPendingScript(null)}
        onConfirm={() => {
          if (pendingScript) {
            const game = games.find((item) => item.id === pendingScript);
            if (game) {
              requestGameLaunch({ id: game.id, title: game.title, allowScripts: true });
            }
          }
          setPendingScript(null);
        }}
        title="Lancer un script ou un fichier batch ?"
        description="Ce jeu est un script. Il peut exécuter des commandes sur cet appareil. Ne continue que si tu fais confiance à ce fichier."
        confirmLabel="Lancer quand même"
        destructive
      />
    </div>
  );
}
