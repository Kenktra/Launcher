import { useMemo } from 'react';
import type { LocalGame } from '../types';
import type { Studio, StudioGame } from '../studios/types';
import { publishedGames } from '../studios/model';
import { useLauncherStore } from '../store';
import { useStudiosStore } from '../studios/store';

/**
 * Catalogue unifié : jeux de l'appareil et jeux publiés des studios.
 * Chaque entrée est identifiée par l'identifiant unique de son jeu, jamais
 * par son titre. C'est cet identifiant qui sert à la comparaison des
 * bibliothèques entre profils.
 */

export interface CatalogEntry {
  id: string;
  title: string;
  source: 'local' | 'studio';
  platform: string | null;
  coverUrl: string | null;
  playtimeSeconds: number | null;
  lastLaunchedAt: string | null;
  addedAt: string | null;
  favorite: boolean;
  localGame: LocalGame | null;
  studioGame: StudioGame | null;
  studioName: string | null;
  tagline: string;
  description: string;
  category: string | null;
  version: string | null;
  rating: number | null;
  color: string;
  accent: string;
  logoInitial: string;
}

function initialsOf(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '??';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildCatalog(
  localGames: LocalGame[],
  studios: { games: StudioGame[]; studios: Studio[] },
): CatalogEntry[] {
  const studiosById = new Map(studios.studios.map((studio) => [studio.id, studio]));
  const localIds = new Set(localGames.map((game) => game.id));
  const entries: CatalogEntry[] = publishedGames(studios.games)
    .filter((game) => !localIds.has(game.id))
    .map((game) => ({
      id: game.id,
      title: game.name,
      source: 'studio' as const,
      platform: null,
      coverUrl: null,
      playtimeSeconds: null,
      lastLaunchedAt: null,
      addedAt: null,
      favorite: false,
      localGame: null,
      studioGame: game,
      studioName: studiosById.get(game.studioId)?.name ?? null,
      tagline: game.tagline,
      description: game.description,
      category: game.category,
      version: game.version,
      rating: game.rating,
      color: game.color,
      accent: game.accent,
      logoInitial: game.logoInitial || initialsOf(game.name),
    }));
  for (const game of localGames) {
    entries.push({
      id: game.id,
      title: game.title,
      source: 'local',
      platform: game.platform,
      coverUrl: game.coverUrl ?? null,
      playtimeSeconds: game.playtimeSeconds,
      lastLaunchedAt: game.lastLaunchedAt ?? null,
      addedAt: game.addedAt,
      favorite: game.favorite,
      localGame: game,
      studioGame: null,
      studioName: null,
      tagline: 'Jeu de ta bibliothèque',
      description: 'Jeu enregistré sur cet appareil.',
      category: null,
      version: null,
      rating: null,
      color: '#334155',
      accent: '#6ea8ff',
      logoInitial: initialsOf(game.title),
    });
  }
  return entries;
}

export function catalogMap(entries: CatalogEntry[]): Map<string, CatalogEntry> {
  return new Map(entries.map((entry) => [entry.id, entry]));
}

/** Jeu référencé par un identifiant de profil, même absent du catalogue local. */
export function placeholderEntry(id: string): CatalogEntry {
  return {
    id,
    title: `Jeu ${id.slice(0, 8)}`,
    source: 'studio',
    platform: null,
    coverUrl: null,
    playtimeSeconds: null,
    lastLaunchedAt: null,
    addedAt: null,
    favorite: false,
    localGame: null,
    studioGame: null,
    studioName: null,
    tagline: 'Fiche indisponible sur cet appareil',
    description: 'Ce jeu figure dans une bibliothèque de profil mais sa fiche n’est pas présente ici.',
    category: null,
    version: null,
    rating: null,
    color: '#334155',
    accent: '#94a3b8',
    logoInitial: '?',
  };
}

export function resolveEntry(
  map: Map<string, CatalogEntry>,
  id: string,
): CatalogEntry | undefined {
  return map.get(id);
}

/** Catalogue réactif construit à partir des jeux locaux et des studios. */
export function useCatalogEntries(): CatalogEntry[] {
  const localGames = useLauncherStore((state) => state.games);
  const studioGames = useStudiosStore((state) => state.games);
  const studios = useStudiosStore((state) => state.studios);
  return useMemo(
    () => buildCatalog(localGames, { games: studioGames, studios }),
    [localGames, studioGames, studios],
  );
}

const SOURCE_LABELS: Record<CatalogEntry['source'], string> = {
  local: 'Appareil',
  studio: 'Studio',
};

export function catalogSourceLabel(entry: CatalogEntry): string {
  return entry.studioName ? `${SOURCE_LABELS[entry.source]} · ${entry.studioName}` : SOURCE_LABELS[entry.source];
}
