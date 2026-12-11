import { coverKeyVariants, normalizeCoverKey } from './normalize';

/** Une jaquette trouvée automatiquement, sans image choisie par l’utilisateur. */
export interface CoverMatch {
  /** Premier visuel, utilisé tant qu’il se charge correctement. */
  url: string;
  /** Tous les visuels de secours, dans l’ordre de préférence. */
  urls: string[];
  kind: 'game' | 'app';
  style: 'steam' | 'color' | 'mono';
  color?: string;
}

export interface AppCoverEntry {
  url: string;
  style: 'color' | 'mono';
  color?: string;
}

export interface CoverData {
  games: Map<string, number>;
  apps: Map<string, AppCoverEntry>;
}

const COVER_DATA_VERSION = 3;
const STEAM_HEADER_BASE = 'https://cdn.cloudflare.steamstatic.com/steam/apps';

/**
 * Formats disponibles pour chaque appid Steam. Onze visuels par jeu : jaquette
 * large, capsules, poster, fond de bibliothèque et décors. Si un format manque
 * pour un titre ancien, le suivant prend sa place.
 */
export const STEAM_IMAGE_PATHS = [
  'header.jpg',
  'capsule_616x353.jpg',
  'capsule_467x181.jpg',
  'capsule_231x87.jpg',
  'library_600x900.jpg',
  'library_600x900_2x.jpg',
  'hero_capsule.jpg',
  'library_hero.jpg',
  'library_hero_blur.jpg',
  'page_bg_generated_v6b.jpg',
  'page_bg_raw.jpg',
] as const;

/**
 * Raccourcis pour les noms d’exécutables courants. Le catalogue Steam couvre
 * déjà les titres complets ; ces alias servent surtout aux noms abrégés.
 */
const STEAM_ALIASES: Record<string, number> = {
  'gta 5': 271590,
  'gta v': 271590,
  'rdr 2': 1174180,
  'witcher 3': 292030,
  cyberpunk: 1091500,
  csgo: 730,
  'cs 2': 730,
  'l 4 d 2': 550,
  'l4d2': 550,
  'tf 2': 440,
  tf2: 440,
  pubg: 578080,
  fnv: 22380,
  'fo 4': 377160,
  fo4: 377160,
  'bg 3': 1086940,
  bg3: 1086940,
  ffxiv: 39210,
  skyrim: 489830,
  sekiro: 814380,
};

const STEAM_ALIAS_INDEX = new Map(
  Object.entries(STEAM_ALIASES).map(([key, appid]) => [normalizeCoverKey(key), appid]),
);

/**
 * Applications et jeux lancés hors de Steam. Même si un ancien appid Steam
 * existe, l’icône de l’application est plus juste que sa jaquette historique.
 */
const PRIORITY_APP_KEYS = new Set([
  'league of legends',
  'league client',
  'riot client',
  'valorant',
  'fortnite',
  'fortnite launcher',
  'minecraft',
  'minecraft launcher',
  'roblox',
  'battle net',
  'battle net launcher',
  'epic games',
  'epic games launcher',
  'gog com',
  'gog galaxy',
  'ubisoft',
  'ubisoft connect',
  'uplay',
  'rockstar games',
  'rockstar games launcher',
  'rockstar launcher',
  'social club',
]);



export function steamCoverUrl(appid: number): string {
  return steamCoverUrls(appid)[0];
}

/** Tous les visuels disponibles pour un jeu Steam. */
export function steamCoverUrls(appid: number): string[] {
  return STEAM_IMAGE_PATHS.map((file) => `${STEAM_HEADER_BASE}/${appid}/${file}`);
}

const compactCaches = new WeakMap<Map<string, unknown>, Map<string, unknown>>();

/** Index sans espaces, construit à la demande pour les noms d’exécutables collés. */
function compactView<T>(map: Map<string, T>): Map<string, T> {
  const cacheKey = map as unknown as Map<string, unknown>;
  const cached = compactCaches.get(cacheKey) as Map<string, T> | undefined;
  if (cached) return cached;

  const compact = new Map<string, T>();
  for (const [key, value] of map) {
    const shortKey = key.replace(/ /g, '');
    if (shortKey && !compact.has(shortKey)) compact.set(shortKey, value);
  }
  compactCaches.set(cacheKey, compact as unknown as Map<string, unknown>);
  return compact;
}

function exactMatch<T>(map: Map<string, T>, key: string): T | undefined {
  const direct = map.get(key);
  if (direct !== undefined) return direct;
  return compactView(map).get(key.replace(/ /g, ''));
}

/**
 * Recherche par suite de mots : « witcher 3 » trouve
 * « the witcher 3 wild hunt ». La clé la plus courte gagne, pour préférer le
 * jeu de base à ses extensions.
 */
function fuzzyGameMatch(games: Map<string, number>, variants: string[]): number | null {
  let best: { appid: number; length: number } | null = null;

  for (const variant of variants) {
    const tokens = variant.split(' ');
    if (variant.length < 4) continue;
    if (tokens.length < 2 && variant.length < 5) continue;
    const needle = ` ${variant} `;

    for (const [key, appid] of games) {
      if (key.length < variant.length) continue;
      if (!` ${key} `.includes(needle)) continue;
      if (!best || key.length < best.length) best = { appid, length: key.length };
    }
  }

  return best?.appid ?? null;
}

function steamMatch(appid: number): CoverMatch {
  const urls = steamCoverUrls(appid);
  return { url: urls[0], urls, kind: 'game', style: 'steam' };
}

function appMatch(entry: AppCoverEntry): CoverMatch {
  return {
    url: entry.url,
    urls: [entry.url],
    kind: 'app',
    style: entry.style,
    ...(entry.color ? { color: entry.color } : {}),
  };
}

/** Applique le catalogue à un titre, sans accès réseau ni fichier. */
export function matchAutoCover(data: CoverData, rawTitle: string): CoverMatch | null {
  const title = (rawTitle || '').trim();
  if (title.length < 2) return null;

  const variants = coverKeyVariants(title);
  if (variants.length === 0) return null;

  for (const variant of variants) {
    const alias = STEAM_ALIAS_INDEX.get(variant);
    if (alias) return steamMatch(alias);
  }

  if (variants.some((variant) => PRIORITY_APP_KEYS.has(variant))) {
    for (const variant of variants) {
      const app = exactMatch(data.apps, variant);
      if (app) return appMatch(app);
    }
  }

  for (const variant of variants) {
    const appid = exactMatch(data.games, variant);
    if (appid) return steamMatch(appid);
  }

  // Une correspondance exacte d’application est plus fiable qu’une
  // correspondance approximative de jeu.
  for (const variant of variants) {
    const app = exactMatch(data.apps, variant);
    if (app) return appMatch(app);
  }

  const fuzzy = fuzzyGameMatch(data.games, variants);
  return fuzzy ? steamMatch(fuzzy) : null;
}

/** Lit le fichier texte du catalogue Steam : une clé et un appid par ligne. */
export function parseGameIndexText(text: string): Map<string, number> {
  const games = new Map<string, number>();
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('\t');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    const appid = Number(line.slice(separator + 1).trim());
    if (key && Number.isInteger(appid) && appid > 0) games.set(key, appid);
  }
  return games;
}

/** Lit le fichier JSON des applications : clé -> [url, style, couleur?]. */
export function parseAppCatalogFile(value: unknown): Map<string, AppCoverEntry> {
  const apps = new Map<string, AppCoverEntry>();
  if (!value || typeof value !== 'object') return apps;
  const rawApps = (value as { apps?: unknown }).apps;
  if (!rawApps || typeof rawApps !== 'object') return apps;

  for (const [key, rawEntry] of Object.entries(rawApps as Record<string, unknown>)) {
    if (!Array.isArray(rawEntry)) continue;
    const [url, style, color] = rawEntry;
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) continue;
    if (style !== 'color' && style !== 'mono') continue;
    const entry: AppCoverEntry = { url, style };
    if (typeof color === 'string' && /^[0-9a-f]{6}$/i.test(color)) entry.color = color;
    apps.set(key, entry);
  }
  return apps;
}

let coverDataPromise: Promise<CoverData | null> | null = null;
const coverMatchCache = new Map<string, CoverMatch | null>();
const MAX_COVER_MATCH_CACHE = 500;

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

/** Cherche une jaquette automatique ; le résultat est mis en cache par titre. */
export async function resolveAutoCover(rawTitle: string): Promise<CoverMatch | null> {
  const cacheKey = normalizeCoverKey(rawTitle);
  if (!cacheKey) return null;
  if (coverMatchCache.has(cacheKey)) return coverMatchCache.get(cacheKey) ?? null;

  const data = await loadCoverData();
  const match = data ? matchAutoCover(data, rawTitle) : null;
  coverMatchCache.set(cacheKey, match);
  if (coverMatchCache.size > MAX_COVER_MATCH_CACHE) {
    const oldest = coverMatchCache.keys().next().value;
    if (oldest) coverMatchCache.delete(oldest);
  }
  return match;
}
