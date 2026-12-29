import { create } from 'zustand'
import { fetchMe } from '@/lib/me'
import {
  fetchMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
  type NotificationKind,
} from '@/lib/notifications'

export type { NotificationKind }
export type Notification = AppNotification

interface NotificationsState {
  notifications: Notification[]
  unreadCount: number
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  load: () => Promise<void>
  markRead: (id: string) => void
  markAllRead: () => void
  /** Legacy call sites (needs board): notifications are created by DB triggers only, so this just reloads real rows. */
  addNotification: (input?: unknown) => void
}

function unread(notifications: Notification[]): number {
  return notifications.filter((item) => !item.read).length
}

/**
 * Real notifications from public.notifications (RLS: own rows only).
 * Rows are created by database triggers on booking/payment changes —
 * the client never invents a notification. Marking read updates the
 * UI immediately and writes read_at back; on failure it reloads so
 * the UI never claims something the database did not accept.
 */
export const useNotificationsStore = create<NotificationsState>()(
  (set, get) => ({
    notifications: [],
    unreadCount: 0,
    status: 'idle',
    error: null,
    load: async () => {
      if (get().status === 'loading') return
      set({ status: 'loading' })
      const result = await fetchMyNotifications()
      const prefs = await fetchMe()
        .then((me) => me.prefs.notifications as { booking_updates?: boolean; payment_updates?: boolean } | undefined)
        .catch(() => undefined)
      const visible = result.notifications.filter(
        (n) =>
          !(n.kind === 'booking' && prefs?.booking_updates === false) &&
          !(n.kind === 'payment' && prefs?.payment_updates === false)
      )
      set({
        notifications: visible,
        unreadCount: unread(visible),
        status: result.error ? 'error' : 'ready',
        error: result.error,
      })
    },
    markRead: (id) => {
      const notifications = get().notifications.map((item) =>
        item.id === id ? { ...item, read: true } : item
      )
      set({ notifications, unreadCount: unread(notifications) })
      void markNotificationRead(id).then(({ error }) => {
        if (error) void get().load()
      })
    },
    addNotification: () => { void get().load() },
    markAllRead: () => {
      const notifications = get().notifications.map((item) => ({
        ...item,
        read: true,
      }))
      set({ notifications, unreadCount: 0 })
      void markAllNotificationsRead().then(({ error }) => {
        if (error) void get().load()
      })
    },
  })
)
