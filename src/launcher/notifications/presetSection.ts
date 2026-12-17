import { isPlainObject } from '@/launcher/presets/schema';
import { registerPresetSection } from '@/launcher/presets/registry';
import {
  MAX_PINNED,
  normalizePrefs,
  resolvePrefs,
  useNotificationsStore,
  type PinnedNotification,
} from './store';
import { isNotificationCategory } from './categories';

registerPresetSection({
  id: 'notifications',
  label: 'Notifications',
  description: 'Préférences de notifications du compte actif et éléments épinglés non sensibles.',
  capture: () => {
    const state = useNotificationsStore.getState();
    const account = state.activeAccount;
    return {
      prefs: resolvePrefs(state, account),
      pinned: state.pinned
        .filter((entry) => entry.account === account && !entry.sensitive)
        .map((entry) => ({
          notificationId: entry.notificationId,
          category: entry.category,
          title: entry.title,
          body: entry.body,
          expiresAt: entry.expiresAt,
          collapsed: entry.collapsed,
          action: entry.action,
          sensitive: false,
        })),
    };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section notifications invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const store = useNotificationsStore.getState();
    const account = store.activeAccount;
    if (isPlainObject(value.prefs)) {
      // On conserve le compte actif et les éventuels épinglés déjà présents.
      useNotificationsStore.setState((state) => ({
        prefsByAccount: { ...state.prefsByAccount, [account]: normalizePrefs(value.prefs) },
      }));
    }
    if (Array.isArray(value.pinned)) {
      const next: PinnedNotification[] = [];
      for (const raw of value.pinned) {
        if (!isPlainObject(raw)) continue;
        if (typeof raw.title !== 'string' || !isNotificationCategory(raw.category)) continue;
        if (next.length >= MAX_PINNED) break;
        const notificationId = typeof raw.notificationId === 'string' ? raw.notificationId : null;
        if (notificationId && next.some((entry) => entry.notificationId === notificationId)) continue;
        next.push({
          id: `pin-preset-${account}-${next.length}`,
          notificationId,
          account,
          category: raw.category,
          title: raw.title.slice(0, 140),
          body: typeof raw.body === 'string' ? raw.body.slice(0, 400) : undefined,
          createdAt: Date.now(),
          // Un preset ne peut jamais rendre un élément sensible épinglé.
          expiresAt: typeof raw.expiresAt === 'number' ? raw.expiresAt : null,
          collapsed: raw.collapsed === true,
          action:
            isPlainObject(raw.action) && typeof raw.action.label === 'string'
              ? { label: raw.action.label, route: typeof raw.action.route === 'string' ? raw.action.route : undefined }
              : undefined,
          sensitive: false,
        });
      }
      useNotificationsStore.setState((state) => ({
        pinned: [...state.pinned.filter((entry) => entry.account !== account), ...next],
      }));
    }
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const prefs = isPlainObject(value.prefs) ? normalizePrefs(value.prefs) : null;
    const lines: string[] = [];
    if (prefs) {
      const disabled = Object.entries(prefs.categories).filter(([, enabled]) => enabled === false).length;
      lines.push(
        `Canal ordinateur ${prefs.desktopEnabled ? 'activé' : 'coupé'}, mobile ${prefs.mobileEnabled ? 'activé' : 'coupé'}, ${disabled} catégorie(s) coupée(s)`,
      );
    }
    if (Array.isArray(value.pinned)) lines.push(`${value.pinned.length} épinglé(s) non sensible(s)`);
    return lines;
  },
});
