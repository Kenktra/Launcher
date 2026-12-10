export type Platform = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'unknown';

export type ScanStatus = 'new' | 'known' | 'added' | 'ignored' | 'banned';
export type ScanAction = 'accept' | 'ignore' | 'unignore' | 'ban' | 'unban';

export interface LocalGame {
  id: string;
  title: string;
  platform: Platform;
  deviceId: string;
  favorite: boolean;
  addedAt: string;
  updatedAt: string;
  lastLaunchedAt?: string | null;
  playtimeSeconds: number;
  coverUrl?: string | null;
  metadata: Record<string, unknown>;
}

export interface AddGameInput {
  path: string;
  title?: string;
  args?: string[];
  workdir?: string;
  allowScripts?: boolean;
  coverPath?: string;
}

export interface ScanGame {
  stableKey: string;
  title: string;
  path: string;
  platform: Platform;
  source: string;
  status: ScanStatus;
  sizeBytes: number;
  modifiedAt?: string | null;
  firstSeen: string;
  lastSeen: string;
  metadata: Record<string, unknown>;
}

export type LocalRole = 'player' | 'super-admin';

export interface LocalProfile {
  pseudo: string;
  displayName: string;
  createdAt: string;
  role?: LocalRole;
}

export type HoverEdge = 'fade' | 'pixels';
export type HoverExit = 'shrink' | 'fade' | 'pointer' | 'wipe';

export interface AppSettings {
  themeId: string;
  reducedMotion: boolean;
  performanceMode: boolean;
  deviceName: string;
  hoverDuration: number;
  hoverEdge: HoverEdge;
  hoverExit: HoverExit;
  hoverFluidity: number;
  hoverIrregularity: number;
}

export interface Bootstrap {
  platform: Platform;
  deviceId: string;
  games: LocalGame[];
  profile: LocalProfile | null;
  accounts: LocalProfile[];
  settings: AppSettings;
}

export interface HostStatus {
  running: boolean;
  port: number | null;
  url: string | null;
  password: string | null;
  codeUsed: boolean;
}

export interface ScanProgress {
  scanned: number;
  candidates: number;
  errors: number;
  currentPath?: string | null;
  elapsedMs: number;
}

export interface ScanSummary {
  scanned: number;
  candidates: number;
  errors: number;
  cancelled: boolean;
  timedOut: boolean;
  durationMs: number;
}

export interface Palette {
  colors: number[][];
  dominant: number[];
}
