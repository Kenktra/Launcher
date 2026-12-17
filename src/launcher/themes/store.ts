import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_UI_CUSTOMIZATION,
  applyLiquidGlassThemeToDom,
  useThemeStore,
  type UiCustomization,
} from '@/stores/themeStore';
import { BACKGROUND_PAGES } from '@/launcher/backgrounds/catalog';
import { rgbaFromHex } from './color';
import { checkThemeContrast } from './contrast';
import {
  MAX_OWN_THEMES,
  OWN_THEMES_STORAGE_KEY,
  THEME_FONTS,
  THEME_ID_PREFIX,
  buildThemeDefinition,
  normalizeOwnTheme,
  normalizeThemeStyle,
  shadowSoft,
  shadowStrong,
  type CustomThemeStyle,
  type OwnTheme,
} from './types';
import './themes.css';

const EXTRA_ATTRIBUTES = [
  'data-theme-button',
  'data-theme-widget',
  'data-theme-notification',
  'data-theme-icons',
  'data-theme-animation',
];

/** Variables et attributs complémentaires (matière, formes, icônes, animations). */
export function applyThemeExtras(style: CustomThemeStyle): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--glass-blur', `${style.blur}px`);
  root.style.setProperty('--glass-blur-heavy', `${Math.round(style.blur * 1.35)}px`);
  root.style.setProperty('--glass-blur-light', `${Math.max(4, Math.round(style.blur * 0.65))}px`);
  root.style.setProperty(
    '--glass-alpha-scale',
    (0.35 + ((100 - style.translucency) / 100) * 0.55).toFixed(2),
  );
  root.style.setProperty('--shadow-soft', shadowSoft(style.shadow));
  root.style.setProperty('--shadow-strong', shadowStrong(style.shadow));
  root.style.setProperty('--ui-border-width', `${style.borderWidth}px`);
  root.style.setProperty(
    '--ui-border-color',
    rgbaFromHex(style.textPrimary, 0.14 + style.borderWidth * 0.05),
  );
  if (style.borderWidth > 0) root.setAttribute('data-ui-border', 'true');
  else root.removeAttribute('data-ui-border');
  root.style.setProperty('--ui-radius', `${style.radius}px`);
  root.setAttribute('data-ui-radius', 'true');
  root.style.setProperty('--radius-card', `${style.radius}px`);
  root.style.setProperty('--radius-control', `${Math.round(style.radius * 0.7)}px`);
  root.style.setProperty('--font-sans', THEME_FONTS[style.fontFamily].stack);
  root.setAttribute('data-theme-button', style.buttonStyle);
  root.setAttribute('data-theme-widget', style.widgetStyle);
  root.setAttribute('data-theme-notification', style.notificationStyle);
  root.setAttribute('data-theme-icons', style.iconStyle);
  root.setAttribute('data-theme-animation', style.animation);
}

export function clearThemeExtras(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const attribute of EXTRA_ATTRIBUTES) root.removeAttribute(attribute);
}

function customBackgrounds(backgroundId: string): Record<string, string> {
  return Object.fromEntries(BACKGROUND_PAGES.map((page) => [page.key, backgroundId]));
}

/** Applique un thème personnel au launcher (couleurs, fond animé, matière, formes). */
export function applyOwnTheme(themeId: string): boolean {
  const own = useOwnThemeStore.getState();
  const theme = own.themes.find((entry) => entry.id === themeId);
  if (!theme) return false;
  const definition = buildThemeDefinition(theme);
  const themeStore = useThemeStore.getState();
  const customization: UiCustomization = {
    ...DEFAULT_UI_CUSTOMIZATION,
    backgrounds: customBackgrounds(theme.style.backgroundId),
  };
  const availableThemes = themeStore.availableThemes.some((entry) => entry.id === definition.id)
    ? themeStore.availableThemes.map((entry) => (entry.id === definition.id ? definition : entry))
    : [...themeStore.availableThemes, definition];
  useThemeStore.setState({
    themeId: definition.id,
    activeTheme: definition,
    availableThemes,
    customization,
    hasCustomization: true,
    customAccentHex: definition.accentPrimary,
  });
  applyLiquidGlassThemeToDom(definition.id, themeStore.glassMaterial, definition, customization);
  applyThemeExtras(theme.style);
  if (own.activeThemeId !== theme.id) useOwnThemeStore.setState({ activeThemeId: theme.id });
  return true;
}

/** Aperçu temps réel : applique un brouillon au DOM sans l'enregistrer. */
export function applyThemeStylePreview(
  style: CustomThemeStyle,
  meta: { name?: string; description?: string } = {},
): void {
  const definition = buildThemeDefinition({
    id: 'preview',
    name: meta.name?.trim() || 'Aperçu',
    description: meta.description ?? '',
    style,
  });
  applyLiquidGlassThemeToDom(
    definition.id,
    useThemeStore.getState().glassMaterial,
    definition,
    DEFAULT_UI_CUSTOMIZATION,
  );
  applyThemeExtras(style);
}

/** Restaure le thème réellement enregistré (après un aperçu ou au démarrage). */
export function restoreSavedThemeDom(): void {
  if (typeof document === 'undefined') return;
  const own = useOwnThemeStore.getState();
  const active = own.activeThemeId
    ? own.themes.find((entry) => entry.id === own.activeThemeId)
    : undefined;
  if (active) {
    applyOwnTheme(active.id);
    return;
  }
  clearThemeExtras();
  useThemeStore.getState().syncCssVariables();
}

function uniqueName(themes: OwnTheme[], requested: string, ignoreId?: string): string {
  let candidate = requested.trim().slice(0, 60) || 'Mon thème';
  let suffix = 2;
  while (
    themes.some(
      (theme) =>
        theme.id !== ignoreId && theme.name.toLowerCase() === candidate.toLowerCase(),
    )
  ) {
    candidate = `${requested.trim().slice(0, 54)} ${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export function downloadThemeJson(theme: OwnTheme): boolean {
  try {
    if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const blob = new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${theme.name.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'theme'}.onyx-theme.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

interface OwnThemeStoreState {
  themes: OwnTheme[];
  activeThemeId: string | null;
  saveTheme: (input: {
    id?: string;
    name: string;
    description?: string;
    author?: string;
    style: CustomThemeStyle;
  }) => { ok: boolean; id?: string; error?: string };
  deleteTheme: (id: string) => boolean;
  duplicateTheme: (id: string) => string | null;
  applyTheme: (id: string) => boolean;
  deactivateTheme: () => void;
}

export const useOwnThemeStore = create<OwnThemeStoreState>()(
  persist(
    (set, get) => ({
      themes: [],
      activeThemeId: null,

      saveTheme: (input) => {
        const name = input.name.trim().slice(0, 60);
        if (!name) return { ok: false, error: 'Donne un nom à ton thème.' };
        const style = normalizeThemeStyle(input.style);
        const report = checkThemeContrast(style);
        if (!report.ok) {
          return {
            ok: false,
            error: `Contraste insuffisant : ${report.issues[0]?.message ?? 'corrige les couleurs.'}`,
          };
        }
        const themes = get().themes;
        const duplicate = themes.find(
          (theme) => theme.id !== input.id && theme.name.toLowerCase() === name.toLowerCase(),
        );
        if (duplicate) return { ok: false, error: 'Un thème porte déjà ce nom.' };
        const now = new Date().toISOString();
        const existing = input.id ? themes.find((theme) => theme.id === input.id) : undefined;
        if (existing) {
          const updated: OwnTheme = {
            ...existing,
            name,
            description: (input.description ?? '').trim().slice(0, 300),
            author: (input.author ?? existing.author).trim().slice(0, 60) || 'Boss',
            updatedAt: now,
            style,
          };
          set({ themes: themes.map((theme) => (theme.id === updated.id ? updated : theme)) });
          if (get().activeThemeId === updated.id) applyOwnTheme(updated.id);
          return { ok: true, id: updated.id };
        }
        if (themes.length >= MAX_OWN_THEMES) {
          return { ok: false, error: `Limite de ${MAX_OWN_THEMES} thèmes personnels atteinte.` };
        }
        const id = `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const created: OwnTheme = {
          id,
          name,
          description: (input.description ?? '').trim().slice(0, 300),
          author: (input.author ?? 'Boss').trim().slice(0, 60) || 'Boss',
          createdAt: now,
          updatedAt: now,
          style,
        };
        set({ themes: [...themes, created] });
        if (get().activeThemeId === id) applyOwnTheme(id);
        return { ok: true, id };
      },

      deleteTheme: (id) => {
        const state = get();
        if (!state.themes.some((theme) => theme.id === id)) return false;
        const wasActive = state.activeThemeId === id;
        set({
          themes: state.themes.filter((theme) => theme.id !== id),
          activeThemeId: wasActive ? null : state.activeThemeId,
        });
        if (wasActive) {
          clearThemeExtras();
          useThemeStore.getState().setThemeId('neutral-gray');
        }
        return true;
      },

      duplicateTheme: (id) => {
        const state = get();
        const source = state.themes.find((theme) => theme.id === id);
        if (!source) return null;
        if (state.themes.length >= MAX_OWN_THEMES) return null;
        const now = new Date().toISOString();
        const copy: OwnTheme = {
          ...source,
          id: `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: uniqueName(state.themes, `${source.name} (copie)`),
          createdAt: now,
          updatedAt: now,
          style: { ...source.style },
        };
        set({ themes: [...state.themes, copy] });
        return copy.id;
      },

      applyTheme: (id) => applyOwnTheme(id),

      deactivateTheme: () => {
        if (get().activeThemeId !== null) set({ activeThemeId: null });
        clearThemeExtras();
        useThemeStore.getState().setThemeId('neutral-gray');
      },
    }),
    {
      name: OWN_THEMES_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ themes: state.themes, activeThemeId: state.activeThemeId }),
      merge: (persisted, current) => {
        const raw = persisted as { themes?: unknown; activeThemeId?: unknown } | undefined;
        const seen = new Set<string>();
        const themes: OwnTheme[] = [];
        if (Array.isArray(raw?.themes)) {
          for (const entry of raw.themes) {
            const theme = normalizeOwnTheme(entry);
            if (!theme || seen.has(theme.id)) continue;
            seen.add(theme.id);
            themes.push(theme);
            if (themes.length >= MAX_OWN_THEMES) break;
          }
        }
        const activeThemeId =
          typeof raw?.activeThemeId === 'string' && themes.some((theme) => theme.id === raw.activeThemeId)
            ? raw.activeThemeId
            : null;
        return { ...current, themes, activeThemeId };
      },
    },
  ),
);

export { THEME_ID_PREFIX };
