import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_UI_CUSTOMIZATION,
  hasUiCustomization,
  useThemeStore,
  type UiCustomization,
} from '@/stores/themeStore';
import { useToastStore } from '@/stores/toastStore';
import { BACKGROUND_PAGES } from '../backgrounds/catalog';
import { useOwnThemeStore } from '../themes/store';

export type BorderStyle = 'none' | 'solid' | 'dashed' | 'dotted' | 'double';
export type ShadowPreset = 'none' | 'soft' | 'strong';

export interface ElementStyle {
  backgroundColor: string | null;
  textColor: string | null;
  iconColor: string | null;
  width: number | null;
  height: number | null;
  fontSize: number | null;
  padding: number | null;
  borderStyle: BorderStyle | null;
  borderWidth: number | null;
  borderColor: string | null;
  borderRadius: number | null;
  shadow: ShadowPreset | null;
  opacity: number | null;
  offsetX: number | null;
  offsetY: number | null;
  zIndex: number | null;
  text: string | null;
  hoverAnimation: string | null;
  hoverDuration: number | null;
  hoverIntensity: number | null;
  hoverDelay: number | null;
  clickAnimation: string | null;
  clickDuration: number | null;
  clickIntensity: number | null;
  clickDelay: number | null;
}

export type ElementOverride = Partial<ElementStyle>;
export type Overrides = Record<string, ElementOverride>;

export interface CustomTheme {
  id: string;
  name: string;
  baseThemeId: string;
  createdAt: string;
  ui: UiCustomization;
  overrides: Overrides;
}

export interface AccountThemeState {
  initialized: boolean;
  selectedThemeId: string;
  ui: UiCustomization;
  baseUi?: Record<string, UiCustomization>;
  customThemes: CustomTheme[];
  baseOverrides: Record<string, Overrides>;
}

interface CustomizerState {
  activeAccount: string;
  accounts: Record<string, AccountThemeState>;
  editing: boolean;
  draft: Overrides | null;
  undoStack: Overrides[];
  redoStack: Overrides[];
  selectedKey: string | null;
  /** L’effet gélatine est désactivé par défaut ; il reste réactivable. */
  jellyEnabled: boolean;
  jellyIntensity: number;
  jellySpeed: number;
  /** Le thème et le fond DedSec sont cachés jusqu’au code secret. */
  dedsecUnlocked: boolean;
  unlockDedsec: () => void;
  setJellyEnabled: (value: boolean) => void;
  setJellyIntensity: (value: number) => void;
  setJellySpeed: (value: number) => void;
  syncAccount: (accountKey: string, fallbackThemeId: string) => void;
  startEditing: () => void;
  cancelEditing: () => void;
  saveEditing: (mode: 'update' | 'create', name?: string) => boolean;
  selectElement: (key: string | null) => void;
  updateElement: (key: string, patch: ElementOverride, options?: { history?: boolean }) => void;
  resetElement: (key: string) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  selectTheme: (themeId: string) => void;
  duplicateTheme: (themeId: string, name?: string) => string | null;
  resetTheme: (themeId: string) => void;
  hasThemeOverrides: (themeId: string) => boolean;
  isThemeModified: (themeId: string) => boolean;
  activeThemeOverrides: () => Overrides;
}

function cloneOverrides(overrides: Overrides): Overrides {
  return JSON.parse(JSON.stringify(overrides)) as Overrides;
}

function isEmptyOverride(style: ElementOverride): boolean {
  return Object.keys(style).length === 0;
}

function sanitizeAccounts(value: unknown): Record<string, AccountThemeState> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const accounts: Record<string, AccountThemeState> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const candidate = raw as Partial<AccountThemeState>;
    const selectedThemeId =
      typeof candidate.selectedThemeId === 'string' ? candidate.selectedThemeId : 'neutral-gray';
    const ui = {
      ...DEFAULT_UI_CUSTOMIZATION,
      ...(candidate.ui && typeof candidate.ui === 'object' ? candidate.ui : {}),
    };
    const customThemes = Array.isArray(candidate.customThemes)
      ? candidate.customThemes.filter(
          (theme): theme is CustomTheme =>
            Boolean(theme) && typeof theme === 'object' && typeof theme.id === 'string',
        )
      : [];
    const baseOverrides =
      candidate.baseOverrides &&
      typeof candidate.baseOverrides === 'object' &&
      !Array.isArray(candidate.baseOverrides)
        ? candidate.baseOverrides
        : {};
    const baseUi =
      candidate.baseUi && typeof candidate.baseUi === 'object' && !Array.isArray(candidate.baseUi)
        ? candidate.baseUi
        : undefined;
    accounts[key] = {
      initialized: candidate.initialized !== false,
      selectedThemeId,
      ui,
      ...(baseUi ? { baseUi } : {}),
      customThemes,
      baseOverrides,
    };
  }
  return accounts;
}

function defaultAccount(themeId: string, ui: UiCustomization): AccountThemeState {
  return {
    initialized: true,
    selectedThemeId: themeId,
    ui,
    baseUi: { [themeId]: ui },
    customThemes: [],
    baseOverrides: {},
  };
}

/**
 * Le thème DedSec installe son fond signature sur les pages qui n’ont pas
 * encore de choix explicite. Les pages déjà personnalisées sont conservées.
 */
function applyDedsecBackdrop(baseThemeId: string): void {
  if (baseThemeId !== 'dedsec') return;
  const themeStore = useThemeStore.getState();
  const current = themeStore.customization.backgrounds ?? {};
  if (BACKGROUND_PAGES.every((page) => Boolean(current[page.key]))) return;
  const backgrounds = { ...current };
  for (const page of BACKGROUND_PAGES) {
    if (!backgrounds[page.key]) backgrounds[page.key] = 'dedsec';
  }
  themeStore.customizeUi({ backgrounds });
}

function applyAccountTheme(account: AccountThemeState): void {
  // Un thème personnel de l'éditeur de thèmes reste prioritaire : la
  // synchronisation du compte ne doit pas l'écraser au démarrage.
  if (useOwnThemeStore.getState().activeThemeId) return;
  const custom = account.customThemes.find((theme) => theme.id === account.selectedThemeId);
  const themeStore = useThemeStore.getState();
  if (custom) {
    themeStore.applyThemeSelection(custom.baseThemeId, custom.ui ?? DEFAULT_UI_CUSTOMIZATION);
    return;
  }
  const exists = themeStore.availableThemes.some((theme) => theme.id === account.selectedThemeId);
  const themeId = exists ? account.selectedThemeId : 'neutral-gray';
  themeStore.applyThemeSelection(
    themeId,
    account.baseUi?.[themeId] ?? account.ui ?? DEFAULT_UI_CUSTOMIZATION,
  );
}

export const useCustomizerStore = create<CustomizerState>()(
  persist(
    (set, get) => ({
      activeAccount: 'device',
      accounts: {},
      editing: false,
      draft: null,
      undoStack: [],
      redoStack: [],
      selectedKey: null,
      jellyEnabled: false,
      jellyIntensity: 85,
      jellySpeed: 1,
      dedsecUnlocked: false,

      unlockDedsec: () => {
        if (get().dedsecUnlocked) return;
        set({ dedsecUnlocked: true });
      },

      setJellyEnabled: (value) => set({ jellyEnabled: Boolean(value) }),

      setJellyIntensity: (value) => {
        const intensity = Number.isFinite(value) ? Math.round(value) : 85;
        set({ jellyIntensity: Math.min(100, Math.max(0, intensity)) });
      },

      setJellySpeed: (value) => {
        const speed = Number.isFinite(value) ? Math.round(value * 10) / 10 : 1;
        set({ jellySpeed: Math.min(2, Math.max(0.5, speed)) });
      },

      syncAccount: (accountKey, fallbackThemeId) => {
        const state = get();
        const existing = state.accounts[accountKey];
        const themeStore = useThemeStore.getState();
        const fallback = themeStore.availableThemes.some((theme) => theme.id === fallbackThemeId)
          ? fallbackThemeId
          : themeStore.themeId;
        const isFirstAccount = Object.keys(state.accounts).length === 0;
        const seedUi = isFirstAccount ? themeStore.customization : DEFAULT_UI_CUSTOMIZATION;
        const account = existing ?? defaultAccount(fallback, seedUi);

        if (!existing) {
          set({
            activeAccount: accountKey,
            accounts: { ...state.accounts, [accountKey]: account },
            editing: false,
            draft: null,
            undoStack: [],
            redoStack: [],
            selectedKey: null,
          });
        } else if (state.activeAccount !== accountKey) {
          set({
            activeAccount: accountKey,
            editing: false,
            draft: null,
            undoStack: [],
            redoStack: [],
            selectedKey: null,
          });
        }
        applyAccountTheme(account);
      },

      startEditing: () => {
        if (get().editing) return;
        set({
          editing: true,
          draft: cloneOverrides(get().activeThemeOverrides()),
          undoStack: [],
          redoStack: [],
          selectedKey: null,
        });
      },

      cancelEditing: () => {
        set({ editing: false, draft: null, undoStack: [], redoStack: [], selectedKey: null });
      },

      saveEditing: (mode, name) => {
        const state = get();
        if (!state.editing || !state.draft) return false;
        const account = state.accounts[state.activeAccount];
        if (!account) return false;

        const customIndex = account.customThemes.findIndex(
          (theme) => theme.id === account.selectedThemeId,
        );
        const activeCustom = customIndex >= 0 ? account.customThemes[customIndex] : null;
        let nextAccount: AccountThemeState;

        if (mode === 'create') {
          const cleanName = (name ?? '').trim();
          if (!cleanName) return false;
          if (
            account.customThemes.some(
              (theme) => theme.name.toLowerCase() === cleanName.toLowerCase(),
            )
          ) {
            return false;
          }
          const id = `custom-${Date.now().toString(36)}`;
          const newTheme: CustomTheme = {
            id,
            name: cleanName,
            baseThemeId: activeCustom?.baseThemeId ?? account.selectedThemeId,
            createdAt: new Date().toISOString(),
            ui: account.ui ?? DEFAULT_UI_CUSTOMIZATION,
            overrides: cloneOverrides(state.draft),
          };
          nextAccount = {
            ...account,
            customThemes: [...account.customThemes, newTheme],
            selectedThemeId: id,
          };
          useThemeStore
            .getState()
            .applyThemeSelection(newTheme.baseThemeId, newTheme.ui ?? DEFAULT_UI_CUSTOMIZATION);
        } else if (activeCustom) {
          const customThemes = [...account.customThemes];
          customThemes[customIndex] = {
            ...activeCustom,
            ui: account.ui ?? DEFAULT_UI_CUSTOMIZATION,
            overrides: cloneOverrides(state.draft),
          };
          nextAccount = { ...account, customThemes };
        } else {
          nextAccount = {
            ...account,
            baseUi: {
              ...(account.baseUi ?? {}),
              [account.selectedThemeId]: account.ui ?? DEFAULT_UI_CUSTOMIZATION,
            },
            baseOverrides: {
              ...account.baseOverrides,
              [account.selectedThemeId]: cloneOverrides(state.draft),
            },
          };
        }

        set({
          accounts: { ...state.accounts, [state.activeAccount]: nextAccount },
          editing: false,
          draft: null,
          undoStack: [],
          redoStack: [],
          selectedKey: null,
        });
        useToastStore.getState().pushToast({
          tone: 'success',
          title: mode === 'create' ? 'Nouveau thème créé' : 'Thème enregistré',
          description:
            mode === 'create'
              ? `${(name ?? '').trim()} est disponible dans les réglages d’apparence.`
              : 'Les modifications sont conservées pour ce compte local.',
        });
        return true;
      },

      selectElement: (selectedKey) => set({ selectedKey }),

      updateElement: (key, patch, options) => {
        const state = get();
        if (!state.draft) return;
        if (options?.history !== false) {
          get().pushHistory();
        }
        const current: ElementOverride = { ...(state.draft[key] ?? {}), ...patch };
        for (const field of Object.keys(current) as (keyof ElementStyle)[]) {
          if (current[field] === null || current[field] === undefined) delete current[field];
        }
        const draft = { ...state.draft };
        if (isEmptyOverride(current)) delete draft[key];
        else draft[key] = current;
        set({ draft, redoStack: [] });
      },

      resetElement: (key) => {
        const state = get();
        if (!state.draft || !state.draft[key]) return;
        get().pushHistory();
        const draft = { ...state.draft };
        delete draft[key];
        set({ draft, redoStack: [] });
      },

      pushHistory: () => {
        const state = get();
        if (!state.draft) return;
        set({
          undoStack: [...state.undoStack.slice(-79), cloneOverrides(state.draft)],
          redoStack: [],
        });
      },

      undo: () => {
        const state = get();
        if (!state.draft || state.undoStack.length === 0) return;
        const previous = state.undoStack[state.undoStack.length - 1];
        set({
          draft: cloneOverrides(previous),
          undoStack: state.undoStack.slice(0, -1),
          redoStack: [cloneOverrides(state.draft), ...state.redoStack].slice(0, 80),
        });
      },

      redo: () => {
        const state = get();
        if (!state.draft || state.redoStack.length === 0) return;
        const next = state.redoStack[0];
        set({
          draft: cloneOverrides(next),
          undoStack: [...state.undoStack, cloneOverrides(state.draft)].slice(-80),
          redoStack: state.redoStack.slice(1),
        });
      },

      selectTheme: (themeId) => {
        const state = get();
        const account = state.accounts[state.activeAccount];
        if (!account) return;
        const baseUi = { ...(account.baseUi ?? {}) };
        const outgoingCustom = account.customThemes.find(
          (theme) => theme.id === account.selectedThemeId,
        );
        if (!outgoingCustom && account.selectedThemeId) {
          baseUi[account.selectedThemeId] = account.ui;
        }
        const custom = account.customThemes.find((theme) => theme.id === themeId);
        const ui = custom
          ? custom.ui ?? DEFAULT_UI_CUSTOMIZATION
          : baseUi[themeId] ?? DEFAULT_UI_CUSTOMIZATION;
        const nextAccount: AccountThemeState = {
          ...account,
          selectedThemeId: themeId,
          ui,
          baseUi,
        };
        set({
          accounts: { ...state.accounts, [state.activeAccount]: nextAccount },
          editing: false,
          draft: null,
          undoStack: [],
          redoStack: [],
          selectedKey: null,
        });
        useThemeStore
          .getState()
          .applyThemeSelection(custom ? custom.baseThemeId : themeId, ui);
        applyDedsecBackdrop(custom ? custom.baseThemeId : themeId);
      },

      duplicateTheme: (themeId, name) => {
        const state = get();
        const account = state.accounts[state.activeAccount];
        if (!account) return null;

        const sourceCustom = account.customThemes.find((theme) => theme.id === themeId);
        const sourceTheme = useThemeStore
          .getState()
          .availableThemes.find((theme) => theme.id === themeId);
        const baseThemeId = sourceCustom?.baseThemeId ?? (sourceTheme ? themeId : account.selectedThemeId);
        const baseUi =
          sourceCustom?.ui ??
          account.baseUi?.[themeId] ??
          (account.selectedThemeId === themeId ? account.ui : DEFAULT_UI_CUSTOMIZATION) ??
          DEFAULT_UI_CUSTOMIZATION;
        const sourceName = sourceCustom?.name ?? sourceTheme?.name ?? 'Thème';
        const requested = (name ?? `${sourceName} (copie)`).trim() || `${sourceName} (copie)`;
        let uniqueName = requested;
        let suffix = 2;
        while (
          account.customThemes.some(
            (theme) => theme.name.toLowerCase() === uniqueName.toLowerCase(),
          )
        ) {
          uniqueName = `${requested} ${suffix}`;
          suffix += 1;
        }

        const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const duplicate: CustomTheme = {
          id,
          name: uniqueName,
          baseThemeId,
          createdAt: new Date().toISOString(),
          ui: baseUi,
          overrides: cloneOverrides(
            sourceCustom?.overrides ?? account.baseOverrides[themeId] ?? {},
          ),
        };
        const nextAccount: AccountThemeState = {
          ...account,
          selectedThemeId: id,
          ui: baseUi,
          customThemes: [...account.customThemes, duplicate],
        };
        set({
          accounts: { ...state.accounts, [state.activeAccount]: nextAccount },
          editing: false,
          draft: null,
          undoStack: [],
          redoStack: [],
          selectedKey: null,
        });
        useThemeStore.getState().applyThemeSelection(baseThemeId, baseUi);
        useToastStore.getState().pushToast({
          tone: 'success',
          title: 'Thème dupliqué',
          description: `${uniqueName} est maintenant sélectionné pour ce compte local.`,
        });
        return id;
      },

      resetTheme: (themeId) => {
        const state = get();
        const account = state.accounts[state.activeAccount];
        if (!account) return;
        const baseOverrides = { ...account.baseOverrides };
        delete baseOverrides[themeId];
        const baseUi = { ...(account.baseUi ?? {}) };
        delete baseUi[themeId];
        const active = account.selectedThemeId === themeId;
        const nextAccount: AccountThemeState = {
          ...account,
          baseOverrides,
          baseUi,
          ui: active ? DEFAULT_UI_CUSTOMIZATION : account.ui,
        };
        set({ accounts: { ...state.accounts, [state.activeAccount]: nextAccount } });
        if (active) {
          useThemeStore.getState().applyThemeSelection(themeId, DEFAULT_UI_CUSTOMIZATION);
        }
        useToastStore.getState().pushToast({
          tone: 'info',
          title: 'Retour au style de base',
          description: 'Les couleurs et la disposition de ce thème sont réinitialisées.',
        });
      },

      hasThemeOverrides: (themeId) => {
        const account = get().accounts[get().activeAccount];
        if (!account) return false;
        return Object.keys(account.baseOverrides[themeId] ?? {}).length > 0;
      },

      isThemeModified: (themeId) => {
        const account = get().accounts[get().activeAccount];
        if (!account) return false;
        if (account.customThemes.some((theme) => theme.id === themeId)) return false;
        const ui =
          account.baseUi?.[themeId] ??
          (account.selectedThemeId === themeId ? account.ui : DEFAULT_UI_CUSTOMIZATION);
        return Object.keys(account.baseOverrides[themeId] ?? {}).length > 0 || hasUiCustomization(ui);
      },

      activeThemeOverrides: () => {
        const state = get();
        if (state.editing) return state.draft ?? {};
        const account = state.accounts[state.activeAccount];
        if (!account) return {};
        const custom = account.customThemes.find(
          (theme) => theme.id === account.selectedThemeId,
        );
        if (custom) return custom.overrides;
        return account.baseOverrides[account.selectedThemeId] ?? {};
      },
    }),
    {
      name: 'gl.launcher.customizer.v1',
      version: 2,
      migrate: (persisted) => persisted as CustomizerState,
      partialize: (state) => ({
        accounts: state.accounts,
        jellyEnabled: state.jellyEnabled,
        jellyIntensity: state.jellyIntensity,
        jellySpeed: state.jellySpeed,
        dedsecUnlocked: state.dedsecUnlocked,
      }),
      merge: (persisted, current) => {
        const raw = persisted as Partial<CustomizerState> | undefined;
        if (!raw || typeof raw !== 'object') return current;
        return {
          ...current,
          accounts: sanitizeAccounts(raw.accounts),
          jellyEnabled:
            typeof raw.jellyEnabled === 'boolean' ? raw.jellyEnabled : current.jellyEnabled,
          jellyIntensity:
            typeof raw.jellyIntensity === 'number' && Number.isFinite(raw.jellyIntensity)
              ? raw.jellyIntensity
              : current.jellyIntensity,
          jellySpeed:
            typeof raw.jellySpeed === 'number' && Number.isFinite(raw.jellySpeed)
              ? raw.jellySpeed
              : current.jellySpeed,
          dedsecUnlocked:
            typeof raw.dedsecUnlocked === 'boolean'
              ? raw.dedsecUnlocked
              : current.dedsecUnlocked,
        };
      },
    },
  ),
);

// La personnalisation globale des couleurs reste dans le thème courant.
// On la recopie sur le compte actif pour qu'elle survive à un changement de compte.
useThemeStore.subscribe((state, previous) => {
  if (state.customization === previous.customization) return;
  const customizer = useCustomizerStore.getState();
  const account = customizer.accounts[customizer.activeAccount];
  if (!account || account.ui === state.customization) return;
  const selectedCustom = account.customThemes.some(
    (theme) => theme.id === account.selectedThemeId,
  );
  const baseUi = selectedCustom
    ? account.baseUi ?? {}
    : { ...(account.baseUi ?? {}), [account.selectedThemeId]: state.customization };
  useCustomizerStore.setState({
    accounts: {
      ...customizer.accounts,
      [customizer.activeAccount]: { ...account, ui: state.customization, baseUi },
    },
  });
});
