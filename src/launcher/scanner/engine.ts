import type { ScanGame, ScanStatus } from '../types';
import {
  KNOWN_SIGNATURES,
  dirNameFromPath,
  fileNameFromPath,
  normalizePath,
  normalizeText,
  stemFromPath,
  type KnownSignature,
} from './catalog';
import {
  SCAN_CATEGORIES,
  SCAN_CATEGORY_ORDER,
  type ClassificationReason,
  type DuplicateGroup,
  type ItemOverride,
  type LocalRule,
  type MergeRecord,
  type RecognizedInfo,
  type ScanAnalysis,
  type ScanCategory,
  type ScannerComputation,
  type ScannerKnowledgeState,
  type ScannerSummaryStats,
} from './types';

/**
 * Moteur du scanner intelligent.
 *
 * Fonctions pures uniquement : aucune lecture/écriture de fichier, aucune
 * exécution de programme, aucun accès réseau. Le moteur reçoit les résultats
 * du scan (collectés par Rust) et les classe par indices multiples.
 */

export function isScanCategory(value: unknown): value is ScanCategory {
  return typeof value === 'string' && (SCAN_CATEGORIES as string[]).includes(value);
}

/** Clé stable d'une installation, utilisée pour mémoriser une correction. */
export function signatureKeyFor(item: Pick<ScanGame, 'path' | 'title' | 'source'>): string {
  const stem = normalizeText(stemFromPath(item.path) || item.title || 'inconnu');
  const parent = normalizePath(dirNameFromPath(item.path))
    .toLowerCase()
    .split('/')
    .filter(Boolean)
    .slice(-2)
    .join('/');
  return `${stem}|${parent}|${(item.source || 'generic').toLowerCase()}`;
}

export function isExcludedByUser(path: string, exclusions: string[]): boolean {
  const candidate = normalizePath(path).toLowerCase();
  for (const exclusion of exclusions) {
    const clean = normalizePath(exclusion).trim().replace(/\/+$/, '').toLowerCase();
    if (!clean) continue;
    const isAbsolute =
      clean.startsWith('/') || /^[a-z]:\//.test(clean) || clean.startsWith('//');
    if (isAbsolute) {
      if (candidate === clean || candidate.startsWith(`${clean}/`)) return true;
    } else if (
      candidate === clean ||
      candidate.endsWith(`/${clean}`) ||
      candidate.includes(`/${clean}/`)
    ) {
      return true;
    }
  }
  return false;
}

interface AnalysisContext {
  raw: ScanGame;
  title: string;
  titleNorm: string;
  stemNorm: string;
  fileLower: string;
  stemRawLower: string;
  pathLower: string;
  extension: string;
  source: string;
  metadata: Record<string, unknown>;
  categories: string[];
  appid: string;
  bundleId: string;
}

function contextFor(raw: ScanGame): AnalysisContext {
  const metadata =
    raw.metadata && typeof raw.metadata === 'object'
      ? (raw.metadata as Record<string, unknown>)
      : {};
  const file = fileNameFromPath(raw.path);
  const extension = /\.([a-z0-9]{1,8})$/i.exec(file)?.[1]?.toLowerCase() ?? '';
  const title = (raw.title || '').trim();
  const rawCategories = metadata.categories;
  let categories: string[] = [];
  if (Array.isArray(rawCategories)) {
    categories = rawCategories.map((value) => String(value));
  } else if (typeof rawCategories === 'string') {
    categories = rawCategories.split(';');
  }
  const rawAppId = metadata.appid ?? metadata.appId ?? metadata.steam_appid;
  const rawBundleId = metadata.bundle_id ?? metadata.bundleId;
  return {
    raw,
    title,
    titleNorm: normalizeText(title),
    stemNorm: normalizeText(stemFromPath(raw.path)),
    fileLower: file.toLowerCase(),
    stemRawLower: file.replace(/\.[a-z0-9]{1,8}$/i, '').toLowerCase(),
    pathLower: normalizePath(raw.path).toLowerCase(),
    extension,
    source: (raw.source || 'generic').toLowerCase(),
    metadata,
    categories: categories.map((value) => value.trim()).filter(Boolean),
    appid: rawAppId !== undefined && rawAppId !== null ? String(rawAppId).trim() : '',
    bundleId: typeof rawBundleId === 'string' ? rawBundleId.trim().toLowerCase() : '',
  };
}

function tokenMatch(token: string, candidate: string): 'exact' | 'partial' | null {
  if (!token || !candidate) return null;
  if (candidate === token) return 'exact';
  if (
    candidate.startsWith(`${token} `) ||
    candidate.endsWith(` ${token}`) ||
    candidate.includes(` ${token} `)
  ) {
    return 'partial';
  }
  return null;
}

interface SignatureMatch {
  signature: KnownSignature;
  weight: number;
  evidence: ClassificationReason[];
}

function matchSignatures(ctx: AnalysisContext): { best: SignatureMatch | null; ambiguous: boolean } {
  const matches: SignatureMatch[] = [];
  const exeBases = (signature: KnownSignature) =>
    (signature.exeNames ?? []).map((name) => name.replace(/\.exe$/i, ''));

  for (const signature of KNOWN_SIGNATURES) {
    const evidence: ClassificationReason[] = [];
    let weight = 0;
    const push = (w: number, signal: string, detail: string) => {
      if (w <= 0) return;
      weight = Math.max(weight, w);
      evidence.push({ signal, detail, weight: w });
    };

    if (ctx.appid && signature.appIds?.includes(ctx.appid)) {
      const sourceLabel = ctx.source === 'steam' ? ' (manifeste Steam)' : '';
      push(92, 'Identifiant Steam', `AppID ${ctx.appid}${sourceLabel}`);
    }
    if (ctx.bundleId && signature.bundleIds?.includes(ctx.bundleId)) {
      push(92, 'Bundle macOS', ctx.bundleId);
    }
    if (signature.exeNames?.includes(ctx.fileLower)) {
      push(86, 'Nom de l’exécutable', fileNameFromPath(ctx.raw.path));
    } else if (ctx.stemRawLower && exeBases(signature).includes(ctx.stemRawLower)) {
      push(82, 'Nom du binaire', `${ctx.stemRawLower} (${ctx.fileLower})`);
    }

    for (const token of signature.tokens ?? []) {
      const exactTitle = tokenMatch(token, ctx.titleNorm);
      const exactStem = tokenMatch(token, ctx.stemNorm);
      if (exactTitle === 'exact' || exactStem === 'exact') {
        push(76, 'Nom du produit', `« ${token} » reconnu`);
        break;
      }
      if (exactTitle === 'partial' || exactStem === 'partial') {
        push(68, 'Nom du produit', `« ${token} » reconnu dans le nom`);
        break;
      }
    }

    for (const fragment of signature.pathFragments ?? []) {
      if (ctx.pathLower.includes(fragment.toLowerCase())) {
        push(62, 'Emplacement typique', fragment);
        break;
      }
    }

    if (weight > 0) {
      matches.push({ signature, weight, evidence });
    }
  }

  if (matches.length === 0) return { best: null, ambiguous: false };
  matches.sort((a, b) => {
    const totalA = a.weight + (a.evidence.length - 1) * 3;
    const totalB = b.weight + (b.evidence.length - 1) * 3;
    return totalB - totalA;
  });
  const best = matches[0];
  const second = matches[1];
  const ambiguous =
    Boolean(second) &&
    second.signature.id !== best.signature.id &&
    best.weight - second.weight <= 4;
  return { best, ambiguous };
}

function detectJunk(
  ctx: AnalysisContext,
): { label: string; weight: number } | null {
  if (ctx.source === 'uninstall_entry' || ctx.metadata.uninstall === true) {
    return { label: 'Entrée de désinstallation', weight: 90 };
  }
  if (
    /^unins\d+$/i.test(ctx.stemRawLower) ||
    /(?:^|[\s._-])(?:unins\d*|uninstall|uninstaller|uninst)(?:[\s._-]|$)/i.test(
      ctx.stemRawLower,
    )
  ) {
    return { label: 'Désinstalleur', weight: 88 };
  }
  if (
    /(?:^|[\s._-])(?:setup|installer|webinstaller|onlineinstaller|installer32|installer64)(?:[\s._-]|$)|(?:installer|setup)$/i.test(
      ctx.stemRawLower,
    )
  ) {
    return { label: 'Installateur', weight: 84 };
  }
  if (
    /(?:^|[\s._-])(?:updater?|autoupdate|patch(?:er)?|squirrel)(?:[\s._-]|$)|updater$/i.test(
      ctx.stemRawLower,
    ) ||
    ['/updater/', '/pending/', '/updates_v2/', '/updates/'].some((marker) =>
      ctx.pathLower.includes(marker),
    )
  ) {
    return { label: 'Programme de mise à jour', weight: 80 };
  }
  if (
    /(?:crashpad_handler|crashreporter|crashreportclient|crashhandler|crash-report|bugreporter|errorreporter|werfault|sentry)/i.test(
      ctx.fileLower,
    ) ||
    /(?:helper(?:-ui|-x86|-64)?|_helper|nativehost|native[_-]?host|browser-harness|service)(?:\.exe)?$/i.test(
      ctx.stemRawLower,
    )
  ) {
    return { label: 'Composant ou service technique', weight: 78 };
  }
  if (
    ['/temp/', '/tmp/', '/appdata/local/temp/', '/.cache/'].some((marker) =>
      ctx.pathLower.includes(marker),
    )
  ) {
    return { label: 'Emplacement temporaire', weight: 62 };
  }
  if (/\.(tmp|temp|dmp|log|bak)$/i.test(ctx.fileLower)) {
    return { label: 'Fichier temporaire ou journal', weight: 70 };
  }
  return null;
}

const GAME_LIBRARY_MARKERS = [
  '/steamapps/common/',
  '/steamapps/',
  '/gog games/',
  '/xboxgames/',
  '/riot games/',
  '/ea games/',
  '/origin games/',
  '/ubisoft game launcher/games/',
];

const DEV_PATH_MARKERS = [
  '/node_modules/',
  '/site-packages/',
  '/venv/',
  '/.venv/',
  '/.cargo/',
  '/android/sdk/',
  '/build-tools/',
  '/platform-tools/',
  '/ndk/',
  '/toolchains/',
  '/.gradle/',
  '/.nuget/',
  '/.vscode/extensions/',
  '/jdk/',
  '/jre/',
  '/bin/release/net',
  '/bin/debug/net',
  '/obj/release/net',
  '/obj/debug/net',
  '/.gemini/',
  '/hermes-agent/',
];

const SYSTEM_PATH_MARKERS = [
  '/windows/system32/',
  '/windows/syswow64/',
  '/windows/winsxs/',
  '/windows/',
  '/usr/bin/',
  '/usr/sbin/',
  '/usr/lib/',
  '/bin/',
  '/sbin/',
  '/system/library/',
];

const PROGRAM_PATH_MARKERS = [
  '/program files/',
  '/program files (x86)/',
  '/programdata/',
  '/usr/share/',
  '/opt/',
  '/appdata/local/programs/',
];

const DESKTOP_CATEGORY_MAP: Record<string, ScanCategory> = {
  game: 'game',
  development: 'devtool',
  ide: 'devtool',
  emulator: 'emulator',
  system: 'system',
  settings: 'system',
  audiovideo: 'application',
  audio: 'application',
  video: 'application',
  graphics: 'application',
  office: 'application',
  network: 'application',
  utility: 'application',
  education: 'application',
  science: 'application',
  engineering: 'application',
  webbrowser: 'application',
  texteditor: 'application',
  player: 'application',
  recorder: 'application',
};

const CATEGORY_LABELS: Record<string, string> = {
  game: 'Game',
  application: 'Application',
  software: 'Logiciel',
  launcher: 'Launcher',
  emulator: 'Émulateur',
  devtool: 'Développement',
  system: 'Système',
};

interface BaseClassification {
  category: ScanCategory;
  confidence: number;
  recognized: RecognizedInfo | null;
  reasons: ClassificationReason[];
  needsReview: boolean;
}

function classifyBase(ctx: AnalysisContext): BaseClassification {
  const { best, ambiguous } = matchSignatures(ctx);
  const junk = detectJunk(ctx);
  const protectedGame =
    best !== null && best.signature.category === 'game' && best.weight >= 76;

  if (junk && !protectedGame) {
    return {
      category: 'junk',
      confidence: Math.min(92, Math.max(45, junk.weight)),
      recognized: null,
      reasons: [{ signal: 'Élément technique', detail: junk.label, weight: junk.weight }],
      needsReview: junk.weight < 55,
    };
  }

  // Manifeste Steam sans signature de jeu connue : le jeu reste reconnu comme
  // jeu Steam grâce à son AppID et à son nom officiel de manifeste. Un titre
  // de jeu contenant « Steam » ne doit pas être pris pour le launcher.
  if (
    ctx.source === 'steam' &&
    ctx.appid &&
    ctx.title &&
    (!best || best.signature.category !== 'game')
  ) {
    const confidence = 88;
    return {
      category: 'game',
      confidence,
      recognized: {
        id: `steam:${ctx.appid}`,
        officialName: ctx.title,
        publisher: 'Steam',
        category: 'game',
      },
      reasons: [
        { signal: 'Manifeste Steam', detail: `AppID ${ctx.appid} · ${ctx.title}`, weight: 92 },
      ],
      needsReview: ambiguous,
    };
  }

  const scores: Record<string, number> = {};
  const genericReasons: ClassificationReason[] = [];
  const add = (category: ScanCategory, weight: number, signal: string, detail: string) => {
    if (weight <= 0) return;
    scores[category] = (scores[category] ?? 0) + weight;
    genericReasons.push({ signal, detail, weight });
  };

  // 1. Source et métadonnées moteur (collectées par le backend Rust).
  const engineValue =
    typeof ctx.metadata.engine === 'string' ? ctx.metadata.engine.toLowerCase() : '';
  const engine = engineValue || ctx.source;
  if (['unity', 'godot', 'unreal'].includes(engine)) {
    add('game', 42, 'Moteur de jeu', `Moteur détecté : ${engine}`);
  }
  if (ctx.source === 'steam') {
    add('game', 45, 'Source du scan', 'Manifeste de jeu Steam');
  }
  if (ctx.source === 'mac_app' || ctx.extension === 'app' || ctx.pathLower.endsWith('.app')) {
    add('application', 24, 'Format', 'Application macOS (.app)');
    if (ctx.pathLower.includes('/applications/')) {
      add('application', 14, 'Emplacement', 'Dossier Applications');
    }
    if (ctx.pathLower.includes('/utilities/')) {
      add('system', 16, 'Emplacement', 'Dossier Utilitaires');
    }
  }
  if (ctx.extension === 'appimage') {
    add('application', 24, 'Format', 'Paquet AppImage');
  }

  // 2. Catégories .desktop.
  let desktopCategoryApplied = false;
  if (
    ctx.source === 'desktop_entry' ||
    ctx.extension === 'desktop' ||
    ctx.categories.length > 0
  ) {
    const applied = new Set<string>();
    for (const rawCategory of ctx.categories) {
      const normalized = rawCategory.toLowerCase();
      const key = normalized.endsWith('game') && normalized !== 'game' ? 'game' : normalized;
      const mapped = DESKTOP_CATEGORY_MAP[key];
      if (!mapped || applied.has(mapped)) continue;
      applied.add(mapped);
      desktopCategoryApplied = true;
      const weight = mapped === 'game' || mapped === 'devtool' || mapped === 'emulator' ? 40 : mapped === 'system' ? 30 : 26;
      add(mapped, weight, 'Catégorie .desktop', `${rawCategory}`);
    }
    if (ctx.source === 'desktop_entry' && !desktopCategoryApplied) {
      add('application', 36, 'Entrée .desktop', 'Raccourci d’application sans catégorie précise');
    }
  }

  // 3. Indices de chemin.
  const isEpicLauncher = ctx.pathLower.includes('/epic games/launcher/');
  const epicGameFolder = ctx.pathLower.includes('/epic games/') && !isEpicLauncher;
  if (
    epicGameFolder ||
    GAME_LIBRARY_MARKERS.some((marker) => ctx.pathLower.includes(marker))
  ) {
    add('game', 28, 'Bibliothèque de jeux', 'Dossier d’installation de jeux');
  } else if (ctx.pathLower.includes('/games/')) {
    add('game', 18, 'Dossier « Games »', 'Indice de dossier de jeux');
  }
  if (DEV_PATH_MARKERS.some((marker) => ctx.pathLower.includes(marker))) {
    add('devtool', 26, 'Emplacement de développement', 'Dossier technique ou de build');
  }
  if (SYSTEM_PATH_MARKERS.some((marker) => ctx.pathLower.includes(marker))) {
    add('system', 24, 'Dossier système', 'Emplacement réservé au système');
  }
  if (PROGRAM_PATH_MARKERS.some((marker) => ctx.pathLower.includes(marker))) {
    add('software', 14, 'Dossier de programmes', 'Installé dans un dossier de programmes');
  }

  // 4. Nom générique (indice faible, jamais une certitude).
  if (/(?:^| )launcher(?: |$)/.test(ctx.stemNorm)) {
    add('launcher', 36, 'Nom générique', 'Le nom contient « Launcher »');
  }
  if (/(?:^| )emulator(?: |$)/.test(ctx.stemNorm)) {
    add('emulator', 36, 'Nom générique', 'Le nom contient « Emulator »');
  }

  // 5. Éditeur ou version renseignés (n'orientent pas seuls la catégorie).
  const publisher =
    typeof ctx.metadata.publisher === 'string'
      ? ctx.metadata.publisher.trim()
      : typeof ctx.metadata.vendor === 'string'
        ? ctx.metadata.vendor.trim()
        : '';
  if (publisher) {
    add('software', 6, 'Éditeur renseigné', publisher);
  }

  const ranked = Object.entries(scores)
    .map(([category, score]) => ({ category: category as ScanCategory, score }))
    .sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const second = ranked[1];

  if (best) {
    const bonus = (best.evidence.length - 1) * 2;
    const confidence = Math.min(96, Math.max(76, best.weight + 8 + bonus));
    const recognized: RecognizedInfo = {
      id: best.signature.id,
      officialName: best.signature.officialName,
      publisher: best.signature.publisher,
      category: best.signature.category,
      version: best.signature.version,
      engine: best.signature.engine,
    };
    const needsReview = ambiguous || best.weight < 68;
    return {
      category: best.signature.category,
      confidence,
      recognized,
      reasons: [...best.evidence, ...genericReasons.filter((reason) => reason.weight > 0).slice(0, 4)],
      needsReview,
    };
  }

  if (!top || top.score < 35) {
    const score = top?.score ?? 0;
    return {
      category: 'unknown',
      confidence: Math.max(12, Math.min(34, Math.round(18 + score))),
      recognized: null,
      reasons:
        genericReasons.length > 0
          ? genericReasons
          : [
              {
                signal: 'Indices insuffisants',
                detail: 'Aucune signature connue ni indice assez fort',
                weight: 0,
              },
            ],
      needsReview: true,
    };
  }

  const confidence = Math.max(35, Math.min(88, Math.round(30 + top.score * 0.55)));
  const ambiguousScores =
    Boolean(second) && top.score - second.score <= 8 && second.score >= 30;
  const needsReview =
    confidence < 60 || ambiguousScores || top.category === 'unknown';

  return {
    category: top.category,
    confidence,
    recognized: null,
    reasons: genericReasons,
    needsReview,
  };
}

export function classifyScanGame(
  raw: ScanGame,
  state: Partial<ScannerKnowledgeState> = {},
): ScanAnalysis {
  const ctx = contextFor(raw);
  const signatureKey = signatureKeyFor(raw);
  const base = classifyBase(ctx);
  const rule = (state.rules ?? []).find((item) => item.signatureKey === signatureKey) ?? null;
  const override =
    (state.overrides ?? []).find((item) => item.stableKey === raw.stableKey) ?? null;

  let category = base.category;
  let confidence = base.confidence;
  let title = base.recognized?.officialName || raw.title || stemFromPath(raw.path) || 'Élément inconnu';
  let needsReview = base.needsReview;
  let learned = false;
  const reasons: ClassificationReason[] = [...base.reasons];

  const applyCorrection = (
    signal: string,
    detail: string,
    correction: { category?: ScanCategory; title?: string },
    weight: number,
  ) => {
    if (correction.category) {
      category = correction.category;
      needsReview = correction.category === 'unknown';
      reasons.push({
        signal,
        detail: `${detail} · catégorie « ${CATEGORY_LABELS[correction.category] ?? correction.category} »`,
        weight,
      });
    }
    if (correction.title) {
      title = correction.title;
      reasons.push({ signal, detail: `${detail} · nom « ${correction.title} »`, weight });
    }
    confidence = Math.max(confidence, weight);
  };

  if (rule) {
    learned = true;
    applyCorrection('Règle apprise', 'Correction locale mémorisée', rule, 90);
  }
  if (override && (override.category || override.title || override.launchPath)) {
    applyCorrection('Correction manuelle', 'Correction de cet élément', override, 92);
  }

  const launchPath = override?.launchPath || rule?.launchPath || raw.path;
  const localIgnores = state.localIgnores ?? [];
  const localAdded = state.localAdded ?? [];
  let status: ScanStatus = raw.status;
  if (localAdded.includes(raw.stableKey)) status = 'added';
  else if (localIgnores.includes(raw.stableKey)) status = 'ignored';

  return {
    stableKey: raw.stableKey,
    title,
    originalTitle: raw.title || stemFromPath(raw.path) || raw.title,
    path: raw.path,
    launchPath,
    folder: dirNameFromPath(raw.path),
    category,
    confidence: Math.max(0, Math.min(100, confidence)),
    recognized: base.recognized,
    reasons,
    needsReview,
    learned,
    status,
    nativeStatus: raw.status,
    source: raw.source,
    sizeBytes: raw.sizeBytes,
    platform: raw.platform,
    altPaths: [],
    mergedFrom: [],
    duplicateGroup: null,
    isDuplicate: false,
    signatureKey,
    override,
    rule,
    raw,
  };
}

const GENERIC_DUPLICATE_TITLES = new Set([
  'game',
  'app',
  'application',
  'tool',
  'client',
  'server',
  'service',
  'helper',
  'launcher',
  'setup',
  'installer',
  'unins000',
]);

function duplicateKeyFor(item: ScanAnalysis): string | null {
  if (item.recognized) {
    return `identity:${item.recognized.category}:${item.recognized.id}`;
  }
  if (item.category === 'junk' || item.category === 'system') return null;
  const title = normalizeText(item.title);
  if (title.length < 5 || GENERIC_DUPLICATE_TITLES.has(title)) return null;
  return `title:${title}`;
}

function detectDuplicateGroups(items: ScanAnalysis[]): DuplicateGroup[] {
  const groups = new Map<string, ScanAnalysis[]>();
  for (const item of items) {
    if (item.status === 'ignored' || item.status === 'banned') continue;
    const key = duplicateKeyFor(item);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  const result: DuplicateGroup[] = [];
  for (const [key, members] of groups) {
    if (members.length < 2) continue;
    const distinctPaths = new Set(members.map((item) => item.launchPath.toLowerCase()));
    if (distinctPaths.size < 2) continue;
    const first = members[0];
    result.push({
      id: `dup:${key}`,
      key,
      title: first.title,
      category: first.category,
      items: members,
    });
  }
  return result.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
}

export function computeScanAnalysis(
  scanGames: ScanGame[],
  state: Partial<ScannerKnowledgeState> = {},
): ScannerComputation {
  const exclusions = state.exclusions ?? [];
  const merges = state.merges ?? [];
  const seen = new Set<string>();
  const unique: ScanGame[] = [];
  for (const raw of scanGames) {
    if (seen.has(raw.stableKey)) continue;
    seen.add(raw.stableKey);
    unique.push(raw);
  }

  let items = unique
    .filter((raw) => !isExcludedByUser(raw.path, exclusions))
    .map((raw) => classifyScanGame(raw, state));

  // Fusion de doublons : on garde l'élément principal et tous les chemins.
  const removed = new Set<string>();
  for (const merge of merges) {
    const primary = items.find((item) => item.stableKey === merge.primaryKey);
    if (!primary) continue;
    if (`dup:${duplicateKeyFor(primary) ?? ''}` !== merge.groupId) continue;
    const members = items.filter(
      (item) =>
        item.stableKey !== primary.stableKey &&
        merge.keys.includes(item.stableKey) &&
        duplicateKeyFor(item) !== null &&
        `dup:${duplicateKeyFor(item)}` === merge.groupId,
    );
    if (members.length === 0) continue;
    const paths = new Set<string>([primary.launchPath, ...merge.paths]);
    for (const member of members) {
      paths.add(member.launchPath);
      removed.add(member.stableKey);
      primary.mergedFrom.push(member.stableKey);
    }
    primary.altPaths = Array.from(paths);
    primary.isDuplicate = false;
    primary.duplicateGroup = merge.groupId;
  }
  items = items.filter((item) => !removed.has(item.stableKey));

  const duplicateGroups = detectDuplicateGroups(items);
  const byGroup = new Map<string, DuplicateGroup>();
  for (const group of duplicateGroups) {
    byGroup.set(group.id, group);
    for (const item of group.items) {
      item.isDuplicate = true;
      item.duplicateGroup = group.id;
    }
  }

  const order = new Map(SCAN_CATEGORY_ORDER.map((category, index) => [category, index]));
  items.sort((a, b) => {
    const categoryDiff = (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99);
    if (categoryDiff !== 0) return categoryDiff;
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    return a.title.localeCompare(b.title, 'fr');
  });

  const active = items.filter((item) => item.status !== 'ignored' && item.status !== 'banned');
  const count = (category: ScanCategory) =>
    active.filter((item) => item.category === category).length;
  const summary: ScannerSummaryStats = {
    total: active.length,
    games: count('game'),
    applications: count('application'),
    software: count('software'),
    launchers: count('launcher'),
    emulators: count('emulator'),
    devtools: count('devtool'),
    system: count('system'),
    junk: count('junk'),
    unknown: count('unknown'),
    duplicates: duplicateGroups.filter((group) =>
      group.items.some((item) => item.status !== 'ignored' && item.status !== 'banned'),
    ).length,
    needsReview: active.filter((item) => item.needsReview).length,
  };

  return { items, duplicateGroups: duplicateGroups.filter((group) => byGroup.has(group.id)), summary };
}

// --- Base locale d'apprentissage ------------------------------------------

interface ExportedRule {
  signatureKey: string;
  category: ScanCategory;
  title?: string;
  launchPath?: string;
  updatedAt: string;
}

export function exportRulesJson(rules: LocalRule[]): string {
  const exported: ExportedRule[] = rules.map((rule) => {
    const item: ExportedRule = {
      signatureKey: rule.signatureKey,
      category: rule.category,
      updatedAt: rule.updatedAt,
    };
    if (rule.title) item.title = rule.title;
    if (rule.launchPath) item.launchPath = rule.launchPath;
    return item;
  });
  return JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), rules: exported }, null, 2);
}

export interface RulesParseResult {
  ok: boolean;
  rules?: LocalRule[];
  error?: string;
}

const RULE_KEYS = new Set(['signatureKey', 'category', 'title', 'launchPath', 'updatedAt']);
const MAX_RULES = 500;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validation stricte de règles importées. Une règle n'est qu'une association
 * locale (signature → catégorie/nom/chemin) : aucun code, aucune commande et
 * aucune publication globale ne sont acceptés.
 */
export function parseRulesImport(text: string): RulesParseResult {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, error: 'Le contenu importé est vide.' };
  }
  if (text.length > 500_000) {
    return { ok: false, error: 'Fichier de règles trop volumineux (500 Ko maximum).' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON invalide.' };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Le format attendu est un objet JSON.' };
  }
  for (const key of Object.keys(parsed)) {
    if (!['schemaVersion', 'exportedAt', 'rules'].includes(key)) {
      return { ok: false, error: `Champ inconnu : ${key}.` };
    }
  }
  if (parsed.schemaVersion !== 1) {
    return { ok: false, error: 'Version de schéma non prise en charge (attendu : 1).' };
  }
  if (parsed.exportedAt !== undefined && typeof parsed.exportedAt !== 'string') {
    return { ok: false, error: 'Champ « exportedAt » invalide.' };
  }
  if (!Array.isArray(parsed.rules)) {
    return { ok: false, error: 'Le champ « rules » doit être une liste.' };
  }
  if (parsed.rules.length > MAX_RULES) {
    return { ok: false, error: `Trop de règles (${MAX_RULES} maximum).` };
  }
  const rules: LocalRule[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < parsed.rules.length; index += 1) {
    const candidate = parsed.rules[index];
    const position = `Règle ${index + 1}`;
    if (!isPlainObject(candidate)) {
      return { ok: false, error: `${position} : objet attendu.` };
    }
    for (const key of Object.keys(candidate)) {
      if (!RULE_KEYS.has(key)) {
        return { ok: false, error: `${position} : champ inconnu « ${key} ».` };
      }
    }
    const signatureKey = candidate.signatureKey;
    if (typeof signatureKey !== 'string' || signatureKey.trim().length === 0 || signatureKey.length > 300) {
      return { ok: false, error: `${position} : signature invalide.` };
    }
    if (!isScanCategory(candidate.category)) {
      return { ok: false, error: `${position} : catégorie invalide.` };
    }
    let title: string | undefined;
    if (candidate.title !== undefined) {
      if (
        typeof candidate.title !== 'string' ||
        candidate.title.trim().length === 0 ||
        candidate.title.length > 120 ||
        /[\u0000-\u001f\u007f]/.test(candidate.title)
      ) {
        return { ok: false, error: `${position} : nom invalide.` };
      }
      title = candidate.title.trim();
    }
    let launchPath: string | undefined;
    if (candidate.launchPath !== undefined) {
      if (
        typeof candidate.launchPath !== 'string' ||
        candidate.launchPath.trim().length === 0 ||
        candidate.launchPath.length > 512 ||
        /[\u0000-\u001f\u007f]/.test(candidate.launchPath)
      ) {
        return { ok: false, error: `${position} : chemin de lancement invalide.` };
      }
      launchPath = candidate.launchPath.trim();
    }
    let updatedAt = new Date().toISOString();
    if (candidate.updatedAt !== undefined) {
      if (typeof candidate.updatedAt !== 'string' || candidate.updatedAt.length > 40) {
        return { ok: false, error: `${position} : date invalide.` };
      }
      updatedAt = candidate.updatedAt;
    }
    const cleanKey = signatureKey.trim();
    if (seen.has(cleanKey)) {
      const existingIndex = rules.findIndex((rule) => rule.signatureKey === cleanKey);
      rules.splice(existingIndex, 1);
    }
    seen.add(cleanKey);
    const rule: LocalRule = { signatureKey: cleanKey, category: candidate.category, updatedAt };
    if (title) rule.title = title;
    if (launchPath) rule.launchPath = launchPath;
    rules.push(rule);
  }
  return { ok: true, rules };
}

export function verifySignatureKeyUniqueness(rules: LocalRule[]): LocalRule[] {
  const map = new Map<string, LocalRule>();
  for (const rule of rules) map.set(rule.signatureKey, rule);
  return Array.from(map.values());
}

// Types utilitaires réexportés pour les écrans et les tests.
export type {
  ClassificationReason,
  DuplicateGroup,
  ItemOverride,
  LocalRule,
  MergeRecord,
  RecognizedInfo,
  ScanAnalysis,
  ScanCategory,
  ScannerComputation,
  ScannerKnowledgeState,
  ScannerSummaryStats,
};
