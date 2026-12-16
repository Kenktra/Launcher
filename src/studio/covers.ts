import type { StudioAppId } from './store';

const BASE = import.meta.env.BASE_URL || '/';

/** Visuels locaux des quatre ateliers, affichés dans la bibliothèque. */
export const STUDIO_COVERS: Record<StudioAppId, string> = {
  model: `${BASE}studio/atelier-3d.webp`,
  photo: `${BASE}studio/atelier-photo.webp`,
  video: `${BASE}studio/atelier-video.webp`,
  code: `${BASE}studio/atelier-code.webp`,
};
