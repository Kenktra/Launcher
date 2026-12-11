import { useMemo, useState } from 'react';
import { BarChart3, Clock, Download, Gamepad2, Star, TrendingUp, Users } from 'lucide-react';
import { useStudiosStore } from '@/launcher/studios/store';
import {
  aggregateStats,
  formatNumber,
  levelProgress,
  studioScore,
} from '@/launcher/studios/model';
import type { DailyStat, Studio, StudioGame } from '@/launcher/studios/types';
import {
  GameCover,
  LockedNotice,
  Metric,
  MiniBars,
  Panel,
  Pill,
  SectionHeading,
  Sparkline,
  Stars,
  Tabs,
} from './components';
import { can } from '@/launcher/studios/permissions';

interface Props {
  studio: Studio;
  actorPseudo: string;
}

type Period = '7' | '30' | '90';

function periodDays(period: Period): number {
  return Number(period);
}

function sumSeries(games: StudioGame[], days: number): DailyStat[] {
  const map = new Map<string, DailyStat>();
  for (const game of games) {
    for (const point of game.daily.slice(-days)) {
      const current = map.get(point.date) ?? { date: point.date, downloads: 0, players: 0, launches: 0 };
      current.downloads += point.downloads;
      current.players += point.players;
      current.launches += point.launches;
      map.set(point.date, current);
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function shortDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

export function AnalyticsTab({ studio, actorPseudo }: Props) {
  const games = useStudiosStore((state) => state.games);
  const submissions = useStudiosStore((state) => state.submissions);
  const [period, setPeriod] = useState<Period>('30');
  const canView = can(studio, actorPseudo, 'analytics.view');

  const studioGames = useMemo(
    () => games.filter((game) => game.studioId === studio.id && game.status === 'published'),
    [games, studio.id],
  );
  const stats = aggregateStats(games.filter((game) => game.studioId === studio.id));
  const series = useMemo(() => sumSeries(studioGames, periodDays(period)), [period, studioGames]);
  const periodDownloads = series.reduce((sum, point) => sum + point.downloads, 0);
  const periodPlayers = series.reduce((sum, point) => sum + point.players, 0);
  const periodLaunches = series.reduce((sum, point) => sum + point.launches, 0);
  const level = levelProgress(studio.xp);
  const score = studioScore(studio, games.filter((game) => game.studioId === studio.id));
  const pending = submissions.filter(
    (submission) => submission.studioId === studio.id && (submission.status === 'pending' || submission.status === 'reviewing'),
  ).length;

  if (!canView) {
    return (
      <LockedNotice
        title="Statistiques réservées"
        description="Ton rôle ne permet pas de consulter les statistiques du studio. Le fondateur ou un directeur peut modifier les permissions."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink-primary">Tableau de bord analytique</h2>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
Données de démonstration locales. Le serveur central collectera les mesures réelles des jeux publiés.
          </p>
        </div>
        <Tabs
          tabs={[
            { id: '7', label: '7 jours' },
            { id: '30', label: '30 jours' },
            { id: '90', label: '90 jours' },
          ]}
          active={period}
          onChange={setPeriod}
          ariaLabel="Période des statistiques"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Metric label="Téléchargements" value={formatNumber(stats.downloads)} detail="Total des jeux publiés" icon={<Download className="h-4 w-4" />} />
        <Metric label="Joueurs uniques" value={formatNumber(stats.players)} detail={`${formatNumber(stats.activePlayers)} actifs`} icon={<Users className="h-4 w-4" />} />
        <Metric label="Lancements" value={formatNumber(stats.launches)} detail={`${formatNumber(stats.playtimeHours)} h cumulées`} icon={<Gamepad2 className="h-4 w-4" />} />
        <Metric
          label="Évaluation moyenne"
          value={stats.rating > 0 ? `${stats.rating.toFixed(2)} / 5` : '—'}
          detail={`${formatNumber(stats.ratingCount)} avis`}
          icon={<Star className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Panel className="p-4">
          <SectionHeading
            title={`Téléchargements · ${period} derniers jours`}
            description={`${formatNumber(periodDownloads)} téléchargements sur la période.`}
            icon={<BarChart3 className="h-4 w-4" strokeWidth={1.8} />}
            actions={<Pill tone="info">{series.length} jour(s) de données</Pill>}
          />
          {series.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-black/15 p-5 text-center text-[11px] text-ink-muted">
              Aucune donnée quotidienne pour cette période.
            </p>
          ) : (
            <>
              <MiniBars
                data={series.map((point) => ({ label: shortDate(point.date), value: point.downloads }))}
                label={`Téléchargements quotidiens sur ${period} jours`}
                height={120}
              />
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[10px]">
                <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                  <p className="text-ink-muted">Téléchargements</p>
                  <p className="text-xs font-semibold text-ink-primary">{formatNumber(periodDownloads)}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                  <p className="text-ink-muted">Joueurs</p>
                  <p className="text-xs font-semibold text-ink-primary">{formatNumber(periodPlayers)}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                  <p className="text-ink-muted">Lancements</p>
                  <p className="text-xs font-semibold text-ink-primary">{formatNumber(periodLaunches)}</p>
                </div>
              </div>
            </>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionHeading title="Studio" icon={<TrendingUp className="h-4 w-4" strokeWidth={1.8} />} />
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-ink-muted">Niveau</span>
              <span className="font-medium text-ink-primary">{level.level} · {level.name}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round(level.progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Progression du niveau du studio">
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-accent-secondary" style={{ width: `${level.progress}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                <p className="text-ink-muted">Score actuel</p>
                <p className="text-sm font-semibold text-ink-primary">{formatNumber(score)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                <p className="text-ink-muted">Progression</p>
                <p className="text-sm font-semibold text-emerald-200">+{studio.metrics.growthPercent} %</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                <p className="text-ink-muted">Abonnés</p>
                <p className="text-sm font-semibold text-ink-primary">{formatNumber(studio.metrics.followers)}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 p-2">
                <p className="text-ink-muted">En validation</p>
                <p className="text-sm font-semibold text-ink-primary">{pending}</p>
              </div>
            </div>
            <div>
              <p className="mb-0.5 text-[10px] text-ink-muted">Joueurs actifs · {period} jours</p>
              <Sparkline
                values={series.map((point) => point.players)}
                color="#34D399"
                label={`Joueurs actifs sur ${period} jours`}
              />
            </div>
          </div>
        </Panel>
      </div>

      <Panel className="p-4">
        <SectionHeading
          title="Statistiques par jeu"
          description="Chaque jeu publié garde ses propres mesures. Les jeux en attente ne sont pas comptés."
          icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.8} />}
        />
        {stats.published.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-[11px] text-ink-muted">
            Aucun jeu publié. Les statistiques apparaîtront après la première validation.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[10px]">
              <thead className="text-[9px] uppercase tracking-wider text-ink-muted">
                <tr className="border-b border-white/10">
                  <th className="py-1.5 pr-2 font-medium">Jeu</th>
                  <th className="px-2 py-1.5 text-right font-medium">Téléch.</th>
                  <th className="px-2 py-1.5 text-right font-medium">Actifs</th>
                  <th className="px-2 py-1.5 text-right font-medium">Lancements</th>
                  <th className="px-2 py-1.5 text-right font-medium">Temps total</th>
                  <th className="px-2 py-1.5 text-right font-medium">Session moy.</th>
                  <th className="px-2 py-1.5 text-right font-medium">Note</th>
                  <th className="px-2 py-1.5 font-medium">Tendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {stats.published.map((game) => {
                  const averageMinutes =
                    game.launches > 0 ? (game.playtimeHours * 60) / game.launches : 0;
                  return (
                    <tr key={game.id} className="text-ink-secondary">
                      <td className="py-2 pr-2">
                        <div className="flex items-center gap-2">
                          <GameCover game={game} className="h-8 w-12 shrink-0 rounded" label={false} />
                          <div>
                            <p className="text-[11px] font-medium text-ink-primary">{game.name}</p>
                            <p className="text-[9px] text-ink-muted">v{game.version} · {game.category}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right">{formatNumber(game.downloads)}</td>
                      <td className="px-2 py-2 text-right">{formatNumber(game.activePlayers)}</td>
                      <td className="px-2 py-2 text-right">{formatNumber(game.launches)}</td>
                      <td className="px-2 py-2 text-right">{formatNumber(game.playtimeHours)} h</td>
                      <td className="px-2 py-2 text-right">{Math.round(averageMinutes)} min</td>
                      <td className="px-2 py-2 text-right"><Stars rating={gameRatingValue(game)} count={game.ratingCount} /></td>
                      <td className="px-2 py-2">
                        <div className="w-24">
                          <Sparkline
                            values={game.daily.slice(-7).map((point) => point.downloads)}
                            label={`Tendance de ${game.name}`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-ink-muted">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Session moyenne calculée à partir du temps de jeu et des lancements enregistrés.
          <span className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5">
            Données de démonstration locales pour les studios fictifs
          </span>
        </div>
      </Panel>
    </div>
  );
}

function gameRatingValue(game: StudioGame): number {
  return game.ratingCount > 0 ? game.rating : 0;
}
