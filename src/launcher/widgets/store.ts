import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILTIN_WIDGETS, builtinWidget, type WidgetPriority } from './catalog';
import {
  validateCommunityWidget,
  type CommunityWidgetManifest,
} from './types';

export const WIDGETS_STORAGE_KEY = 'gl.launcher.widgets.v1';
export const WIDGET_MAX_WIDTH = 4;
export const WIDGET_MAX_HEIGHT = 3;

export interface WidgetInstance {
  id: string;
  type: string;
  w: number;
  h: number;
  config: Record<string, unknown>;
  collapsed?: boolean;
}

export interface WidgetMeta {
  type: string;
  name: string;
  description: string;
  priority: WidgetPriority;
  minSize: { w: number; h: number };
  defaultSize: { w: number; h: number };
  configurable: boolean;
  community: boolean;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultInstances(): WidgetInstance[] {
  return [
    { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
    { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
  ];
}

function clampSize(type: string, w: number, h: number, community: CommunityWidgetManifest[]): { w: number; h: number } {
  const meta = widgetMeta(type, community);
  const minW = meta?.minSize.w ?? 1;
  const minH = meta?.minSize.h ?? 1;
  return {
    w: Math.min(WIDGET_MAX_WIDTH, Math.max(minW, Math.round(w))),
    h: Math.min(WIDGET_MAX_HEIGHT, Math.max(minH, Math.round(h))),
  };
}

export function widgetMeta(type: string, community: CommunityWidgetManifest[]): WidgetMeta | null {
  if (type.startsWith('community:')) {
    const id = type.slice('community:'.length);
    const manifest = community.find((item) => item.id === id);
    if (!manifest) return null;
    return {
      type,
      name: manifest.name,
      description: manifest.description || `Widget communautaire par ${manifest.author}`,
      priority: 'low',
      minSize: { w: 1, h: 1 },
      defaultSize: manifest.defaultSize ?? { w: 2, h: 1 },
      configurable: false,
      community: true,
    };
  }
  const builtin = builtinWidget(type);
  if (!builtin) return null;
  return {
    type,
    name: builtin.name,
    description: builtin.description,
    priority: builtin.priority,
    minSize: builtin.minSize,
    defaultSize: builtin.defaultSize,
    configurable: builtin.configurable,
    community: false,
  };
}

function sanitizeInstance(raw: unknown, community: CommunityWidgetManifest[]): WidgetInstance | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Partial<WidgetInstance>;
  if (typeof value.id !== 'string' || typeof value.type !== 'string') return null;
  if (!widgetMeta(value.type, community)) return null;
  const size = clampSize(
    value.type,
    typeof value.w === 'number' ? value.w : 2,
    typeof value.h === 'number' ? value.h : 1,
    community,
  );
  return {
    id: value.id,
    type: value.type,
    w: size.w,
    h: size.h,
    config: value.config && typeof value.config === 'object' && !Array.isArray(value.config)
      ? (value.config as Record<string, unknown>)
      : {},
    collapsed: value.collapsed === true,
  };
}

interface WidgetStoreState {
  instances: WidgetInstance[];
  community: CommunityWidgetManifest[];
  addWidget: (type: string, config?: Record<string, unknown>) => string | null;
  removeWidget: (id: string) => void;
  moveWidget: (id: string, direction: 'back' | 'forward') => void;
  reorderWidgets: (sourceId: string, targetId: string) => void;
  resizeWidget: (id: string, deltaW: number, deltaH: number) => void;
  configureWidget: (id: string, patch: Record<string, unknown>) => void;
  toggleCollapse: (id: string) => void;
  resetWidgets: () => void;
  startTimer: (seconds: number, label?: string) => string | null;
  installCommunityWidget: (input: unknown) => { ok: boolean; errors: string[] };
  uninstallCommunityWidget: (id: string) => void;
}

export const useWidgetStore = create<WidgetStoreState>()(
  persist(
    (set, get) => ({
      instances: defaultInstances(),
      community: [],

      addWidget: (type, config = {}) => {
        const community = get().community;
        const meta = widgetMeta(type, community);
        if (!meta) return null;
        if (type === 'timer' || type === 'stopwatch' || type === 'clock' || type === 'weather') {
          const existing = get().instances.find((instance) => instance.type === type);
          if (existing) return existing.id;
        }
        const instance: WidgetInstance = {
          id: makeId('widget'),
          type,
          w: meta.defaultSize.w,
          h: meta.defaultSize.h,
          config: { ...config },
        };
        set((state) => ({ instances: [...state.instances, instance] }));
        return instance.id;
      },

      removeWidget: (id) =>
        set((state) => ({ instances: state.instances.filter((instance) => instance.id !== id) })),

      moveWidget: (id, direction) =>
        set((state) => {
          const index = state.instances.findIndex((instance) => instance.id === id);
          if (index < 0) return state;
          const target = direction === 'back' ? index - 1 : index + 1;
          if (target < 0 || target >= state.instances.length) return state;
          const instances = [...state.instances];
          [instances[index], instances[target]] = [instances[target], instances[index]];
          return { instances };
        }),

      reorderWidgets: (sourceId, targetId) =>
        set((state) => {
          if (sourceId === targetId) return state;
          const source = state.instances.find((instance) => instance.id === sourceId);
          const targetIndex = state.instances.findIndex((instance) => instance.id === targetId);
          if (!source || targetIndex < 0) return state;
          const rest = state.instances.filter((instance) => instance.id !== sourceId);
          const insertAt = rest.findIndex((instance) => instance.id === targetId);
          if (insertAt < 0) return state;
          rest.splice(insertAt, 0, source);
          return { instances: rest };
        }),

      resizeWidget: (id, deltaW, deltaH) =>
        set((state) => ({
          instances: state.instances.map((instance) => {
            if (instance.id !== id) return instance;
            const size = clampSize(instance.type, instance.w + deltaW, instance.h + deltaH, state.community);
            return { ...instance, ...size };
          }),
        })),

      configureWidget: (id, patch) =>
        set((state) => ({
          instances: state.instances.map((instance) =>
            instance.id === id ? { ...instance, config: { ...instance.config, ...patch } } : instance,
          ),
        })),

      toggleCollapse: (id) =>
        set((state) => ({
          instances: state.instances.map((instance) =>
            instance.id === id ? { ...instance, collapsed: !instance.collapsed } : instance,
          ),
        })),

      resetWidgets: () => set({ instances: defaultInstances() }),

      startTimer: (seconds, label = 'Minuteur') => {
        const clean = Math.min(24 * 3600, Math.max(1, Math.round(seconds)));
        const config = {
          seconds: clean,
          remaining: clean,
          endsAt: Date.now() + clean * 1000,
          running: true,
          label,
          notified: false,
        };
        const existing = get().instances.find((instance) => instance.type === 'timer');
        if (existing) {
          get().configureWidget(existing.id, config);
          return existing.id;
        }
        return get().addWidget('timer', config);
      },

      installCommunityWidget: (input) => {
        const result = validateCommunityWidget(input);
        if (!result.ok || !result.manifest) return { ok: false, errors: result.errors };
        const manifest = result.manifest;
        set((state) => ({
          community: [
            ...state.community.filter((item) => item.id !== manifest.id),
            manifest,
          ],
        }));
        return { ok: true, errors: [] };
      },

      uninstallCommunityWidget: (id) =>
        set((state) => ({
          community: state.community.filter((item) => item.id !== id),
          instances: state.instances.filter((instance) => instance.type !== `community:${id}`),
        })),
    }),
    {
      name: WIDGETS_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ instances: state.instances, community: state.community }),
      merge: (persisted, current) => {
        const raw = persisted as { instances?: unknown; community?: unknown } | undefined;
        const community: CommunityWidgetManifest[] = [];
        if (Array.isArray(raw?.community)) {
          for (const item of raw.community) {
            const checked = validateCommunityWidget(item);
            if (checked.ok && checked.manifest) community.push(checked.manifest);
          }
        }
        const instances = Array.isArray(raw?.instances)
          ? raw.instances
              .map((item) => sanitizeInstance(item, community))
              .filter((item): item is WidgetInstance => item !== null)
          : current.instances;
        return { ...current, community, instances };
      },
    },
  ),
);

export const BUILTIN_WIDGET_METAS = BUILTIN_WIDGETS;
