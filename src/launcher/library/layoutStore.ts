import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LocalGame } from '../types';

/**
 * Dispositions personnalisables de la bibliothèque.
 *
 * Chaque disposition mémorise la vue (pochettes compactes, cartes
 * horizontales, liste), la taille des cartes, l'ordre des jeux, les jeux
 * épinglés, les jeux masqués et les informations affichées. Les collections
 * existantes (`preferences.data.collections`) restent la source des catégories.
 */

export type LibraryLayoutView = 'covers' | 'cards' | 'list';
export type CardSize = 'sm' | 'md' | 'lg';

export interface LibraryInfoToggles {
  platform: boolean;
  playtime: boolean;
  lastPlayed: boolean;
  favorite: boolean;
}

export interface LibraryLayout {
  id: string;
  name: string;
  view: LibraryLayoutView;
  cardSize: CardSize;
  order: string[];
  hidden: string[];
  pinned: string[];
  info: LibraryInfoToggles;
  updatedAt: string;
}

export const LIBRARY_LAYOUT_STORAGE_KEY = 'gl.launcher.library-layout.v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `layout-${crypto.randomUUID()}`;
  }
  return `layout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function defaultLayout(name = 'Ma disposition'): LibraryLayout {
  return {
    id: makeId(),
    name,
    view: 'covers',
    cardSize: 'md',
    order: [],
    hidden: [],
    pinned: [],
    info: { platform: true, playtime: true, lastPlayed: true, favorite: true },
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeLayout(raw: unknown): LibraryLayout | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Partial<LibraryLayout>;
  if (typeof value.id !== 'string' || typeof value.name !== 'string') return null;
  const view: LibraryLayoutView =
    value.view === 'covers' || value.view === 'cards' || value.view === 'list' ? value.view : 'covers';
  const cardSize: CardSize = value.cardSize === 'sm' || value.cardSize === 'lg' ? value.cardSize : 'md';
  const strings = (input: unknown): string[] =>
    Array.isArray(input) ? Array.from(new Set(input.filter((item): item is string => typeof item === 'string'))) : [];
  const info: Partial<LibraryInfoToggles> =
    value.info && typeof value.info === 'object' ? (value.info as Partial<LibraryInfoToggles>) : {};
  return {
    id: value.id,
    name: value.name.trim() || 'Disposition',
    view,
    cardSize,
    order: strings(value.order),
    hidden: strings(value.hidden),
    pinned: strings(value.pinned),
    info: {
      platform: info.platform !== false,
      playtime: info.playtime !== false,
      lastPlayed: info.lastPlayed !== false,
      favorite: info.favorite !== false,
    },
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  };
}

interface LibraryLayoutState {
  layouts: LibraryLayout[];
  activeLayoutId: string;
  setActiveLayout: (id: string) => void;
  createLayout: (name: string, copyFromActive?: boolean) => string | null;
  duplicateLayout: (id: string, name?: string) => string | null;
  renameLayout: (id: string, name: string) => void;
  deleteLayout: (id: string) => void;
  updateActive: (patch: Partial<Omit<LibraryLayout, 'id' | 'updatedAt'>>) => void;
  setView: (view: LibraryLayoutView) => void;
  setCardSize: (cardSize: CardSize) => void;
  toggleInfo: (key: keyof LibraryInfoToggles) => void;
  reorder: (orderedIds: string[]) => void;
  moveGame: (gameId: string, direction: 'up' | 'down', allIds: string[]) => void;
  togglePinned: (gameId: string) => void;
  hideGame: (gameId: string) => void;
  unhideGame: (gameId: string) => void;
  unhideAll: () => void;
  resetOrder: () => void;
}

function withActive(
  state: Pick<LibraryLayoutState, 'layouts' | 'activeLayoutId'>,
  updater: (layout: LibraryLayout) => LibraryLayout,
): Pick<LibraryLayoutState, 'layouts'> {
  return {
    layouts: state.layouts.map((layout) =>
      layout.id === state.activeLayoutId
        ? { ...updater(layout), updatedAt: new Date().toISOString() }
        : layout,
    ),
  };
}

const initialLayout = defaultLayout();

export const useLibraryLayoutStore = create<LibraryLayoutState>()(
  persist(
    (set, get) => ({
      layouts: [initialLayout],
      activeLayoutId: initialLayout.id,

      setActiveLayout: (id) => {
        if (!get().layouts.some((layout) => layout.id === id)) return;
        set({ activeLayoutId: id });
      },

      createLayout: (name, copyFromActive = false) => {
        const clean = name.trim();
        if (!clean) return null;
        if (get().layouts.some((layout) => layout.name.toLowerCase() === clean.toLowerCase())) {
          return null;
        }
        const active = get().layouts.find((layout) => layout.id === get().activeLayoutId);
        const base = copyFromActive && active ? active : defaultLayout(clean);
        const layout: LibraryLayout = {
          ...structuredClone(base),
          id: makeId(),
          name: clean,
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({ layouts: [...state.layouts, layout], activeLayoutId: layout.id }));
        return layout.id;
      },

      duplicateLayout: (id, name) => {
        const source = get().layouts.find((layout) => layout.id === id);
        if (!source) return null;
        const clean = (name ?? `${source.name} (copie)`).trim();
        if (!clean) return null;
        const layout: LibraryLayout = {
          ...structuredClone(source),
          id: makeId(),
          name: clean,
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({ layouts: [...state.layouts, layout], activeLayoutId: layout.id }));
        return layout.id;
      },

      renameLayout: (id, name) => {
        const clean = name.trim();
        if (!clean) return;
        set((state) => ({
          layouts: state.layouts.map((layout) =>
            layout.id === id ? { ...layout, name: clean, updatedAt: new Date().toISOString() } : layout,
          ),
        }));
      },

      deleteLayout: (id) => {
        const state = get();
        if (state.layouts.length <= 1) return;
        const layouts = state.layouts.filter((layout) => layout.id !== id);
        set({
          layouts,
          activeLayoutId: state.activeLayoutId === id ? layouts[0].id : state.activeLayoutId,
        });
      },

      updateActive: (patch) => set((state) => withActive(state, (layout) => ({ ...layout, ...patch }))),

      setView: (view) => set((state) => withActive(state, (layout) => ({ ...layout, view }))),

      setCardSize: (cardSize) =>
        set((state) => withActive(state, (layout) => ({ ...layout, cardSize }))),

      toggleInfo: (key) =>
        set((state) =>
          withActive(state, (layout) => ({
            ...layout,
            info: { ...layout.info, [key]: !layout.info[key] },
          })),
        ),

      reorder: (orderedIds) =>
        set((state) => withActive(state, (layout) => ({ ...layout, order: [...orderedIds] }))),

      moveGame: (gameId, direction, allIds) => {
        const layout = get().layouts.find((item) => item.id === get().activeLayoutId);
        if (!layout) return;
        const base = layout.order.length > 0 ? [...layout.order] : [...allIds];
        for (const id of allIds) if (!base.includes(id)) base.push(id);
        const index = base.indexOf(gameId);
        if (index < 0) return;
        const target = direction === 'up' ? index - 1 : index + 1;
        if (target < 0 || target >= base.length) return;
        [base[index], base[target]] = [base[target], base[index]];
        get().reorder(base);
      },

      togglePinned: (gameId) =>
        set((state) =>
          withActive(state, (layout) => ({
            ...layout,
            pinned: layout.pinned.includes(gameId)
              ? layout.pinned.filter((id) => id !== gameId)
              : [...layout.pinned, gameId],
          })),
        ),

      hideGame: (gameId) =>
        set((state) =>
          withActive(state, (layout) => ({
            ...layout,
            hidden: layout.hidden.includes(gameId) ? layout.hidden : [...layout.hidden, gameId],
            pinned: layout.pinned.filter((id) => id !== gameId),
          })),
        ),

      unhideGame: (gameId) =>
        set((state) =>
          withActive(state, (layout) => ({
            ...layout,
            hidden: layout.hidden.filter((id) => id !== gameId),
          })),
        ),

      unhideAll: () => set((state) => withActive(state, (layout) => ({ ...layout, hidden: [] }))),

      resetOrder: () => set((state) => withActive(state, (layout) => ({ ...layout, order: [] }))),
    }),
    {
      name: LIBRARY_LAYOUT_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ layouts: state.layouts, activeLayoutId: state.activeLayoutId }),
      merge: (persisted, current) => {
        const raw = persisted as { layouts?: unknown; activeLayoutId?: unknown } | undefined;
        const layouts = Array.isArray(raw?.layouts)
          ? raw.layouts.map(sanitizeLayout).filter((item): item is LibraryLayout => item !== null)
          : [];
        if (layouts.length === 0) return current;
        const activeLayoutId =
          typeof raw?.activeLayoutId === 'string' && layouts.some((layout) => layout.id === raw.activeLayoutId)
            ? raw.activeLayoutId
            : layouts[0].id;
        return { ...current, layouts, activeLayoutId };
      },
    },
  ),
);

export function activeLayoutOf(state: {
  layouts: LibraryLayout[];
  activeLayoutId: string;
}): LibraryLayout {
  return state.layouts.find((layout) => layout.id === state.activeLayoutId) ?? state.layouts[0];
}

/**
 * Applique l'ordre d'une disposition : les épinglés d'abord (dans leur ordre
 * d'épinglage), puis l'ordre personnalisé s'il est demandé, sinon le tri fourni.
 */
export function applyLayoutOrder(
  games: LocalGame[],
  layout: LibraryLayout,
  customOrder: boolean,
): LocalGame[] {
  const pinned = layout.pinned
    .map((id) => games.find((game) => game.id === id))
    .filter((game): game is LocalGame => Boolean(game));
  const pinnedIds = new Set(pinned.map((game) => game.id));
  const rest = games.filter((game) => !pinnedIds.has(game.id));
  if (!customOrder || layout.order.length === 0) return [...pinned, ...rest];
  const position = new Map(layout.order.map((id, index) => [id, index]));
  const ordered = rest
    .map((game, index) => ({ game, index, rank: position.get(game.id) ?? Number.MAX_SAFE_INTEGER }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.game);
  return [...pinned, ...ordered];
}
