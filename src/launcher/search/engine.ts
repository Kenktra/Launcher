import type { LocalGame } from '@/launcher/types';
import { BUILTIN_WIDGETS } from '@/launcher/widgets/catalog';

/**
 * Moteur de recherche intelligente d'Onyx Boot.
 *
 * Module pur (sans React ni accès DOM) : calculatrice sûre sans eval,
 * minuteurs, commandes internes, applications, jeux, paramètres, widgets,
 * raccourcis mobiles et fichiers autorisés de la bibliothèque.
 */

export type SearchResultKind =
  | 'app'
  | 'game'
  | 'setting'
  | 'widget'
  | 'command'
  | 'shortcut'
  | 'file';

export interface SearchResultItem {
  id: string;
  kind: SearchResultKind;
  label: string;
  hint: string;
  to?: string;
  gameId?: string;
  widgetType?: string;
  commandId?: string;
  filePath?: string;
  sensitive?: boolean;
  actionLabel: string;
}

export interface SearchCommand {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  sensitive?: boolean;
}

export type InstantResult =
  | { kind: 'calculation'; expression: string; result: string; label: string; detail: string }
  | { kind: 'timer'; seconds: number; label: string; detail: string }
  | { kind: 'command'; command: SearchCommand; label: string; detail: string }
  | { kind: 'match'; match: SearchResultItem; label: string; detail: string };

export interface GameIndexEntry {
  game: LocalGame;
  haystack: string;
  fileBase: string | null;
  fileHaystack: string;
}

export interface SearchContext {
  gameIndex?: GameIndexEntry[];
  games?: LocalGame[];
  profiles?: { id: string; name: string }[];
  mobileShortcuts?: string[];
}

export interface SearchResponse {
  instant: InstantResult | null;
  results: SearchResultItem[];
}

export interface SearchAppDef {
  id: string;
  label: string;
  to: string;
  hint: string;
  keywords: string[];
}

export const SEARCH_APPS: SearchAppDef[] = [
  { id: 'home', label: 'Accueil', to: '/', hint: 'Tableau de bord et reprendre', keywords: ['dashboard', 'accueil', 'home'] },
  { id: 'library', label: 'Ma bibliothèque', to: '/library', hint: 'Tous les jeux de l’appareil', keywords: ['bibliotheque', 'jeux', 'library'] },
  { id: 'catalog', label: 'Catalogue', to: '/catalog', hint: 'Jeux locaux et jeux publiés', keywords: ['catalogue', 'decouvrir', 'store'] },
  { id: 'downloads', label: 'Téléchargements', to: '/downloads', hint: 'Jeux installés sur cet appareil', keywords: ['telechargements', 'downloads', 'installes'] },
  { id: 'scanner', label: 'Scanner intelligent', to: '/scanner', hint: 'Analyser les dossiers de jeux', keywords: ['scanner', 'scan', 'connus', 'analyser'] },
  { id: 'community', label: 'Communauté', to: '/community', hint: 'Recherche, profils et activité', keywords: ['communaute', 'community'] },
  { id: 'friends', label: 'Amis', to: '/friends', hint: 'Demandes et jeux en commun', keywords: ['amis', 'friends'] },
  { id: 'profile', label: 'Mon profil', to: '/profile', hint: 'Identité, badges et confidentialité', keywords: ['profil', 'badges', 'compte'] },
  { id: 'publish', label: 'Publier un jeu', to: '/publish', hint: 'Assistant de publication', keywords: ['publier', 'publication'] },
  { id: 'dlcs', label: 'DLC & contenus', to: '/dlcs', hint: 'Contenus additionnels locaux', keywords: ['dlc', 'contenus'] },
  { id: 'presets', label: 'Presets & packs', to: '/presets', hint: 'Exporter, importer et revenir en arrière', keywords: ['presets', 'packs', 'importer', 'exporter'] },
  { id: 'widgets', label: 'Widgets & menus', to: '/widgets', hint: 'Widgets, menus contextuels et actions de bord', keywords: ['widgets', 'menu contextuel', 'accueil'] },
  { id: 'profiles', label: 'Profils & modes', to: '/profiles', hint: 'Modes Travail, Gaming, Minimal…', keywords: ['profils', 'modes', 'pilule'] },
  { id: 'themes', label: 'Thèmes', to: '/themes', hint: 'Éditeur de thèmes personnalisés', keywords: ['themes', 'editeur', 'couleurs', 'theme'] },
  { id: 'shop', label: 'Boutique', to: '/shop', hint: 'Personnalisations locales', keywords: ['boutique', 'shop', 'personnalisation'] },
  { id: 'notifications', label: 'Notifications', to: '/notifications', hint: 'Centre et préférences par compte', keywords: ['notifications', 'alertes'] },
  { id: 'progress', label: 'Ma progression', to: '/progress', hint: 'XP, succès, série', keywords: ['progression', 'succes', 'xp'] },
  { id: 'control', label: 'Centre de contrôle', to: '/control-center', hint: 'Modules et réglages avancés', keywords: ['centre de controle', 'administration', 'modules'] },
  { id: 'settings', label: 'Réglages', to: '/settings', hint: 'Tout personnaliser', keywords: ['reglages', 'parametres', 'options'] },
];

export interface SearchSettingDef {
  id: string;
  label: string;
  hint: string;
  to: string;
  keywords: string[];
}

export const SEARCH_SETTINGS: SearchSettingDef[] = [
  {
    id: 'appearance',
    label: 'Apparence visuelle',
    hint: 'Réglages › Apparence',
    to: '/settings',
    keywords: ['apparence', 'affichage', 'densite', 'couleurs'],
  },
  {
    id: 'notifications',
    label: 'Préférences de notifications',
    hint: 'Notifications › catégories, sons, horaires silencieux',
    to: '/notifications',
    keywords: ['notifications', 'sons', 'silencieux', 'prioritaires', 'categories'],
  },
  {
    id: 'lite',
    label: 'Mode Lite',
    hint: 'Réglages › Mode Lite',
    to: '/settings',
    keywords: ['lite', 'zero latence', 'batterie', 'economie', 'performance'],
  },
  {
    id: 'motion',
    label: 'Mouvement et retour haptique',
    hint: 'Réglages › Mouvement & retour haptique',
    to: '/settings',
    keywords: ['mouvement', 'haptique', 'vibration', 'animation', 'ressort'],
  },
  {
    id: 'library',
    label: 'Bibliothèque et dispositions',
    hint: 'Réglages › Bibliothèque',
    to: '/settings',
    keywords: ['bibliotheque', 'disposition', 'tri', 'favoris'],
  },
  {
    id: 'companion',
    label: 'Compagnon Onyx',
    hint: 'Réglages › Compagnon Onyx',
    to: '/settings',
    keywords: ['compagnon', 'mascotte', 'onyx', 'boss'],
  },
  {
    id: 'hover',
    label: 'Survol des jeux',
    hint: 'Réglages › Survol des jeux',
    to: '/settings',
    keywords: ['survol', 'hover', 'apercu'],
  },
  {
    id: 'updates',
    label: 'Mises à jour',
    hint: 'Réglages › Mises à jour',
    to: '/settings',
    keywords: ['mises a jour', 'update', 'canal'],
  },
  {
    id: 'profiles',
    label: 'Profils d’usage',
    hint: 'Paramètres des profils et pilule de mode',
    to: '/profiles',
    keywords: ['profils', 'modes', 'pilule'],
  },
  {
    id: 'themes',
    label: 'Éditeur de thèmes',
    hint: 'Thèmes personnalisés et contraste',
    to: '/themes',
    keywords: ['theme', 'editeur', 'contraste'],
  },
];

export const SEARCH_COMMANDS: SearchCommand[] = [
  {
    id: 'lite-toggle',
    label: 'Basculer le mode Lite',
    description: 'Active ou désactive le mode Lite (zéro latence).',
    keywords: ['lite', 'mode lite', 'zero latence', 'zéro latence', 'economie', 'economiser', 'batterie'],
  },
  {
    id: 'reset-widgets',
    label: 'Réinitialiser les widgets',
    description: 'Remet les widgets par défaut sur l’accueil.',
    keywords: ['reinitialiser widgets', 'réinitialiser widgets', 'reset widgets', 'widgets par defaut', 'reinitialiser les widgets'],
    sensitive: true,
  },
  {
    id: 'clear-read-notifications',
    label: 'Vider les notifications lues',
    description: 'Supprime les notifications déjà lues de ce compte.',
    keywords: ['vider notifications', 'notifications lues', 'effacer notifications', 'nettoyer notifications'],
    sensitive: true,
  },
];

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function formatTimerDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** Calculatrice sûre (analyse récursive, sans eval ni Function). */
export function evaluateExpression(input: string): string | null {
  if (typeof input !== 'string') return null;
  const source = input
    .trim()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.');
  if (!source || source.length > 80) return null;

  let index = 0;
  const peek = () => source[index];
  const skipSpaces = () => {
    while (index < source.length && /\s/.test(source[index])) index += 1;
  };

  const parseNumber = (): number | null => {
    skipSpaces();
    const start = index;
    let dots = 0;
    while (index < source.length && /[0-9.]/.test(source[index])) {
      if (source[index] === '.') dots += 1;
      index += 1;
    }
    if (index === start || dots > 1) return null;
    const text = source.slice(start, index);
    if (text === '.') return null;
    const value = Number(text);
    return Number.isFinite(value) ? value : null;
  };

  const parsePrimary = (): number | null => {
    skipSpaces();
    if (peek() === '(') {
      index += 1;
      const value = parseExpression();
      if (value === null) return null;
      skipSpaces();
      if (peek() !== ')') return null;
      index += 1;
      return value;
    }
    return parseNumber();
  };

  const parseUnary = (): number | null => {
    skipSpaces();
    if (peek() === '-') {
      index += 1;
      const value = parseUnary();
      return value === null ? null : -value;
    }
    if (peek() === '+') {
      index += 1;
      return parseUnary();
    }
    return parsePrimary();
  };

  const parseTerm = (): number | null => {
    let value = parseUnary();
    if (value === null) return null;
    for (;;) {
      skipSpaces();
      const op = peek();
      if (op !== '*' && op !== '/' && op !== '%') break;
      index += 1;
      const right = parseUnary();
      if (right === null) return null;
      if ((op === '/' || op === '%') && right === 0) return null;
      if (op === '*') value *= right;
      else if (op === '/') value /= right;
      else value %= right;
      if (!Number.isFinite(value)) return null;
    }
    return value;
  };

  const parseExpression = (): number | null => {
    let value = parseTerm();
    if (value === null) return null;
    for (;;) {
      skipSpaces();
      const op = peek();
      if (op !== '+' && op !== '-') break;
      index += 1;
      const right = parseTerm();
      if (right === null) return null;
      value = op === '+' ? value + right : value - right;
      if (!Number.isFinite(value)) return null;
    }
    return value;
  };

  // Un calcul doit contenir au moins un opérateur : « 42 » n'est pas un calcul.
  if (!/[+\-*/%()]/.test(source)) return null;
  const result = parseExpression();
  if (result === null) return null;
  skipSpaces();
  if (index !== source.length) return null;
  if (!Number.isFinite(result) || Math.abs(result) > 1e15) return null;
  const rounded = Math.round(result * 1e10) / 1e10;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  const text = String(rounded);
  return text.length <= 24 ? text : result.toExponential(6);
}

/** Reconnaît « timer 5 min », « minuteur 90 s », « chrono 2 heures »… */
export function parseTimerQuery(input: string): { seconds: number; label: string } | null {
  const cleaned = input.trim().replace(/\s+/g, ' ');
  if (cleaned.length > 40) return null;
  const match = /^(?:timer|minuteur|chrono(?:m[èe]tre)?)\s+(\d+(?:[.,]\d+)?)\s*(s|sec|seconde?s?|m|min|minute?s?|h|heure?s?)?$/i.exec(
    cleaned,
  );
  if (!match) return null;
  const amount = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = (match[2] ?? 's').toLowerCase();
  const multiplier = unit.startsWith('h')
    ? 3600
    : unit.startsWith('m')
      ? 60
      : 1;
  const seconds = Math.min(24 * 3600, Math.max(1, Math.round(amount * multiplier)));
  const prettyValue = String(amount).replace('.', ',');
  const unitLabel = unit.startsWith('h') ? 'h' : unit.startsWith('m') ? 'min' : 's';
  return { seconds, label: `Minuteur ${prettyValue} ${unitLabel}` };
}

export function buildGameIndex(games: LocalGame[]): GameIndexEntry[] {
  return games.map((game) => {
    const path =
      game.metadata && typeof game.metadata === 'object' && typeof game.metadata.path === 'string'
        ? game.metadata.path
        : '';
    const fileBase = path ? path.split(/[\\/]/).pop() || null : null;
    const haystack = normalizeSearchText(`${game.title} ${game.platform}`);
    const fileHaystack = normalizeSearchText(`${fileBase ?? ''} ${path}`);
    return { game, haystack, fileBase, fileHaystack };
  });
}

function scoreText(query: string, label: string, hint: string, keywords: string[] = []): number {
  if (!query) return 10;
  const nLabel = normalizeSearchText(label);
  const nHint = normalizeSearchText(hint);
  const keys = keywords.map(normalizeSearchText);
  const tokens = query.split(/\s+/).filter(Boolean);
  const haystack = [nLabel, nHint, ...keys].join(' ');
  if (!tokens.every((token) => haystack.includes(token))) return 0;
  let score = 22;
  if (nLabel === query) score = 100;
  else if (keys.some((key) => key === query)) score = 95;
  else if (nLabel.startsWith(query)) score = 85;
  else if (keys.some((key) => key.startsWith(query))) score = 78;
  else if (nLabel.includes(query)) score = 66;
  else if (keys.some((key) => key.includes(query))) score = 56;
  else if (nHint.includes(query)) score = 42;
  if (tokens.some((token) => nLabel.startsWith(token))) score += 4;
  return score;
}

function scoreCommand(query: string, command: SearchCommand): number {
  if (query.length < 2) return 0;
  const nLabel = normalizeSearchText(command.label);
  const keys = command.keywords.map(normalizeSearchText);
  if (nLabel === query || keys.some((key) => key === query)) return 100;
  if (nLabel.startsWith(query) || keys.some((key) => key.startsWith(query))) return 85;
  if (query.length >= 3 && (nLabel.includes(query) || keys.some((key) => key.includes(query)))) {
    return 62;
  }
  if (query.length >= 4) {
    const tokens = query.split(/\s+/).filter(Boolean);
    const haystack = `${nLabel} ${keys.join(' ')}`;
    if (tokens.every((token) => haystack.includes(token))) return 40;
  }
  return 0;
}

const KIND_ORDER: SearchResultKind[] = ['app', 'game', 'setting', 'widget', 'command', 'shortcut', 'file'];

function kindWeight(kind: SearchResultKind): number {
  return KIND_ORDER.length - KIND_ORDER.indexOf(kind);
}

interface ScoredItem {
  item: SearchResultItem;
  score: number;
}

function byScoreScoped(items: ScoredItem[], limit: number): SearchResultItem[] {
  return [...items]
    .sort((left, right) => right.score - left.score || left.item.label.localeCompare(right.item.label, 'fr'))
    .slice(0, limit)
    .map((entry) => entry.item);
}

/**
 * Recherche intelligente complète. Le résultat instantané est séparé des
 * résultats classiques ; la liste reste bornée par catégorie pour rester
 * rapide même avec une grande bibliothèque.
 */
export function smartSearch(rawQuery: string, context: SearchContext = {}): SearchResponse {
  const raw = rawQuery.trim();
  const query = normalizeSearchText(raw).replace(/\s+/g, ' ');
  const index = context.gameIndex ?? buildGameIndex(context.games ?? []);

  const dynamicCommands: SearchCommand[] = (context.profiles ?? []).map((profile) => ({
    id: `profile-${profile.id}`,
    label: `Activer le mode ${profile.name}`,
    description: `Applique immédiatement le profil « ${profile.name} ».`,
    keywords: [profile.name, `mode ${profile.name}`, `profil ${profile.name}`, `activer ${profile.name}`],
  }));
  const allCommands = [...SEARCH_COMMANDS, ...dynamicCommands];

  const appItems: ScoredItem[] = SEARCH_APPS.map((app): ScoredItem => ({
    score: scoreText(query, app.label, app.hint, app.keywords),
    item: {
      id: `app-${app.id}`,
      kind: 'app',
      label: app.label,
      hint: app.hint,
      to: app.to,
      actionLabel: 'Ouvrir',
    },
  })).filter((entry) => entry.score > 0);

  const gameItems: ScoredItem[] = index
    .map((entry) => ({
      score: scoreText(query, entry.game.title, entry.game.platform),
      entry,
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        new Date(right.entry.game.lastLaunchedAt || right.entry.game.addedAt).getTime() -
          new Date(left.entry.game.lastLaunchedAt || left.entry.game.addedAt).getTime(),
    )
    .slice(0, 8)
    .map(({ entry, score }) => ({
      score: score - 2,
      item: {
        id: `game-${entry.game.id}`,
        kind: 'game' as const,
        label: entry.game.title,
        hint: entry.game.lastLaunchedAt ? 'Dernier lancement récent' : 'Dans la bibliothèque',
        gameId: entry.game.id,
        actionLabel: 'Lancer le jeu',
      },
    }));

  const fileItems: ScoredItem[] = query
    ? index
        .filter((entry) => Boolean(entry.fileBase) && entry.fileHaystack.includes(query))
        .slice(0, 8)
        .map((entry) => ({
          score: scoreText(query, entry.fileBase ?? '', entry.fileHaystack) - 4,
          item: {
            id: `file-${entry.game.id}`,
            kind: 'file' as const,
            label: entry.fileBase ?? entry.game.title,
            hint: `Fichier local · ${entry.game.title}`,
            gameId: entry.game.id,
            filePath:
              entry.game.metadata && typeof entry.game.metadata.path === 'string'
                ? entry.game.metadata.path
                : '',
            actionLabel: 'Copier le chemin',
          },
        }))
        .filter((entry) => entry.score > 0)
    : [];

  const settingItems: ScoredItem[] = query
    ? SEARCH_SETTINGS.map((setting) => ({
        score: scoreText(query, setting.label, setting.hint, setting.keywords),
        item: {
          id: `setting-${setting.id}`,
          kind: 'setting' as const,
          label: setting.label,
          hint: setting.hint,
          to: setting.to,
          actionLabel: 'Ouvrir le paramètre',
        },
      })).filter((entry) => entry.score > 0)
    : [];

  const widgetItems: ScoredItem[] = query
    ? BUILTIN_WIDGETS.map((widget) => ({
        score: scoreText(query, widget.name, `${widget.description} ${widget.category}`, [
          'widget',
          widget.type,
          widget.category,
        ]),
        item: {
          id: `widget-${widget.type}`,
          kind: 'widget' as const,
          label: widget.name,
          hint: `Widget · ${widget.category} — ${widget.description}`,
          widgetType: widget.type,
          actionLabel: 'Ajouter à l’accueil',
        },
      })).filter((entry) => entry.score > 0)
    : [];

  const commandScored: { command: SearchCommand; score: number }[] = query
    ? allCommands
        .map((command) => ({ command, score: scoreCommand(query, command) }))
        .filter((entry) => entry.score > 0)
        .sort((left, right) => right.score - left.score)
    : [];
  const commandItems: ScoredItem[] = commandScored.map(({ command, score }) => ({
    score,
    item: {
      id: `command-${command.id}`,
      kind: 'command' as const,
      label: command.label,
      hint: command.description,
      commandId: command.id,
      sensitive: command.sensitive === true,
      actionLabel: 'Exécuter',
    },
  }));

  const shortcutItems: ScoredItem[] = query && context.mobileShortcuts
    ? Array.from(new Set(context.mobileShortcuts))
        .map((id) => SEARCH_APPS.find((app) => app.id === id))
        .filter((app): app is SearchAppDef => Boolean(app))
        .map((app): ScoredItem => ({
          score: scoreText(query, app.label, `Raccourci mobile · ${app.hint}`, [app.hint]) - 3,
          item: {
            id: `shortcut-${app.id}`,
            kind: 'shortcut' as const,
            label: app.label,
            hint: `Raccourci mobile · ${app.hint}`,
            to: app.to,
            actionLabel: 'Ouvrir',
          },
        }))
        .filter((entry) => entry.score > 0)
    : [];

  const results: SearchResultItem[] = query
    ? [
        ...byScoreScoped(appItems, 6),
        ...byScoreScoped(gameItems, 8),
        ...byScoreScoped(settingItems, 4),
        ...byScoreScoped(widgetItems, 4),
        ...byScoreScoped(commandItems, 4),
        ...byScoreScoped(shortcutItems, 4),
        ...byScoreScoped(fileItems, 4),
      ]
    : [...byScoreScoped(appItems, SEARCH_APPS.length), ...byScoreScoped(gameItems, 5)];

  if (!raw) return { instant: null, results };

  // 1. Calculatrice sûre.
  const calculation = evaluateExpression(raw);
  if (calculation !== null) {
    return {
      instant: {
        kind: 'calculation',
        expression: raw,
        result: calculation,
        label: `${raw} = ${calculation}`,
        detail: 'Calcul effectué localement, sans eval.',
      },
      results,
    };
  }

  // 2. Minuteur.
  const timer = parseTimerQuery(raw);
  if (timer) {
    return {
      instant: {
        kind: 'timer',
        seconds: timer.seconds,
        label: timer.label,
        detail: `Compte à rebours de ${formatTimerDuration(timer.seconds)}, avec notification à la fin.`,
      },
      results,
    };
  }

  // 3. Commande interne.
  if (commandScored.length > 0) {
    const command = commandScored[0].command;
    return {
      instant: {
        kind: 'command',
        command,
        label: command.label,
        detail: command.description,
      },
      results,
    };
  }

  // 4. Meilleur résultat classique mis en avant en haut de la liste.
  const allScored: ScoredItem[] = [
    ...appItems,
    ...gameItems,
    ...settingItems,
    ...widgetItems,
    ...shortcutItems,
    ...fileItems,
  ];
  if (allScored.length === 0) return { instant: null, results };
  const best = [...allScored].sort(
    (left, right) =>
      right.score - left.score || kindWeight(right.item.kind) - kindWeight(left.item.kind),
  )[0];
  return {
    instant: {
      kind: 'match',
      match: best.item,
      label: best.item.label,
      detail: best.item.hint,
    },
    results: results.filter((item) => item.id !== best.item.id),
  };
}
