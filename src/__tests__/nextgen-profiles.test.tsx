import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore } from '@/launcher/widgets/store';
import { useToastStore } from '@/stores/toastStore';
import { useNotificationsStore } from '@/launcher/notifications/store';
import {
  DEFAULT_GLASS_MATERIAL,
  DEFAULT_UI_CUSTOMIZATION,
  LIQUID_GLASS_THEMES,
  LIQUID_GLASS_THEME_LIST,
  useThemeStore,
} from '@/stores/themeStore';
import { clearThemeExtras, useOwnThemeStore } from '@/launcher/themes/store';
import { usePreferencesStore } from '@/launcher/preferences';
import {
  defaultLayout,
  useLibraryLayoutStore,
} from '@/launcher/library/layoutStore';
import { useMotionStore } from '@/launcher/motion/store';
import { useLiteStore } from '@/launcher/lite/store';
import { DEFAULT_MOBILE_SHORTCUTS, useMobileStore } from '@/launcher/mobile/mobileStore';
import {
  BUILTIN_PROFILE_IDS,
  buildProfileExport,
  builtinProfiles,
  profileModeLabel,
  type UsageProfile,
} from '@/launcher/profiles/types';
import {
  captureCurrentProfileConfig,
  useProfileStore,
} from '@/launcher/profiles/store';
import {
  capturePresetSections,
  applyPresetSections,
} from '@/launcher/presets/registry';
import { useShopStore } from '@/launcher/shop/store';
import { hasShopInstaller } from '@/launcher/shop/installers';
import type { LocalProfile } from '@/launcher/types';

const player: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

function resetAll() {
  useProfileStore.setState({ profiles: builtinProfiles(), activeProfileId: 'custom' });
  usePreferencesStore.getState().resetAll();
  const layout = defaultLayout('Test');
  useLibraryLayoutStore.setState({ layouts: [layout], activeLayoutId: layout.id });
  useMotionStore.getState().resetMotion();
  useLiteStore.getState().resetLite();
  useMobileStore.getState().resetShortcuts();
  useNotificationsStore.setState({ activeAccount: 'local', items: [], pinned: [], prefsByAccount: {} });
  useWidgetStore.setState({
    instances: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
    ],
    community: [],
  });
  clearThemeExtras();
  document.documentElement.removeAttribute('data-theme-icons');
  document.documentElement.removeAttribute('data-theme-animation');
  useThemeStore.setState({
    themeId: 'neutral-gray',
    activeTheme: LIQUID_GLASS_THEMES['neutral-gray'],
    availableThemes: LIQUID_GLASS_THEME_LIST,
    customization: DEFAULT_UI_CUSTOMIZATION,
    hasCustomization: false,
    glassMaterial: DEFAULT_GLASS_MATERIAL,
    customAccentHex: '#D7DBE0',
  });
  useThemeStore.getState().syncCssVariables();
  useOwnThemeStore.setState({ themes: [], activeThemeId: null });
  useShopStore.setState({
    listings: [],
    favorites: {},
    ratings: {},
    reports: {},
    installations: {},
    activeIconPack: null,
    activeAnimationPack: null,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile: player,
    accounts: [player],
    locked: false,
    games: [],
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
  useToastStore.setState({ toasts: [] });
  resetAll();
});

describe('moteur de profils d’usage', () => {
  it('propose six modes intégrés et applique immédiatement chaque réglage', () => {
    const store = useProfileStore.getState();
    expect(store.profiles.map((profile) => profile.id)).toEqual([...BUILTIN_PROFILE_IDS]);
    expect(store.profiles.map((profile) => profile.name)).toEqual([
      'Travail',
      'Gaming',
      'Minimal',
      'Performance',
      'Création',
      'Personnalisé',
    ]);
    expect(store.profiles.every((profile) => profile.builtin)).toBe(true);
    expect(profileModeLabel('Travail')).toBe('Mode Travail');
    expect(profileModeLabel('Mode Déjà')).toBe('Mode Déjà');
    expect(store.activeProfileId).toBe('custom');

    // Mode Travail.
    expect(store.applyProfile('work')).toBe(true);
    expect(useProfileStore.getState().activeProfileId).toBe('work');
    const workWidgets = useWidgetStore.getState().instances;
    expect(workWidgets.map((widget) => widget.type)).toEqual(['clock', 'quickNotes', 'calendar', 'shortcuts']);
    const workShortcuts = workWidgets.find((widget) => widget.type === 'shortcuts')!;
    expect(workShortcuts.config.apps).toEqual([
      'home',
      'library',
      'scanner',
      'notifications',
      'settings',
      'presets',
    ]);
    expect(useMobileStore.getState().shortcuts).toEqual(['library', 'notifications', 'presets', 'settings', 'shop']);
    const workLayout = useLibraryLayoutStore
      .getState()
      .layouts.find((layout) => layout.id === useLibraryLayoutStore.getState().activeLayoutId)!;
    expect(workLayout.cardSize).toBe('sm');
    expect(workLayout.info.playtime).toBe(false);
    expect(useLibraryLayoutStore.getState().layouts).toHaveLength(1);
    const workPrefs = usePreferencesStore.getState().preferences;
    expect(workPrefs.library.density).toBe('comfortable');
    expect(workPrefs.appearance.reactiveBackground).toBe(false);
    expect(workPrefs.appearance.animationSpeed).toBe(0.8);
    expect(workPrefs.accessibility.reduceFlashing).toBe(true);
    expect(workPrefs.performance.ecoMode).toBe(false);
    expect(useMotionStore.getState()).toMatchObject({ springAnimations: true, hapticsEnabled: true });
    expect(useLiteStore.getState().mode).toBe('off');
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('none');
    expect(useThemeStore.getState().customization.backgrounds?.settings).toBe('none');
    const workNotif = useNotificationsStore.getState().prefsByAccount.Buffy;
    expect(workNotif.categories.friendActivity).toBe(false);
    expect(workNotif.categories.gameLaunched).toBe(false);
    expect(workNotif.categories.installError).toBe(true);
    expect(workNotif.priorityOnly).toBe(false);

    // Mode Performance : Lite manuel, éco, sans animations ni haptique.
    expect(store.applyProfile('performance')).toBe(true);
    expect(useLiteStore.getState().mode).toBe('manual');
    expect(usePreferencesStore.getState().preferences.performance.ecoMode).toBe(true);
    expect(usePreferencesStore.getState().preferences.appearance.miniMode).toBe(true);
    expect(useMotionStore.getState()).toMatchObject({
      springAnimations: false,
      hapticsEnabled: false,
      visualFallback: false,
    });
    expect(useWidgetStore.getState().instances.map((widget) => widget.type)).toEqual(['clock', 'system']);
    expect(useMobileStore.getState().shortcuts).toEqual(['library', 'downloads', 'settings', 'widgets']);
    const perfNotif = useNotificationsStore.getState().prefsByAccount.Buffy;
    expect(perfNotif.priorityOnly).toBe(true);
    expect(perfNotif.categories.downloadStarted).toBe(false);
    expect(perfNotif.categories.installError).toBe(true);

    // Mode Gaming : fond Aurore, widgets de jeu et notifications réactivées.
    expect(store.applyProfile('gaming')).toBe(true);
    expect(useLiteStore.getState().mode).toBe('off');
    expect(usePreferencesStore.getState().preferences.performance.ecoMode).toBe(false);
    expect(usePreferencesStore.getState().preferences.appearance.miniMode).toBe(false);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('aurora');
    expect(useThemeStore.getState().customization.backgrounds?.settings).toBe('aurora');
    expect(useWidgetStore.getState().instances.map((widget) => widget.type)).toEqual([
      'clock',
      'gameStats',
      'downloads',
      'friends',
      'shortcuts',
    ]);
    const gamingNotif = useNotificationsStore.getState().prefsByAccount.Buffy;
    expect(gamingNotif.priorityOnly).toBe(false);
    expect(gamingNotif.categories.downloadStarted).toBe(true);
    expect(gamingNotif.categories.friendActivity).toBe(true);
    expect(useMotionStore.getState().springAnimations).toBe(true);

    // Mode Création.
    expect(store.applyProfile('creation')).toBe(true);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('prism');
    expect(useLibraryLayoutStore.getState().layouts[0].cardSize).toBe('lg');
    expect(usePreferencesStore.getState().preferences.library.favoritesFirst).toBe(false);
    expect(useMobileStore.getState().shortcuts).toEqual([
      'themes',
      'shop',
      'widgets',
      'presets',
      'notifications',
      'settings',
    ]);

    // Mode Minimal.
    expect(store.applyProfile('minimal')).toBe(true);
    expect(useWidgetStore.getState().instances).toHaveLength(1);
    expect(useMobileStore.getState().shortcuts).toEqual(['library', 'settings']);
    expect(useMotionStore.getState()).toMatchObject({ springAnimations: false, hapticsEnabled: false });
    expect(usePreferencesStore.getState().preferences.performance.ecoMode).toBe(true);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('none');
    expect(useNotificationsStore.getState().prefsByAccount.Buffy.priorityOnly).toBe(true);

    // Retour au mode Personnalisé : configuration neutre complète.
    expect(store.applyProfile('custom')).toBe(true);
    expect(useWidgetStore.getState().instances.map((widget) => widget.type)).toEqual(['clock', 'quickNotes']);
    expect(useMobileStore.getState().shortcuts).toEqual(DEFAULT_MOBILE_SHORTCUTS);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('waves');
    expect(useMotionStore.getState()).toMatchObject({
      springAnimations: true,
      hapticsEnabled: true,
      visualFallback: true,
    });
    expect(useLiteStore.getState().mode).toBe('off');
    expect(usePreferencesStore.getState().preferences.performance.ecoMode).toBe(false);
    expect(usePreferencesStore.getState().preferences.library.density).toBe('comfortable');
    expect(usePreferencesStore.getState().preferences.display).toBeUndefined();
    const customNotif = useNotificationsStore.getState().prefsByAccount.Buffy;
    expect(customNotif.priorityOnly).toBe(false);
    expect(customNotif.categories.friendActivity).toBe(true);
    expect(customNotif.categories.downloadStarted).toBe(true);
    expect(store.applyProfile('inconnu')).toBe(false);
  });

  it('crée depuis l’état actuel, capture, duplique, renomme, exporte, importe et supprime', () => {
    // Configuration réelle variée.
    useWidgetStore.getState().addWidget('gameStats');
    useWidgetStore.getState().addWidget('shortcuts', { apps: ['themes', 'shop'] });
    useMobileStore.getState().setShortcuts(['library', 'themes']);
    usePreferencesStore.getState().update('library', { density: 'spacious' });
    usePreferencesStore.getState().update('appearance', { miniMode: true });
    usePreferencesStore.getState().update('performance', { ecoMode: true });
    useLibraryLayoutStore.getState().updateActive({ cardSize: 'lg', pinned: ['game-1'] });
    useMotionStore.getState().setHapticsEnabled(false);
    useLiteStore.getState().setMode('auto');
    useNotificationsStore.getState().setCategoryEnabled('Buffy', 'event', false);
    useNotificationsStore.getState().updatePrefs('Buffy', { priorityOnly: true });
    useThemeStore.getState().customizeUi({ backgrounds: { home: 'stars' } });

    const captured = captureCurrentProfileConfig();
    expect(captured.widgets.some((widget) => widget.type === 'gameStats')).toBe(true);
    expect(captured.favoriteApps).toEqual(['themes', 'shop']);
    expect(captured.mobileShortcuts).toEqual(['library', 'themes']);
    expect(captured.library).toMatchObject({ density: 'spacious', cardSize: 'lg', pinned: ['game-1'] });
    expect(captured.notifications.disabledCategories).toContain('event');
    expect(captured.notifications.priorityOnly).toBe(true);
    expect(captured.motion.hapticsEnabled).toBe(false);
    expect(captured.backgrounds.home).toBe('stars');
    expect(captured.display.miniMode).toBe(true);
    expect(captured.performance).toMatchObject({ ecoMode: true, liteMode: 'auto' });

    const store = useProfileStore.getState();
    expect(store.createProfile({ name: '   ' }).ok).toBe(false);
    const created = store.createProfile({ name: 'Streaming', fromCurrent: true });
    expect(created.ok).toBe(true);
    const profile = useProfileStore.getState().profiles.find((entry) => entry.id === created.id)!;
    expect(profile.builtin).toBe(false);
    expect(profile.widgets.some((widget) => widget.type === 'gameStats')).toBe(true);
    expect(profile.favoriteApps).toEqual(['themes', 'shop']);
    expect(profile.mobileShortcuts).toEqual(['library', 'themes']);
    expect(profile.library.density).toBe('spacious');
    expect(profile.backgrounds.home).toBe('stars');
    expect(profile.performance.liteMode).toBe('auto');
    expect(profile.description).toContain('configuration actuelle');
    expect(useProfileStore.getState().profiles).toHaveLength(7);
    expect(window.localStorage.getItem('gl.launcher.profiles.v1')).toContain('Streaming');
    expect(store.createProfile({ name: 'streaming' }).ok).toBe(false);
    expect(store.createProfile({ name: 'Vierge', fromCurrent: false, baseId: 'minimal' }).ok).toBe(true);
    const blank = useProfileStore.getState().profiles.find((entry) => entry.name === 'Vierge')!;
    expect(blank.widgets).toHaveLength(1);
    expect(blank.mobileShortcuts).toEqual(['library', 'settings']);

    // Duplication.
    const copyId = store.duplicateProfile(created.id!)!;
    const copy = useProfileStore.getState().profiles.find((entry) => entry.id === copyId)!;
    expect(copy.name).toBe('Streaming (copie)');
    expect(copy.builtin).toBe(false);
    expect(copy.widgets.some((widget) => widget.type === 'gameStats')).toBe(true);
    expect(store.duplicateProfile('inconnu')).toBeNull();

    // Renommage : refusé sur les modes intégrés, validé sur les profils personnels.
    expect(store.renameProfile('work', 'Bureau')).toBe(false);
    expect(store.renameProfile(created.id!, '   ')).toBe(false);
    expect(store.renameProfile(created.id!, 'Vierge')).toBe(false);
    expect(store.renameProfile(created.id!, 'Soirée')).toBe(true);
    expect(useProfileStore.getState().profiles.find((entry) => entry.id === created.id)!.name).toBe('Soirée');

    // Capture de l'état courant dans le profil.
    const before = useProfileStore.getState().profiles.find((entry) => entry.id === created.id)!.updatedAt;
    useMobileStore.getState().setShortcuts(['library']);
    expect(store.captureIntoProfile('work')).toBe(false);
    expect(store.captureIntoProfile(created.id!)).toBe(true);
    const recaptured = useProfileStore.getState().profiles.find((entry) => entry.id === created.id)!;
    expect(recaptured.mobileShortcuts).toEqual(['library']);
    expect(recaptured.updatedAt >= before).toBe(true);

    // Export JSON versionné.
    expect(store.exportProfile('inconnu')).toBe(false);
    const createObjectURL = vi.fn(() => 'blob:profile');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    expect(store.exportProfile(created.id!)).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:profile');
    delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;

    // Import : format contrôlé, puis mise à jour par nom.
    expect(store.importProfile('pas du json')).toEqual({ ok: false, error: expect.stringContaining('illisible') });
    expect(store.importProfile({ format: 'autre.format', version: 1, profile: { name: 'X' } }).ok).toBe(false);
    expect(store.importProfile({ format: 'onyx.profile', version: 9, profile: { name: 'X' } }).ok).toBe(false);
    expect(store.importProfile({ format: 'onyx.profile', version: 1, profile: { name: '' } }).ok).toBe(false);
    const exportPayload = buildProfileExport(recaptured);
    const importedJson = JSON.stringify({
      ...exportPayload,
      profile: {
        ...(exportPayload.profile as Record<string, unknown>),
        name: 'Importé',
        mobileShortcuts: ['shop', 'library', 'shop', 'invalide'],
        widgets: [{ type: 'clock', w: 99, h: 99 }, { type: 'widget-inconnu' }, { type: 'community:test-widget' }],
      },
    });
    const imported = store.importProfile(importedJson);
    expect(imported.ok, imported.error).toBe(true);
    const importedProfile = useProfileStore.getState().profiles.find((entry) => entry.id === imported.id)!;
    expect(importedProfile.name).toBe('Importé');
    expect(importedProfile.builtin).toBe(false);
    expect(importedProfile.mobileShortcuts).toEqual(['shop', 'library']);
    expect(importedProfile.widgets.map((widget) => widget.type)).toEqual(['clock', 'community:test-widget']);
    expect(importedProfile.widgets[0]).toMatchObject({ w: 4, h: 3 });
    const countAfterImport = useProfileStore.getState().profiles.length;
    const importedAgain = store.importProfile(importedJson);
    expect(importedAgain.id).toBe(imported.id);
    expect(useProfileStore.getState().profiles).toHaveLength(countAfterImport);

    // Application réelle d'un profil personnalisé.
    expect(store.applyProfile(imported.id!)).toBe(true);
    expect(useProfileStore.getState().activeProfileId).toBe(imported.id);
    expect(useMobileStore.getState().shortcuts).toEqual(['shop', 'library']);
    expect(useWidgetStore.getState().instances.map((widget) => widget.type)).toEqual(['clock']);

    // Suppression : refusée pour les modes intégrés, effective pour un profil personnel.
    expect(store.deleteProfile('gaming')).toBe(false);
    expect(store.deleteProfile(imported.id!)).toBe(true);
    expect(useProfileStore.getState().activeProfileId).toBe('custom');
    expect(useProfileStore.getState().profiles.some((entry) => entry.id === imported.id)).toBe(false);
    expect(useMobileStore.getState().shortcuts).toEqual(DEFAULT_MOBILE_SHORTCUTS);
  });

  it('voyage dans les presets et s’installe depuis la boutique', () => {
    const store = useProfileStore.getState();
    const created = store.createProfile({ name: 'Études', fromCurrent: true });
    expect(created.ok).toBe(true);
    expect(store.applyProfile(created.id!)).toBe(true);
    useMobileStore.getState().setShortcuts(['library', 'settings']);
    expect(store.captureIntoProfile(created.id!)).toBe(true);

    const captured = capturePresetSections(['profiles']);
    expect((captured as { profiles?: { customProfiles?: unknown[] } }).profiles?.customProfiles).toHaveLength(1);
    expect(store.deleteProfile(created.id!)).toBe(true);
    expect(useProfileStore.getState().profiles).toHaveLength(6);
    const applied = applyPresetSections(captured, ['profiles']);
    expect(applied.applied).toContain('profiles');
    expect(useProfileStore.getState().profiles.some((entry) => entry.name === 'Études')).toBe(true);
    const restored = useProfileStore.getState().profiles.find((entry) => entry.name === 'Études')!;
    expect(useProfileStore.getState().activeProfileId).toBe(restored.id);
    expect(useMobileStore.getState().shortcuts).toEqual(['library', 'settings']);

    // Installation depuis la boutique (installateur enregistré par le module Profils).
    expect(hasShopInstaller('work-profiles')).toBe(true);
    const publish = useShopStore.getState().publish(
      {
        kind: 'work-profiles',
        name: 'Bureau partagé',
        description: 'Profil de travail prêt à l’emploi',
        version: '1.0.0',
        payload: {
          profile: {
            name: 'Bureau partagé',
            mobileShortcuts: ['library', 'friends'],
            library: { cardSize: 'lg', density: 'compact' },
            motion: { springAnimations: false, hapticsEnabled: false },
            performance: { liteMode: 'manual' },
            backgrounds: { home: 'grid' },
          },
        },
      },
      { pseudo: 'Buffy' },
    );
    expect(publish.ok, publish.error).toBe(true);
    const installed = useShopStore.getState().installListing(publish.id!, 'Buffy');
    expect(installed.ok, installed.error).toBe(true);
    expect(installed.message).toContain('installé et activé');
    const installedProfile = useProfileStore
      .getState()
      .profiles.find((entry) => entry.name === 'Bureau partagé')!;
    expect(installedProfile.builtin).toBe(false);
    expect(useProfileStore.getState().activeProfileId).toBe(installedProfile.id);
    expect(useMobileStore.getState().shortcuts).toEqual(['library', 'friends']);
    expect(useLibraryLayoutStore.getState().layouts[0].cardSize).toBe('lg');
    expect(useMotionStore.getState().springAnimations).toBe(false);
    expect(useLiteStore.getState().mode).toBe('manual');
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('grid');
    // Réinstallation : mise à jour du même profil, sans doublon.
    const reinstall = useShopStore.getState().installListing(publish.id!, 'Buffy');
    expect(reinstall.ok).toBe(true);
    expect(
      useProfileStore.getState().profiles.filter((entry) => entry.name === 'Bureau partagé'),
    ).toHaveLength(1);
    expect(useToastStore.getState().toasts).toBeInstanceOf(Array);
  });
});

describe('profils dans l’interface', () => {
  it('bascule de mode via la pilule en un clic et gère les profils personnels', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/profiles';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Profils d’usage' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Streaming' })).not.toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Travail' })).toBeInTheDocument();
    // Les modes intégrés ne proposent ni renommage ni suppression.
    const workCard = screen.getByRole('article', { name: 'Travail' });
    expect(within(workCard).queryByRole('button', { name: /Renommer Travail/ })).not.toBeInTheDocument();
    expect(within(workCard).queryByRole('button', { name: /Supprimer Travail/ })).not.toBeInTheDocument();
    const profileNav = screen.getAllByRole('link', { name: 'Profils & modes' })[0];
    expect(profileNav.getAttribute('href')).toContain('/profiles');

    // Pilule de mode : changement immédiat sans redémarrage.
    const pill = screen.getByTestId('mode-pill');
    const pillButton = within(pill).getByRole('button', { name: /Profil actif : Mode Personnalisé/ });
    await user.click(pillButton);
    expect(within(pill).getByRole('menu', { name: 'Changer de profil' })).toBeInTheDocument();
    const options = within(pill).getAllByRole('menuitemradio');
    expect(options).toHaveLength(6);
    expect(within(pill).getByRole('menuitemradio', { name: /Mode Performance/ })).toBeInTheDocument();
    await user.click(within(pill).getByRole('menuitemradio', { name: /Mode Performance/ }));
    expect(useProfileStore.getState().activeProfileId).toBe('performance');
    expect(useLiteStore.getState().mode).toBe('manual');
    expect(await screen.findByText('Mode Performance activé')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('mode-pill')).getByRole('button', { name: /Profil actif : Mode Performance/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Depuis la page, activer Travail.
    const work = screen.getByRole('article', { name: 'Travail' });
    await user.click(within(work).getByRole('button', { name: 'Activer Travail' }));
    expect(useProfileStore.getState().activeProfileId).toBe('work');
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('none');
    expect(useMobileStore.getState().shortcuts).toContain('shop');
    expect(within(screen.getByRole('article', { name: 'Travail' })).getByRole('button', { name: 'Activer Travail' })).toBeDisabled();

    // Création depuis l'état actuel.
    await user.type(screen.getByLabelText('Nom du nouveau profil'), 'Streaming');
    await user.click(screen.getByRole('button', { name: 'Créer depuis l’état actuel' }));
    expect(await screen.findByText('Profil créé')).toBeInTheDocument();
    const streamingCard = await screen.findByRole('article', { name: 'Streaming' });
    expect(streamingCard).toHaveTextContent('Personnalisé');
    const streaming = useProfileStore.getState().profiles.find((entry) => entry.name === 'Streaming')!;
    expect(streaming.mobileShortcuts).toEqual(['library', 'notifications', 'presets', 'settings', 'shop']);
    expect(streaming.widgets.map((widget) => widget.type)).toContain('calendar');

    // Nom déjà pris.
    await user.type(screen.getByLabelText('Nom du nouveau profil'), 'Streaming');
    await user.click(screen.getByRole('button', { name: 'Créer depuis l’état actuel' }));
    expect(await screen.findByText('Création impossible')).toBeInTheDocument();

    // Activer le profil personnel.
    await user.click(within(streamingCard).getByRole('button', { name: 'Activer Streaming' }));
    expect(useProfileStore.getState().activeProfileId).toBe(streaming.id);
    expect(await screen.findByText('Mode Streaming activé')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('mode-pill')).getByRole('button', { name: /Profil actif : Mode Streaming/ }),
    ).toBeInTheDocument();

    // Renommer.
    await user.click(within(streamingCard).getByRole('button', { name: 'Renommer Streaming' }));
    const renameInput = screen.getByLabelText('Nouveau nom du profil');
    await user.clear(renameInput);
    await user.type(renameInput, 'Soirée');
    await user.click(screen.getByRole('button', { name: 'Valider le renommage' }));
    expect(await screen.findByText('Profil renommé')).toBeInTheDocument();
    const soireeCard = await screen.findByRole('article', { name: 'Soirée' });
    expect(screen.queryByRole('article', { name: 'Streaming' })).not.toBeInTheDocument();

    // Capture de l'état actuel dans le profil.
    await user.click(within(soireeCard).getByRole('button', { name: /Enregistrer l’état actuel dans Soirée/ }));
    expect(await screen.findByText('Profil mis à jour')).toBeInTheDocument();

    // Dupliquer.
    await user.click(within(soireeCard).getByRole('button', { name: 'Dupliquer Soirée' }));
    expect(await screen.findByText('Profil dupliqué')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Soirée (copie)' })).toBeInTheDocument();

    // Exporter.
    const createObjectURL = vi.fn(() => 'blob:profile-ui');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    await user.click(within(soireeCard).getByRole('button', { name: 'Exporter Soirée' }));
    expect(await screen.findByText('Profil exporté')).toBeInTheDocument();
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;

    // Supprimer le profil actif : le mode Personnalisé redevient actif.
    await user.click(within(soireeCard).getByRole('button', { name: 'Supprimer Soirée' }));
    const dialog = await screen.findByRole('dialog', { name: 'Supprimer ce profil ?' });
    expect(within(dialog).getByText('Supprimer ce profil ?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByText('Profil supprimé')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Soirée' })).not.toBeInTheDocument(),
    );
    expect(useProfileStore.getState().activeProfileId).toBe('custom');
    expect(
      within(screen.getByTestId('mode-pill')).getByRole('button', { name: /Profil actif : Mode Personnalisé/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Soirée (copie)' })).toBeInTheDocument();
  });
});

// Vérifie que les types exportés restent utilisables par les autres modules.
export type ProfileAlias = UsageProfile;
