import type { ReleaseChannel, StudioGame } from '../studios/types';
import { CHANNEL_BY_ID } from './publish';

/**
 * Statistiques publiques — domaine pur.
 *
 * Concepts strictement distincts :
 * - téléchargement (intention) : `download_started` ;
 * - téléchargement réussi : `download_completed` (dédupliqué par downloadId) ;
 * - installation : `install` (unique par appareil/compte et version) ;
 * - lancement : `launch` (chaque lancement réel, jamais un événement rejoué) ;
 * - joueur actif : session avec heartbeat de moins que TTL_SESSION (2 min).
 *
 * Aucune donnée personnelle n’est stockée ni exposée dans la projection
 * publique : seules des références anonymes hachées servent aux comptages.
 */

export type GameEventType =
  | 'download_started'
  | 'download_completed'
  | 'install'
  | 'launch'
  | 'session_heartbeat'
  | 'session_end';

export const GAME_EVENT_TYPES: GameEventType[] = [
  'download_started',
  'download_completed',
  'install',
  'launch',
  'session_heartbeat',
  'session_end',
];

export interface GameEvent {
  id: string;
  gameId: string;
  type: GameEventType;
  /** Horodatage ISO 8601. */
  at: string;
  /** Empreinte anonyme non réversible du compte ou de l’appareil. */
  actorRef?: string;
  sessionId?: string;
  version?: string;
  downloadId?: string;
}

export interface GameEventInput {
  id?: string;
  gameId: string;
  type: GameEventType;
  at?: string | number;
  actorRef?: string;
  sessionId?: string;
  version?: string;
  downloadId?: string;
}

export const ANALYTICS_SESSION_TTL_MS = 120_000;
export const ANALYTICS_WINDOW_DAYS = 30;
export const MAX_EVENT_LOG = 5000;

export const EVENT_DEFINITIONS: { id: GameEventType; label: string; description: string }[] = [
  {
    id: 'download_started',
    label: 'Téléchargement (intention)',
    description:
      'Le joueur lance un téléchargement. Cette intention ne garantit pas que le fichier a été reçu en entier.',
  },
  {
    id: 'download_completed',
    label: 'Téléchargement réussi',
    description:
      'Le fichier a été reçu et terminé. Seul ce compteur entre dans les téléchargements totaux et récents.',
  },
  {
    id: 'install',
    label: 'Installation',
    description:
      'Le jeu a été installé sur un appareil. Une même installation (compte/appareil et version) n’est comptée qu’une fois.',
  },
  {
    id: 'launch',
    label: 'Lancement',
    description:
      'Le jeu a réellement été démarré. Un événement rejoué avec le même identifiant n’est jamais compté deux fois.',
  },
  {
    id: 'session_heartbeat',
    label: 'Joueur actif (en ligne)',
    description:
      'Session avec un signal de présence de moins de 2 minutes. La session expire automatiquement sans nouveau signal.',
  },
];

export function toIsoTimestamp(value?: string | number): string | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return new Date(value).toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isNaN(parsed)) return null;
    return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

export function normalizeGameEvent(input: GameEventInput): GameEvent | null {
  if (!input.gameId || !GAME_EVENT_TYPES.includes(input.type)) return null;
  const at = toIsoTimestamp(input.at);
  if (!at) return null;
  const id = input.id?.trim();
  if (!id) return null;
  return {
    id,
    gameId: input.gameId,
    type: input.type,
    at,
    ...(input.actorRef ? { actorRef: input.actorRef } : {}),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.version ? { version: input.version } : {}),
    ...(input.downloadId ? { downloadId: input.downloadId } : {}),
  };
}

export interface PublicVersionInfo {
  version: string;
  channel: ReleaseChannel;
  status: string;
  createdAt: string;
  notes: string;
}

export interface PublicDailyPoint {
  date: string;
  downloads: number;
  launches: number;
}

export interface PublicGameStats {
  gameId: string;
  generatedAt: string;
  /** Téléchargements réussis : base agrégée héritée + événements dédupliqués. */
  totalDownloads: number;
  /** Téléchargements réussis sur les 30 derniers jours. */
  recentDownloads: number;
  /** Intentions de téléchargement enregistrées (download_started). */
  downloadStarted: number;
  /** Téléchargements réussis enregistrés localement (download_completed). */
  downloadCompleted: number;
  /** Installations enregistrées (uniques par compte/appareil et version). */
  installs: number;
  /** Joueurs ayant lancé le jeu (base + acteurs anonymes uniques). */
  launchers: number;
  /** Nombre total de lancements. */
  launches: number;
  /** Utilisateurs possédant le jeu (base + installations uniques). */
  owners: number;
  /** Joueurs actuellement en ligne (sessions actives non expirées). */
  onlinePlayers: number;
  daily: PublicDailyPoint[];
  versions: PublicVersionInfo[];
  definitions: { label: string; description: string }[];
}

function validChannel(channel: string | undefined): ReleaseChannel {
  return channel && channel in CHANNEL_BY_ID ? (channel as ReleaseChannel) : 'stable';
}

function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function dedupeEvents(events: GameEvent[]): GameEvent[] {
  const seen = new Set<string>();
  const result: GameEvent[] = [];
  for (const event of events) {
    if (!event || !event.id || seen.has(event.id)) continue;
    seen.add(event.id);
    result.push(event);
  }
  return result;
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(item);
  }
  return result;
}

function eventTime(event: GameEvent): number {
  const parsed = Date.parse(event.at);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Projection publique d’un jeu. `now` est injectable pour rendre les tests
 * d’expiration déterministes. Le résultat ne contient aucune référence
 * anonyme, aucun identifiant de session et aucune donnée de profil.
 */
export function computePublicStats(
  game: StudioGame,
  events: GameEvent[],
  now: number = Date.now(),
): PublicGameStats {
  const gameEvents = dedupeEvents(events).filter((event) => event.gameId === game.id);

  const startedEvents = gameEvents.filter((event) => event.type === 'download_started');
  const completedEvents = uniqueBy(
    gameEvents.filter((event) => event.type === 'download_completed'),
    (event) => event.downloadId ?? event.id,
  );
  const installEvents = uniqueBy(
    gameEvents.filter((event) => event.type === 'install'),
    (event) => `${event.actorRef ?? 'anon'}:${event.version ?? ''}`,
  );
  const launchEvents = gameEvents.filter((event) => event.type === 'launch');

  /* Sessions actives : dernier heartbeat dans le TTL, sans session_end postérieur. */
  const sessions = new Map<string, { lastHeartbeat: number; endedAt: number | null }>();
  for (const event of gameEvents) {
    if (!event.sessionId) continue;
    if (event.type !== 'session_heartbeat' && event.type !== 'session_end') continue;
    const time = eventTime(event);
    const entry = sessions.get(event.sessionId) ?? { lastHeartbeat: -Infinity, endedAt: null };
    if (event.type === 'session_heartbeat') {
      if (time > entry.lastHeartbeat) entry.lastHeartbeat = time;
    } else if (entry.endedAt === null || time > entry.endedAt) {
      entry.endedAt = time;
    }
    sessions.set(event.sessionId, entry);
  }
  let onlinePlayers = 0;
  for (const session of sessions.values()) {
    if (!Number.isFinite(session.lastHeartbeat)) continue;
    const fresh = now - session.lastHeartbeat <= ANALYTICS_SESSION_TTL_MS;
    const endedAfter = session.endedAt !== null && session.endedAt >= session.lastHeartbeat;
    if (fresh && !endedAfter) onlinePlayers += 1;
  }

  /* Série quotidienne sur 30 jours (UTC), base héritée + événements locaux. */
  const today = new Date(now);
  const todayStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const days: string[] = [];
  for (let offset = ANALYTICS_WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
    days.push(dayKey(todayStart - offset * 86_400_000));
  }
  const daySet = new Set(days);
  const legacyDaily = new Map<string, { downloads: number; launches: number }>();
  for (const point of game.daily ?? []) {
    if (!point?.date) continue;
    const key = point.date.slice(0, 10);
    const entry = legacyDaily.get(key) ?? { downloads: 0, launches: 0 };
    entry.downloads += Math.max(0, Number(point.downloads) || 0);
    entry.launches += Math.max(0, Number(point.launches) || 0);
    legacyDaily.set(key, entry);
  }
  const completedByDay = new Map<string, number>();
  for (const event of completedEvents) {
    const key = dayKey(eventTime(event));
    if (daySet.has(key)) completedByDay.set(key, (completedByDay.get(key) ?? 0) + 1);
  }
  const launchByDay = new Map<string, number>();
  for (const event of launchEvents) {
    const key = dayKey(eventTime(event));
    if (daySet.has(key)) launchByDay.set(key, (launchByDay.get(key) ?? 0) + 1);
  }
  const daily: PublicDailyPoint[] = days.map((date) => ({
    date,
    downloads: (legacyDaily.get(date)?.downloads ?? 0) + (completedByDay.get(date) ?? 0),
    launches: (legacyDaily.get(date)?.launches ?? 0) + (launchByDay.get(date) ?? 0),
  }));
  const recentDownloads = daily.reduce((sum, point) => sum + point.downloads, 0);

  const ownerRefs = new Set(
    installEvents.map((event) => event.actorRef).filter((ref): ref is string => Boolean(ref)),
  );
  const launcherRefs = new Set(
    launchEvents.map((event) => event.actorRef).filter((ref): ref is string => Boolean(ref)),
  );

  const baselineDownloads = Math.max(0, Number(game.downloads) || 0);
  const baselinePlayers = Math.max(0, Number(game.players) || 0);
  const baselineLaunches = Math.max(0, Number(game.launches) || 0);

  const versions: PublicVersionInfo[] = [...(game.versions ?? [])]
    .map((version) => ({
      version: version.version,
      channel: validChannel(version.channel),
      status: version.status,
      createdAt: version.createdAt,
      notes: version.notes ?? '',
    }))
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));

  return {
    gameId: game.id,
    generatedAt: new Date(now).toISOString(),
    totalDownloads: baselineDownloads + completedEvents.length,
    recentDownloads,
    downloadStarted: startedEvents.length,
    downloadCompleted: completedEvents.length,
    installs: installEvents.length,
    launchers: baselinePlayers + launcherRefs.size,
    launches: baselineLaunches + launchEvents.length,
    owners: baselinePlayers + ownerRefs.size,
    onlinePlayers,
    daily,
    versions,
    definitions: EVENT_DEFINITIONS.map((item) => ({ label: item.label, description: item.description })),
  };
}
