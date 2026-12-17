import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Check,
  Compass,
  Download,
  Library,
  PlusCircle,
  Play,
  Radar,
  Rocket,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import {
  EmptyState,
  formatDuration,
  formatRelativeDate,
} from '@/launcher/components';
import { GameRowCard, GameShelf } from '@/launcher/components/GameRow';
import { bridge } from '@/launcher/bridge';
import { useLauncherStore } from '@/launcher/store';
import { computeStreak, usePreferences, usePreferencesStore } from '@/launcher/preferences';
import { FlameBadge } from '@/launcher/FlameBadge';
import { requestGameLaunch } from '@/launcher/LaunchCountdown';
import { useCommunityStore } from '@/launcher/community/store';
import type { PublicProfile } from '@/launcher/community/types';
import { OnyxMascot, useOnyxLine } from '@/launcher/mascot/OnyxMascot';
import { activeLayoutOf, useLibraryLayoutStore } from '@/launcher/library/layoutStore';
import { WidgetBoard } from '@/launcher/widgets/WidgetView';
import { PinnedNotifications } from '@/launcher/notifications/NotificationCenter';
import type { LocalGame } from '@/launcher/types';

function isScriptPath(gamePath: unknown): boolean {
  return typeof gamePath === 'string' && /\.(sh|command|bat|cmd)$/i.test(gamePath);
}

const AVATAR_SIZES = {
  sm: 'h-7 w-7 text-[0.625rem]',
  md: 'h-9 w-9 text-xs',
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
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-1.5 text-base font-semibold tracking-tight text-ink-primary">
        {icon}
        <span className="truncate">{title}</span>
      </h2>
      {linkTo ? (
        <Link
          to={linkTo}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.05] hover:text-ink-primary"
        >
          {linkLabel ?? 'Voir tout'}
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

const QUICK_LINKS = [
  { to: '/library', label: 'Bibliothèque', hint: 'Tes jeux installés', icon: Library },
  { to: '/catalog', label: 'Catalogue', hint: 'Locaux et publiés', icon: Compass },
  { to: '/downloads', label: 'Téléchargements', hint: 'Installations', icon: Download },
  { to: '/friends', label: 'Amis', hint: 'Demandes et contacts', icon: Users },
  { to: '/publish', label: 'Publier un jeu', hint: 'Assistant en 5 étapes', icon: Rocket },
  { to: '/dlcs', label: 'DLC & contenus', hint: 'Créer, gérer, installer', icon: Sparkles },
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

  const homeLine = useOnyxLine(games.length === 0 ? 'homeEmpty' : 'home');
  const layout = useLibraryLayoutStore(activeLayoutOf);
  const visibleGames = useMemo(
    () => games.filter((game) => !layout.hidden.includes(game.id)),
    [games, layout.hidden],
  );
  const lastSession = preferences.data.lastSession;
  const continueGame = lastSession ? visibleGames.find((game) => game.id === lastSession.gameId) : null;

  const favorites = visibleGames.filter((game) => game.favorite).length;
  const totalPlaytime = visibleGames.reduce((sum, game) => sum + game.playtimeSeconds, 0);

  const recent = useMemo(
    () =>
      [...visibleGames]
        .sort((a, b) => {
          const aDate = new Date(a.lastLaunchedAt || a.addedAt).getTime();
          const bDate = new Date(b.lastLaunchedAt || b.addedAt).getTime();
          return bDate - aDate;
        })
        .slice(0, 8),
    [visibleGames],
  );
  const favoriteGames = useMemo(
    () => visibleGames.filter((game) => game.favorite).slice(0, 8),
    [visibleGames],
  );
  const pinnedGames = useMemo(
    () =>
      layout.pinned
        .map((id) => visibleGames.find((game) => game.id === id))
        .filter((game): game is LocalGame => Boolean(game)),
    [layout.pinned, visibleGames],
  );

  const me = snapshot?.me ?? null;
  const incoming = useMemo(
    () => (snapshot ? snapshot.profiles.filter((item) => item.friendship === 'incoming') : []),
    [snapshot],
  );
  const otherActivity = useMemo(
    () =>
      snapshot
        ? snapshot.activity.filter((event) => event.profileId !== snapshot.me.id).slice(0, 3)
        : [],
    [snapshot],
  );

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

  const renderRow = (game: LocalGame) => (
    <GameRowCard
      key={game.id}
      game={game}
      compact
      onLaunch={() => launch(game)}
      onToggleFavorite={() => void toggleFavorite(game.id)}
      onRemove={() => setPendingRemove(game.id)}
      onSetCover={() => void changeCover(game.id)}
    />
  );

  return (
    <div>
      <section
        data-onyx-context={games.length === 0 ? 'homeEmpty' : 'home'}
        className="liquid-glass-panel relative mb-5 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <OnyxMascot
              expression={homeLine.expression}
              pose="waving"
              size={84}
              glow
              className="-mt-1 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-ink-muted">
                Onyx Boot · {profile?.displayName ?? 'Boss'}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                Bienvenue, Boss !
              </h1>
              <p className="mt-1 max-w-xl text-sm text-ink-secondary">{homeLine.text}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {preferences.progress.flames && streak > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300/25 bg-orange-400/10 px-2.5 py-2">
                <FlameBadge streak={streak} size="sm" />
                <span className="text-[0.6875rem] text-ink-secondary">de série</span>
              </span>
            ) : null}
            <Link
              to="/scanner"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
            >
              <Radar className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Scanner
            </Link>
            <Link
              to="/add"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <PlusCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              Ajouter un jeu
            </Link>
          </div>
        </div>

        <dl
          data-guide="home-stats"
          className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-white/10 pt-3 text-[0.6875rem] text-ink-muted"
        >
          <div className="flex items-baseline gap-1.5">
            <dt>Jeux</dt>
            <dd className="font-semibold tabular-nums text-ink-primary">{games.length}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt>Favoris</dt>
            <dd className="font-semibold tabular-nums text-ink-primary">{favorites}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt>Temps de jeu</dt>
            <dd className="font-semibold tabular-nums text-ink-primary">
              {formatDuration(totalPlaytime)}
            </dd>
          </div>
          {me ? (
            <div className="flex items-baseline gap-1.5">
              <dt>Niveau</dt>
              <dd className="font-semibold tabular-nums text-ink-primary">{me.stats.level}</dd>
              <span className="text-ink-muted">· {me.stats.xp} XP</span>
            </div>
          ) : null}
        </dl>
      </section>

      {preferences.library.continueCard && lastSession ? (
        <section className="mb-5 flex flex-col gap-2.5 rounded-2xl border border-accent/25 bg-accent/[0.06] px-4 py-3 sm:flex-row sm:items-center">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
            <Play className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-accent">
              Reprendre où tu t’es arrêté
            </p>
            <p className="truncate text-sm font-semibold text-ink-primary">
              {continueGame?.title ?? lastSession.title}
              <span className="ml-2 text-[0.6875rem] font-normal text-ink-muted">
                Dernière session {formatRelativeDate(lastSession.startedAt).toLowerCase()}
                {continueGame ? '' : ' · ce jeu n’est plus dans la bibliothèque'}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {continueGame ? (
              <button
                type="button"
                onClick={() => launch(continueGame)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Relancer
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => clearSession()}
              className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              Ignorer
            </button>
          </div>
        </section>
      ) : null}

      <PinnedNotifications account={profile?.pseudo ?? 'local'} />

      <div className="mb-6">
        <WidgetBoard />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6">
          {pinnedGames.length > 0 ? (
            <section>
              <SectionHeading
                title="Épinglés"
                icon={<Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
                linkTo="/library"
                linkLabel="Gérer la bibliothèque"
              />
              <GameShelf ariaLabel="Jeux épinglés">{pinnedGames.map(renderRow)}</GameShelf>
            </section>
          ) : null}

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
                description="Ajoute un jeu avec son fichier ou lance un scan : Onyx classe ce qu’il trouve et ne propose que les jeux."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link
                      to="/add"
                      className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
                    >
                      Ajouter un jeu
                    </Link>
                    <Link
                      to="/scanner"
                      className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary"
                    >
                      Scanner intelligent
                    </Link>
                  </div>
                }
              />
            ) : (
              <GameShelf ariaLabel="Jeux récents">
                {recent.map(renderRow)}
              </GameShelf>
            )}
          </section>

          {favoriteGames.length > 0 ? (
            <section>
              <SectionHeading
                title="Tes favoris"
                icon={<Sparkles className="h-4 w-4 text-amber-200" strokeWidth={1.8} aria-hidden="true" />}
                linkTo="/library"
                linkLabel="Voir la bibliothèque"
              />
              <GameShelf ariaLabel="Jeux favoris">{favoriteGames.map(renderRow)}</GameShelf>
            </section>
          ) : null}

          <section>
            <SectionHeading title="Accès rapides" />
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {QUICK_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="liquid-glass-panel group flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition-colors hover:border-white/20 hover:bg-white/[0.06]"
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-ink-secondary">
                      <Icon className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-ink-primary">
                        {item.label}
                      </span>
                      <span className="block truncate text-[0.6875rem] text-ink-muted">{item.hint}</span>
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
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
          {incoming.length > 0 ? (
            <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
              <SectionHeading
                title={`Demandes d’amis (${incoming.length})`}
                icon={<Users className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
                linkTo="/friends"
                linkLabel="Tout voir"
              />
              <ul className="space-y-2">
                {incoming.slice(0, 2).map((item) => (
                  <li key={item.id} className="flex items-center gap-2.5">
                    <MiniAvatar name={item.displayName} avatarUrl={item.avatarUrl} accent={item.accent} size="sm" />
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

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
            <SectionHeading
              title="Activité"
              icon={<Activity className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
              linkTo="/community"
              linkLabel="Communauté"
            />
            {otherActivity.length === 0 ? (
              <p className="text-xs leading-relaxed text-ink-secondary">
                Rien de neuf pour le moment. Ajoute des amis ou ouvre la communauté pour suivre
                ce qu’ils partagent.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {otherActivity.map((event) => (
                  <li key={event.id} className="flex items-start gap-2.5">
                    <MiniAvatar
                      name={event.displayName}
                      avatarUrl={event.avatarUrl}
                      accent="#6ea8ff"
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

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
            <SectionHeading
              title="Ton profil"
              icon={<Users className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />}
            />
            <div className="flex items-center gap-2.5">
              <MiniAvatar
                name={me?.displayName ?? profile?.displayName ?? 'Profil'}
                avatarUrl={me?.avatarUrl ?? null}
                accent={me?.accent ?? '#6ea8ff'}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink-primary">
                  {me?.displayName ?? profile?.displayName ?? 'Profil local'}
                </p>
                <p className="truncate text-[0.625rem] text-ink-muted">
                  {me ? `@${me.username}` : profile ? `@${profile.pseudo}` : 'Profil local'}
                  {me ? ` · ${me.stats.friendsCount} ami(s)` : ''}
                </p>
              </div>
              <Link
                to="/profile"
                className="shrink-0 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
              >
                Ouvrir
              </Link>
            </div>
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
