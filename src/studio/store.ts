import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type StudioAppId = 'model' | 'photo' | 'video' | 'code';

export interface StudioApp {
  id: StudioAppId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  route: string;
  version: string;
  capabilities: string[];
}

export const STUDIO_RELEASES_URL = 'https://github.com/Kenktra/Launcher/releases';

/**
 * Les quatre outils sont livrés dans l'installateur. Ils sont donc présents
 * hors ligne dès l'installation. « Désinstaller » libère leurs données de
 * projet et masque l'accès ; « Réinstaller » restaure la version embarquée.
 */
export const STUDIO_APPS: StudioApp[] = [
  {
    id: 'model',
    name: 'Atelier 3D',
    shortName: '3D',
    tagline: 'Modélisation 3D',
    description: 'Créer, importer et exporter des modèles 3D, avec gizmo et matériaux.',
    route: '/studio/model',
    version: '1.0.0',
    capabilities: ['Primitives', 'Gizmo', 'Matériaux', 'Import GLB/OBJ', 'Export GLB'],
  },
  {
    id: 'photo',
    name: 'Atelier Photo',
    shortName: 'Photo',
    tagline: 'Édition photo',
    description: 'Calques, retouches, filtres, texte et export PNG ou JPEG.',
    route: '/studio/photo',
    version: '1.0.0',
    capabilities: ['Calques', 'Filtres', 'Texte', 'Formes', 'Export'],
  },
  {
    id: 'video',
    name: 'Atelier Vidéo',
    shortName: 'Vidéo',
    tagline: 'Montage vidéo',
    description: 'Importer des clips, les couper, les ordonner et exporter en MP4.',
    route: '/studio/video',
    version: '1.0.0',
    capabilities: ['Timeline', 'Coupes', 'Étalonnage', 'Concaténation', 'Export MP4'],
  },
  {
    id: 'code',
    name: 'Atelier Code',
    shortName: 'Code',
    tagline: 'Éditeur & compilateur',
    description: 'Un éditeur Monaco avec compilation TypeScript et exécution du programme.',
    route: '/studio/code',
    version: '1.0.0',
    capabilities: ['Monaco', 'TypeScript', 'Compilation', 'Exécution', 'Console'],
  },
];

export const STUDIO_PROJECT_KEYS: Record<StudioAppId, string[]> = {
  model: ['gl.studio.model.project'],
  photo: ['gl.studio.photo.project'],
  video: ['gl.studio.video.project'],
  code: ['gl.studio.code.project', 'gl.studio.code.active'],
};

interface StudioState {
  installed: Record<StudioAppId, boolean>;
  lastOpened: StudioAppId | null;
  uninstall: (id: StudioAppId) => void;
  reinstall: (id: StudioAppId) => void;
  open: (id: StudioAppId) => void;
}

const defaultInstalled: Record<StudioAppId, boolean> = {
  model: true,
  photo: true,
  video: true,
  code: true,
};

export const useStudioStore = create<StudioState>()(
  persist(
    (set) => ({
      installed: defaultInstalled,
      lastOpened: null,
      uninstall: (id) => {
        for (const key of STUDIO_PROJECT_KEYS[id]) {
          try {
            window.localStorage.removeItem(key);
          } catch {
            // stockage indisponible : l'app reste utilisable en mémoire
          }
        }
        set((state) => ({
          installed: { ...state.installed, [id]: false },
          lastOpened: state.lastOpened === id ? null : state.lastOpened,
        }));
      },
      reinstall: (id) =>
        set((state) => ({
          installed: { ...state.installed, [id]: true },
        })),
      open: (id) => set({ lastOpened: id }),
    }),
    {
      name: 'gl.launcher.studio.v1',
      version: 1,
      migrate: (persisted) => persisted as StudioState,
      partialize: (state) => ({ installed: state.installed, lastOpened: state.lastOpened }),
      merge: (persisted, current) => {
        const raw = persisted as Partial<StudioState> | undefined;
        if (!raw || typeof raw !== 'object') return current;
        const installed = { ...defaultInstalled };
        if (raw.installed && typeof raw.installed === 'object') {
          for (const id of Object.keys(defaultInstalled) as StudioAppId[]) {
            if (typeof raw.installed[id] === 'boolean') installed[id] = raw.installed[id];
          }
        }
        const lastOpened =
          raw.lastOpened && raw.lastOpened in defaultInstalled ? raw.lastOpened : null;
        return { ...current, installed, lastOpened };
      },
    },
  ),
);
