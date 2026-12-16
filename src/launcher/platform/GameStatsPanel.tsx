import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Download, HardDrive, Info, Play, Radio, Users } from 'lucide-react';
import type { StudioGame } from '../studios/types';
import { usePlatformStore } from './store';
import { ANALYTICS_WINDOW_DAYS, computePublicStats } from './analytics';
import { CHANNEL_BY_ID } from './publish';
import { formatDateTime } from './utils';

const SESSION_HEARTBEAT_MS = 60_000;

function Kpi({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-ink-muted">{label}</span>
        <span className="text-ink-muted" aria-hidden="true">
          {icon}
        </span>
      </div>
      <p className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-ink-primary">{value}</p>
      {detail ? <p className="mt-0.5 text-[0.625rem] leading-snug text-ink-muted">{detail}</p> : null}
    </div>
  );
}

function formatNumber(value: number): string {
  return value.toLocaleString('fr-FR');
}

function shortDate(value: string): string {
  const [, month, day] = value.split('-');
  return `${day}/${month}`;
}

function DownloadsChart({ points }: { points: { date: string; downloads: number }[] }) {
  const max = Math.max(1, ...points.map((point) => point.downloads));
  const total = points.reduce((sum, point) => sum + point.downloads, 0);
  const chartWidth = 660;
  const chartHeight = 132;
  const slot = chartWidth / Math.max(1, points.length);
  const barWidth = Math.max(4, slot - 6);
  const baseline = 104;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
          <BarChart3 className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
          Évolution des téléchargements réussis · {ANALYTICS_WINDOW_DAYS} jours
        </p>
        <span className="text-[0.625rem] text-ink-muted">
          {formatNumber(total)} sur la période
        </span>
      </div>
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="mt-2 h-32 w-full"
        role="img"
        aria-label={`Graphique des téléchargements réussis sur ${ANALYTICS_WINDOW_DAYS} jours : ${total} au total.`}
      >
        <line x1="8" y1={baseline + 0.5} x2={chartWidth - 8} y2={baseline + 0.5} stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
        {points.map((point, index) => {
          const height = point.downloads > 0 ? Math.max(3, (point.downloads / max) * 88) : 1;
          const x = 8 + index * slot + (slot - barWidth) / 2;
          const y = baseline - height;
          return (
            <rect
              key={point.date}
              x={x}
              y={y}
              width={barWidth}
              height={height}
              rx="2"
              fill={point.downloads > 0 ? 'var(--accent-primary, #6ea8ff)' : 'rgba(255,255,255,0.10)'}
            >
              <title>
                {point.date} : {point.downloads} téléchargement(s) réussi(s)
              </title>
            </rect>
          );
        })}
        <text x="8" y="124" fill="rgba(255,255,255,0.5)" fontSize="10">
          {shortDate(points[0]?.date ?? '')}
        </text>
        <text x={chartWidth / 2} y="124" textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="10">
          {shortDate(points[Math.floor(points.length / 2)]?.date ?? '')}
        </text>
        <text x={chartWidth - 8} y="124" textAnchor="end" fill="rgba(255,255,255,0.5)" fontSize="10">
          {shortDate(points[points.length - 1]?.date ?? '')}
        </text>
      </svg>
      {total === 0 ? (
        <p className="text-[0.625rem] text-ink-muted">
          Aucun téléchargement réussi enregistré sur la période.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Section « Statistiques publiques » d’un jeu publié.
 * La présence de l’utilisateur sur la fiche est enregistrée par un heartbeat
 * réel (toutes les 60 s) avec expiration automatique après 2 minutes.
 * Aucune donnée personnelle n’est affichée ni stockée dans les événements.
 */
export function GameStatsPanel({ game, compact = false }: { game: StudioGame; compact?: boolean }) {
  const events = usePlatformStore((state) => state.events);
  const heartbeat = usePlatformStore((state) => state.heartbeatGameSession);
  const endSession = usePlatformStore((state) => state.endGameSession);
  const sessionRef = useRef<string>(`sess-${Math.random().toString(36).slice(2, 10)}`);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const sessionId = sessionRef.current;
    heartbeat(game.id, sessionId);
    const heartbeatTimer = window.setInterval(() => {
      heartbeat(game.id, sessionId);
    }, SESSION_HEARTBEAT_MS);
    const tickTimer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    const handleUnload = () => {
      endSession(game.id, sessionId);
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.clearInterval(heartbeatTimer);
      window.clearInterval(tickTimer);
      window.removeEventListener('beforeunload', handleUnload);
      endSession(game.id, sessionId);
    };
  }, [game.id, heartbeat, endSession]);

  // `tick` force le recalcul périodique (expiration des sessions, horloge).
  const stats = useMemo(
    () => computePublicStats(game, events, Date.now()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, events, tick],
  );

  return (
    <section
      data-testid="public-stats"
      className={`liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] ${compact ? 'mt-4 p-3.5' : 'mt-6 p-5'}`}
      aria-label={`Statistiques publiques de ${game.name}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-semibold tracking-tight text-ink-primary">
            <BarChart3 className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Statistiques publiques
          </h2>
          <p className="mt-0.5 text-[0.6875rem] text-ink-muted">
            Compteurs agrégés et anonymes, visibles par tous. Actualisation locale limitée à toutes les 30 s.
          </p>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[0.625rem] text-ink-muted">
          Dernière mise à jour {formatDateTime(stats.generatedAt, true)}
        </span>
      </div>

      <div className={`mt-3 grid gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5'}`}>
        <Kpi
          label="Téléchargements réussis"
          value={formatNumber(stats.totalDownloads)}
          detail="Cumul depuis la publication"
          icon={<Download className="h-3.5 w-3.5" strokeWidth={1.8} />}
        />
        <Kpi
          label="Téléchargements récents"
          value={formatNumber(stats.recentDownloads)}
          detail={`30 derniers jours`}
          icon={<BarChart3 className="h-3.5 w-3.5" strokeWidth={1.8} />}
        />
        <Kpi
          label="Joueurs en ligne"
          value={formatNumber(stats.onlinePlayers)}
          detail="Sessions actives de moins de 2 min"
          icon={<Radio className="h-3.5 w-3.5" strokeWidth={1.8} />}
        />
        <Kpi
          label="Joueurs ayant lancé"
          value={formatNumber(stats.launchers)}
          detail={`${formatNumber(stats.launches)} lancement(s)`}
          icon={<Play className="h-3.5 w-3.5" strokeWidth={1.8} />}
        />
        <Kpi
          label="Utilisateurs possédant le jeu"
          value={formatNumber(stats.owners)}
          detail={`${formatNumber(stats.installs)} installation(s) enregistrée(s)`}
          icon={<Users className="h-3.5 w-3.5" strokeWidth={1.8} />}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-white/8 bg-black/15 px-3 py-2 text-[0.625rem] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <HardDrive className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          Intentions de téléchargement (téléchargements lancés) :{' '}
          <strong className="font-semibold text-ink-secondary">{formatNumber(stats.downloadStarted)}</strong>
        </span>
        <span>
          Téléchargements réussis enregistrés :{' '}
          <strong className="font-semibold text-ink-secondary">{formatNumber(stats.downloadCompleted)}</strong>
        </span>
      </div>

      <div className="mt-4 rounded-xl border border-white/10 bg-black/15 p-3.5">
        <DownloadsChart points={stats.daily} />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h3 className="text-xs font-semibold text-ink-primary">Historique des versions</h3>
          {stats.versions.length === 0 ? (
            <p className="mt-1 text-[0.6875rem] text-ink-muted">Aucune version publiée pour le moment.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {stats.versions.map((version) => {
                const channel = CHANNEL_BY_ID[version.channel] ?? CHANNEL_BY_ID.stable;
                return (
                  <li
                    key={`${version.version}-${version.createdAt}`}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-white/8 bg-black/15 px-2.5 py-1.5 text-[0.6875rem]"
                  >
                    <span className="font-semibold text-ink-primary">v{version.version}</span>
                    <span className={`rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-semibold ${channel.badgeClass}`}>
                      {channel.short}
                    </span>
                    <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[0.5625rem] text-ink-secondary">
                      {version.status === 'published' ? 'Publiée' : 'Remplacée'}
                    </span>
                    <span className="text-ink-muted">{formatDateTime(version.createdAt)}</span>
                    {version.notes ? (
                      <span className="w-full truncate text-ink-muted" title={version.notes}>
                        {version.notes}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <details className="rounded-xl border border-white/10 bg-black/15 p-3 text-[0.6875rem] text-ink-secondary" open={!compact}>
          <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-ink-primary">
            <Info className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Définitions et confidentialité
          </summary>
          <ul className="mt-2 space-y-1.5">
            {stats.definitions.map((definition) => (
              <li key={definition.label}>
                <span className="font-medium text-ink-primary">{definition.label} :</span>{' '}
                {definition.description}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[0.625rem] leading-relaxed text-ink-muted">
            Confidentialité : seuls des compteurs agrégés sont exposés publiquement. Aucun pseudo, aucune
            adresse e-mail, aucun identifiant de session et aucune donnée personnelle ne figure dans les
            statistiques publiées.
          </p>
        </details>
      </div>
    </section>
  );
}
