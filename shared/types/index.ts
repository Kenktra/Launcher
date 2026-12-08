// Shared domain enums & foundational types across Web, Desktop (Tauri 2) and Backend C# contracts

export type UserRoleName =
  | 'Visitor'
  | 'Member'
  | 'Developer'
  | 'Moderator'
  | 'Publication Manager'
  | 'Administrator'
  | 'SuperAdmin';

export type TargetPlatform = 'windows' | 'linux' | 'macos' | 'web';

export type CpuArchitecture = 'x64' | 'arm64' | 'any';

export type RuntimeKind =
  | 'web'
  | 'html5'
  | 'native'
  | 'dotnet'
  | 'java'
  | 'python'
  | 'unity'
  | 'godot';

export type PublicationStatus =
  | 'Draft'
  | 'Validating'
  | 'PendingReview'
  | 'Rejected'
  | 'Approved'
  | 'Published'
  | 'Suspended'
  | 'Archived';

export type InstallationState =
  | 'Queued'
  | 'Downloading'
  | 'Paused'
  | 'Verifying'
  | 'Extracting'
  | 'Installed'
  | 'Completed'
  | 'UpdateAvailable'
  | 'Repairing'
  | 'Failed'
  | 'Cancelled'
  | 'Uninstalling';

export type LaunchLifecycleStep =
  | 'FetchingGameInfo'
  | 'CheckingAvailability'
  | 'CheckingPlatform'
  | 'CheckingArchitecture'
  | 'VerifyingFiles'
  | 'CheckingDependencies'
  | 'PreparingEnvironment'
  | 'LaunchingProcess'
  | 'MonitoringState'
  | 'ProcessExited'
  | 'RecordingHistory'
  | 'LaunchError';

export interface ManifestFileEntry {
  relativePath: string;
  sizeBytes: number;
  sha256: string;
}

export interface ManifestDependency {
  name: string;
  minVersion?: string;
  optional?: boolean;
}

export interface ManifestTarget {
  platform: TargetPlatform;
  architecture?: CpuArchitecture;
  runtime: RuntimeKind;
  entryPoint: string;
  arguments?: string[];
  workingDirectory?: string;
  archiveSha256?: string;
  archiveSizeBytes?: number;
  files?: ManifestFileEntry[];
  dependencies?: ManifestDependency[];
}

export interface GameManifest {
  manifestVersion: number;
  gameId: string;
  name: string;
  version: string;
  developer: string;
  description?: string;
  minLauncherVersion?: string;
  saveDataRelativePath?: string;
  targets: ManifestTarget[];
}
