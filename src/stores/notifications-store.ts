import { create } from 'zustand'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadCount as countUnread,
  type AppNotification,
  type NotificationKind,
  type NotificationsStatus,
} from '@/lib/notifications'
import { DEMO_MODE } from '@/lib/runtime-config'

export type { NotificationKind }
export type Notification = AppNotification

interface NotificationsState {
  notifications: Notification[]
  unreadCount: number
  /** 'ready' = real DB rows; 'unavailable' = Phase 4 migration not applied
   * yet (honest empty state, never seeded strangers); 'error' = load failed. */
  status: NotificationsStatus | 'idle' | 'loading' | 'demo'
  load: () => Promise<void>
  markRead: (id: string) => void
  markAllRead: () => void
  /** Demo-mode only local echo. In production this is a no-op: real
   * notifications are created by database triggers, not by the client. */
  addNotification: (
    notification: Omit<Notification, 'id' | 'read' | 'link' | 'createdAt'> &
      Partial<Pick<Notification, 'link' | 'createdAt'>>
  ) => void
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

/** Sample rows shown ONLY in explicit demo mode (VITE_DEMO_MODE=true),
 * labeled as demo in the UI. Never shown in production. */
const demoNotifications: Notification[] = [
  {
    id: 'demo-n1',
    title: 'Payment approved (demo)',
    body: 'Sample notification — demo mode only.',
    kind: 'payment',
    link: null,
    read: false,
    createdAt: hoursAgo(2),
  },
  {
    id: 'demo-n2',
    title: 'Teacher answered your request (demo)',
    body: 'Sample notification — demo mode only.',
    kind: 'booking',
    link: null,
    read: false,
    createdAt: hoursAgo(5),
  },
]

export const useNotificationsStore = create<NotificationsState>()(
  (set, get) => ({
    notifications: DEMO_MODE ? demoNotifications : [],
    unreadCount: DEMO_MODE ? countUnread(demoNotifications) : 0,
    status: DEMO_MODE ? 'demo' : 'idle',

    load: async () => {
      if (DEMO_MODE) return
      set({ status: 'loading' })
      const result = await fetchNotifications()
      set({
        status: result.status,
        notifications: result.notifications,
        unreadCount: countUnread(result.notifications),
      })
    },

    markRead: (id) => {
      const notifications = get().notifications.map((item) =>
        item.id === id ? { ...item, read: true } : item
      )
      set({ notifications, unreadCount: countUnread(notifications) })
      if (!DEMO_MODE) {
        // Persist server-side; on failure reload the honest state.
        markNotificationRead(id).then(({ error }) => {
          if (error) void get().load()
        })
      }
    },

    markAllRead: () => {
      const notifications = get().notifications.map((item) => ({
        ...item,
        read: true,
      }))
      set({ notifications, unreadCount: 0 })
      if (!DEMO_MODE) {
        markAllNotificationsRead().then(({ error }) => {
          if (error) void get().load()
        })
      }
    },

    addNotification: (notification) => {
      if (!DEMO_MODE) return
      const next: Notification = {
        ...notification,
        link: notification.link ?? null,
        id: `demo-${Date.now()}`,
        read: false,
        createdAt: notification.createdAt ?? new Date().toISOString(),
      }
      const notifications = [next, ...get().notifications]
      set({ notifications, unreadCount: countUnread(notifications) })
    },
  })
)
