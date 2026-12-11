/**
 * Génère les deux fichiers de jaquettes automatiques :
 * - public/covers/steam-index.txt : clé normalisée -> appid Steam
 * - public/covers/apps.json       : clé normalisée -> icône d’application
 *
 * Sources :
 * - https://github.com/Austrum-lab/steam-appdb (noms et appids Steam)
 * - https://steamspy.com/api.php (popularité, pour choisir entre deux jeux homonymes)
 * - https://github.com/walkxcode/dashboard-icons (icônes d’applications)
 * - https://github.com/simple-icons/simple-icons (complément d’icônes)
 * - https://github.com/iconify/icon-sets (logos et icônes d’applications)
 *
 * Lancer avec : bun scripts/generate-cover-catalog.mts
 */

import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { STEAM_IMAGE_PATHS } from '../src/launcher/covers/catalog';
import { normalizeCoverKey } from '../src/launcher/covers/normalize';

interface SteamProduct {
  appid: number;
  name: string;
}

interface SimpleIcon {
  title?: string;
  hex?: string;
  slug?: string;
  aliases?: {
    aka?: string[];
    dup?: { title?: string }[];
  };
}

type AppEntry = [url: string, style: 'color' | 'mono', color?: string];

const PROJECT_ROOT = path.resolve(import.meta.dir, '..');
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'public', 'covers');
const STEAM_DATA_BASE = 'https://raw.githubusercontent.com/Austrum-lab/steam-appdb/master/data';
const DASHBOARD_INDEX_URL =
  'https://data.jsdelivr.com/v1/packages/gh/walkxcode/dashboard-icons@main?structure=flat';
const DASHBOARD_CDN = 'https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons@main/png';
const STEAM_HEADER_BASE = 'https://cdn.cloudflare.steamstatic.com/steam/apps';
const SIMPLE_ICONS_VERSION_URL = 'https://registry.npmjs.org/simple-icons/latest';
const SIMPLE_ICONS_DATA_URL =
  'https://cdn.jsdelivr.net/npm/simple-icons@VERSION/data/simple-icons.json';
const SIMPLE_ICONS_CDN = 'https://cdn.jsdelivr.net/npm/simple-icons@VERSION/icons';
const ICONIFY_DATA_BASE = 'https://raw.githubusercontent.com/iconify/icon-sets/master/json';
const ICONIFY_CDN = 'https://api.iconify.design';

const MANUAL_APP_ALIASES: Record<string, string> = {
  'vs code': 'vscode',
  'visual studio code': 'vscode',
  code: 'vscode',
  obs: 'obs studio',
  vlc: 'vlc media player',
  epic: 'epic games',
  'epic games launcher': 'epic games',
  gog: 'gog com',
  'gog galaxy': 'gog com',
  itch: 'itch io',
  humble: 'humble bundle',
  'battle net launcher': 'battle net',
  'minecraft launcher': 'minecraft',
  'rockstar games launcher': 'rockstar games',
  'rockstar launcher': 'rockstar games',
  'social club': 'rockstar games',
  'ubisoft connect': 'ubisoft',
  uplay: 'ubisoft',
  'riot client': 'riot games',
  'league client': 'league of legends',
  'fortnite launcher': 'fortnite',
};

/**
 * Collections d’icônes d’applications et de marques. Elles ajoutent des
 * milliers de logos absents de dashboard-icons et de Simple Icons.
 */
const ICONIFY_COLLECTIONS: { prefix: string; style: 'color' | 'mono' }[] = [
  { prefix: 'selfhst', style: 'color' },
  { prefix: 'arcticons', style: 'mono' },
  { prefix: 'thesvg-color', style: 'color' },
  { prefix: 'token-branded', style: 'color' },
  { prefix: 'thesvg', style: 'mono' },
  { prefix: 'logos', style: 'color' },
  { prefix: 'cbi', style: 'color' },
  { prefix: 'token', style: 'mono' },
  { prefix: 'streamline-logos', style: 'color' },
  { prefix: 'cib', style: 'mono' },
  { prefix: 'fa7-brands', style: 'mono' },
  { prefix: 'cryptocurrency', style: 'mono' },
  { prefix: 'cryptocurrency-color', style: 'color' },
  { prefix: 'bxl', style: 'mono' },
  { prefix: 'entypo-social', style: 'mono' },
  { prefix: 'nonicons', style: 'mono' },
  { prefix: 'brandico', style: 'mono' },
  { prefix: 'devicon', style: 'color' },
  { prefix: 'skill-icons', style: 'color' },
  { prefix: 'file-icons', style: 'color' },
];

interface IconifyCollectionFile {
  icons?: Record<string, unknown>;
  aliases?: Record<string, unknown>;
}

/** Thèmes d’icônes Linux : noms et chemins des icônes d’applications de bureau. */
const ICON_THEME_COLLECTIONS: {
  repo: string;
  branch: string;
  sizeHints: string[];
  pathPattern?: RegExp;
  style?: 'color' | 'mono';
}[] = [
  {
    repo: 'PapirusDevelopmentTeam/papirus-icon-theme',
    branch: 'master',
    sizeHints: ['/48x48/apps/', '/64x64/apps/'],
  },
  {
    repo: 'numixproject/numix-icon-theme-circle',
    branch: 'master',
    sizeHints: ['/48/apps/'],
  },
  {
    repo: 'vinceliuice/Tela-circle-icon-theme',
    branch: 'master',
    sizeHints: ['/48/apps/', '/scalable/apps/'],
  },
  {
    repo: 'vinceliuice/Fluent-icon-theme',
    branch: 'master',
    sizeHints: ['/apps/48/', '/apps/scalable/'],
  },
  {
    repo: 'KDE/breeze-icons',
    branch: 'master',
    sizeHints: ['/apps/22/', '/apps/16/'],
  },
  {
    repo: 'snwh/paper-icon-theme',
    branch: 'master',
    sizeHints: ['/48x48/apps/', '/64x64/apps/'],
  },
  {
    repo: 'vinceliuice/Qogir-icon-theme',
    branch: 'master',
    sizeHints: ['/48/apps/', '/apps/scalable/'],
  },
  {
    repo: 'snwh/moka-icon-theme',
    branch: 'master',
    sizeHints: ['/48x48/apps/'],
  },
  {
    repo: 'vinceliuice/WhiteSur-icon-theme',
    branch: 'master',
    sizeHints: ['/apps/scalable/'],
  },
  {
    repo: 'linuxdeepin/deepin-icon-theme',
    branch: 'master',
    sizeHints: ['apps/scalable/'],
  },
  {
    repo: 'keeferrourke/la-capitaine-icon-theme',
    branch: 'master',
    sizeHints: ['apps/scalable/'],
  },
  {
    repo: 'vinceliuice/Colloid-icon-theme',
    branch: 'main',
    sizeHints: ['apps/scalable/'],
  },
  {
    repo: 'elementary/icons',
    branch: 'main',
    sizeHints: ['apps/128/'],
  },
  {
    repo: 'vinceliuice/Vimix-icon-theme',
    branch: 'master',
    sizeHints: ['/48/apps/', '/apps/scalable/'],
  },
  {
    repo: 'LawnchairLauncher/lawnicons',
    branch: 'main',
    sizeHints: [],
    pathPattern: /^svgs\/.*\.svg$/i,
    style: 'mono',
  },
];

const ICON_STYLE_SUFFIX =
  /\s(?:alt|alternate|dark|light|white|black|mono|color|colour|wordmark|icon|logo|symbol|symbolic|horizontal|vertical|square|rounded|circle|outline|filled|gradient|flat|simple|original)(?:\s\d+)?$/;

const SIMPLE_ICONS_REPLACEMENTS: Record<string, string> = {
  '+': 'plus',
  '.': 'dot',
  '&': 'and',
  đ: 'd',
  ħ: 'h',
  ı: 'i',
  ĸ: 'k',
  ŀ: 'l',
  ł: 'l',
  ß: 'ss',
  ŧ: 't',
  ø: 'o',
};
const SIMPLE_ICONS_REPLACEMENT_PATTERN = /[+.&đħıĸŀłßŧø]/g;

async function fetchJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'GameLauncher-cover-catalog', ...headers },
  });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return (await response.json()) as T;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function loadSteamSpyPopularity(): Promise<Map<number, number>> {
  const popularity = new Map<number, number>();

  for (let page = 0; page < 5; page += 1) {
    try {
      const data = await fetchJson<Record<string, { owners?: string }>>(
        `https://steamspy.com/api.php?request=all&page=${page}`,
      );
      const entries = Object.entries(data);
      if (entries.length === 0) break;

      for (const [rawAppId, product] of entries) {
        const appid = Number(rawAppId);
        if (!Number.isInteger(appid) || appid <= 0) continue;
        const lowerBound = Number((product.owners ?? '').split('..')[0].replace(/[^0-9]/g, ''));
        popularity.set(appid, Number.isFinite(lowerBound) ? lowerBound : 0);
      }

      if (entries.length < 1000) break;
      await sleep(1200);
    } catch (error) {
      console.warn(
        `Popularité SteamSpy indisponible à la page ${page}:`,
        error instanceof Error ? error.message : error,
      );
      break;
    }
  }

  return popularity;
}

function usableProduct(value: unknown): value is { appid: number; name: string } {
  if (!value || typeof value !== 'object') return false;
  const appid = Number((value as { appid?: unknown }).appid);
  const name = (value as { name?: unknown }).name;
  return Number.isInteger(appid) && appid > 0 && typeof name === 'string';
}

function productList(value: unknown): SteamProduct[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!usableProduct(item)) return [];
    const name = item.name.trim();
    if (name.length < 2) return [];
    if (/^(steamdb )?unknown app/i.test(name)) return [];
    if (/^untitled$/i.test(name) || /^\d+$/.test(name)) return [];
    return [{ appid: item.appid, name }];
  });
}

/** Clé de recherche d’une icône, sans suffixe de variante (dark, alt, 2…). */
function appIconKey(name: string): string {
  let key = normalizeCoverKey(name);
  key = key.replace(ICON_STYLE_SUFFIX, '').trim();
  key = key.replace(/\s\d+$/, '').trim();
  return key.length >= 2 ? key : '';
}

function titleToSimpleIconSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(SIMPLE_ICONS_REPLACEMENT_PATTERN, (character) => SIMPLE_ICONS_REPLACEMENTS[character] ?? character)
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');
}

async function buildSteamIndex(): Promise<Map<string, number>> {
  const [games, applications, tools, popularity] = await Promise.all([
    fetchJson<unknown>(`${STEAM_DATA_BASE}/game.json`),
    fetchJson<unknown>(`${STEAM_DATA_BASE}/application.json`),
    fetchJson<unknown>(`${STEAM_DATA_BASE}/tool.json`),
    loadSteamSpyPopularity(),
  ]);

  const productsById = new Map<number, SteamProduct>();
  for (const product of [
    ...productList(games),
    ...productList(applications),
    ...productList(tools),
  ]) {
    if (!productsById.has(product.appid)) productsById.set(product.appid, product);
  }

  const products = [...productsById.values()].sort((first, second) => {
    const popularityDelta =
      (popularity.get(second.appid) ?? 0) - (popularity.get(first.appid) ?? 0);
    return popularityDelta || first.appid - second.appid;
  });

  const index = new Map<string, number>();
  for (const product of products) {
    const key = normalizeCoverKey(product.name);
    if (!key || key.length < 2 || index.has(key)) continue;
    index.set(key, product.appid);
  }

  const header = [
    '# Catalogue de jaquettes Steam.',
    '# Noms et appids : https://github.com/Austrum-lab/steam-appdb',
    '# Popularité : https://steamspy.com/api.php',
    `# Image : ${STEAM_HEADER_BASE}/<appid>/header.jpg`,
    '# clé<TAB>appid',
  ].join('\n');
  const body = [...index.entries()].map(([key, appid]) => `${key}\t${appid}`).join('\n');
  const content = `${header}\n${body}\n`;
  await writeFile(path.join(OUTPUT_DIR, 'steam-index.txt'), content);

  console.log(
    `Steam : ${products.length} produits, ${index.size} clés (${(Buffer.byteLength(content) / 1_000_000).toFixed(1)} Mo)`,
  );
  return index;
}

async function buildAppCatalog(): Promise<Map<string, AppEntry>> {
  const apps = new Map<string, AppEntry>();

  const dashboard = await fetchJson<{ files?: { name?: string }[] }>(DASHBOARD_INDEX_URL);
  for (const file of dashboard.files ?? []) {
    if (typeof file.name !== 'string') continue;
    const match = /^\/png\/(.+)\.png$/.exec(file.name);
    if (!match) continue;
    const slug = match[1];
    const key = normalizeCoverKey(slug.replace(/-/g, ' '));
    if (!key || key.length < 2 || apps.has(key)) continue;
    apps.set(key, [`${DASHBOARD_CDN}/${slug}.png`, 'color']);
  }

  const versionInfo = await fetchJson<{ version?: string }>(SIMPLE_ICONS_VERSION_URL);
  const version = versionInfo.version;
  if (!version) throw new Error('Version Simple Icons introuvable.');

  const simpleIcons = await fetchJson<SimpleIcon[]>(
    SIMPLE_ICONS_DATA_URL.replace('VERSION', version),
  );
  const simpleIconsCdn = SIMPLE_ICONS_CDN.replace('VERSION', version);

  for (const icon of simpleIcons) {
    if (!icon || typeof icon.title !== 'string') continue;
    const slug =
      typeof icon.slug === 'string' && icon.slug
        ? icon.slug
        : titleToSimpleIconSlug(icon.title);
    if (!slug) continue;

    const color =
      typeof icon.hex === 'string' && /^[0-9a-f]{6}$/i.test(icon.hex) ? icon.hex : undefined;
    const url = `${simpleIconsCdn}/${slug}.svg`;
    const entry: AppEntry = color ? [url, 'mono', color] : [url, 'mono'];
    const names = [
      icon.title,
      ...(icon.aliases?.aka ?? []),
      ...(icon.aliases?.dup ?? []).map((item) => item?.title ?? ''),
    ];

    for (const name of names) {
      const key = normalizeCoverKey(name);
      if (!key || key.length < 2 || apps.has(key)) continue;
      apps.set(key, entry);
    }
  }

  // Les collections Iconify complètent le catalogue avec des milliers de
  // logos d’applications, de marques et de services.
  for (const collection of ICONIFY_COLLECTIONS) {
    try {
      const response = await fetch(`${ICONIFY_DATA_BASE}/${collection.prefix}.json`, {
        headers: { 'User-Agent': 'GameLauncher-cover-catalog' },
      });
      if (!response.ok) {
        console.warn(`Collection ${collection.prefix} indisponible (${response.status}).`);
        continue;
      }
      const data = (await response.json()) as IconifyCollectionFile;
      const names = new Set([
        ...Object.keys(data.icons ?? {}),
        ...Object.keys(data.aliases ?? {}),
      ]);
      let added = 0;
      for (const name of names) {
        const key = appIconKey(name);
        if (!key || apps.has(key)) continue;
        const entry: AppEntry = [
          `${ICONIFY_CDN}/${collection.prefix}/${encodeURIComponent(name)}.svg`,
          collection.style,
        ];
        apps.set(key, entry);
        added += 1;
      }
      console.log(
        `Icônes ${collection.prefix} : ${names.size} entrées, ${added} clés ajoutées.`,
      );
    } catch (error) {
      console.warn(
        `Collection ${collection.prefix} indisponible :`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  // Les thèmes d’icônes Linux ajoutent les icônes d’applications de bureau
  // qui manquent encore aux collections de logos.
  for (const theme of ICON_THEME_COLLECTIONS) {
    const cloneDir = await mkdtemp(path.join(tmpdir(), 'cover-icons-'));
    try {
      // Un clone sans blobs donne l’arbre complet sans limite d’API GitHub.
      execFileSync(
        'git',
        [
          'clone',
          '--depth',
          '1',
          '--filter=blob:none',
          '--no-checkout',
          `https://github.com/${theme.repo}.git`,
          cloneDir,
        ],
        { stdio: 'ignore' },
      );
      const listing = execFileSync(
        'git',
        ['-C', cloneDir, 'ls-tree', '-r', '--name-only', 'HEAD'],
        { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
      );
      const pathPattern = theme.pathPattern ?? /(?:^|\/)apps\/.*\.(svg|png)$/i;
      const files = listing.split('\n').filter((filePath) => pathPattern.test(filePath));

      const preferred = new Map<string, string>();
      const fallback = new Map<string, string>();
      for (const filePath of files) {
        const fileName = filePath.split('/').pop()?.replace(/\.(svg|png)$/i, '');
        if (!fileName) continue;
        const key = appIconKey(fileName);
        if (!key) continue;
        if (!fallback.has(key)) fallback.set(key, filePath);
        if (theme.sizeHints.some((hint) => filePath.includes(hint))) {
          preferred.set(key, filePath);
        }
      }

      let added = 0;
      for (const source of [preferred, fallback]) {
        for (const [key, filePath] of source) {
          if (apps.has(key)) continue;
          const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
          apps.set(key, [
            `https://cdn.jsdelivr.net/gh/${theme.repo}@${theme.branch}/${encodedPath}`,
            theme.style ?? 'color',
          ]);
          added += 1;
        }
      }
      console.log(`Thème ${theme.repo} : ${files.length} fichiers, ${added} clés ajoutées.`);
    } catch (error) {
      console.warn(
        `Thème ${theme.repo} indisponible :`,
        error instanceof Error ? error.message : error,
      );
    } finally {
      await rm(cloneDir, { recursive: true, force: true });
    }
  }

  // Les alias manuels sont prioritaires : « Code » doit pointer vers VS Code,
  // pas vers une icône générique du catalogue d’applications.
  for (const [alias, canonical] of Object.entries(MANUAL_APP_ALIASES)) {
    const aliasKey = normalizeCoverKey(alias);
    const canonicalKey = normalizeCoverKey(canonical);
    if (!aliasKey || !canonicalKey) continue;
    const entry = apps.get(canonicalKey);
    if (entry) apps.set(aliasKey, entry);
  }

  const content = JSON.stringify(
    {
      version: 3,
      generated: new Date().toISOString().slice(0, 10),
      sources: [
        'https://github.com/walkxcode/dashboard-icons',
        `https://cdn.jsdelivr.net/npm/simple-icons@${version}`,
        'https://github.com/iconify/icon-sets',
      ],
      apps: Object.fromEntries([...apps.entries()].sort(([first], [second]) => first.localeCompare(second))),
    },
    null,
    0,
  );
  await writeFile(path.join(OUTPUT_DIR, 'apps.json'), `${content}\n`);

  console.log(
    `Applications : ${apps.size} clés (${(Buffer.byteLength(content) / 1_000_000).toFixed(2)} Mo)`,
  );
  return apps;
}

await mkdir(OUTPUT_DIR, { recursive: true });
const steamIndex = await buildSteamIndex();
const apps = await buildAppCatalog();
const appIconCount = new Set([...apps.values()].map(([url]) => url)).size;
const imageCount = steamIndex.size * STEAM_IMAGE_PATHS.length + appIconCount;
console.log(
  `Capacité : ${steamIndex.size} titres × ${STEAM_IMAGE_PATHS.length} visuels + ${appIconCount} icônes = ${imageCount} visuels.`,
);
console.log(`Catalogue écrit dans ${path.relative(PROJECT_ROOT, OUTPUT_DIR)}/`);
