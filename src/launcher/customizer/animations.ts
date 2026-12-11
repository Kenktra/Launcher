export type ElementAnimationCategory = 'Mouvement' | 'Forme' | 'Lumière' | 'Spécial';

export interface ElementAnimationOption {
  id: string;
  label: string;
  description: string;
  category: ElementAnimationCategory;
}

/** Animations proposées pour le survol et le clic des éléments. */
export const ELEMENT_ANIMATIONS: ElementAnimationOption[] = [
  {
    id: 'bounce',
    label: 'Rebond',
    description: 'L’élément monte puis retombe avec un petit rebond.',
    category: 'Mouvement',
  },
  {
    id: 'jelly',
    label: 'Gelée',
    description: 'Une compression souple qui revient à sa forme.',
    category: 'Forme',
  },
  {
    id: 'pulse',
    label: 'Pulsation',
    description: 'Un battement de taille régulier.',
    category: 'Forme',
  },
  {
    id: 'shake',
    label: 'Secousse',
    description: 'Un va-et-vient rapide de gauche à droite.',
    category: 'Mouvement',
  },
  {
    id: 'rubber',
    label: 'Élastique',
    description: 'L’élément s’étire puis se comprime.',
    category: 'Forme',
  },
  {
    id: 'swing',
    label: 'Balancement',
    description: 'Un léger balancement autour du centre.',
    category: 'Mouvement',
  },
  {
    id: 'wobble',
    label: 'Ondulation',
    description: 'Un déplacement latéral avec une petite rotation.',
    category: 'Mouvement',
  },
  {
    id: 'flip-x',
    label: 'Retournement X',
    description: 'Une rotation complète sur l’axe horizontal.',
    category: 'Forme',
  },
  {
    id: 'flip-y',
    label: 'Retournement Y',
    description: 'Une rotation complète sur l’axe vertical.',
    category: 'Forme',
  },
  {
    id: 'zoom-in',
    label: 'Zoom avant',
    description: 'L’élément arrive de plus petit et dépasse sa taille.',
    category: 'Forme',
  },
  {
    id: 'zoom-out',
    label: 'Zoom arrière',
    description: 'L’élément arrive de plus grand et se pose.',
    category: 'Forme',
  },
  {
    id: 'spin',
    label: 'Toupie',
    description: 'Un tour complet, rapide et net.',
    category: 'Forme',
  },
  {
    id: 'slide-up',
    label: 'Glissement haut',
    description: 'L’élément monte en apparaissant.',
    category: 'Mouvement',
  },
  {
    id: 'slide-right',
    label: 'Glissement droite',
    description: 'L’élément arrive depuis la gauche.',
    category: 'Mouvement',
  },
  {
    id: 'slide-left',
    label: 'Glissement gauche',
    description: 'L’élément arrive depuis la droite.',
    category: 'Mouvement',
  },
  {
    id: 'float',
    label: 'Flottement',
    description: 'L’élément respire doucement vers le haut.',
    category: 'Mouvement',
  },
  {
    id: 'drop',
    label: 'Chute',
    description: 'L’élément tombe de haut et se stabilise.',
    category: 'Mouvement',
  },
  {
    id: 'glow',
    label: 'Halo',
    description: 'Un halo de la couleur du thème apparaît autour.',
    category: 'Lumière',
  },
  {
    id: 'neon',
    label: 'Néon',
    description: 'Le contour s’allume comme un tube néon.',
    category: 'Lumière',
  },
  {
    id: 'flash',
    label: 'Éclair',
    description: 'Un flash clair traverse l’élément.',
    category: 'Lumière',
  },
  {
    id: 'brightness',
    label: 'Luminosité',
    description: 'L’élément s’éclaire puis revient à la normale.',
    category: 'Lumière',
  },
  {
    id: 'blur',
    label: 'Flou',
    description: 'Un flou court qui se dissipe.',
    category: 'Lumière',
  },
  {
    id: 'hue',
    label: 'Teinte',
    description: 'Les couleurs glissent un instant vers une autre teinte.',
    category: 'Lumière',
  },
  {
    id: 'glitch',
    label: 'Glitch',
    description: 'Des bandes et des sauts numériques très courts.',
    category: 'Spécial',
  },
  {
    id: 'tada',
    label: 'Célébration',
    description: 'Une petite fête avec rotation et changement de taille.',
    category: 'Forme',
  },
  {
    id: 'pop',
    label: 'Pop',
    description: 'L’élément surgit rapidement à sa taille.',
    category: 'Forme',
  },
  {
    id: 'breathe',
    label: 'Respiration',
    description: 'Une variation de taille très douce.',
    category: 'Forme',
  },
  {
    id: 'tilt',
    label: 'Inclinaison',
    description: 'Un léger basculement en trois dimensions.',
    category: 'Forme',
  },
];

export const ELEMENT_ANIMATION_IDS = new Set(ELEMENT_ANIMATIONS.map((animation) => animation.id));
export const DEFAULT_ANIMATION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const DEFAULT_HOVER_DURATION = 600;
export const DEFAULT_CLICK_DURATION = 500;
export const DEFAULT_ANIMATION_INTENSITY = 80;
export const DEFAULT_ANIMATION_DELAY = 0;

const ANIMATION_EASINGS: Record<string, string> = {
  spin: 'linear',
  hue: 'linear',
  pulse: 'ease-in-out',
  breathe: 'ease-in-out',
  float: 'ease-in-out',
  glow: 'ease-in-out',
  neon: 'ease-in-out',
  glitch: 'steps(1, end)',
};

export function isElementAnimationId(id: string | null | undefined): id is string {
  return Boolean(id && ELEMENT_ANIMATION_IDS.has(id));
}

export function getElementAnimation(id: string | null | undefined): ElementAnimationOption | null {
  return isElementAnimationId(id)
    ? ELEMENT_ANIMATIONS.find((animation) => animation.id === id) ?? null
    : null;
}

export function easingForAnimation(id: string): string {
  return ANIMATION_EASINGS[id] ?? DEFAULT_ANIMATION_EASING;
}
