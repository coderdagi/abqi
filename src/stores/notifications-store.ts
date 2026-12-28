import { create } from 'zustand'
import { getCookie, setCookie } from '@/lib/cookies'

const NOTIFICATIONS_COOKIE = 'abqi_notifications_v2'

export type NotificationKind =
  'booking' | 'payment' | 'lesson' | 'payout' | 'need' | 'support' | 'system'

export interface Notification {
  id: string
  title: string
  body: string
  kind: NotificationKind
  read: boolean
  createdAt: string
}

interface NotificationsState {
  notifications: Notification[]
  unreadCount: number
  markRead: (id: string) => void
  markAllRead: () => void
  addNotification: (notification: Omit<Notification, 'id' | 'read'>) => void
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

const seedNotifications: Notification[] = []

function loadNotifications(): Notification[] {
  const cookie = getCookie(NOTIFICATIONS_COOKIE)
  if (!cookie) return seedNotifications
  try {
    const parsed: unknown = JSON.parse(cookie)
    if (Array.isArray(parsed)) return parsed as Notification[]
    return seedNotifications
  } catch {
    return seedNotifications
  }
}

function persist(notifications: Notification[]) {
  setCookie(NOTIFICATIONS_COOKIE, JSON.stringify(notifications))
}

const initialNotifications = loadNotifications()

export const useNotificationsStore = create<NotificationsState>()((set) => ({
  notifications: initialNotifications,
  unreadCount: initialNotifications.filter((item) => !item.read).length,
  markRead: (id) =>
    set((state) => {
      const notifications = state.notifications.map((item) =>
        item.id === id ? { ...item, read: true } : item
      )
      persist(notifications)
      // Best-effort server sync (no-op when the API is offline).
      fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        credentials: 'include',
      }).catch(() => undefined)
      return {
        notifications,
        unreadCount: notifications.filter((item) => !item.read).length,
      }
    }),
  markAllRead: () =>
    set((state) => {
      const notifications = state.notifications.map((item) => ({
        ...item,
        read: true,
      }))
      persist(notifications)
      // Best-effort server sync (no-op when the API is offline).
      fetch('/api/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
      }).catch(() => undefined)
      return { notifications, unreadCount: 0 }
    }),
  addNotification: (notification) =>
    set((state) => {
      const next: Notification = {
        ...notification,
        id: `n${Date.now()}`,
        read: false,
        createdAt: new Date().toISOString(),
      }
      const notifications = [next, ...state.notifications]
      persist(notifications)
      return {
        notifications,
        unreadCount: notifications.filter((item) => !item.read).length,
      }
    }),
}))
