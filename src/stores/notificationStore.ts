import { create } from 'zustand';
import type { NotificationDto } from '@shared/contracts';
import { platformApi, type PlatformNotificationDto } from '@/api/platformApi';
import type { SignalRConnectionStatus } from '@/services/signalrClient';

function toNotificationDto(notification: PlatformNotificationDto): NotificationDto {
  const type: NotificationDto['type'] =
    notification.tone === 'warning'
      ? 'Moderation'
      : notification.tone === 'error'
        ? 'Security'
        : notification.tone === 'success'
          ? 'Release'
          : 'System';
  return {
    id: notification.id,
    type,
    title: notification.title,
    message: notification.message,
    actionUrl: notification.link,
    isRead: notification.read,
    createdAt: notification.createdAt,
  };
}

interface NotificationState {
  notifications: NotificationDto[];
  unreadCount: number;
  signalrStatus: SignalRConnectionStatus;
  isLoading: boolean;

  setSignalrStatus: (status: SignalRConnectionStatus) => void;
  fetchNotifications: () => Promise<void>;
  pushRealtimeNotification: (notification: NotificationDto) => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  reset: () => void;
}

function countUnread(items: NotificationDto[]): number {
  return items.reduce((acc, item) => acc + (item.isRead ? 0 : 1), 0);
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  signalrStatus: 'disconnected',
  isLoading: false,

  setSignalrStatus: (signalrStatus) => set({ signalrStatus }),

  fetchNotifications: async () => {
    set({ isLoading: true });
    try {
      const list = await platformApi.notifications();
      const safe = (Array.isArray(list) ? list : []).map(toNotificationDto);
      set({
        notifications: safe,
        unreadCount: countUnread(safe),
        isLoading: false,
      });
    } catch {
      set({ isLoading: false });
    }
  },

  pushRealtimeNotification: (notification) => {
    set((s) => {
      const exists = s.notifications.some((n) => n.id === notification.id);
      const next = exists
        ? s.notifications.map((n) => (n.id === notification.id ? notification : n))
        : [notification, ...s.notifications];
      return {
        notifications: next,
        unreadCount: countUnread(next),
      };
    });
  },

  markAsRead: async (id) => {
    const prev = get().notifications;
    const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    set({ notifications: next, unreadCount: countUnread(next) });
    try {
      await platformApi.markNotificationRead(id);
    } catch {
      set({ notifications: prev, unreadCount: countUnread(prev) });
    }
  },

  markAllAsRead: async () => {
    const prev = get().notifications;
    const next = prev.map((n) => ({ ...n, isRead: true }));
    set({ notifications: next, unreadCount: 0 });
    try {
      await Promise.all(
        prev.filter((notification) => !notification.isRead).map((notification) =>
          platformApi.markNotificationRead(notification.id),
        ),
      );
    } catch {
      set({ notifications: prev, unreadCount: countUnread(prev) });
    }
  },

  reset: () => set({ notifications: [], unreadCount: 0, signalrStatus: 'disconnected' }),
}));
