export type BackgroundCategory = 'Fluide' | 'Lumière' | 'Géométrie' | 'Particules' | 'Ambiance';

export interface BackgroundOption {
  id: string;
  name: string;
  description: string;
  category: BackgroundCategory;
}

/**
 * Catalogue des fonds. Chaque identifiant correspond à une classe
 * `ui-bg-<id>` définie dans `backgrounds.css`.
 */
export const BACKGROUND_OPTIONS: BackgroundOption[] = [
  {
    id: 'waves',
    name: 'Vagues liquides',
    description: 'Les grandes vagues du thème, avec leurs halos et leurs reflets.',
    category: 'Fluide',
  },
  {
    id: 'aurora',
    name: 'Aurore',
    description: 'Des voiles lumineux qui se croisent lentement.',
    category: 'Lumière',
  },
  {
    id: 'mesh',
    name: 'Dégradé mouvant',
    description: 'Plusieurs nappes de couleur qui dérivent ensemble.',
    category: 'Fluide',
  },
  {
    id: 'sunset',
    name: 'Horizon',
    description: 'Un soleil bas et des lignes calmes à l’horizon.',
    category: 'Lumière',
  },
  {
    id: 'prism',
    name: 'Prisme',
    description: 'Un cône de lumière qui tourne derrière l’interface.',
    category: 'Lumière',
  },
  {
    id: 'orbit',
    name: 'Orbites',
    description: 'Des anneaux fins tournent autour d’un centre lumineux.',
    category: 'Géométrie',
  },
  {
    id: 'eclipse',
    name: 'Éclipse',
    description: 'Un disque sombre entouré d’un halo de la couleur du thème.',
    category: 'Lumière',
  },
  {
    id: 'plasma',
    name: 'Plasma',
    description: 'De grandes taches floues qui se déplacent comme un liquide.',
    category: 'Fluide',
  },
  {
    id: 'clouds',
    name: 'Nuages',
    description: 'Des masses douces et lentes, sans détail net.',
    category: 'Ambiance',
  },
  {
    id: 'topography',
    name: 'Topographie',
    description: 'Des courbes régulières qui glissent sur le fond.',
    category: 'Géométrie',
  },
  {
    id: 'grid',
    name: 'Grille',
    description: 'Une grille technique qui avance doucement.',
    category: 'Géométrie',
  },
  {
    id: 'diamonds',
    name: 'Losanges',
    description: 'Un réseau de losanges fins qui défile.',
    category: 'Géométrie',
  },
  {
    id: 'perspective',
    name: 'Perspective',
    description: 'Une grille inclinée, comme un sol qui s’éloigne.',
    category: 'Géométrie',
  },
  {
    id: 'stars',
    name: 'Étoiles',
    description: 'De petites étoiles dérivent et scintillent.',
    category: 'Particules',
  },
  {
    id: 'snow',
    name: 'Neige',
    description: 'Des flocons fins tombent sans vent.',
    category: 'Particules',
  },
  {
    id: 'embers',
    name: 'Braises',
    description: 'Des points lumineux montent lentement.',
    category: 'Particules',
  },
  {
    id: 'bubbles',
    name: 'Bulles',
    description: 'Des bulles transparentes remontent en silence.',
    category: 'Particules',
  },
  {
    id: 'confetti',
    name: 'Confettis',
    description: 'De petites touches de couleur tombent en continu.',
    category: 'Particules',
  },
  {
    id: 'rain',
    name: 'Pluie',
    description: 'Des traînées obliques traversent l’écran.',
    category: 'Particules',
  },
  {
    id: 'neon',
    name: 'Néon',
    description: 'Des lignes diagonales lumineuses passent en boucle.',
    category: 'Lumière',
  },
  {
    id: 'scanlines',
    name: 'Scanlines',
    description: 'Des lignes horizontales et une bande de balayage.',
    category: 'Ambiance',
  },
  {
    id: 'static',
    name: 'Bruit',
    description: 'Un grain très léger, presque immobile.',
    category: 'Ambiance',
  },
  {
    id: 'glitch',
    name: 'Glitch',
    description: 'Des bandes de couleur sautent par intermittence.',
    category: 'Ambiance',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Un fond presque fixe, avec un seul halo lent.',
    category: 'Ambiance',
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
  { key: 'add', label: 'Ajouter un jeu' },
  { key: 'known', label: 'Connus' },
  { key: 'progress', label: 'Progression' },
  { key: 'studio', label: 'Studio' },
  { key: 'control', label: 'Centre de contrôle' },
  { key: 'settings', label: 'Réglages' },
];

export const BACKGROUND_PAGE_KEYS = new Set(BACKGROUND_PAGES.map((page) => page.key));

/** Renvoie la page personnalisable qui correspond à une route. */
export function pageKeyForPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/welcome' || path === '/login') return 'home';
  if (path.startsWith('/library')) return 'library';
  if (path.startsWith('/add')) return 'add';
  if (path.startsWith('/known')) return 'known';
  if (path.startsWith('/progress')) return 'progress';
  if (path.startsWith('/studio')) return 'studio';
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
  return isBackgroundId(chosen) ? chosen : DEFAULT_BACKGROUND_ID;
}
