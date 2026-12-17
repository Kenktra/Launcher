import { useEffect, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Gamepad2,
  Info,
  Lock,
  Megaphone,
  Pin,
  RefreshCw,
  Settings2,
  Timer,
  Trash2,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useToastStore } from '@/stores/toastStore';
import { ContextMenu } from '@/launcher/widgets/ContextMenu';
import { categoryDef, type NotificationCategory } from './categories';
import {
  MAX_PINNED,
  accountPinned,
  unreadCount,
  useNotificationPrefs,
  useNotificationsStore,
  type LauncherNotification,
} from './store';

export const CATEGORY_ICONS: Record<NotificationCategory, LucideIcon> = {
  downloadStarted: Download,
  downloadCompleted: Download,
  downloadInterrupted: AlertTriangle,
  updateAvailable: RefreshCw,
  updateCompleted: RefreshCw,
  gameInstalled: Gamepad2,
  installError: AlertTriangle,
  gameLaunched: Gamepad2,
  friendActivity: Users,
  friendRequest: UserPlus,
  communityPost: Megaphone,
  importantMessage: Info,
  launcherUpdate: RefreshCw,
  event: Info,
  systemAlert: AlertTriangle,
  timerFinished: Timer,
};

export type NotificationFilter = 'all' | 'unread' | 'pinned';

function formatNotificationTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) return time;
  return `${date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${time}`;
}

/** Liste de notifications du compte, avec épinglage (autorisation pour le sensible) et menu contextuel. */
export function NotificationList({
  account,
  filter = 'all',
  onNavigate,
}: {
  account: string;
  filter?: NotificationFilter;
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const pushToast = useToastStore((state) => state.pushToast);
  const items = useNotificationsStore((state) => state.items);
  const pinned = useNotificationsStore((state) => state.pinned);
  const markRead = useNotificationsStore((state) => state.markRead);
  const remove = useNotificationsStore((state) => state.remove);
  const pinNotification = useNotificationsStore((state) => state.pin);
  const unpin = useNotificationsStore((state) => state.unpin);
  const [confirmSensitiveId, setConfirmSensitiveId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; item: LauncherNotification } | null>(null);

  const accountPins = accountPinned(pinned, account);
  const pinnedIds = new Set(accountPins.map((entry) => entry.notificationId));
  const visible = items
    .filter((item) => item.account === account)
    .filter((item) => (filter === 'unread' ? !item.read : filter === 'pinned' ? pinnedIds.has(item.id) : true));

  const doPin = (item: LauncherNotification, allowSensitive = false) => {
    const result = pinNotification(item.id, { allowSensitive });
    if (result.ok) {
      setConfirmSensitiveId(null);
      pushToast({ tone: 'success', title: 'Notification épinglée', description: 'Elle reste sur l’accueil jusqu’à traitement.' });
      return;
    }
    if (result.reason === 'sensitive') {
      setConfirmSensitiveId(item.id);
      return;
    }
    if (result.reason === 'limit') {
      pushToast({
        tone: 'warning',
        title: 'Limite d’épinglés atteinte',
        description: 'Retire un épinglé de l’accueil avant d’en ajouter un autre.',
      });
    }
  };

  if (visible.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-4 py-8 text-center">
        <Bell className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.6} aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-ink-primary">
          {filter === 'unread' ? 'Aucune notification non lue' : filter === 'pinned' ? 'Aucun épinglé' : 'Aucune notification, Boss.'}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          {filter === 'unread'
            ? 'Tout est à jour.'
            : filter === 'pinned'
              ? 'Ouvre une notification et choisis « Épingler » pour la garder sur l’accueil.'
              : 'Les téléchargements, mises à jour et demandes d’amis apparaîtront ici.'}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-2">
        {visible.map((item) => {
          const definition = categoryDef(item.category);
          const Icon = CATEGORY_ICONS[item.category] ?? Info;
          const pinEntry = accountPins.find((entry) => entry.notificationId === item.id);
          return (
            <article
              key={item.id}
              data-testid={`notification-item-${item.id}`}
              onContextMenu={(event: MouseEvent) => {
                event.preventDefault();
                setMenu({ x: event.clientX, y: event.clientY, item });
              }}
              className={`rounded-xl border px-3 py-2.5 transition-colors ${
                item.read ? 'border-white/8 bg-white/[0.02]' : 'border-white/15 bg-white/[0.055]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/20 text-accent">
                  <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{definition.label}</span>
                    {item.priority === 'high' ? (
                      <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">Prioritaire</span>
                    ) : null}
                    {item.sensitive ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-white/12 px-1.5 py-0.5 text-[9px] text-ink-muted">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" /> Sensible
                      </span>
                    ) : null}
                    {!item.read ? <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="Non lue" /> : null}
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-ink-primary">{item.title}</p>
                  {item.body ? <p className="mt-0.5 text-xs text-ink-secondary">{item.body}</p> : null}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {!item.read ? (
                      <button
                        type="button"
                        onClick={() => markRead(item.id)}
                        aria-label={`Marquer comme lu : ${item.title}`}
                        className="rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                      >
                        Marquer comme lu
                      </button>
                    ) : null}
                    {item.action ? (
                      <button
                        type="button"
                        onClick={() => {
                          markRead(item.id);
                          if (item.action?.route) navigate(item.action.route);
                          onNavigate?.();
                        }}
                        className="rounded-md bg-accent px-2 py-1 text-[10px] font-semibold text-accent-contrast hover:opacity-90"
                      >
                        {item.action.label}
                      </button>
                    ) : null}
                    {pinEntry ? (
                      <button
                        type="button"
                        onClick={() => unpin(pinEntry.id)}
                        aria-label={`Désépingler : ${item.title}`}
                        className="rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                      >
                        Désépingler
                      </button>
                    ) : item.sensitive ? (
                      <button
                        type="button"
                        onClick={() => setConfirmSensitiveId(confirmSensitiveId === item.id ? null : item.id)}
                        aria-label={`Autoriser l’épinglage : ${item.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300/25 px-2 py-1 text-[10px] font-medium text-amber-100 hover:bg-amber-300/10"
                      >
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" /> Autoriser l’épinglage
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => doPin(item)}
                        aria-label={`Épingler : ${item.title}`}
                        className="rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                      >
                        Épingler
                      </button>
                    )}
                    <span className="ml-auto text-[10px] text-ink-muted">{formatNotificationTime(item.createdAt)}</span>
                  </div>
                  {confirmSensitiveId === item.id ? (
                    <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-300/25 bg-amber-300/10 p-2 text-[11px] text-amber-100">
                      <span>Notification sensible : confirmer l’épinglage sur l’accueil ?</span>
                      <button
                        type="button"
                        onClick={() => doPin(item, true)}
                        className="rounded-md bg-amber-200/20 px-2 py-1 font-semibold"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSensitiveId(null)}
                        className="rounded-md border border-white/15 px-2 py-1"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {menu ? (
        <ContextMenu
          context="notification"
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          actions={{
            markRead: () => markRead(menu.item.id),
            pin: () => doPin(menu.item),
            remove: () => remove(menu.item.id),
          }}
        />
      ) : null}
    </>
  );
}

/** Cloche avec compteur de notifications non lues. */
export function NotificationBell({ onOpen, account }: { onOpen: () => void; account: string }) {
  const items = useNotificationsStore((state) => state.items);
  const unread = unreadCount(items, account);
  return (
    <button
      type="button"
      data-testid="notification-bell"
      onClick={onOpen}
      aria-label={unread > 0 ? `Notifications (${unread} non lue${unread > 1 ? 's' : ''})` : 'Notifications'}
      className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
    >
      {unread > 0 ? (
        <BellRing className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      ) : (
        <Bell className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      )}
      {unread > 0 ? (
        <span className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold text-accent-contrast">
          {unread > 9 ? '9+' : unread}
        </span>
      ) : null}
    </button>
  );
}

/** Panneau latéral (desktop) / panneau bas (mobile) du centre de notifications. */
export function NotificationCenterPanel({
  open,
  onClose,
  account,
}: {
  open: boolean;
  onClose: () => void;
  account: string;
}) {
  const items = useNotificationsStore((state) => state.items);
  const markAllRead = useNotificationsStore((state) => state.markAllRead);
  const clearRead = useNotificationsStore((state) => state.clearRead);
  const prefs = useNotificationPrefs(account);
  const [filter, setFilter] = useState<NotificationFilter>('all');

  useEffect(() => {
    if (open) setFilter('all');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const unread = unreadCount(items, account);
  const dndActive = typeof prefs.dndUntil === 'number' && prefs.dndUntil > Date.now();
  const tabs: { id: NotificationFilter; label: string }[] = [
    { id: 'all', label: 'Toutes' },
    { id: 'unread', label: 'Non lues' },
    { id: 'pinned', label: 'Épinglées' },
  ];

  return (
    <>
      <button
        type="button"
        aria-label="Fermer le centre de notifications"
        className="fixed inset-0 z-[74] bg-black/55 backdrop-blur-sm"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Centre de notifications"
        data-testid="notification-center"
        className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-md flex-col border-l border-white/12 bg-base/95 shadow-2xl backdrop-blur-2xl max-sm:inset-y-auto max-sm:bottom-0 max-sm:max-h-[88dvh] max-sm:rounded-t-3xl max-sm:border-l-0 max-sm:border-t"
      >
        <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink-primary">Notifications</h2>
            <p className="truncate text-[11px] text-ink-muted">
              {unread > 0 ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Tout est à jour, Boss.'}
              {dndActive ? ' · Ne pas déranger actif' : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              to="/notifications"
              onClick={onClose}
              aria-label="Réglages des notifications"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Settings2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              aria-pressed={filter === tab.id}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                filter === tab.id
                  ? 'border-accent/45 bg-accent/15 text-accent'
                  : 'border-white/12 text-ink-secondary hover:bg-white/[0.06]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => markAllRead(account)}
            disabled={unread === 0}
            className="ml-auto inline-flex items-center gap-1 text-[11px] text-ink-secondary hover:text-ink-primary disabled:opacity-40"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> Tout marquer lu
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <NotificationList account={account} filter={filter} onNavigate={onClose} />
        </div>
        <footer className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-2">
          <button
            type="button"
            onClick={() => clearRead(account)}
            className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink-primary"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" /> Effacer les lues
          </button>
          <Link
            to="/notifications"
            onClick={onClose}
            className="text-[11px] font-medium text-accent hover:underline"
          >
            Tous les réglages
          </Link>
        </footer>
      </aside>
    </>
  );
}

/** Notifications épinglées sur l'accueil : déplaçables, réduisibles, fermables, avec expiration. */
export function PinnedNotifications({ account }: { account: string }) {
  const navigate = useNavigate();
  const pinnedAll = useNotificationsStore((state) => state.pinned);
  const prunePinned = useNotificationsStore((state) => state.prunePinned);
  const unpin = useNotificationsStore((state) => state.unpin);
  const togglePinCollapsed = useNotificationsStore((state) => state.togglePinCollapsed);
  const movePin = useNotificationsStore((state) => state.movePin);
  const reorderPin = useNotificationsStore((state) => state.reorderPin);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  useEffect(() => {
    prunePinned();
    const timer = window.setInterval(() => prunePinned(), 30_000);
    return () => window.clearInterval(timer);
  }, [prunePinned]);

  const pinned = accountPinned(pinnedAll, account);
  if (pinned.length === 0) return null;

  return (
    <section aria-label="Notifications épinglées" data-testid="pinned-notifications" className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
          <Pin className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" /> Épinglés
        </h2>
        <span className="text-[11px] text-ink-muted">{pinned.length}/{MAX_PINNED}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {pinned.map((entry, index) => {
          const Icon = CATEGORY_ICONS[entry.category] ?? Info;
          return (
            <article
              key={entry.id}
              data-testid={`pinned-item-${entry.id}`}
              draggable
              onDragStart={() => setDraggedId(entry.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (draggedId) reorderPin(draggedId, entry.id);
                setDraggedId(null);
              }}
              className={`liquid-glass-panel rounded-xl border border-white/12 bg-white/[0.04] p-3 ${entry.collapsed ? 'py-2' : ''}`}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/20 text-accent">
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink-primary">{entry.title}</p>
                  {!entry.collapsed && entry.body ? (
                    <p className="mt-0.5 text-[11px] text-ink-secondary">{entry.body}</p>
                  ) : null}
                  {entry.expiresAt ? (
                    <p className="mt-1 text-[10px] text-ink-muted">Expire à {formatNotificationTime(entry.expiresAt)}</p>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                {entry.action && !entry.collapsed ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (entry.action?.route) navigate(entry.action.route);
                    }}
                    className="rounded-md bg-accent px-2 py-1 text-[10px] font-semibold text-accent-contrast hover:opacity-90"
                  >
                    {entry.action.label}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => movePin(entry.id, 'up')}
                  disabled={index === 0}
                  aria-label={`Déplacer avant : ${entry.title}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/10 text-ink-muted disabled:opacity-30"
                >
                  <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => movePin(entry.id, 'down')}
                  disabled={index === pinned.length - 1}
                  aria-label={`Déplacer après : ${entry.title}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/10 text-ink-muted disabled:opacity-30"
                >
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => togglePinCollapsed(entry.id)}
                  aria-label={`${entry.collapsed ? 'Déplier' : 'Réduire'} : ${entry.title}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/10 text-ink-muted hover:text-ink-primary"
                >
                  {entry.collapsed ? (
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => unpin(entry.id)}
                  aria-label={`Retirer l’épinglé : ${entry.title}`}
                  className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/10 text-ink-muted hover:text-rose-200"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

