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
  remote: boolean;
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

export interface CurationEntry {
  stableKey: string;
  title: string;
  updatedAt: string;
}

export interface CurationSnapshot {
  deviceId: string;
  bans: CurationEntry[];
  ignored: CurationEntry[];
}

export interface LocalProfile {
  pseudo: string;
  displayName: string;
  createdAt: string;
}

export interface AppSettings {
  themeId: string;
  reducedMotion: boolean;
  performanceMode: boolean;
  syncEnabled: boolean;
  deviceName: string;
}

export interface Bootstrap {
  platform: Platform;
  deviceId: string;
  games: LocalGame[];
  profile: LocalProfile | null;
  settings: AppSettings;
  supabaseConfigured: boolean;
  account: SyncAccount | null;
}

export interface Profile {
  id: string;
  pseudo: string;
  displayName: string;
  bio: string;
  avatarUrl?: string | null;
  libraryVisibility: 'public' | 'friends' | 'private';
  createdAt?: string;
  friendshipStatus?: 'none' | 'pending' | 'accepted' | 'declined' | 'blocked' | string;
}

export interface FriendItem {
  friendshipId: string;
  status: string;
  profile: Profile;
  createdAt?: string;
  updatedAt?: string;
}

export interface FriendLists {
  friends: FriendItem[];
  incoming: FriendItem[];
  outgoing: FriendItem[];
}

export interface RemoteGame {
  id: string;
  title: string;
  platform: Platform;
  deviceId: string;
  favorite: boolean;
  playtimeSeconds: number;
  coverThumbUrl?: string | null;
  updatedAt?: string;
}

export interface PublicProfileResult {
  profile: Profile;
  friendshipStatus?: string;
  canViewLibrary: boolean;
  library: RemoteGame[];
}

export interface RemoteDevice {
  id: string;
  name: string;
  platform: Platform;
  lastSeenAt?: string;
  revokedAt?: string | null;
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

export interface SyncAccount {
  profile: Profile;
  settings?: Partial<AppSettings> & Record<string, unknown>;
}

export interface SyncStatus {
  state: 'local' | 'syncing' | 'synced' | 'offline' | 'error';
  lastSyncAt?: string;
  message?: string;
}

export interface AuthResult {
  account: SyncAccount;
  recoveryCode?: string;
}

export interface SyncPushResult {
  applied?: { games?: number; settings?: boolean; curation?: boolean };
  serverTime?: string;
}

export interface SyncPullResult {
  games: RemoteGame[];
  devices: RemoteDevice[];
  curation: CurationSnapshot[];
  settings?: Partial<AppSettings> & Record<string, unknown>;
  serverTime?: string;
}
