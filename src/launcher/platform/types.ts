import type { ReleaseChannel } from '../studios/types';

export type { ReleaseChannel };

export interface PlatformScreenshot {
  id: string;
  label: string;
  url: string;
}

export interface PlatformFileEntry {
  name: string;
  sizeBytes: number;
  format: string;
  sha256: string;
}

/** Brouillon complet de l’assistant de publication (5 étapes). */
export interface PublishDraft {
  id: string;
  actor: string;
  savedAt: string;
  studioId: string;
  /* Étape 1 — informations générales */
  name: string;
  shortDescription: string;
  description: string;
  developer: string;
  genre: string;
  tags: string[];
  languages: string[];
  platforms: string[];
  /* Étape 2 — présentation */
  logoUrl: string;
  coverUrl: string;
  iconUrl: string;
  videoUrl: string;
  screenshots: PlatformScreenshot[];
  /* Étape 3 — version */
  channel: ReleaseChannel;
  version: string;
  changelog: string;
  releaseNotes: string;
  prerequisites: string;
  supportedPlatforms: string[];
  /* Étape 4 — fichiers et installation */
  files: PlatformFileEntry[];
  launchArgs: string;
  launchWorkdir: string;
  dependencies: string[];
  integrityVerified: boolean;
  /* Étape 5 — vérification et publication */
  confirmPublic: boolean;
  confirmRights: boolean;
}
