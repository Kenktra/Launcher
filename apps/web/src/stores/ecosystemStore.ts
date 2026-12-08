import { create } from 'zustand';
import type {
  ActivePlayCalculationRule,
  FriendComparisonDto,
  GameSessionRecordDto,
  PlayerEcosystemBundleDto,
  PlayerPrivacySettingsDto,
  StatisticsPeriodFilter,
} from '@shared/contracts';
import type { RuntimeKind, TargetPlatform } from '@shared/types';
import { ecosystemApi } from '@/api/endpoints';
import { useToastStore } from './toastStore';

interface EcosystemStoreState {
  bundle: PlayerEcosystemBundleDto | null;
  isLoading: boolean;
  selectedPeriod: StatisticsPeriodFilter;
  customFrom: string;
  customTo: string;
  activeTrackedSession: GameSessionRecordDto | null;
  friendComparison: FriendComparisonDto | null;
  isComparingFriend: boolean;
  defaultInstallDirectory: string;

  loadEcosystem: (params?: {
    period?: StatisticsPeriodFilter;
    customFrom?: string;
    customTo?: string;
  }) => Promise<void>;
  setPeriodFilter: (
    period: StatisticsPeriodFilter,
    customFrom?: string,
    customTo?: string,
  ) => Promise<void>;
  startTrackedSession: (payload: {
    gameId: string;
    environment?: 'web' | 'desktop';
    platform?: TargetPlatform;
    runtime?: RuntimeKind;
  }) => Promise<GameSessionRecordDto | null>;
  heartbeatTrackedSession: (payload: {
    deltaActiveSeconds?: number;
    deltaBackgroundSeconds?: number;
    totalActiveSeconds?: number;
    totalBackgroundSeconds?: number;
    unlockAchievementId?: string;
    completionPercent?: number;
  }) => Promise<void>;
  endTrackedSession: (payload?: {
    totalActiveSeconds?: number;
    totalBackgroundSeconds?: number;
  }) => Promise<void>;
  correctSession: (
    sessionId: string,
    correctedEffectiveMinutes: number,
    correctionNote?: string,
  ) => Promise<void>;
  updateActiveTimeRule: (rule: ActivePlayCalculationRule) => Promise<void>;
  updateUniversePreferences: (payload: {
    preferredRenderMode?: '3d' | '2d';
    cameraAutoRotate?: boolean;
    ambientPreset?: 'liquid_chrome' | 'obsidian_nebula' | 'crystalline_frost';
    exploreZoneKey?: string;
  }) => Promise<void>;
  updatePrivacy: (payload: Partial<PlayerPrivacySettingsDto>) => Promise<void>;
  createCollection: (payload: {
    name: string;
    description?: string;
    iconName?: string;
    gameIds?: string[];
  }) => Promise<void>;
  updateCollection: (
    id: string,
    payload: { name?: string; description?: string; gameIds?: string[] },
  ) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  startDownloadTask: (gameId: string, destinationPath?: string) => Promise<void>;
  updateDownloadState: (
    taskId: string,
    action: 'pause' | 'resume' | 'retry' | 'complete' | 'cancel',
  ) => Promise<void>;
  deleteDownloadTask: (taskId: string) => Promise<void>;
  updateInstallDirectory: (dir: string) => Promise<void>;
  sendFriendRequest: (userNameOrEmail: string) => Promise<void>;
  respondToFriend: (
    userId: string,
    action: 'accept' | 'decline' | 'remove' | 'block',
  ) => Promise<void>;
  compareWithFriend: (userName: string | null) => Promise<void>;
}

export const useEcosystemStore = create<EcosystemStoreState>((set, get) => ({
  bundle: null,
  isLoading: false,
  selectedPeriod: 'all',
  customFrom: '',
  customTo: '',
  activeTrackedSession: null,
  friendComparison: null,
  isComparingFriend: false,
  defaultInstallDirectory: 'C:\\Games\\GameLauncher\\Library',

  loadEcosystem: async (params) => {
    set({ isLoading: true });
    try {
      const period = params?.period ?? get().selectedPeriod;
      const customFrom = params?.customFrom ?? get().customFrom;
      const customTo = params?.customTo ?? get().customTo;
      const bundle = await ecosystemApi.getMyEcosystem({
        period,
        customFrom: customFrom || undefined,
        customTo: customTo || undefined,
      });
      set({
        bundle,
        isLoading: false,
        selectedPeriod: period,
      });
    } catch {
      set({ isLoading: false });
    }
  },

  setPeriodFilter: async (period, customFrom = '', customTo = '') => {
    set({ selectedPeriod: period, customFrom, customTo });
    await get().loadEcosystem({ period, customFrom, customTo });
  },

  startTrackedSession: async (payload) => {
    try {
      const session = await ecosystemApi.startSession(payload);
      set({ activeTrackedSession: session });
      return session;
    } catch {
      return null;
    }
  },

  heartbeatTrackedSession: async (payload) => {
    const active = get().activeTrackedSession;
    if (!active) return;
    try {
      const updated = await ecosystemApi.heartbeatSession(active.id, payload);
      set({ activeTrackedSession: updated });
    } catch {
      // Ignore transient heartbeat errors
    }
  },

  endTrackedSession: async (payload = {}) => {
    const active = get().activeTrackedSession;
    set({ activeTrackedSession: null });
    if (!active) return;
    try {
      const res = await ecosystemApi.endSession(active.id, payload);
      if (res?.bundle) {
        set({ bundle: res.bundle });
      }
      useToastStore.getState().pushToast({
        tone: 'info',
        title: `Session enregistrée : ${active.gameTitle}`,
        description: `Temps de jeu effectif synchronisé avec MY STATISTICS et MY UNIVERSE.`,
      });
    } catch {
      await get().loadEcosystem();
    }
  },

  correctSession: async (sessionId, correctedEffectiveMinutes, correctionNote) => {
    const bundle = await ecosystemApi.correctSession(sessionId, {
      correctedEffectiveMinutes,
      correctionNote,
    });
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'success',
      title: 'Session corrigée',
      description: 'Les statistiques, XP, badges et MY UNIVERSE ont été recalculés.',
    });
  },

  updateActiveTimeRule: async (rule) => {
    const bundle = await ecosystemApi.updateActiveTimeRule(rule);
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'info',
      title: 'Règle de calcul mise à jour',
      description: 'Le temps de jeu effectif est désormais évalué selon ce mode.',
    });
  },

  updateUniversePreferences: async (payload) => {
    const prevDiscovered =
      get().bundle?.easterEggs.filter((e) => e.isDiscovered).length ?? 0;
    const bundle = await ecosystemApi.updateUniversePreferences(payload);
    set({ bundle });
    const nextDiscovered = bundle.easterEggs.filter((e) => e.isDiscovered).length;
    if (nextDiscovered > prevDiscovered) {
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Secret découvert dans MY UNIVERSE !',
        description: 'Un nouvel artéfact astral a été ajouté à vos DISCOVERIES.',
      });
    }
  },

  updatePrivacy: async (payload) => {
    const bundle = await ecosystemApi.updatePrivacy(payload);
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'success',
      title: 'Confidentialité mise à jour',
      description: 'Vos préférences sont appliquées côté serveur pour vos amis.',
    });
  },

  createCollection: async (payload) => {
    const bundle = await ecosystemApi.createCollection(payload);
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'success',
      title: `Collection « ${payload.name} » créée`,
      description: 'Vous pouvez y classer vos jeux depuis la bibliothèque.',
    });
  },

  updateCollection: async (id, payload) => {
    const bundle = await ecosystemApi.updateCollection(id, payload);
    set({ bundle });
  },

  deleteCollection: async (id) => {
    const bundle = await ecosystemApi.deleteCollection(id);
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'info',
      title: 'Collection supprimée',
      description: 'Les jeux restent disponibles dans votre bibliothèque.',
    });
  },

  startDownloadTask: async (gameId, destinationPath) => {
    const bundle = await ecosystemApi.startDownload({ gameId, destinationPath });
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'info',
      title: 'Ajouté au DOWNLOAD CENTER',
      description: 'Vérification de source officielle et contrôle SHA-256 initialisés.',
    });
  },

  updateDownloadState: async (taskId, action) => {
    const bundle = await ecosystemApi.updateDownloadState(taskId, action);
    set({ bundle });
    if (action === 'complete') {
      useToastStore.getState().pushToast({
        tone: 'success',
        title: 'Installation terminée & vérifiée SHA-256',
        description: 'Le jeu est prêt à être lancé depuis votre bibliothèque.',
      });
    }
  },

  deleteDownloadTask: async (taskId) => {
    const bundle = await ecosystemApi.deleteDownload(taskId);
    set({ bundle });
  },

  updateInstallDirectory: async (dir) => {
    const res = await ecosystemApi.updateDownloadDirectory(dir);
    set({ defaultInstallDirectory: res.defaultInstallDirectory });
    useToastStore.getState().pushToast({
      tone: 'success',
      title: 'Répertoire d’installation mis à jour',
      description: res.defaultInstallDirectory,
    });
  },

  sendFriendRequest: async (userNameOrEmail) => {
    const bundle = await ecosystemApi.sendFriendRequest(userNameOrEmail);
    set({ bundle });
    useToastStore.getState().pushToast({
      tone: 'success',
      title: 'Ami ajouté',
      description: `${userNameOrEmail} a rejoint votre réseau FRIENDS ACTIVITY.`,
    });
  },

  respondToFriend: async (userId, action) => {
    const bundle = await ecosystemApi.respondToFriend(userId, action);
    set({ bundle });
  },

  compareWithFriend: async (userName) => {
    if (!userName) {
      set({ friendComparison: null, isComparingFriend: false });
      return;
    }
    set({ isComparingFriend: true });
    try {
      const comparison = await ecosystemApi.compareWithFriend(userName);
      set({ friendComparison: comparison, isComparingFriend: false });
    } catch {
      set({ isComparingFriend: false });
    }
  },
}));
