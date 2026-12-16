import { afterEach, describe, expect, it } from 'vitest';
import {
  ACCOUNT_PREFERENCES_STORAGE_KEY,
  useAccountPreferencesStore,
} from '@/launcher/accountPreferences';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { mergePreferences, usePreferencesStore } from '@/launcher/preferences';
import { useStudiosStore } from '@/launcher/studios/store';
import { useRenderQueueStore } from '@/studio/renderQueue';
import { useStudioStore } from '@/studio/store';
import { useThemeStore } from '@/stores/themeStore';

const initial = {
  preferences: usePreferencesStore.getState(),
  accountPreferences: useAccountPreferencesStore.getState(),
  customizer: useCustomizerStore.getState(),
  studio: useStudioStore.getState(),
  renderQueue: useRenderQueueStore.getState(),
  studios: useStudiosStore.getState(),
  theme: useThemeStore.getState(),
};

function writePersisted(key: string, state: unknown, version: number) {
  window.localStorage.setItem(key, JSON.stringify({ state, version }));
}

afterEach(() => {
  usePreferencesStore.setState(initial.preferences, true);
  useAccountPreferencesStore.setState(initial.accountPreferences, true);
  useCustomizerStore.setState(initial.customizer, true);
  useStudioStore.setState(initial.studio, true);
  useRenderQueueStore.setState(initial.renderQueue, true);
  useStudiosStore.setState(initial.studios, true);
  useThemeStore.setState(initial.theme, true);
  window.localStorage.clear();
});

describe('persistance des sept stores', () => {
  it('fusionne les préférences sans perdre les réglages ni les données', () => {
    const merged = mergePreferences({
      updates: { autoCheck: false } as never,
      appearance: { miniMode: true } as never,
      data: {
        activityDays: ['2026-12-15'],
        collections: [{ id: 'c1', name: 'RPG', gameIds: ['g1'], color: '#fff' }],
      } as never,
    });
    expect(merged.updates.autoCheck).toBe(false);
    expect(merged.updates.showNotes).toBe(true);
    expect(merged.appearance.miniMode).toBe(true);
    expect(merged.appearance.hoverMask).toBe(false);
    expect(merged.data.activityDays).toEqual(['2026-12-15']);
    expect(merged.data.collections).toHaveLength(1);

    const corrupted = mergePreferences({
      updates: 'corrompu' as never,
      appearance: { miniMode: 'oui' as never, highContrast: true } as never,
    });
    expect(corrupted.updates.autoCheck).toBe(true);
    expect(corrupted.appearance.miniMode).toBe(false);
    expect(corrupted.appearance.highContrast).toBe(true);
  });

  it('relit les préférences enregistrées en version 1', async () => {
    writePersisted(
      'gl.launcher.preferences.v1',
      { preferences: { updates: { autoCheck: false }, appearance: { miniMode: true } } },
      1,
    );
    await usePreferencesStore.persist.rehydrate();
    const preferences = usePreferencesStore.getState().preferences;
    expect(preferences.updates.autoCheck).toBe(false);
    expect(preferences.appearance.miniMode).toBe(true);
    expect(preferences.launch.countdownSeconds).toBe(3);
  });

  it('conserve les préférences de compte par pseudo', async () => {
    writePersisted(
      ACCOUNT_PREFERENCES_STORAGE_KEY,
      {
        byAccount: {
          Alice: {
            compactNavigation: true,
            reducedMotion: true,
            notifications: { inApp: false },
            guide: { enabled: false, introSeen: true },
            updatedAt: '2026-12-15T10:00:00.000Z',
          },
        },
      },
      1,
    );
    await useAccountPreferencesStore.persist.rehydrate();
    const stored = useAccountPreferencesStore.getState().byAccount.alice;
    expect(stored.compactNavigation).toBe(true);
    expect(stored.reducedMotion).toBe(true);
    expect(stored.notifications.inApp).toBe(false);
    expect(stored.guide.introSeen).toBe(true);
  });

  it('migre les thèmes personnalisés du store customizer', async () => {
    writePersisted(
      'gl.launcher.customizer.v1',
      {
        accounts: {
          alice: {
            selectedThemeId: 'emerald',
            ui: { accent: '#112233' },
            customThemes: [
              {
                id: 'custom-1',
                name: 'Mon thème',
                baseThemeId: 'emerald',
                createdAt: '2026-12-15T10:00:00.000Z',
                ui: { accent: '#445566' },
                overrides: { 'launcher-home': { text: 'Accueil' } },
              },
            ],
            baseOverrides: { emerald: { 'launcher-home': { text: 'Base' } } },
          },
        },
        jellyEnabled: true,
        jellyIntensity: 60,
        jellySpeed: 1.4,
        dedsecUnlocked: true,
      },
      0,
    );
    await useCustomizerStore.persist.rehydrate();
    const state = useCustomizerStore.getState();
    expect(state.accounts.alice.customThemes).toHaveLength(1);
    expect(state.accounts.alice.customThemes[0].name).toBe('Mon thème');
    expect(state.accounts.alice.baseOverrides.emerald['launcher-home'].text).toBe('Base');
    expect(state.accounts.alice.ui.accent).toBe('#112233');
    expect(state.jellyEnabled).toBe(true);
    expect(state.jellyIntensity).toBe(60);
    expect(state.dedsecUnlocked).toBe(true);
  });

  it('conserve les outils installés du Studio', async () => {
    writePersisted(
      'gl.launcher.studio.v1',
      {
        installed: { model: false, photo: true, video: true, code: false },
        lastOpened: 'photo',
      },
      0,
    );
    await useStudioStore.persist.rehydrate();
    const state = useStudioStore.getState();
    expect(state.installed).toEqual({ model: false, photo: true, video: true, code: false });
    expect(state.lastOpened).toBe('photo');
  });

  it('filtre les travaux de rendu invalides sans perdre les valides', async () => {
    writePersisted(
      'gl.studio.render-queue.v1',
      {
        jobs: [
          {
            id: 'job-1',
            tool: 'video',
            label: 'Export 1080p',
            status: 'done',
            progress: 100,
            createdAt: '2026-12-15T10:00:00.000Z',
          },
          { id: 'job-invalide', tool: 'inconnu', label: 'x', status: 'queued', progress: 0 },
        ],
      },
      0,
    );
    await useRenderQueueStore.persist.rehydrate();
    const jobs = useRenderQueueStore.getState().jobs;
    expect(jobs).toHaveLength(1);
    expect(jobs[0].id).toBe('job-1');
  });

  it('préserve les données des studios même si la liste des studios est vide', async () => {
    writePersisted(
      'gl.launcher.studios.v1',
      {
        studios: [],
        messages: [{ id: 'msg-persiste', body: 'Bonjour' }],
        adminPseudos: ['Alice'],
        activeStudioId: 'studio-1',
      },
      0,
    );
    await useStudiosStore.persist.rehydrate();
    const state = useStudiosStore.getState();
    expect(state.studios).toEqual([]);
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].id).toBe('msg-persiste');
    expect(state.adminPseudos).toEqual(['Alice']);
    expect(state.activeStudioId).toBe('studio-1');
    expect(state.games.length).toBeGreaterThan(0);
  });

  it('migre le thème global en gardant le thème et la personnalisation', async () => {
    writePersisted(
      'gamelauncher-theme-liquid-glass-v3',
      {
        themeId: 'emerald',
        customization: { accent: '#00ff88', backgrounds: { home: 'waves' } },
        sidebarCollapsed: true,
        installRoot: 'D:/Jeux',
      },
      0,
    );
    await useThemeStore.persist.rehydrate();
    const state = useThemeStore.getState();
    expect(state.themeId).toBe('emerald');
    expect(state.customization.accent).toBe('#00ff88');
    expect(state.customization.backgrounds).toEqual({ home: 'waves' });
    expect(state.customization.canvas).toBeNull();
    expect(state.hasCustomization).toBe(true);
    expect(state.sidebarCollapsed).toBe(true);
    expect(state.installRoot).toBe('D:/Jeux');
  });
});
