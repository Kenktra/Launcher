import type { StudioAppId } from './store';

const BASE = import.meta.env.BASE_URL || '/';

/** Visuels locaux des quatre ateliers, affichés dans la bibliothèque. */
export const STUDIO_COVERS: Record<StudioAppId, string> = {
  model: `${BASE}studio/atelier-3d.jpg`,
  photo: `${BASE}studio/atelier-photo.jpg`,
  video: `${BASE}studio/atelier-video.jpg`,
  code: `${BASE}studio/atelier-code.jpg`,
};
