import { create } from 'zustand'
import { getCookie, setCookie } from '@/lib/cookies'

const NOTIFICATIONS_COOKIE = 'abqi_notifications'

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

const seedNotifications: Notification[] = [
  {
    id: 'n1',
    title: 'Payment approved',
    body: 'Your receipt for Mathematics (15 Dec) was verified',
    kind: 'payment',
    read: false,
    createdAt: hoursAgo(2),
  },
  {
    id: 'n2',
    title: 'Teacher answered your request',
    body: 'Selamawit accepted your English lesson',
    kind: 'booking',
    read: false,
    createdAt: hoursAgo(5),
  },
  {
    id: 'n3',
    title: 'Homework due Friday',
    body: 'Physics worksheet 4 is due this Friday',
    kind: 'lesson',
    read: false,
    createdAt: hoursAgo(9),
  },
  {
    id: 'n4',
    title: 'Payout sent',
    body: 'ETB 3,150 (PO-2026-048) was transferred to your wallet',
    kind: 'payout',
    read: true,
    createdAt: hoursAgo(26),
  },
  {
    id: 'n5',
    title: 'New safety report assigned',
    body: 'A safety report for Grade 8 needs your review',
    kind: 'system',
    read: true,
    createdAt: hoursAgo(30),
  },
  {
    id: 'n6',
    title: 'Material uploaded',
    body: 'Algebra worksheet 3 is now available in your materials',
    kind: 'lesson',
    read: true,
    createdAt: hoursAgo(50),
  },
  {
    id: 'n7',
    title: 'Lesson reminder',
    body: 'Mathematics with Dawit today 4:00 PM',
    kind: 'booking',
    read: true,
    createdAt: hoursAgo(72),
  },
  {
    id: 'n8',
    title: 'Ride claim approved',
    body: 'ETB 180 was approved for your ride claim',
    kind: 'payout',
    read: true,
    createdAt: hoursAgo(96),
  },
]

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
