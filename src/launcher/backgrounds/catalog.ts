export type BackgroundCategory =
  | 'Fluide'
  | 'Lumière'
  | 'Géométrie'
  | 'Particules'
  | 'Ambiance'
  | 'Interactif';

export interface BackgroundOption {
  id: string;
  name: string;
  description: string;
  category: BackgroundCategory;
  /** Le fond suit la souris ou réagit aux mouvements du pointeur. */
  reactive?: boolean;
}

/**
 * Catalogue des fonds. Chaque identifiant correspond à une scène définie dans
 * `backgrounds.css` (ou à un rendu canvas pour DedSec, Constellation et Ondes).
 *
 * Vingt animations distinctes sont proposées, dont cinq réagissent à la
 * souris. « Aucun » reste disponible pour un fond immobile.
 */
export const BACKGROUND_OPTIONS: BackgroundOption[] = [
  {
    id: 'dedsec',
    name: 'DedSec',
    description:
      'Le fond signature DedSec : pluie de code, cible de surveillance, grille et glitch rouge qui suit la souris.',
    category: 'Ambiance',
    reactive: true,
  },
  {
    id: 'waves',
    name: 'Vagues liquides',
    description: 'Les grandes vagues liquides, avec leurs halos et leurs reflets.',
    category: 'Fluide',
  },
  {
    id: 'aurora',
    name: 'Aurore boréale',
    description: 'Des rubans verticaux lumineux qui ondulent comme une aurore.',
    category: 'Lumière',
  },
  {
    id: 'sunset',
    name: 'Horizon synthwave',
    description: 'Un soleil rayé, des montagnes sombres et une grille qui file vers l’horizon.',
    category: 'Lumière',
  },
  {
    id: 'prism',
    name: 'Prisme',
    description: 'Un rayon traverse un prisme et projette un cône de lumière qui tourne.',
    category: 'Lumière',
  },
  {
    id: 'orbit',
    name: 'Orbites',
    description: 'Trois trajectoires elliptiques tournent autour d’un noyau lumineux.',
    category: 'Géométrie',
  },
  {
    id: 'eclipse',
    name: 'Éclipse',
    description: 'Un disque noir, une couronne incandescente et un fin halo horizontal.',
    category: 'Lumière',
  },
  {
    id: 'topography',
    name: 'Topographie',
    description: 'Deux réseaux de courbes de niveau se croisent et glissent lentement.',
    category: 'Géométrie',
  },
  {
    id: 'grid',
    name: 'Grille',
    description: 'Une grille technique défile et une colonne de lumière la balaie.',
    category: 'Géométrie',
  },
  {
    id: 'perspective',
    name: 'Perspective',
    description: 'Un sol en grille s’éloigne vers un horizon lumineux, avec des piliers de données.',
    category: 'Géométrie',
  },
  {
    id: 'stars',
    name: 'Ciel étoilé',
    description: 'Trois couches d’étoiles glissent en parallaxe quand la souris bouge.',
    category: 'Particules',
    reactive: true,
  },
  {
    id: 'rain',
    name: 'Pluie de code',
    description: 'Des colonnes de glyphes tombent en continu, comme un terminal vivant.',
    category: 'Ambiance',
  },
  {
    id: 'embers',
    name: 'Braises',
    description: 'Une lueur de feu en bas et des étincelles qui montent en oscillant.',
    category: 'Particules',
  },
  {
    id: 'neon',
    name: 'Néon',
    description: 'Des cadres de néon s’allument, clignotent et se répondent dans le noir.',
    category: 'Lumière',
  },
  {
    id: 'scanlines',
    name: 'Scanlines',
    description: 'Un écran cathodique : lignes fines, bande de balayage et légère courbure.',
    category: 'Ambiance',
  },
  {
    id: 'static',
    name: 'Bruit analogique',
    description: 'La neige d’un téléviseur, avec une bande qui roule de haut en bas.',
    category: 'Ambiance',
  },
  {
    id: 'glitch',
    name: 'Glitch chromatique',
    description: 'De larges blocs de couleur sautent et se décalent par intermittence.',
    category: 'Ambiance',
  },
  {
    id: 'spotlight',
    name: 'Projecteur',
    description: 'Un projecteur et sa poussière suivent la souris sur une scène noire.',
    category: 'Interactif',
    reactive: true,
  },
  {
    id: 'constellation',
    name: 'Constellation',
    description: 'Un réseau de points se connecte et s’écarte autour du pointeur.',
    category: 'Interactif',
    reactive: true,
  },
  {
    id: 'ripple',
    name: 'Ondes',
    description: 'Des cercles se propagent depuis la souris, avec quelques ondes ambiantes.',
    category: 'Interactif',
    reactive: true,
  },
  {
    id: 'none',
    name: 'Aucun',
    description: 'Un fond simple et immobile, pour rester très léger.',
    category: 'Ambiance',
  },
];

export const DEFAULT_BACKGROUND_ID = 'waves';
export const BACKGROUND_IDS = new Set(BACKGROUND_OPTIONS.map((option) => option.id));

/** Le fond DedSec reste caché tant que l’easter egg n’est pas débloqué. */
export const SECRET_BACKGROUND_ID = 'dedsec';

export function visibleBackgroundOptions(dedsecUnlocked: boolean): BackgroundOption[] {
  if (dedsecUnlocked) return BACKGROUND_OPTIONS;
  return BACKGROUND_OPTIONS.filter((option) => option.id !== SECRET_BACKGROUND_ID);
}

/** Anciens fonds remplacés par la nouvelle galerie, avec leur équivalent le plus proche. */
const LEGACY_BACKGROUND_IDS: Record<string, string> = {
  mesh: 'aurora',
  plasma: 'aurora',
  clouds: 'aurora',
  diamonds: 'grid',
  snow: 'stars',
  bubbles: 'ripple',
  confetti: 'embers',
  minimal: 'none',
};

export function resolveBackgroundId(id: string | null | undefined): string {
  if (!id) return DEFAULT_BACKGROUND_ID;
  if (BACKGROUND_IDS.has(id)) return id;
  return LEGACY_BACKGROUND_IDS[id] ?? DEFAULT_BACKGROUND_ID;
}
export const REACTIVE_BACKGROUND_IDS = new Set(
  BACKGROUND_OPTIONS.filter((option) => option.reactive).map((option) => option.id),
);
export const CANVAS_BACKGROUND_IDS = new Set(['dedsec', 'constellation', 'ripple']);

export function isBackgroundId(id: string | null | undefined): id is string {
  return Boolean(id && BACKGROUND_IDS.has(id));
}

export interface BackgroundPage {
  key: string;
  label: string;
}

/** Pages proposées dans la galerie. */
export const BACKGROUND_PAGES: BackgroundPage[] = [
  { key: 'home', label: 'Accueil' },
  { key: 'library', label: 'Bibliothèque' },
  { key: 'catalog', label: 'Catalogue' },
  { key: 'downloads', label: 'Téléchargements' },
  { key: 'community', label: 'Communauté' },
  { key: 'friends', label: 'Amis' },
  { key: 'profile', label: 'Profils' },
  { key: 'add', label: 'Ajouter un jeu' },
  { key: 'known', label: 'Connus' },
  { key: 'progress', label: 'Progression' },
  { key: 'control', label: 'Centre de contrôle' },
  { key: 'settings', label: 'Réglages' },
];

export const BACKGROUND_PAGE_KEYS = new Set(BACKGROUND_PAGES.map((page) => page.key));

/** Renvoie la page personnalisable qui correspond à une route. */
export function pageKeyForPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/welcome' || path === '/login') return 'home';
  if (path.startsWith('/library')) return 'library';
  if (path.startsWith('/catalog')) return 'catalog';
  if (path.startsWith('/downloads')) return 'downloads';
  if (path.startsWith('/community')) return 'community';
  if (path.startsWith('/friends')) return 'friends';
  if (path.startsWith('/profile') || path.startsWith('/admin/badges')) return 'profile';
  if (path.startsWith('/add')) return 'add';
  if (path.startsWith('/known')) return 'known';
  if (path.startsWith('/progress') || path.startsWith('/stats')) return 'progress';
  if (path.startsWith('/control-center')) return 'control';
  if (path.startsWith('/settings')) return 'settings';
  return 'home';
}

/** Fond actif pour une route, avec le fond par défaut si aucun choix n’est enregistré. */
export function backgroundForPath(
  pathname: string,
  backgrounds: Record<string, string> | null | undefined,
): string {
  const chosen = backgrounds?.[pageKeyForPath(pathname)];
  return resolveBackgroundId(chosen);
}
