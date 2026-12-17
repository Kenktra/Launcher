import {
  DEFAULT_UI_CUSTOMIZATION,
  LIQUID_GLASS_THEMES,
  useThemeStore,
  type UiCustomization,
} from '@/stores/themeStore';
import { BACKGROUND_IDS } from '@/launcher/backgrounds/catalog';
import {
  defaultLayout,
  sanitizeLayout,
  useLibraryLayoutStore,
  type LibraryLayout,
} from '@/launcher/library/layoutStore';
import { usePreferencesStore } from '@/launcher/preferences';
import { useAccountPreferencesStore, accountPreferenceKey } from '@/launcher/accountPreferences';
import { useLauncherStore } from '@/launcher/store';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { isPlainObject } from './schema';
import { registerPresetSection } from './registry';
import '@/launcher/widgets/presetSection';
import '@/launcher/mobile/presetSection';
import '@/launcher/notifications/presetSection';
import '@/launcher/motion/presetSection';
import '@/launcher/lite/presetSection';
import '@/launcher/profiles/presetSection';

function currentAccountKey(): string {
  const pseudo = useLauncherStore.getState().profile?.pseudo ?? 'device';
  return accountPreferenceKey(pseudo) || 'device';
}

function sanitizeCustomization(raw: unknown): UiCustomization {
  const value = isPlainObject(raw) ? raw : {};
  const stringOrNull = (input: unknown) => (typeof input === 'string' ? input : null);
  const numberOrNull = (input: unknown) =>
    typeof input === 'number' && Number.isFinite(input) ? input : null;
  let backgrounds: Record<string, string> | null = null;
  if (isPlainObject(value.backgrounds)) {
    const entries = Object.entries(value.backgrounds).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' && BACKGROUND_IDS.has(entry[1]),
    );
    backgrounds = entries.length > 0 ? Object.fromEntries(entries) : null;
  }
  return {
    accent: stringOrNull(value.accent),
    canvas: stringOrNull(value.canvas),
    borderColor: stringOrNull(value.borderColor),
    borderWidth: numberOrNull(value.borderWidth),
    radius: numberOrNull(value.radius),
    spacing: numberOrNull(value.spacing),
    backgrounds,
  };
}

registerPresetSection({
  id: 'theme',
  label: 'Thème et couleurs',
  description: 'Thème de base, accent, canvas, bordures et rayons.',
  capture: () => {
    const state = useThemeStore.getState();
    return { themeId: state.themeId, customization: state.customization };
  },
  validate: (value) => {
    if (!isPlainObject(value)) return 'Section thème invalide.';
    if (typeof value.themeId !== 'string') return 'Thème de base manquant.';
    return null;
  },
  checkComponents: (value) => {
    const themeId = isPlainObject(value) ? value.themeId : null;
    if (typeof themeId !== 'string' || !LIQUID_GLASS_THEMES[themeId]) {
      return [{ section: 'theme', item: String(themeId ?? 'inconnu'), reason: 'Thème de base absent de ce launcher' }];
    }
    return [];
  },
  apply: (value) => {
    if (!isPlainObject(value) || typeof value.themeId !== 'string') return;
    if (!LIQUID_GLASS_THEMES[value.themeId]) return;
    useThemeStore
      .getState()
      .applyThemeSelection(value.themeId, sanitizeCustomization(value.customization));
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const theme = LIQUID_GLASS_THEMES[String(value.themeId)];
    const customization = isPlainObject(value.customization) ? value.customization : {};
    const lines = [`Thème : ${theme?.name ?? String(value.themeId)}`];
    if (typeof customization.accent === 'string') lines.push(`Accent : ${customization.accent}`);
    if (typeof customization.canvas === 'string') lines.push(`Fond : ${customization.canvas}`);
    return lines;
  },
});

registerPresetSection({
  id: 'backgrounds',
  label: 'Fonds animés',
  description: 'Fond choisi pour chaque page (accueil, bibliothèque, réglages…).',
  capture: () => useThemeStore.getState().customization.backgrounds ?? {},
  validate: (value) => (isPlainObject(value) ? null : 'Section des fonds invalide.'),
  checkComponents: (value) => {
    if (!isPlainObject(value)) return [];
    return Object.entries(value)
      .filter(([, id]) => typeof id !== 'string' || !BACKGROUND_IDS.has(id))
      .map(([page, id]) => ({
        section: 'backgrounds',
        item: `${page}: ${String(id)}`,
        reason: 'Fond animé absent de ce launcher',
      }));
  },
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const valid = Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === 'string' && BACKGROUND_IDS.has(entry[1]),
      ),
    );
    useThemeStore.getState().customizeUi({ backgrounds: valid });
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    return Object.entries(value).map(([page, id]) => `${page} → ${String(id)}`);
  },
});

registerPresetSection({
  id: 'libraryLayout',
  label: 'Organisation de la bibliothèque',
  description: 'Dispositions enregistrées, ordre, épinglés, masqués et informations affichées.',
  capture: () => {
    const state = useLibraryLayoutStore.getState();
    return { layouts: state.layouts, activeLayoutId: state.activeLayoutId };
  },
  validate: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.layouts)) return 'Dispositions invalides.';
    return null;
  },
  apply: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.layouts)) return;
    const layouts = value.layouts
      .map(sanitizeLayout)
      .filter((layout): layout is LibraryLayout => layout !== null);
    if (layouts.length === 0) return;
    const activeLayoutId =
      typeof value.activeLayoutId === 'string' && layouts.some((layout) => layout.id === value.activeLayoutId)
        ? value.activeLayoutId
        : layouts[0].id;
    useLibraryLayoutStore.setState({ layouts, activeLayoutId });
  },
  summarize: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.layouts)) return [];
    const names = value.layouts
      .map((layout) => (isPlainObject(layout) && typeof layout.name === 'string' ? layout.name : null))
      .filter(Boolean);
    return [`${value.layouts.length} disposition(s) : ${names.join(', ')}`];
  },
});

registerPresetSection({
  id: 'display',
  label: 'Affichage et confort',
  description: 'Densité, mini-mode, contraste, échelle du texte, coins arrondis et fond réactif.',
  capture: () => {
    const { library, appearance, accessibility } = usePreferencesStore.getState().preferences;
    return {
      library: {
        density: library.density,
        favoritesFirst: library.favoritesFirst,
        showPlatform: library.showPlatform,
        showPlaytime: library.showPlaytime,
        pageSize: library.pageSize,
      },
      appearance: {
        miniMode: appearance.miniMode,
        highContrast: appearance.highContrast,
        roundedCorners: appearance.roundedCorners,
        backgroundIntensity: appearance.backgroundIntensity,
        reactiveBackground: appearance.reactiveBackground,
      },
      accessibility: {
        textScale: accessibility.textScale,
        largeHitAreas: accessibility.largeHitAreas,
        underlineLinks: accessibility.underlineLinks,
      },
    };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section affichage invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const store = usePreferencesStore.getState();
    const pick = <T extends Record<string, unknown>>(raw: unknown, allowed: Record<string, 'string' | 'number' | 'boolean'>): Partial<T> => {
      if (!isPlainObject(raw)) return {};
      const result: Record<string, unknown> = {};
      for (const [key, type] of Object.entries(allowed)) {
        if (typeof raw[key] === type) result[key] = raw[key];
      }
      return result as Partial<T>;
    };
    const library = pick(value.library, {
      density: 'string',
      favoritesFirst: 'boolean',
      showPlatform: 'boolean',
      showPlaytime: 'boolean',
      pageSize: 'number',
    });
    if (typeof library.density === 'string' && !['compact', 'comfortable', 'spacious'].includes(library.density)) {
      delete library.density;
    }
    if (typeof library.pageSize === 'number') {
      library.pageSize = Math.min(200, Math.max(8, Math.round(library.pageSize)));
    }
    const appearance = pick(value.appearance, {
      miniMode: 'boolean',
      highContrast: 'boolean',
      roundedCorners: 'boolean',
      backgroundIntensity: 'number',
      reactiveBackground: 'boolean',
    });
    if (typeof appearance.backgroundIntensity === 'number') {
      appearance.backgroundIntensity = Math.min(100, Math.max(0, appearance.backgroundIntensity));
    }
    const accessibility = pick(value.accessibility, {
      textScale: 'number',
      largeHitAreas: 'boolean',
      underlineLinks: 'boolean',
    });
    if (typeof accessibility.textScale === 'number') {
      accessibility.textScale = Math.min(1.35, Math.max(0.85, accessibility.textScale));
    }
    if (Object.keys(library).length > 0) store.update('library', library);
    if (Object.keys(appearance).length > 0) store.update('appearance', appearance);
    if (Object.keys(accessibility).length > 0) store.update('accessibility', accessibility);
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const lines: string[] = [];
    const library = isPlainObject(value.library) ? value.library : {};
    const appearance = isPlainObject(value.appearance) ? value.appearance : {};
    const accessibility = isPlainObject(value.accessibility) ? value.accessibility : {};
    if (typeof library.density === 'string') lines.push(`Densité : ${library.density}`);
    if (typeof appearance.miniMode === 'boolean') lines.push(`Mini-mode : ${appearance.miniMode ? 'oui' : 'non'}`);
    if (typeof appearance.highContrast === 'boolean') lines.push(`Contraste élevé : ${appearance.highContrast ? 'oui' : 'non'}`);
    if (typeof accessibility.textScale === 'number') lines.push(`Échelle du texte : ${accessibility.textScale}`);
    return lines;
  },
});

registerPresetSection({
  id: 'animations',
  label: 'Animations',
  description: 'Vitesse des animations et effet gélatine des éléments.',
  capture: () => {
    const preferences = usePreferencesStore.getState().preferences;
    const customizer = useCustomizerStore.getState();
    return {
      animationSpeed: preferences.appearance.animationSpeed,
      jellyEnabled: customizer.jellyEnabled,
      jellyIntensity: customizer.jellyIntensity,
      jellySpeed: customizer.jellySpeed,
    };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section animations invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const preferences = usePreferencesStore.getState();
    if (typeof value.animationSpeed === 'number' && Number.isFinite(value.animationSpeed)) {
      preferences.update('appearance', {
        animationSpeed: Math.min(3, Math.max(0.25, value.animationSpeed)),
      });
    }
    const customizer = useCustomizerStore.getState();
    if (typeof value.jellyEnabled === 'boolean') customizer.setJellyEnabled(value.jellyEnabled);
    if (typeof value.jellyIntensity === 'number') customizer.setJellyIntensity(value.jellyIntensity);
    if (typeof value.jellySpeed === 'number') customizer.setJellySpeed(value.jellySpeed);
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const lines: string[] = [];
    if (typeof value.animationSpeed === 'number') lines.push(`Vitesse : ×${value.animationSpeed}`);
    if (typeof value.jellyEnabled === 'boolean') lines.push(`Effet gélatine : ${value.jellyEnabled ? 'oui' : 'non'}`);
    return lines;
  },
});

registerPresetSection({
  id: 'navigation',
  label: 'Navigation et lancement',
  description: 'Navigation compacte, lancement rapide et vue de bibliothèque.',
  capture: () => {
    const preferences = usePreferencesStore.getState().preferences;
    const account = useAccountPreferencesStore.getState().byAccount[currentAccountKey()];
    return {
      compactNavigation: account?.compactNavigation === true,
      quickLaunch: preferences.launch.quickLaunch,
      libraryView: preferences.library.view,
    };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section navigation invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    if (typeof value.compactNavigation === 'boolean') {
      useAccountPreferencesStore
        .getState()
        .update(currentAccountKey(), { compactNavigation: value.compactNavigation });
    }
    const preferences = usePreferencesStore.getState();
    if (typeof value.quickLaunch === 'boolean') {
      preferences.update('launch', { quickLaunch: value.quickLaunch });
    }
    if (value.libraryView === 'grid' || value.libraryView === 'list') {
      preferences.update('library', { view: value.libraryView });
    }
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const lines: string[] = [];
    if (typeof value.compactNavigation === 'boolean') lines.push(`Navigation compacte : ${value.compactNavigation ? 'oui' : 'non'}`);
    if (typeof value.quickLaunch === 'boolean') lines.push(`Lancement rapide : ${value.quickLaunch ? 'oui' : 'non'}`);
    return lines;
  },
});

// Garantit qu'une disposition par défaut existe si le stockage est vide.
export function ensureDefaultLayout(): void {
  if (useLibraryLayoutStore.getState().layouts.length === 0) {
    const layout = defaultLayout();
    useLibraryLayoutStore.setState({ layouts: [layout], activeLayoutId: layout.id });
  }
}
