import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Code2,
  ExternalLink,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import type { DeveloperProfileDto, GameSummaryDto } from '@shared/contracts';
import { developersApi, type LeaderboardEntryDto, usersApi } from '@/api/endpoints';
import { GameCard } from '@/components/game/GameCard';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatDateTime, formatPlayTime } from '@/config/env';
import { useNotificationStore } from '@/stores/notificationStore';

export function CommunityPage() {
  const { slug: routeStudioSlug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeStudioSlug = routeStudioSlug || searchParams.get('studio') || '';

  const [tab, setTab] = useState<'leaderboard' | 'studios'>(
    activeStudioSlug ? 'studios' : 'leaderboard',
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDto[]>([]);
  const [studios, setStudios] = useState<DeveloperProfileDto[]>([]);
  const [selectedStudio, setSelectedStudio] = useState<{
    profile: DeveloperProfileDto;
    games: GameSummaryDto[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      const [lbRes, devRes] = await Promise.allSettled([
        usersApi.getLeaderboard(),
        developersApi.list(),
      ]);
      if (cancelled) return;
      if (lbRes.status === 'fulfilled' && Array.isArray(lbRes.value)) {
        setLeaderboard(lbRes.value);
      }
      if (devRes.status === 'fulfilled' && Array.isArray(devRes.value)) {
        setStudios(devRes.value);
      }
      setIsLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeStudioSlug) {
      setSelectedStudio(null);
      return;
    }
    setTab('studios');
    developersApi
      .getBySlug(activeStudioSlug)
      .then((res) => setSelectedStudio(res))
      .catch(() => setSelectedStudio(null));
  }, [activeStudioSlug]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Communauté</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Classement des joueurs les plus actifs et annuaire des studios créateurs publiés.
          </p>
        </div>

        <div className="flex rounded-lg border border-border-subtle bg-surface p-1">
          <button
            type="button"
            onClick={() => {
              setTab('leaderboard');
              setSearchParams({});
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${
              tab === 'leaderboard'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Classement joueurs</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('studios')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${
              tab === 'studios'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Studios ({studios.length})</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-xl border border-border-subtle bg-surface" />
      ) : tab === 'leaderboard' ? (
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          {leaderboard.length === 0 ? (
            <div className="p-10 text-center text-sm text-ink-secondary">
              Aucune donnée de classement enregistrée pour le moment.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Classement communautaire des joueurs</caption>
              <thead className="border-b border-border-subtle bg-base text-ink-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Rang
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Joueur
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Lancements
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Temps de jeu
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Avis publiés
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {leaderboard.map((entry, idx) => (
                  <tr key={entry.userName || idx} className="hover:bg-elevated/50">
                    <td className="px-4 py-3 font-mono font-semibold text-ink-primary tabular-nums">
                      #{entry.rank ?? idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/u/${encodeURIComponent(entry.userName)}`}
                        className="inline-flex items-center gap-2.5 font-medium text-ink-primary hover:text-accent-hover"
                      >
                        <div className="h-7 w-7 overflow-hidden rounded-full border border-border-subtle bg-base">
                          <CoverImage
                            src={entry.avatarUrl}
                            alt={entry.displayName || entry.userName}
                            fallbackTitle={entry.displayName || entry.userName}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <span>{entry.displayName || entry.userName}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-ink-secondary tabular-nums">
                      {entry.totalLaunches ?? entry.totalLaunchesCount ?? entry.launchesCount ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink-secondary tabular-nums">
                      {formatPlayTime(entry.totalPlayTimeMinutes)}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink-secondary tabular-nums">
                      {entry.reviewsCount ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {selectedStudio ? (
            <div className="rounded-2xl border border-border-strong bg-surface p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-semibold text-ink-primary">
                      {selectedStudio.profile.studioName}
                    </h2>
                    {selectedStudio.profile.isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
                        <UserCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Studio vérifié
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-ink-secondary">{selectedStudio.profile.bio}</p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedStudio.profile.websiteUrl ? (
                    <a
                      href={selectedStudio.profile.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 text-xs text-ink-primary"
                    >
                      <span>Site officiel</span>
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudio(null);
                      setSearchParams({});
                    }}
                    className="rounded-lg border border-border-subtle bg-base px-3 py-1.5 text-xs text-ink-secondary hover:text-ink-primary"
                  >
                    Tous les studios
                  </button>
                </div>
              </div>

              {selectedStudio.games?.length ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {selectedStudio.games.map((g) => (
                    <GameCard key={g.id} game={g} />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">Aucun jeu publié par ce studio pour l'instant.</p>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {studios.length === 0 ? (
              <div className="col-span-full rounded-xl border border-border-subtle bg-surface p-10 text-center text-sm text-ink-secondary">
                <Users className="mx-auto mb-2 h-6 w-6 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                Aucun studio enregistré pour le moment.
              </div>
            ) : (
              studios.map((st) => (
                <article
                  key={st.id}
                  className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-5 space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-ink-primary">{st.studioName}</h3>
                      {st.isVerified ? (
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                          Vérifié
                        </span>
                      ) : null}
                    </div>
                    <p className="line-clamp-3 text-xs text-ink-secondary">{st.bio}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                    <span className="font-mono text-ink-muted tabular-nums">
                      {st.publishedGamesCount} jeux • {st.totalDownloads} téléch.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchParams({ studio: st.slug })}
                      className="font-medium text-accent-hover hover:underline"
                    >
                      Voir le catalogue
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const notifications = useNotificationStore((s) => s.notifications);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const signalrStatus = useNotificationStore((s) => s.signalrStatus);
  const isLoading = useNotificationStore((s) => s.isLoading);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);

  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter !== 'all') return n.type === filter;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Centre de notifications
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Flux temps réel SignalR ({signalrStatus}) — alertes de modération, sorties et sécurité.
          </p>
        </div>

        {unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => void markAllAsRead()}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover"
          >
            <CheckCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Tout marquer comme lu ({unreadCount})</span>
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: 'Toutes' },
          { key: 'unread', label: `Non lues (${unreadCount})` },
          { key: 'Moderation', label: 'Modération' },
          { key: 'Release', label: 'Sorties' },
          { key: 'Security', label: 'Sécurité' },
          { key: 'Community', label: 'Communauté' },
          { key: 'System', label: 'Système' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === f.key
                ? 'border-accent/40 bg-accent-soft text-accent-hover'
                : 'border-border-subtle bg-surface text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-surface border border-border-subtle" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-12 text-center space-y-2">
          <Bell className="mx-auto h-8 w-8 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <p className="text-sm font-medium text-ink-primary">Aucune notification dans cette vue</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
                n.isRead
                  ? 'border-border-subtle bg-surface'
                  : 'border-accent/35 bg-elevated'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-base px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                    {n.type}
                  </span>
                  <h2 className="text-sm font-semibold text-ink-primary">{n.title}</h2>
                  {!n.isRead ? (
                    <span className="h-2 w-2 rounded-full bg-accent" aria-label="Non lue" />
                  ) : null}
                </div>
                <p className="text-xs text-ink-secondary">{n.message}</p>
                <p className="font-mono text-[11px] text-ink-muted">{formatDateTime(n.createdAt)}</p>
              </div>

              <div className="flex items-center gap-2">
                {n.actionUrl ? (
                  <Link
                    to={n.actionUrl}
                    className="rounded-lg border border-border-subtle bg-base px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                  >
                    Ouvrir
                  </Link>
                ) : null}
                {!n.isRead ? (
                  <button
                    type="button"
                    onClick={() => void markAsRead(n.id)}
                    className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs text-ink-secondary hover:text-ink-primary"
                  >
                    Marquer lu
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
