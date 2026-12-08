import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Filter,
  Gamepad2,
  Globe,
  History,
  Info,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  ActivePlayCalculationRule,
  GameSessionRecordDto,
  PerGameStatisticsDto,
  StatisticsPeriodFilter,
} from '@shared/contracts';
import { useEcosystemStore } from '@/stores/ecosystemStore';

const PERIOD_OPTIONS: Array<{ key: StatisticsPeriodFilter; label: string }> = [
  { key: 'today', label: "Aujourd'hui" },
  { key: 'week', label: 'Cette semaine' },
  { key: 'month', label: 'Ce mois-ci' },
  { key: 'year', label: 'Cette année' },
  { key: 'all', label: 'Depuis la création' },
  { key: 'custom', label: 'Période personnalisée' },
];

export function formatDurationHuman(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 min';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours === 0) return `${Math.max(1, minutes)} min`;
  return `${hours} h ${String(minutes).padStart(2, '0')} min`;
}

export function MyStatisticsPage() {
  const bundle = useEcosystemStore((s) => s.bundle);
  const isLoading = useEcosystemStore((s) => s.isLoading);
  const selectedPeriod = useEcosystemStore((s) => s.selectedPeriod);
  const customFrom = useEcosystemStore((s) => s.customFrom);
  const customTo = useEcosystemStore((s) => s.customTo);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const setPeriodFilter = useEcosystemStore((s) => s.setPeriodFilter);
  const updateActiveTimeRule = useEcosystemStore((s) => s.updateActiveTimeRule);
  const correctSession = useEcosystemStore((s) => s.correctSession);

  const [chartResolution, setChartResolution] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [selectedGameId, setSelectedGameId] = useState<string>('all');
  const [editingSession, setEditingSession] = useState<GameSessionRecordDto | null>(null);
  const [correctedMinutesInput, setCorrectedMinutesInput] = useState<string>('45');
  const [correctionNoteInput, setCorrectionNoteInput] = useState<string>('');
  const [localFrom, setLocalFrom] = useState<string>(customFrom || '2026-11-01');
  const [localTo, setLocalTo] = useState<string>(customTo || '2026-12-31');

  useEffect(() => {
    if (!bundle) {
      void loadEcosystem();
    }
  }, [bundle, loadEcosystem]);

  if (isLoading && !bundle) {
    return (
      <div className="space-y-6">
        <div className="h-28 animate-pulse rounded-2xl border border-white/10 bg-surface" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl border border-white/10 bg-surface" />
          ))}
        </div>
      </div>
    );
  }

  if (!bundle) return null;

  const { statistics } = bundle;

  const activeSeries =
    chartResolution === 'daily'
      ? statistics.dailyPlayTimeSeries
      : chartResolution === 'weekly'
        ? statistics.weeklyPlayTimeSeries
        : statistics.monthlyPlayTimeSeries;

  const maxChartMinutes = Math.max(10, ...activeSeries.map((pt) => pt.playTimeMinutes));

  const filteredSessionHistory = statistics.recentSessions.filter((s) =>
    selectedGameId === 'all' ? true : s.gameId === selectedGameId,
  );

  const selectedPerGameDetail: PerGameStatisticsDto | null =
    selectedGameId === 'all'
      ? null
      : statistics.perGameStats.find((g) => g.gameId === selectedGameId) ?? null;

  const handleSaveSessionCorrection = async () => {
    if (!editingSession) return;
    const mins = Math.max(0, Number(correctedMinutesInput) || 0);
    await correctSession(editingSession.id, mins, correctionNoteInput);
    setEditingSession(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Temporal Filter Bar */}
      <header className="liquid-glass-card space-y-5 rounded-2xl border border-white/16 p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
                <BarChart3 className="h-3.5 w-3.5" />
                MY STATISTICS — ANALYTIQUE JOUEUR & HISTORIQUE
              </span>
              <span className="font-mono text-xs text-ink-muted">
                Niveau {statistics.level} · {statistics.levelTitle} ({statistics.totalXp} XP)
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              Centre de Statistiques de {statistics.displayName}
            </h1>
            <p className="max-w-3xl text-sm text-ink-secondary">
              Analyse détaillée de votre temps de jeu actif, de vos sessions Web & Desktop, de la répartition par titre et de la télémétrie vérifiée.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/universe"
              className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/18 bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-white/[0.15]"
            >
              <Globe className="h-4 w-4" />
              <span>Explorer MY UNIVERSE</span>
            </Link>
            <Link
              to="/discoveries"
              className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/14 bg-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:border-white/28"
            >
              <Sparkles className="h-4 w-4 text-ink-secondary" />
              <span>DISCOVERIES</span>
            </Link>
          </div>
        </div>

        {/* Period Filter Buttons + Active Play Calculation Rule */}
        <div className="flex flex-col justify-between gap-4 border-t border-white/10 pt-4 xl:flex-row xl:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-ink-muted">
              <Calendar className="h-3.5 w-3.5" />
              Période :
            </span>
            {PERIOD_OPTIONS.map((opt) => {
              const active = selectedPeriod === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => void setPeriodFilter(opt.key, localFrom, localTo)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-white/30 bg-white/[0.16] text-ink-primary shadow-sm'
                      : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:border-white/20 hover:text-ink-primary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-ink-muted" htmlFor="active-calc-rule">
              Règle temps actif :
            </label>
            <select
              id="active-calc-rule"
              value={statistics.activePlayCalcRule}
              onChange={(e) =>
                void updateActiveTimeRule(e.target.value as ActivePlayCalculationRule)
              }
              className="rounded-xl border border-white/16 bg-surface px-3 py-1.5 text-xs text-ink-primary"
            >
              <option value="balanced_5m_grace">
                Équilibré (Temps actif + tolérance pauses &le; 5 min)
              </option>
              <option value="strict_focus">
                Focus strict (Exclut 100% du temps en arrière-plan)
              </option>
              <option value="all_open_time">
                Temps total d’ouverture (Inclut l’arrière-plan)
              </option>
            </select>
          </div>
        </div>

        {selectedPeriod === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/12 bg-black/25 p-3">
            <div>
              <label className="mb-1 block text-[11px] text-ink-muted">Date de début</label>
              <input
                type="date"
                value={localFrom}
                onChange={(e) => setLocalFrom(e.target.value)}
                className="rounded-lg border border-white/14 bg-surface px-2.5 py-1 text-xs text-ink-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-ink-muted">Date de fin</label>
              <input
                type="date"
                value={localTo}
                onChange={(e) => setLocalTo(e.target.value)}
                className="rounded-lg border border-white/14 bg-surface px-2.5 py-1 text-xs text-ink-primary"
              />
            </div>
            <button
              type="button"
              onClick={() => void setPeriodFilter('custom', localFrom, localTo)}
              className="rounded-lg border border-white/24 bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.2]"
            >
              Appliquer la période
            </button>
          </div>
        )}
      </header>

      {/* Global Player KPIs Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="liquid-glass-card rounded-2xl border border-white/14 p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Temps total de jeu effectif</span>
            <Clock className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-ink-primary">
            {formatDurationHuman(statistics.totalEffectivePlaySeconds)}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Actif : {formatDurationHuman(statistics.totalActivePlaySeconds)}</span>
            <span className="text-ink-muted">
              Veille : {formatDurationHuman(statistics.totalBackgroundSeconds)}
            </span>
          </div>
        </div>

        <div className="liquid-glass-card rounded-2xl border border-white/14 p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Catalogue & Jeux réellement joués</span>
            <Gamepad2 className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-ink-primary">
            {statistics.reallyPlayedGamesCount} / {statistics.ownedOrAccessibleGamesCount}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Lancés : {statistics.launchedGamesCount}</span>
            <span>Terminés : {statistics.completedGamesCount}</span>
          </div>
        </div>

        <div className="liquid-glass-card rounded-2xl border border-white/14 p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Sessions & Durée moyenne</span>
            <Activity className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-ink-primary">
            {statistics.totalSessionsCount} sessions
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Moy. : {formatDurationHuman(statistics.averageSessionSeconds)}</span>
            <span>Record : {formatDurationHuman(statistics.bestSessionSeconds)}</span>
          </div>
        </div>

        <div className="liquid-glass-card rounded-2xl border border-white/14 p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Jeu le plus joué & Favori</span>
            <TrendingUp className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-ink-primary">
            {statistics.mostPlayedGame?.title || 'Aucune session'}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
            <span>
              {statistics.mostPlayedGame
                ? formatDurationHuman(statistics.mostPlayedGame.playTimeSeconds)
                : '—'}
            </span>
            <span className="truncate text-ink-muted">
              Favori : {statistics.favoriteGame?.title.replace(' [DÉMO]', '') || '—'}
            </span>
          </div>
        </div>
      </section>

      {/* Interactive SVG Charts: Activity Evolution + Game Distribution */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Play Time & Sessions Evolution SVG Chart */}
        <div className="liquid-glass-card flex flex-col justify-between rounded-2xl border border-white/14 p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink-primary">
                Évolution de l’Activité & Temps de Jeu
              </h2>
              <p className="text-xs text-ink-secondary">
                Visualisation du temps de jeu effectif (en minutes) et du nombre de sessions enregistrées.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-white/12 bg-black/30 p-1">
              {(
                [
                  { id: 'daily', label: 'Par jour' },
                  { id: 'weekly', label: 'Par semaine' },
                  { id: 'monthly', label: 'Par mois' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartResolution(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartResolution === tab.id
                      ? 'bg-white/[0.16] text-ink-primary'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative h-64 w-full">
            <svg
              viewBox="0 0 640 220"
              className="h-full w-full overflow-visible"
              role="img"
              aria-label="Graphique d'évolution du temps de jeu"
            >
              <defs>
                <linearGradient id="stat-bar-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="rgba(244,246,250,0.82)" />
                  <stop offset="100%" stopColor="rgba(160,170,190,0.22)" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = 180 - ratio * 150;
                const val = Math.round(ratio * maxChartMinutes);
                return (
                  <g key={`grid-${idx}`}>
                    <line
                      x1="44"
                      y1={y}
                      x2="620"
                      y2={y}
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="3 4"
                    />
                    <text
                      x="36"
                      y={y + 4}
                      textAnchor="end"
                      fill="rgba(160,168,184,0.75)"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {val}m
                    </text>
                  </g>
                );
              })}

              {/* Bars + Connecting Trend Line */}
              {activeSeries.map((pt, idx) => {
                const count = Math.max(1, activeSeries.length);
                const slotWidth = 560 / count;
                const barWidth = Math.min(44, slotWidth * 0.54);
                const xCenter = 54 + idx * slotWidth + slotWidth / 2;
                const barHeight = Math.max(
                  4,
                  (pt.playTimeMinutes / maxChartMinutes) * 150,
                );
                const yTop = 180 - barHeight;

                return (
                  <g key={pt.label + idx}>
                    <rect
                      x={xCenter - barWidth / 2}
                      y={yTop}
                      width={barWidth}
                      height={barHeight}
                      rx="6"
                      fill="url(#stat-bar-grad)"
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth="1"
                    />
                    <text
                      x={xCenter}
                      y={yTop - 6}
                      textAnchor="middle"
                      fill="rgba(244,246,250,0.92)"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.playTimeMinutes}m ({pt.sessionsCount}s)
                    </text>
                    <text
                      x={xCenter}
                      y="202"
                      textAnchor="middle"
                      fill="rgba(180,188,202,0.88)"
                      fontSize="11"
                      fontFamily="Inter, sans-serif"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-ink-muted">
            <span>
              Première session :{' '}
              <strong className="text-ink-secondary">
                {statistics.firstSessionAt
                  ? new Date(statistics.firstSessionAt).toLocaleDateString('fr-FR')
                  : '—'}
              </strong>
            </span>
            <span>
              Dernière activité :{' '}
              <strong className="text-ink-secondary">
                {statistics.lastActivityAt
                  ? new Date(statistics.lastActivityAt).toLocaleString('fr-FR')
                  : '—'}
              </strong>
            </span>
          </div>
        </div>

        {/* Right: Play-Time Distribution Between Games */}
        <div className="liquid-glass-card flex flex-col justify-between rounded-2xl border border-white/14 p-6 lg:col-span-5">
          <div>
            <h2 className="text-base font-bold text-ink-primary">
              Répartition du Temps de Jeu par Titre
            </h2>
            <p className="text-xs text-ink-secondary">
              Part relative de chaque jeu dans votre activité totale sur la période sélectionnée.
            </p>

            <div className="mt-5 space-y-4">
              {statistics.gameDistribution.map((dist) => (
                <div key={dist.gameId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <Link
                      to={`/games/${dist.gameSlug}`}
                      className="font-semibold text-ink-primary hover:underline"
                    >
                      {dist.gameTitle}
                    </Link>
                    <span className="font-mono text-ink-secondary">
                      {formatDurationHuman(dist.playTimeSeconds)} · {dist.sharePercent}% (
                      {dist.sessionsCount} sess.)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-zinc-400 via-zinc-200 to-white transition-all duration-300"
                      style={{ width: `${Math.max(4, dist.sharePercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-white/12 bg-white/[0.03] p-3.5 text-xs text-ink-secondary">
            <div className="flex items-center gap-2 font-semibold text-ink-primary">
              <Info className="h-4 w-4 text-ink-secondary" />
              <span>Distinction stricte des sources statistiques</span>
            </div>
            <p className="mt-1 text-ink-muted">
              Les durées, sessions et fréquences sont calculées par le moteur du launcher (
              <code className="text-ink-secondary">launcher_computed</code>). La progression interne
              et les trophées proviennent exclusivement des jeux supportant la télémétrie (
              <code className="text-ink-secondary">game_telemetry</code>) et ne sont jamais inventés.
            </p>
          </div>
        </div>
      </section>

      {/* Per-Game Detailed Breakdown Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-ink-primary">
              Statistiques Détaillées par Jeu ({statistics.perGameStats.length})
            </h2>
            <p className="text-xs text-ink-secondary">
              Comparaison mensuelle (Ce mois-ci vs Mois précédent), records de session et état de la télémétrie interne.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {statistics.perGameStats.map((g) => {
            const monthDiffSec = g.playTimeThisMonthSeconds - g.playTimeLastMonthSeconds;
            return (
              <div
                key={g.gameId}
                className="liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border border-white/14 p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={g.coverImageUrl}
                      alt={g.gameTitle}
                      className="h-14 w-14 rounded-xl border border-white/16 object-cover"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/games/${g.gameSlug}`}
                          className="text-base font-bold text-ink-primary hover:underline"
                        >
                          {g.gameTitle}
                        </Link>
                        {g.isCompleted && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/24 bg-white/[0.12] px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-primary">
                            <CheckCircle2 className="h-3 w-3" />
                            TERMINÉ 100%
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <span>{g.launchesCount} lancements</span>
                        <span>·</span>
                        <span>{g.sessionsCount} sessions</span>
                        <span>·</span>
                        <span>
                          Dernière session :{' '}
                          {g.lastPlayedAt
                            ? new Date(g.lastPlayedAt).toLocaleDateString('fr-FR')
                            : 'Jamais'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedGameId((cur) => (cur === g.gameId ? 'all' : g.gameId))
                    }
                    className="rounded-xl border border-white/16 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.14]"
                  >
                    {selectedGameId === g.gameId ? 'Voir tous' : 'Filtrer historique'}
                  </button>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block text-[10px] uppercase text-ink-muted">
                      Temps total joué
                    </span>
                    <span className="font-mono font-semibold text-ink-primary">
                      {formatDurationHuman(g.totalEffectivePlaySeconds)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-ink-muted">
                      Session moy. / Record
                    </span>
                    <span className="font-mono text-ink-secondary">
                      {formatDurationHuman(g.averageSessionSeconds)} /{' '}
                      {formatDurationHuman(g.bestSessionSeconds)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-ink-muted">
                      Cette semaine
                    </span>
                    <span className="font-mono text-ink-secondary">
                      {formatDurationHuman(g.playTimeThisWeekSeconds)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-ink-muted">
                      Ce mois vs Précédent
                    </span>
                    <span className="font-mono text-ink-primary">
                      {formatDurationHuman(g.playTimeThisMonthSeconds)}{' '}
                      <span className="text-[11px] text-ink-muted">
                        ({monthDiffSec >= 0 ? '+' : '-'}
                        {formatDurationHuman(Math.abs(monthDiffSec))})
                      </span>
                    </span>
                  </div>
                </div>

                {/* Strict Source Distinction: Launcher-Computed vs Game Telemetry */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
                  <span className="font-mono text-[11px] text-ink-muted">
                    Source durée : <strong className="text-ink-secondary">Calculé par le Launcher</strong>
                  </span>

                  {g.gameTelemetryAvailable ? (
                    <div className="flex items-center gap-3">
                      <span className="rounded-md border border-white/18 bg-white/[0.07] px-2 py-0.5 font-mono text-[11px] text-ink-primary">
                        Télémétrie jeu : Progression {g.completionPercent ?? 0}%
                      </span>
                      <span className="font-mono text-[11px] text-ink-secondary">
                        Succès :{' '}
                        {g.achievements?.filter((a) => a.unlocked).length ?? 0}/
                        {g.achievements?.length ?? 0}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-ink-muted">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Télémétrie interne non fournie par ce jeu (aucune donnée fabriquée)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete Activity & Session History with Anomaly Correction */}
      <section className="liquid-glass-card space-y-4 rounded-2xl border border-white/14 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-ink-secondary" />
            <div>
              <h2 className="text-base font-bold text-ink-primary">
                Historique d’Activité & Journal des Sessions ({filteredSessionHistory.length})
              </h2>
              <p className="text-xs text-ink-secondary">
                Chaque lancement Web ou Desktop est horodaté avec distinction temps actif / veille et possibilité de corriger une session anormale.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-ink-muted" />
            <select
              value={selectedGameId}
              onChange={(e) => setSelectedGameId(e.target.value)}
              className="rounded-xl border border-white/16 bg-surface px-3 py-1.5 text-xs text-ink-primary"
            >
              <option value="all">Tous les jeux ({statistics.recentSessions.length})</option>
              {statistics.perGameStats.map((g) => (
                <option key={g.gameId} value={g.gameId}>
                  {g.gameTitle} ({g.sessionsCount} sessions)
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedPerGameDetail && selectedPerGameDetail.gameTelemetryAvailable && (
          <div className="rounded-xl border border-white/14 bg-white/[0.04] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-primary">
              Succès récupérés directement depuis {selectedPerGameDetail.gameTitle}
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {selectedPerGameDetail.achievements?.map((ach) => (
                <div
                  key={ach.id}
                  className={`rounded-xl border p-3 text-xs ${
                    ach.unlocked
                      ? 'border-white/24 bg-white/[0.09] text-ink-primary'
                      : 'border-white/10 bg-black/20 text-ink-muted opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{ach.title}</span>
                    <span className="font-mono text-[10px]">
                      {ach.unlocked ? 'DÉBLOQUÉ' : 'VERROUILLÉ'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-secondary">{ach.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 font-mono text-[11px] uppercase text-ink-muted">
                <th className="pb-2.5 pr-4">Jeu</th>
                <th className="pb-2.5 pr-4">Date & Heure</th>
                <th className="pb-2.5 pr-4">Mode</th>
                <th className="pb-2.5 pr-4">Temps Actif</th>
                <th className="pb-2.5 pr-4">Arrière-plan</th>
                <th className="pb-2.5 pr-4">Temps Effectif Retenu</th>
                <th className="pb-2.5 pr-4">Statut</th>
                <th className="pb-2.5 text-right">Correction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {filteredSessionHistory.map((sess) => (
                <tr key={sess.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-semibold text-ink-primary">{sess.gameTitle}</td>
                  <td className="py-3 pr-4 font-mono text-ink-secondary">
                    {new Date(sess.startedAt).toLocaleString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-3 pr-4 font-mono uppercase text-ink-muted">
                    {sess.environment} ({sess.runtime})
                  </td>
                  <td className="py-3 pr-4 font-mono text-ink-secondary">
                    {formatDurationHuman(sess.activePlaySeconds)}
                  </td>
                  <td className="py-3 pr-4 font-mono text-ink-muted">
                    {formatDurationHuman(sess.backgroundSeconds)}
                  </td>
                  <td className="py-3 pr-4 font-mono font-semibold text-ink-primary">
                    {formatDurationHuman(sess.effectivePlaySeconds)}
                  </td>
                  <td className="py-3 pr-4">
                    <span className="rounded-md border border-white/14 bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                      {sess.status === 'manually_corrected'
                        ? 'Corrigée manuellement'
                        : sess.status === 'interrupted_recovered'
                          ? 'Récupérée après interruption'
                          : sess.status === 'active'
                            ? 'En cours'
                            : 'Complétée'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSession(sess);
                        setCorrectedMinutesInput(
                          String(Math.max(1, Math.round(sess.effectivePlaySeconds / 60))),
                        );
                        setCorrectionNoteInput(
                          sess.correctionNote || 'Ajustement d’une session restée ouverte en veille.',
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-white/25 hover:text-ink-primary"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Ajuster</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Manual Anomaly Session Correction Modal */}
      {editingSession && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="liquid-glass-card w-full max-w-md space-y-4 rounded-2xl border border-white/20 bg-surface p-6 shadow-2xl">
            <h3 className="text-base font-bold text-ink-primary">
              Corriger une session anormale — {editingSession.gameTitle}
            </h3>
            <p className="text-xs text-ink-secondary">
              Si un jeu est resté ouvert par erreur ou a subi une fermeture inattendue, ajustez sa durée effective. Vos statistiques, votre XP et MY UNIVERSE seront recalculés immédiatement.
            </p>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Durée effective réelle (en minutes)
              </label>
              <input
                type="number"
                min={0}
                max={1440}
                value={correctedMinutesInput}
                onChange={(e) => setCorrectedMinutesInput(e.target.value)}
                className="w-full rounded-xl border border-white/16 bg-elevated px-3 py-2 font-mono text-sm text-ink-primary"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Motif de correction
              </label>
              <input
                type="text"
                value={correctionNoteInput}
                onChange={(e) => setCorrectionNoteInput(e.target.value)}
                className="w-full rounded-xl border border-white/16 bg-elevated px-3 py-2 text-xs text-ink-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="rounded-xl border border-white/14 px-3.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSessionCorrection()}
                className="rounded-xl border border-white/25 bg-white/[0.15] px-4 py-2 text-xs font-semibold text-ink-primary hover:bg-white/[0.24]"
              >
                Appliquer & Recalculer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
