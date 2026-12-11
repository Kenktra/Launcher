import type { AccountPreferences } from './accountPreferences';
import { formatDuration, formatRelativeDate, PLATFORM_LABELS } from './components';
import type { AppSettings, LocalGame, LocalProfile } from './types';

/**
 * Progression locale : XP, niveaux, succès et tableaux des modules.
 *
 * Toutes les valeurs sont calculées avec les données réellement enregistrées
 * sur cet appareil (jeux, temps de jeu, profil, réglages). Aucune valeur
 * serveur n'est simulée.
 */

export const XP_PER_PLAYED_MINUTE = 1;
export const XP_PER_GAME = 10;
export const XP_PER_LEVEL = 500;

const LEVEL_TITLES = [
  'Débutant',
  'Curieux',
  'Explorateur',
  'Habitué',
  'Vétéran',
  'Expert',
  'Maître',
  'Légende',
];

export interface LocalProgress {
  games: number;
  favorites: number;
  launched: number;
  totalPlaytimeSeconds: number;
  xp: number;
  level: number;
  levelTitle: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
}

export function computeLocalProgress(games: LocalGame[]): LocalProgress {
  const totalPlaytimeSeconds = games.reduce((total, game) => total + game.playtimeSeconds, 0);
  const playedMinutes = Math.floor(totalPlaytimeSeconds / 60);
  const xp = playedMinutes * XP_PER_PLAYED_MINUTE + games.length * XP_PER_GAME;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const xpIntoLevel = xp % XP_PER_LEVEL;

  return {
    games: games.length,
    favorites: games.filter((game) => game.favorite).length,
    launched: games.filter((game) => Boolean(game.lastLaunchedAt)).length,
    totalPlaytimeSeconds,
    xp,
    level,
    levelTitle: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
    xpIntoLevel,
    xpForNextLevel: XP_PER_LEVEL,
    progressPercent: Math.round((xpIntoLevel / XP_PER_LEVEL) * 100),
  };
}

export interface LocalAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

function achievement(
  id: string,
  title: string,
  description: string,
  value: number,
  target: number,
): LocalAchievement {
  return {
    id,
    title,
    description,
    unlocked: value >= target,
    progress: Math.min(value, target),
    target,
  };
}

export function computeLocalAchievements(
  games: LocalGame[],
  profile: LocalProfile | null,
): LocalAchievement[] {
  const totalPlaytimeSeconds = games.reduce((total, game) => total + game.playtimeSeconds, 0);
  const launched = games.filter((game) => Boolean(game.lastLaunchedAt)).length;
  const favorites = games.filter((game) => game.favorite).length;
  const platforms = new Set(games.map((game) => game.platform)).size;

  return [
    achievement(
      'local-profile',
      'Compte local',
      'Créer un compte sur cet appareil.',
      profile ? 1 : 0,
      1,
    ),
    achievement('first-game', 'Premier jeu', 'Ajouter un premier jeu à la bibliothèque.', games.length, 1),
    achievement('first-launch', 'Premier lancement', 'Lancer un jeu depuis le launcher.', launched, 1),
    achievement('five-games', 'Collection naissante', 'Ajouter 5 jeux à la bibliothèque.', games.length, 5),
    achievement('ten-games', 'Belle collection', 'Ajouter 10 jeux à la bibliothèque.', games.length, 10),
    achievement('ten-hours', 'Dix heures', 'Cumuler 10 heures de temps de jeu.', totalPlaytimeSeconds, 36_000),
    achievement('fifty-hours', 'Cinquante heures', 'Cumuler 50 heures de temps de jeu.', totalPlaytimeSeconds, 180_000),
    achievement('five-favorites', 'Cinq favoris', 'Marquer 5 jeux comme favoris.', favorites, 5),
    achievement('three-platforms', 'Multi-plateforme', 'Avoir des jeux sur 3 plateformes.', platforms, 3),
  ];
}

export interface LocalModuleContext {
  games: LocalGame[];
  profile: LocalProfile | null;
  settings: AppSettings;
  preferences: AccountPreferences;
}

export interface LocalModuleTable {
  title: string;
  description: string;
  columns: string[];
  rows: string[][];
  emptyLabel: string;
}

function formatLocalDate(value?: string | null): string {
  if (!value) return 'Inconnu';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Inconnu';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function latestDate(games: LocalGame[]): string {
  const latest = games.reduce((max, game) => {
    const time = new Date(game.updatedAt).getTime();
    return Number.isNaN(time) ? max : Math.max(max, time);
  }, 0);
  return latest === 0 ? 'Inconnu' : formatLocalDate(new Date(latest).toISOString());
}

function roleLabel(profile: LocalProfile): string {
  return profile.role === 'super-admin' ? 'Super administrateur local' : 'Joueur local';
}

/**
 * Construit le tableau réel d'un module local. Retourne `null` quand le
 * module a un affichage dédié (XP, succès).
 */
export function buildLocalModuleTable(
  moduleId: string,
  context: LocalModuleContext,
): LocalModuleTable | null {
  const { games, profile, settings, preferences } = context;

  switch (moduleId) {
    case 'library':
    case 'favorites': {
      const visibleGames =
        moduleId === 'favorites' ? games.filter((game) => game.favorite) : games;
      return {
        title: moduleId === 'favorites' ? 'Jeux favoris' : 'Jeux de cet appareil',
        description: 'Données locales réellement enregistrées.',
        columns: ['Jeu', 'Plateforme', 'Temps de jeu', 'Favori'],
        rows: visibleGames.map((game) => [
          game.title,
          PLATFORM_LABELS[game.platform],
          formatDuration(game.playtimeSeconds),
          game.favorite ? 'Oui' : 'Non',
        ]),
        emptyLabel:
          moduleId === 'favorites'
            ? 'Aucun jeu favori pour le moment.'
            : 'Aucun jeu local enregistré pour le moment.',
      };
    }

    case 'statistics': {
      const sorted = [...games].sort((a, b) => b.playtimeSeconds - a.playtimeSeconds);
      return {
        title: 'Temps de jeu par jeu',
        description: 'Temps et dernière activité réellement enregistrés sur cet appareil.',
        columns: ['Jeu', 'Temps de jeu', 'Dernière activité', 'Favori'],
        rows: sorted.map((game) => [
          game.title,
          formatDuration(game.playtimeSeconds),
          formatRelativeDate(game.lastLaunchedAt),
          game.favorite ? 'Oui' : 'Non',
        ]),
        emptyLabel: 'Aucun jeu local enregistré pour le moment.',
      };
    }

    case 'play-history': {
      const launched = games
        .filter((game) => Boolean(game.lastLaunchedAt))
        .sort(
          (a, b) =>
            new Date(b.lastLaunchedAt ?? 0).getTime() - new Date(a.lastLaunchedAt ?? 0).getTime(),
        );
      return {
        title: 'Historique de jeu',
        description: 'Derniers lancements et temps cumulé, enregistrés sur cet appareil.',
        columns: ['Jeu', 'Plateforme', 'Dernier lancement', 'Temps cumulé'],
        rows: launched.map((game) => [
          game.title,
          PLATFORM_LABELS[game.platform],
          formatRelativeDate(game.lastLaunchedAt),
          formatDuration(game.playtimeSeconds),
        ]),
        emptyLabel: 'Aucun lancement enregistré sur cet appareil.',
      };
    }

    case 'profile': {
      return {
        title: 'Profil local',
        description: 'Champs réellement enregistrés sur cet appareil.',
        columns: ['Champ', 'Valeur', 'Visibilité'],
        rows: profile
          ? [
              ['Pseudo', `@${profile.pseudo}`, 'Locale'],
              ['Nom affiché', profile.displayName, 'Locale'],
              ['Rôle', roleLabel(profile), 'Locale'],
              ['Compte créé le', formatLocalDate(profile.createdAt), 'Locale'],
            ]
          : [],
        emptyLabel: 'Aucun compte local actif.',
      };
    }

    case 'collections': {
      const platforms = [...new Set(games.map((game) => game.platform))];
      const rows: string[][] = [];
      if (games.length > 0) {
        rows.push([
          'Tous les jeux',
          String(games.length),
          'Privé',
          latestDate(games),
        ]);
      }
      const favorites = games.filter((game) => game.favorite);
      if (favorites.length > 0) {
        rows.push(['Favoris', String(favorites.length), 'Privé', latestDate(favorites)]);
      }
      for (const platform of platforms) {
        const platformGames = games.filter((game) => game.platform === platform);
        rows.push([
          PLATFORM_LABELS[platform],
          String(platformGames.length),
          'Privé',
          latestDate(platformGames),
        ]);
      }
      return {
        title: 'Collections de cet appareil',
        description: 'Groupes calculés avec les jeux réellement enregistrés.',
        columns: ['Collection', 'Jeux', 'Visibilité', 'Modifiée le'],
        rows,
        emptyLabel: 'Aucune collection locale pour le moment.',
      };
    }

    case 'customization': {
      const account = profile ? `@${profile.pseudo}` : 'Local';
      return {
        title: 'Préférences d’affichage',
        description: 'Réglages et thème réellement appliqués à ce compte.',
        columns: ['Élément', 'Valeur', 'Compte'],
        rows: [
          ['Thème', settings.themeId, account],
          ['Animations réduites', settings.reducedMotion || preferences.reducedMotion ? 'Oui' : 'Non', account],
          ['Navigation compacte', preferences.compactNavigation ? 'Oui' : 'Non', account],
          ['Notifications dans l’application', preferences.notifications.inApp ? 'Oui' : 'Non', account],
          ['Durée de survol', `${settings.hoverDuration} ms`, account],
          ['Bord de l’onde', settings.hoverEdge, account],
          ['Sortie de l’onde', settings.hoverExit, account],
          ['Fluidité du survol', `${settings.hoverFluidity ?? 65} %`, account],
          [
            'Irrégularité de l’onde',
            `${Math.min(30, Math.max(0, settings.hoverIrregularity ?? 12))} %`,
            account,
          ],
          ['Nom de l’appareil', settings.deviceName, account],
        ],
        emptyLabel: 'Aucune préférence locale.',
      };
    }

    default:
      return null;
  }
}
