import { normalizeCoverKey } from './normalize';
import {
  COVER_DATA_VERSION,
  matchAutoCover,
  parseAppCatalogFile,
  parseGameIndexText,
  type AppCoverEntry,
  type CoverData,
  type CoverMatch,
} from './catalogData';

// L’API publique du catalogue reste inchangée pour les pages et les tests.
export * from './catalogData';

const MATCH_STORAGE_KEY = 'gl.launcher.cover-matches.v1';
const MAX_COVER_MATCH_CACHE = 500;
const WORKER_IDLE_MS = 20_000;
const WORKER_TIMEOUT_MS = 20_000;
const PERSIST_DELAY_MS = 400;

interface PersistedMatches {
  version: number;
  entries: Record<string, CoverMatch | null>;
}

type WorkerReply =
  | { type: 'match-result'; id: number; match: CoverMatch | null }
  | { type: 'error'; id?: number; message?: string };

type WorkerOutcome = { ok: true; match: CoverMatch | null } | { ok: false };

const coverMatchCache = new Map<string, CoverMatch | null>();
let cacheLoaded = false;
let persistTimer: number | null = null;

function isCoverMatch(value: unknown): value is CoverMatch {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CoverMatch>;
  return (
    typeof candidate.url === 'string' &&
    Array.isArray(candidate.urls) &&
    candidate.urls.every((url) => typeof url === 'string') &&
    (candidate.kind === 'game' || candidate.kind === 'app') &&
    (candidate.style === 'steam' || candidate.style === 'color' || candidate.style === 'mono')
  );
}

function loadPersistedCache(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(MATCH_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<PersistedMatches>;
    if (parsed.version !== COVER_DATA_VERSION || !parsed.entries) return;
    for (const [key, value] of Object.entries(parsed.entries)) {
      if (coverMatchCache.size >= MAX_COVER_MATCH_CACHE) break;
      if (value === null || isCoverMatch(value)) coverMatchCache.set(key, value);
    }
  } catch {
    // Stockage indisponible ou corrompu : on repart d'un cache vide.
  }
}

function persistCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries: Record<string, CoverMatch | null> = {};
    for (const [key, value] of coverMatchCache) entries[key] = value;
    const payload: PersistedMatches = { version: COVER_DATA_VERSION, entries };
    window.localStorage.setItem(MATCH_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Quota plein ou stockage bloqué : le cache mémoire reste suffisant.
  }
}

function schedulePersist(): void {
  if (typeof window === 'undefined' || persistTimer !== null) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    persistCache();
  }, PERSIST_DELAY_MS);
}

function rememberMatch(cacheKey: string, match: CoverMatch | null): void {
  coverMatchCache.set(cacheKey, match);
  if (coverMatchCache.size > MAX_COVER_MATCH_CACHE) {
    const oldest = coverMatchCache.keys().next().value;
    if (oldest) coverMatchCache.delete(oldest);
  }
  schedulePersist();
}

/* -------------------------------------------------------------------------- */
/* Worker de recherche : le parsing des 10,5 Mio de catalogues quitte le fil   */
/* principal et le worker est libéré après une période d’inactivité.           */
/* -------------------------------------------------------------------------- */

let worker: Worker | null = null;
let workerBroken = false;
let workerIdleTimer: number | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<
  number,
  { title: string; resolve: (outcome: WorkerOutcome) => void; timer: number }
>();

function clearWorkerIdleTimer(): void {
  if (workerIdleTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
}

function stopWorker(): void {
  clearWorkerIdleTimer();
  if (worker) {
    worker.terminate();
    worker = null;
  }
}

function scheduleWorkerIdleStop(): void {
  if (typeof window === 'undefined' || pendingRequests.size > 0) return;
  clearWorkerIdleTimer();
  workerIdleTimer = window.setTimeout(() => {
    workerIdleTimer = null;
    if (pendingRequests.size === 0) stopWorker();
  }, WORKER_IDLE_MS);
}

function failWorker(): void {
  workerBroken = true;
  stopWorker();
  for (const [id, request] of pendingRequests) {
    window.clearTimeout(request.timer);
    pendingRequests.delete(id);
    request.resolve({ ok: false });
  }
}

function handleWorkerMessage(event: MessageEvent<WorkerReply>): void {
  const message = event.data;
  if (!message || typeof message !== 'object') return;
  if (message.type === 'error') {
    if (typeof message.id === 'number') {
      const request = pendingRequests.get(message.id);
      if (request) {
        window.clearTimeout(request.timer);
        pendingRequests.delete(message.id);
        request.resolve({ ok: false });
        scheduleWorkerIdleStop();
      }
    }
    return;
  }
  if (message.type !== 'match-result') return;
  const request = pendingRequests.get(message.id);
  if (!request) return;
  window.clearTimeout(request.timer);
  pendingRequests.delete(message.id);
  const match = message.match === null || isCoverMatch(message.match) ? message.match : null;
  request.resolve({ ok: true, match });
  scheduleWorkerIdleStop();
}

function ensureWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./catalog.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = handleWorkerMessage;
    worker.onerror = () => failWorker();
    worker.onmessageerror = () => failWorker();
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

function queryWorker(title: string): Promise<WorkerOutcome> {
  return new Promise((resolve) => {
    const active = ensureWorker();
    if (!active) {
      resolve({ ok: false });
      return;
    }
    clearWorkerIdleTimer();
    const id = nextRequestId;
    nextRequestId += 1;
    const timer = window.setTimeout(() => {
      const request = pendingRequests.get(id);
      if (!request) return;
      pendingRequests.delete(id);
      request.resolve({ ok: false });
      scheduleWorkerIdleStop();
    }, WORKER_TIMEOUT_MS);
    pendingRequests.set(id, { title, resolve, timer });
    try {
      active.postMessage({ type: 'match', id, title });
    } catch {
      const request = pendingRequests.get(id);
      if (request) {
        window.clearTimeout(request.timer);
        pendingRequests.delete(id);
        request.resolve({ ok: false });
      }
      failWorker();
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Repli sans Worker (aperçu web ancien, tests jsdom) : même logique, en direct. */
/* -------------------------------------------------------------------------- */

let coverDataPromise: Promise<CoverData | null> | null = null;

async function fetchCoverData(): Promise<CoverData | null> {
  if (typeof fetch !== 'function') return null;
  const base = import.meta.env.BASE_URL || '/';

  try {
    const [gamesResponse, appsResponse] = await Promise.all([
      fetch(`${base}covers/steam-index.txt?v=${COVER_DATA_VERSION}`),
      fetch(`${base}covers/apps.json?v=${COVER_DATA_VERSION}`),
    ]);
    const games = gamesResponse.ok ? parseGameIndexText(await gamesResponse.text()) : new Map();
    let apps = new Map<string, AppCoverEntry>();
    if (appsResponse.ok) {
      try {
        apps = parseAppCatalogFile(await appsResponse.json());
      } catch {
        apps = new Map();
      }
    }
    return games.size > 0 || apps.size > 0 ? { games, apps } : null;
  } catch {
    return null;
  }
}

function loadCoverData(): Promise<CoverData | null> {
  if (!coverDataPromise) coverDataPromise = fetchCoverData();
  return coverDataPromise;
}

/** Attend un créneau libre pour ne pas concurrencer le premier rendu. */
function waitForIdleSlot(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    const idle = (
      window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      }
    ).requestIdleCallback;
    if (typeof idle === 'function') {
      idle(() => resolve(), { timeout: 1200 });
    } else {
      window.setTimeout(resolve, 0);
    }
  });
}

/** Cherche une jaquette automatique ; le résultat est mis en cache par titre. */
export async function resolveAutoCover(rawTitle: string): Promise<CoverMatch | null> {
  const cacheKey = normalizeCoverKey(rawTitle);
  if (!cacheKey) return null;
  loadPersistedCache();
  if (coverMatchCache.has(cacheKey)) return coverMatchCache.get(cacheKey) ?? null;

  await waitForIdleSlot();
  // Un autre appel peut avoir rempli le cache pendant l’attente.
  if (coverMatchCache.has(cacheKey)) return coverMatchCache.get(cacheKey) ?? null;

  const fromWorker = await queryWorker(rawTitle);
  let match: CoverMatch | null;
  if (fromWorker.ok) {
    match = fromWorker.match;
  } else {
    const data = await loadCoverData();
    match = data ? matchAutoCover(data, rawTitle) : null;
  }
  rememberMatch(cacheKey, match);
  return match;
}

/** Vide les caches mémoire (tests et changement de catalogue). */
export function resetCoverCatalogCache(): void {
  coverMatchCache.clear();
  cacheLoaded = false;
  coverDataPromise = null;
  workerBroken = false;
  if (persistTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(persistTimer);
    persistTimer = null;
  }
  stopWorker();
}
