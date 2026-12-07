import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { DesktopDownloadTaskDto, GameInstallationDto } from '@shared/contracts';
import type {
  CpuArchitecture,
  LaunchLifecycleStep,
  RuntimeKind,
  TargetPlatform,
} from '@shared/types';
import { buildApiUrl } from '@/config/env';

let testDesktopOverride: boolean | null = null;

export function setTauriDesktopOverrideForTests(override: boolean | null): void {
  testDesktopOverride = override;
}

export function isTauriDesktop(): boolean {
  if (testDesktopOverride !== null) {
    return testDesktopOverride;
  }
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function getExecutionEnvironment(): 'desktop' | 'web' {
  return isTauriDesktop() ? 'desktop' : 'web';
}

export interface RuntimeEnvironmentReport {
  environment: 'desktop' | 'web';
  os: TargetPlatform;
  architecture: CpuArchitecture;
  defaultInstallDir: string;
  availableRuntimes: RuntimeKind[];
  diskFreeBytes?: number;
  launcherVersion?: string;
}

export interface StartDesktopDownloadInput {
  gameId: string;
  buildId: string;
  versionNumber: string;
  gameTitle: string;
  coverImageUrl: string;
  downloadUrl: string;
  expectedSha256: string;
  totalBytes: number;
  platform: TargetPlatform;
  architecture: CpuArchitecture;
  runtime: RuntimeKind;
  entryPoint: string;
  installRoot?: string;
}

export interface VerifyOrRepairInput {
  gameId: string;
  installationId?: string;
  installPath: string;
  expectedSha256: string;
  downloadUrl?: string;
  entryPoint: string;
}

export interface VerifyOrRepairResult {
  valid: boolean;
  repaired: boolean;
  computedSha256?: string;
  message?: string;
}

export interface LaunchInstalledGameInput {
  gameId: string;
  installationId?: string;
  installPath: string;
  entryPoint: string;
  runtime: RuntimeKind;
  platform: TargetPlatform;
  architecture: CpuArchitecture;
  arguments?: string[];
  firstLaunchConfirmed: boolean;
}

export interface GameProcessStateEvent {
  gameId: string;
  step: LaunchLifecycleStep | 'Running' | 'Stopped';
  isRunning: boolean;
  pid?: number | null;
  exitCode?: number | null;
  durationSeconds?: number;
  errorMessage?: string | null;
}

function assertDesktopMode(actionName: string): void {
  if (!isTauriDesktop()) {
    throw new Error(
      `L'action native "${actionName}" requiert le client Desktop Tauri 2 et n'est pas disponible depuis un navigateur web.`,
    );
  }
}

export const desktopBridge = {
  isDesktop: isTauriDesktop,
  getEnvironment: getExecutionEnvironment,

  async checkLauncherRuntimeEnv(): Promise<RuntimeEnvironmentReport> {
    if (!isTauriDesktop()) {
      return {
        environment: 'web',
        os: 'web',
        architecture: 'any',
        defaultInstallDir: '',
        availableRuntimes: ['web', 'html5'],
        launcherVersion: '1.0.0-web',
      };
    }

    const raw = await invoke<Partial<RuntimeEnvironmentReport>>('check_launcher_runtime_env');
    return {
      environment: 'desktop',
      os: raw?.os ?? 'windows',
      architecture: raw?.architecture ?? 'x64',
      defaultInstallDir: raw?.defaultInstallDir ?? 'C:\\GameLauncher\\Games',
      availableRuntimes: raw?.availableRuntimes ?? ['native', 'dotnet', 'web', 'html5'],
      diskFreeBytes: raw?.diskFreeBytes,
      launcherVersion: raw?.launcherVersion ?? '1.0.0-desktop',
    };
  },

  async startGameDownload(input: StartDesktopDownloadInput): Promise<DesktopDownloadTaskDto> {
    assertDesktopMode('start_game_download');
    const resolvedDownloadUrl = buildApiUrl(input.downloadUrl);
    const payload = {
      ...input,
      downloadUrl: resolvedDownloadUrl,
    };
    return invoke<DesktopDownloadTaskDto>('start_game_download', {
      ...payload,
      request: payload,
      payload,
    });
  },

  async pauseDownload(taskId: string, gameId?: string): Promise<boolean> {
    assertDesktopMode('pause_download');
    return invoke<boolean>('pause_download', { taskId, gameId });
  },

  async resumeDownload(taskId: string, gameId?: string): Promise<boolean> {
    assertDesktopMode('resume_download');
    return invoke<boolean>('resume_download', { taskId, gameId });
  },

  async cancelDownload(taskId: string, gameId?: string): Promise<boolean> {
    assertDesktopMode('cancel_download');
    return invoke<boolean>('cancel_download', { taskId, gameId });
  },

  async verifyOrRepairGame(input: VerifyOrRepairInput): Promise<VerifyOrRepairResult> {
    assertDesktopMode('verify_or_repair_game');
    const payload = {
      ...input,
      downloadUrl: input.downloadUrl ? buildApiUrl(input.downloadUrl) : undefined,
    };
    return invoke<VerifyOrRepairResult>('verify_or_repair_game', {
      ...payload,
      request: payload,
    });
  },

  async uninstallGame(params: {
    gameId: string;
    installationId?: string;
    installPath: string;
  }): Promise<boolean> {
    assertDesktopMode('uninstall_game');
    return invoke<boolean>('uninstall_game', {
      ...params,
      request: params,
    });
  },

  async listLocalInstallations(installRoot?: string): Promise<GameInstallationDto[]> {
    if (!isTauriDesktop()) {
      return [];
    }
    return invoke<GameInstallationDto[]>('list_local_installations', {
      installRoot,
    });
  },

  async launchInstalledGame(input: LaunchInstalledGameInput): Promise<{ pid?: number; started: boolean }> {
    assertDesktopMode('launch_installed_game');
    if (!input.firstLaunchConfirmed) {
      throw new Error(
        "Confirmation explicite de premier lancement obligatoire avant l'exécution d'un binaire tiers.",
      );
    }
    return invoke<{ pid?: number; started: boolean }>('launch_installed_game', {
      ...input,
      request: input,
    });
  },

  async onDownloadProgress(
    handler: (task: DesktopDownloadTaskDto) => void,
  ): Promise<UnlistenFn> {
    if (!isTauriDesktop()) {
      return () => {};
    }
    return listen<DesktopDownloadTaskDto>('download-progress', (event) => {
      if (event.payload) {
        handler(event.payload);
      }
    });
  },

  async onGameProcessState(
    handler: (state: GameProcessStateEvent) => void,
  ): Promise<UnlistenFn> {
    if (!isTauriDesktop()) {
      return () => {};
    }
    return listen<GameProcessStateEvent>('game-process-state', (event) => {
      if (event.payload) {
        handler(event.payload);
      }
    });
  },
};
