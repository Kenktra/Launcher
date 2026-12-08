import { create } from 'zustand';
import type {
  DesktopDownloadTaskDto,
  GameDetailDto,
  GameInstallationDto,
  GameSummaryDto,
} from '@shared/contracts';
import type { RuntimeKind } from '@shared/types';
import { gamesApi, installationsApi } from '@/api/endpoints';
import { API_URL } from '@/config/env';
import {
  desktopBridge,
  type GameProcessStateEvent,
  isTauriDesktop,
  type RuntimeEnvironmentReport,
  type StartDesktopDownloadInput,
} from '@/services/desktopBridge';
import { useToastStore } from './toastStore';

export interface ActiveWebRuntimeSession {
  gameId: string;
  slug: string;
  title: string;
  iframeUrl: string;
  runtime: RuntimeKind;
  startedAtMs: number;
  isFullscreen: boolean;
}

interface DesktopState {
  isDesktop: boolean;
  runtimeEnv: RuntimeEnvironmentReport | null;
  downloads: Record<string, DesktopDownloadTaskDto>;
  installations: GameInstallationDto[];
  runningGames: Record<string, GameProcessStateEvent>;
  pendingFirstLaunch: GameInstallationDto | null;
  activeWebSession: ActiveWebRuntimeSession | null;
  isLoadingInstallations: boolean;
  initialized: boolean;

  initialize: (isAuthenticated: boolean) => Promise<void>;
  refreshInstallations: (isAuthenticated: boolean) => Promise<void>;
  enqueueDownload: (input: StartDesktopDownloadInput) => Promise<DesktopDownloadTaskDto>;
  pauseDownload: (taskId: string, gameId?: string) => Promise<void>;
  resumeDownload: (taskId: string, gameId?: string) => Promise<void>;
  cancelDownload: (taskId: string, gameId?: string) => Promise<void>;
  verifyOrRepair: (inst: GameInstallationDto) => Promise<void>;
  uninstall: (inst: GameInstallationDto, isAuthenticated: boolean) => Promise<void>;
  requestNativeLaunch: (inst: GameInstallationDto) => Promise<void>;
  cancelPendingFirstLaunch: () => void;
  confirmFirstLaunchAndPlay: () => Promise<void>;
  launchWebGame: (
    game: Pick<GameSummaryDto, 'id' | 'slug' | 'title'> & {
      webLaunchUrl?: string | null;
      runtime?: RuntimeKind;
    },
    isAuthenticated: boolean,
  ) => Promise<void>;
  toggleWebFullscreen: () => void;
  stopWebGame: (isAuthenticated: boolean) => Promise<void>;
}

let unlistenDownloads: (() => void) | null = null;
let unlistenProcesses: (() => void) | null = null;

export const useDesktopStore = create<DesktopState>((set, get) => ({
  isDesktop: isTauriDesktop(),
  runtimeEnv: null,
  downloads: {},
  installations: [],
  runningGames: {},
  pendingFirstLaunch: null,
  activeWebSession: null,
  isLoadingInstallations: false,
  initialized: false,

  initialize: async (isAuthenticated) => {
    const desktopMode = isTauriDesktop();
    set({ isDesktop: desktopMode });

    try {
      const env = await desktopBridge.checkLauncherRuntimeEnv();
      set({ runtimeEnv: env });
    } catch {
      // Ignore if Tauri runtime not ready
    }

    if (desktopMode && !get().initialized) {
      unlistenDownloads?.();
      unlistenProcesses?.();

      unlistenDownloads = await desktopBridge.onDownloadProgress((task) => {
        set((s) => ({
          downloads: {
            ...s.downloads,
            [task.taskId]: task,
          },
        }));

        if (task.state === 'Installed') {
          useToastStore.getState().pushToast({
            tone: 'success',
            title: `${task.gameTitle} installé`,
            description: `Version ${task.versionNumber} vérifiée par SHA-256.`,
          });
          void get().refreshInstallations(isAuthenticated);
        } else if (task.state === 'Failed' && task.errorMessage) {
          useToastStore.getState().pushToast({
            tone: 'error',
            title: `Échec du téléchargement (${task.gameTitle})`,
            description: task.errorMessage,
          });
        }
      });

      unlistenProcesses = await desktopBridge.onGameProcessState((procState) => {
        set((s) => ({
          runningGames: {
            ...s.runningGames,
            [procState.gameId]: procState,
          },
        }));

        if (!procState.isRunning && procState.durationSeconds && procState.durationSeconds > 0 && isAuthenticated) {
          const inst = get().installations.find((i) => i.gameId === procState.gameId);
          void gamesApi
            .recordLaunch(procState.gameId, {
              platform: inst?.platform ?? 'windows',
              runtime: inst?.runtime ?? 'native',
              environment: 'desktop',
              durationSeconds: procState.durationSeconds,
            })
            .catch(() => {});
        }
      });
    }

    set({ initialized: true });
    await get().refreshInstallations(isAuthenticated);
  },

  refreshInstallations: async (isAuthenticated) => {
    set({ isLoadingInstallations: true });
    try {
      const desktopMode = isTauriDesktop();
      const [localList, remoteList, updatesList] = await Promise.all([
        desktopMode ? desktopBridge.listLocalInstallations().catch(() => []) : Promise.resolve([]),
        isAuthenticated ? installationsApi.list().catch(() => []) : Promise.resolve([]),
        isAuthenticated ? installationsApi.checkUpdates().catch(() => []) : Promise.resolve([]),
      ]);

      const mergedByGame = new Map<string, GameInstallationDto>();
      for (const rem of remoteList) {
        mergedByGame.set(rem.gameId, rem);
      }
      for (const loc of localList) {
        const existing = mergedByGame.get(loc.gameId);
        mergedByGame.set(loc.gameId, {
          ...existing,
          ...loc,
          firstLaunchConfirmed: Boolean(loc.firstLaunchConfirmed || existing?.firstLaunchConfirmed),
        });
      }

      for (const upd of updatesList) {
        const item = mergedByGame.get(upd.gameId);
        if (item) {
          mergedByGame.set(upd.gameId, {
            ...item,
            latestVersion: upd.latestVersion || item.latestVersion,
            updateAvailable: Boolean(upd.updateAvailable),
          });
        }
      }

      set({
        installations: Array.from(mergedByGame.values()),
        isLoadingInstallations: false,
      });
    } catch {
      set({ isLoadingInstallations: false });
    }
  },

  enqueueDownload: async (input) => {
    const task = await desktopBridge.startGameDownload(input);
    set((s) => ({
      downloads: {
        ...s.downloads,
        [task.taskId]: task,
      },
    }));
    useToastStore.getState().pushToast({
      tone: 'info',
      title: `Téléchargement démarré : ${input.gameTitle}`,
      description: `Version ${input.versionNumber} ajoutée à la file active.`,
    });
    return task;
  },

  pauseDownload: async (taskId, gameId) => {
    await desktopBridge.pauseDownload(taskId, gameId);
    set((s) => {
      const cur = s.downloads[taskId];
      if (!cur) return s;
      return {
        downloads: { ...s.downloads, [taskId]: { ...cur, state: 'Paused', speedBytesPerSec: 0 } },
      };
    });
  },

  resumeDownload: async (taskId, gameId) => {
    await desktopBridge.resumeDownload(taskId, gameId);
    set((s) => {
      const cur = s.downloads[taskId];
      if (!cur) return s;
      return {
        downloads: { ...s.downloads, [taskId]: { ...cur, state: 'Downloading' } },
      };
    });
  },

  cancelDownload: async (taskId, gameId) => {
    await desktopBridge.cancelDownload(taskId, gameId);
    set((s) => {
      const next = { ...s.downloads };
      delete next[taskId];
      return { downloads: next };
    });
  },

  verifyOrRepair: async (inst) => {
    useToastStore.getState().pushToast({
      tone: 'info',
      title: `Vérification SHA-256 : ${inst.gameTitle}`,
      description: 'Contrôle cryptographique des fichiers locaux en cours.',
    });
    const res = await desktopBridge.verifyOrRepairGame({
      gameId: inst.gameId,
      installationId: inst.id,
      installPath: inst.installPath,
      expectedSha256: inst.sha256,
      entryPoint: inst.entryPoint,
    });
    useToastStore.getState().pushToast({
      tone: res.valid || res.repaired ? 'success' : 'error',
      title: res.repaired
        ? `${inst.gameTitle} réparé`
        : res.valid
          ? `Intégrité validée (${inst.gameTitle})`
          : `Intégrité invalide (${inst.gameTitle})`,
      description:
        res.message ||
        (res.computedSha256
          ? `Empreinte SHA-256 : ${res.computedSha256.slice(0, 16)}...`
          : 'Contrôle terminé.'),
    });
  },

  uninstall: async (inst, isAuthenticated) => {
    await desktopBridge.uninstallGame({
      gameId: inst.gameId,
      installationId: inst.id,
      installPath: inst.installPath,
    });
    if (isAuthenticated) {
      await installationsApi.remove(inst.gameId).catch(() => {});
    }
    set((s) => ({
      installations: s.installations.filter((i) => i.gameId !== inst.gameId),
    }));
    useToastStore.getState().pushToast({
      tone: 'info',
      title: `${inst.gameTitle} désinstallé`,
      description: 'Les fichiers du jeu ont été retirés du disque.',
    });
  },

  requestNativeLaunch: async (inst) => {
    if (!inst.firstLaunchConfirmed) {
      set({ pendingFirstLaunch: inst });
      return;
    }
    set({ pendingFirstLaunch: inst });
    await get().confirmFirstLaunchAndPlay();
  },

  cancelPendingFirstLaunch: () => {
    set({ pendingFirstLaunch: null });
  },

  confirmFirstLaunchAndPlay: async () => {
    const inst = get().pendingFirstLaunch;
    if (!inst) return;

    set({ pendingFirstLaunch: null });

    const launchRes = await desktopBridge.launchInstalledGame({
      gameId: inst.gameId,
      installationId: inst.id,
      installPath: inst.installPath,
      entryPoint: inst.entryPoint,
      runtime: inst.runtime,
      platform: inst.platform,
      architecture: inst.architecture,
      firstLaunchConfirmed: true,
    });

    const nowIso = new Date().toISOString();
    const updatedInst: GameInstallationDto = {
      ...inst,
      firstLaunchConfirmed: true,
      lastLaunchedAt: nowIso,
    };

    set((s) => ({
      installations: s.installations.map((i) => (i.gameId === inst.gameId ? updatedInst : i)),
      runningGames: {
        ...s.runningGames,
        [inst.gameId]: {
          gameId: inst.gameId,
          step: 'MonitoringState',
          isRunning: Boolean(launchRes.started ?? true),
          pid: launchRes.pid ?? null,
        },
      },
    }));

    await Promise.allSettled([
      installationsApi.sync(updatedInst),
      gamesApi.recordLaunch(inst.gameId, {
        platform: inst.platform,
        runtime: inst.runtime,
        environment: 'desktop',
      }),
      import('./ecosystemStore').then(({ useEcosystemStore }) =>
        useEcosystemStore.getState().startTrackedSession({
          gameId: inst.gameId,
          environment: 'desktop',
          platform: inst.platform,
          runtime: inst.runtime,
        }),
      ),
    ]);
  },

  launchWebGame: async (game, isAuthenticated) => {
    const runtime: RuntimeKind = game.runtime ?? 'web';
    let resolvedRelativeUrl =
      game.webLaunchUrl || `/api/builds/web-play/${encodeURIComponent(game.slug)}/index.html`;

    if (isAuthenticated) {
      try {
        const launchInfo = await gamesApi.recordLaunch(game.id, {
          platform: 'web',
          runtime,
          environment: 'web',
        });
        if (launchInfo && launchInfo.allowed === false) {
          throw new Error(launchInfo.message || 'Lancement non autorisé pour ce compte.');
        }
        if (launchInfo?.webLaunchUrl) {
          resolvedRelativeUrl = launchInfo.webLaunchUrl;
        }
      } catch (err) {
        // Still allow public demo web play if unauthenticated/allowed, unless explicitly forbidden (403)
        if (err instanceof Error && err.message.includes('non autorisé')) {
          throw err;
        }
      }
    }

    // Automatically start play-time tracking session
    void import('./ecosystemStore').then(({ useEcosystemStore }) =>
      useEcosystemStore.getState().startTrackedSession({
        gameId: game.id,
        environment: 'web',
        platform: 'web',
        runtime,
      }),
    );

    const iframeUrl = /^https?:\/\//i.test(resolvedRelativeUrl)
      ? resolvedRelativeUrl
      : `${API_URL}${resolvedRelativeUrl.startsWith('/') ? resolvedRelativeUrl : `/${resolvedRelativeUrl}`}`;

    set({
      activeWebSession: {
        gameId: game.id,
        slug: game.slug,
        title: game.title,
        iframeUrl,
        runtime,
        startedAtMs: Date.now(),
        isFullscreen: false,
      },
    });
  },

  toggleWebFullscreen: () => {
    set((s) =>
      s.activeWebSession
        ? { activeWebSession: { ...s.activeWebSession, isFullscreen: !s.activeWebSession.isFullscreen } }
        : s,
    );
  },

  stopWebGame: async (isAuthenticated) => {
    const session = get().activeWebSession;
    set({ activeWebSession: null });
    if (session) {
      const durationSeconds = Math.max(1, Math.round((Date.now() - session.startedAtMs) / 1000));
      await Promise.allSettled([
        isAuthenticated
          ? gamesApi.recordLaunch(session.gameId, {
              platform: 'web',
              runtime: session.runtime,
              environment: 'web',
              durationSeconds,
            })
          : Promise.resolve(),
        import('./ecosystemStore').then(({ useEcosystemStore }) =>
          useEcosystemStore.getState().endTrackedSession(),
        ),
      ]);
    }
  },
}));

export function resolveDesktopBuildTarget(game: GameDetailDto) {
  const targets = game.launchConfig?.availableTargets ?? [];
  return (
    targets.find((t) => t.platform === 'windows') ??
    targets.find((t) => t.platform !== 'web') ??
    targets[0] ??
    null
  );
}
