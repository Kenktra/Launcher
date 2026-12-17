import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  NOTIFICATION_CATEGORIES,
  categoryDef,
  isNotificationCategory,
  type NotificationCategory,
  type NotificationPriority,
} from './categories';

export const NOTIFICATIONS_STORAGE_KEY = 'gl.launcher.notifications.v1';
export const MAX_NOTIFICATIONS = 100;
export const MAX_PINNED = 4;

export interface NotificationAction {
  label: string;
  route?: string;
}

export interface LauncherNotification {
  id: string;
  account: string;
  category: NotificationCategory;
  title: string;
  body?: string;
  createdAt: number;
  read: boolean;
  priority: NotificationPriority;
  sensitive: boolean;
  action?: NotificationAction;
  source?: string;
}

export interface PinnedNotification {
  id: string;
  notificationId: string | null;
  account: string;
  category: NotificationCategory;
  title: string;
  body?: string;
  createdAt: number;
  expiresAt: number | null;
  collapsed: boolean;
  action?: NotificationAction;
  sensitive: boolean;
}

export interface ChannelPrefs {
  sound: boolean;
  visual: boolean;
}

export interface NotificationPrefs {
  desktopEnabled: boolean;
  mobileEnabled: boolean;
  desktop: ChannelPrefs;
  mobile: ChannelPrefs;
  categories: Record<NotificationCategory, boolean>;
  priorityCategories: NotificationCategory[];
  priorityOnly: boolean;
  dndUntil: number | null;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export type NotificationChannel = 'desktop' | 'mobile';

export function defaultNotificationPrefs(): NotificationPrefs {
  const categories = {} as Record<NotificationCategory, boolean>;
  for (const category of NOTIFICATION_CATEGORIES) categories[category.id] = true;
  return {
    desktopEnabled: true,
    mobileEnabled: true,
    desktop: { sound: true, visual: true },
    mobile: { sound: false, visual: true },
    categories,
    priorityCategories: ['installError', 'friendRequest', 'launcherUpdate', 'systemAlert'],
    priorityOnly: false,
    dndUntil: null,
    quietEnabled: false,
    quietStart: '22:00',
    quietEnd: '07:00',
  };
}

/** Objet de secours stable (évite les boucles de sélecteur Zustand). */
const FALLBACK_PREFS: NotificationPrefs = defaultNotificationPrefs();

export function resolvePrefs(
  state: { prefsByAccount: Record<string, NotificationPrefs> },
  account: string,
): NotificationPrefs {
  return state.prefsByAccount[account] ?? FALLBACK_PREFS;
}

function sanitizeTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

function normalizeChannel(raw: unknown, fallback: ChannelPrefs): ChannelPrefs {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const source = raw as Partial<ChannelPrefs>;
  return {
    sound: source.sound !== false,
    visual: source.visual !== false,
  };
}

export function normalizePrefs(raw: unknown): NotificationPrefs {
  const base = defaultNotificationPrefs();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const source = raw as Partial<Record<keyof NotificationPrefs, unknown>>;
  const categories = { ...base.categories };
  if (source.categories && typeof source.categories === 'object') {
    for (const category of NOTIFICATION_CATEGORIES) {
      const value = (source.categories as Record<string, unknown>)[category.id];
      if (typeof value === 'boolean') categories[category.id] = value;
    }
  }
  const priorityCategories = Array.isArray(source.priorityCategories)
    ? Array.from(new Set(source.priorityCategories.filter((id): id is NotificationCategory => isNotificationCategory(id))))
    : base.priorityCategories;
  return {
    desktopEnabled: source.desktopEnabled !== false,
    mobileEnabled: source.mobileEnabled !== false,
    desktop: normalizeChannel(source.desktop, base.desktop),
    mobile: normalizeChannel(source.mobile, base.mobile),
    categories,
    priorityCategories,
    priorityOnly: source.priorityOnly === true,
    dndUntil: typeof source.dndUntil === 'number' && Number.isFinite(source.dndUntil) ? source.dndUntil : null,
    quietEnabled: source.quietEnabled === true,
    quietStart: sanitizeTime(source.quietStart, base.quietStart),
    quietEnd: sanitizeTime(source.quietEnd, base.quietEnd),
  };
}

function minutesOf(value: string, fallback: number): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return fallback;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Vrai si l'heure donnée tombe dans la plage silencieuse (gère le passage de minuit). */
export function isQuietHours(prefs: NotificationPrefs, now: Date): boolean {
  if (!prefs.quietEnabled) return false;
  const start = minutesOf(prefs.quietStart, 22 * 60);
  const end = minutesOf(prefs.quietEnd, 7 * 60);
  if (start === end) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  return start < end ? current >= start && current < end : current >= start || current < end;
}

export interface NotifyInput {
  category: NotificationCategory;
  title: string;
  body?: string;
  priority?: NotificationPriority;
  sensitive?: boolean;
  action?: NotificationAction;
  source?: string;
  account?: string;
}

export interface NotifyOptions {
  now?: number;
  channel?: NotificationChannel;
}

export interface NotifyResult {
  id: string | null;
  delivered: boolean;
  sound: boolean;
  visual: boolean;
  priority: NotificationPriority;
  sensitive: boolean;
  reason?: 'category-disabled';
}

export interface PinResult {
  ok: boolean;
  id?: string;
  reason?: 'introuvable' | 'sensitive' | 'limit' | 'deja-epingle';
}

interface NotificationStoreState {
  activeAccount: string;
  items: LauncherNotification[];
  pinned: PinnedNotification[];
  prefsByAccount: Record<string, NotificationPrefs>;

  setActiveAccount: (account: string | null) => void;
  notify: (input: NotifyInput, options?: NotifyOptions) => NotifyResult;
  markRead: (id: string) => void;
  markAllRead: (account: string) => void;
  remove: (id: string) => void;
  clearRead: (account: string) => void;
  clearAll: (account: string) => void;

  pin: (notificationId: string, options?: { allowSensitive?: boolean; expiresAt?: number | null }) => PinResult;
  unpin: (pinId: string) => void;
  togglePinCollapsed: (pinId: string) => void;
  movePin: (pinId: string, direction: 'up' | 'down') => void;
  reorderPin: (sourceId: string, targetId: string) => void;
  prunePinned: (now?: number) => number;

  updatePrefs: (account: string, patch: Partial<NotificationPrefs>) => void;
  setCategoryEnabled: (account: string, category: NotificationCategory, enabled: boolean) => void;
  togglePriorityCategory: (account: string, category: NotificationCategory) => void;
  setChannelEnabled: (account: string, channel: NotificationChannel, enabled: boolean) => void;
  setChannelOption: (account: string, channel: NotificationChannel, option: 'sound' | 'visual', value: boolean) => void;
  setDndMinutes: (account: string, minutes: number | null) => void;
  setQuietHours: (account: string, patch: { enabled?: boolean; start?: string; end?: string }) => void;
  resetPrefs: (account: string) => void;
}

let notificationCounter = 0;

export const useNotificationsStore = create<NotificationStoreState>()(
  persist(
    (set, get) => {
      const writePrefs = (account: string, mutate: (prefs: NotificationPrefs) => NotificationPrefs) =>
        set((state) => ({
          prefsByAccount: { ...state.prefsByAccount, [account]: mutate(resolvePrefs(state, account)) },
        }));

      return {
        activeAccount: 'local',
        items: [],
        pinned: [],
        prefsByAccount: {},

        setActiveAccount: (account) => {
          const next = account && account.trim() ? account.trim() : 'local';
          if (get().activeAccount !== next) set({ activeAccount: next });
        },

        notify: (input, options) => {
          const state = get();
          const account = input.account ?? state.activeAccount ?? 'local';
          const prefs = resolvePrefs(state, account);
          const definition = categoryDef(input.category);
          const priority = input.priority ?? definition.priority;
          const sensitive = input.sensitive ?? definition.sensitive === true;
          if (prefs.categories[input.category] === false) {
            return { id: null, delivered: false, sound: false, visual: false, priority, sensitive, reason: 'category-disabled' };
          }
          const now = options?.now ?? Date.now();
          const channel: NotificationChannel = options?.channel ?? 'desktop';
          const channelEnabled = channel === 'mobile' ? prefs.mobileEnabled : prefs.desktopEnabled;
          const channelPrefs = prefs[channel];
          const dnd = typeof prefs.dndUntil === 'number' && prefs.dndUntil > now;
          const quiet = isQuietHours(prefs, new Date(now));
          const isPriorityCategory = prefs.priorityCategories.includes(input.category);
          const focusAllows = priority === 'high' || (!dnd && !quiet && (!prefs.priorityOnly || isPriorityCategory));
          const delivered = channelEnabled && focusAllows;
          const item: LauncherNotification = {
            id: `notif-${now}-${++notificationCounter}`,
            account,
            category: input.category,
            title: input.title,
            body: input.body,
            createdAt: now,
            read: false,
            priority,
            sensitive,
            action: input.action,
            source: input.source,
          };
          set({ items: [item, ...state.items].slice(0, MAX_NOTIFICATIONS) });
          return {
            id: item.id,
            delivered,
            sound: delivered && channelPrefs.sound,
            visual: delivered && channelPrefs.visual,
            priority,
            sensitive,
          };
        },

        markRead: (id) => set((state) => ({ items: state.items.map((item) => (item.id === id ? { ...item, read: true } : item)) })),
        markAllRead: (account) =>
          set((state) => ({ items: state.items.map((item) => (item.account === account ? { ...item, read: true } : item)) })),
        remove: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
        clearRead: (account) => set((state) => ({ items: state.items.filter((item) => !(item.account === account && item.read)) })),
        clearAll: (account) => set((state) => ({ items: state.items.filter((item) => item.account !== account) })),

        pin: (notificationId, options) => {
          const state = get();
          const item = state.items.find((entry) => entry.id === notificationId);
          if (!item) return { ok: false, reason: 'introuvable' };
          const existing = state.pinned.find((entry) => entry.notificationId === notificationId);
          if (existing) return { ok: false, reason: 'deja-epingle' };
          if (item.sensitive && !options?.allowSensitive) return { ok: false, reason: 'sensitive' };
          if (state.pinned.length >= MAX_PINNED) return { ok: false, reason: 'limit' };
          const pin: PinnedNotification = {
            id: `pin-${item.id}`,
            notificationId: item.id,
            account: item.account,
            category: item.category,
            title: item.title,
            body: item.body,
            createdAt: Date.now(),
            expiresAt: options?.expiresAt ?? null,
            collapsed: false,
            action: item.action,
            sensitive: item.sensitive,
          };
          set({ pinned: [...state.pinned, pin] });
          return { ok: true, id: pin.id };
        },

        unpin: (pinId) => set((state) => ({ pinned: state.pinned.filter((entry) => entry.id !== pinId) })),
        togglePinCollapsed: (pinId) =>
          set((state) => ({
            pinned: state.pinned.map((entry) => (entry.id === pinId ? { ...entry, collapsed: !entry.collapsed } : entry)),
          })),
        movePin: (pinId, direction) =>
          set((state) => {
            const list = [...state.pinned];
            const index = list.findIndex((entry) => entry.id === pinId);
            if (index < 0) return state;
            const target = direction === 'up' ? index - 1 : index + 1;
            if (target < 0 || target >= list.length) return state;
            [list[index], list[target]] = [list[target], list[index]];
            return { pinned: list };
          }),
        reorderPin: (sourceId, targetId) =>
          set((state) => {
            if (sourceId === targetId) return state;
            const list = [...state.pinned];
            const from = list.findIndex((entry) => entry.id === sourceId);
            const to = list.findIndex((entry) => entry.id === targetId);
            if (from < 0 || to < 0) return state;
            const [moved] = list.splice(from, 1);
            list.splice(to, 0, moved);
            return { pinned: list };
          }),
        prunePinned: (now = Date.now()) => {
          const state = get();
          const kept = state.pinned.filter((entry) => entry.expiresAt === null || entry.expiresAt > now);
          const removed = state.pinned.length - kept.length;
          if (removed > 0) set({ pinned: kept });
          return removed;
        },

        updatePrefs: (account, patch) => writePrefs(account, (prefs) => normalizePrefs({ ...prefs, ...patch })),
        setCategoryEnabled: (account, category, enabled) =>
          writePrefs(account, (prefs) => ({
            ...prefs,
            categories: { ...prefs.categories, [category]: enabled },
          })),
        togglePriorityCategory: (account, category) =>
          writePrefs(account, (prefs) => ({
            ...prefs,
            priorityCategories: prefs.priorityCategories.includes(category)
              ? prefs.priorityCategories.filter((id) => id !== category)
              : [...prefs.priorityCategories, category],
          })),
        setChannelEnabled: (account, channel, enabled) =>
          writePrefs(account, (prefs) => ({
            ...prefs,
            [channel === 'mobile' ? 'mobileEnabled' : 'desktopEnabled']: enabled,
          })),
        setChannelOption: (account, channel, option, value) =>
          writePrefs(account, (prefs) => ({
            ...prefs,
            [channel]: { ...prefs[channel], [option]: value },
          })),
        setDndMinutes: (account, minutes) =>
          writePrefs(account, (prefs) => ({
            ...prefs,
            dndUntil: minutes && minutes > 0 ? Date.now() + minutes * 60_000 : null,
          })),
        setQuietHours: (account, patch) =>
          writePrefs(account, (prefs) =>
            normalizePrefs({
              ...prefs,
              quietEnabled: patch.enabled ?? prefs.quietEnabled,
              quietStart: patch.start ?? prefs.quietStart,
              quietEnd: patch.end ?? prefs.quietEnd,
            }),
          ),
        resetPrefs: (account) =>
          set((state) => {
            const next = { ...state.prefsByAccount };
            delete next[account];
            return { prefsByAccount: next };
          }),
      };
    },
    {
      name: NOTIFICATIONS_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        activeAccount: state.activeAccount,
        items: state.items,
        pinned: state.pinned,
        prefsByAccount: state.prefsByAccount,
      }),
      merge: (persisted, current) => {
        const raw = persisted as Partial<NotificationStoreState> | undefined;
        if (!raw || typeof raw !== 'object') return current;
        const items = Array.isArray(raw.items)
          ? raw.items.filter(
              (item): item is LauncherNotification =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as LauncherNotification).id === 'string' &&
                typeof (item as LauncherNotification).title === 'string' &&
                isNotificationCategory((item as LauncherNotification).category),
            )
          : [];
        const pinned = Array.isArray(raw.pinned)
          ? raw.pinned.filter(
              (entry): entry is PinnedNotification =>
                Boolean(entry) &&
                typeof entry === 'object' &&
                typeof (entry as PinnedNotification).id === 'string' &&
                typeof (entry as PinnedNotification).title === 'string' &&
                isNotificationCategory((entry as PinnedNotification).category),
            )
          : [];
        const prefsByAccount: Record<string, NotificationPrefs> = {};
        if (raw.prefsByAccount && typeof raw.prefsByAccount === 'object') {
          for (const [account, prefs] of Object.entries(raw.prefsByAccount)) {
            prefsByAccount[account] = normalizePrefs(prefs);
          }
        }
        return {
          ...current,
          activeAccount: typeof raw.activeAccount === 'string' && raw.activeAccount ? raw.activeAccount : current.activeAccount,
          items,
          pinned,
          prefsByAccount,
        };
      },
    },
  ),
);

export function unreadCount(items: LauncherNotification[], account: string): number {
  return items.filter((item) => item.account === account && !item.read).length;
}

export function accountPinned(pinned: PinnedNotification[], account: string): PinnedNotification[] {
  return pinned.filter((entry) => entry.account === account);
}

/** Préférences du compte (lecture hors React), objet stable même si rien n'est encore enregistré. */
export function notificationPrefsFor(account: string): NotificationPrefs {
  return useNotificationsStore.getState().prefsByAccount[account] ?? FALLBACK_PREFS;
}

/** Hook pratique : préférences du compte, objet stable même si rien n'est encore enregistré. */
export function useNotificationPrefs(account: string): NotificationPrefs {
  return useNotificationsStore((state) => state.prefsByAccount[account] ?? FALLBACK_PREFS);
}
