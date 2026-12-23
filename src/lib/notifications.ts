/**
 * Real in-app notifications (Phase 4) — backed by `public.notifications`
 * (migration 20261223140100, NOT applied to production yet). Rows are
 * created server-side by database triggers on booking/payment/safety
 * events; the client can only read its own rows and mark them read (RLS).
 *
 * Honest degradation: until the migration is applied every call reports
 * `unavailable` and the UI shows an explicit "notifications are not
 * available yet" state. There are no seeded stranger notifications in
 * production; the old cookie seed only renders in explicit demo mode.
 *
 * Email/SMS/push are env-gated server-side hooks only (see
 * docs/runbook.md "Notification providers"). Nothing in the client ever
 * claims a message was sent.
 */
import { supabase } from './supabase'

export type NotificationKind =
  | 'booking'
  | 'payment'
  | 'lesson'
  | 'payout'
  | 'need'
  | 'support'
  | 'system'
  | 'safety'

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  /** In-app path the notification points at, e.g. '/bookings'. */
  link: string | null
  read: boolean
  createdAt: string
}

export type NotificationsStatus = 'ready' | 'unavailable' | 'error'

const KINDS: NotificationKind[] = [
  'booking',
  'payment',
  'lesson',
  'payout',
  'need',
  'support',
  'system',
  'safety',
]

export function normalizeKind(value: unknown): NotificationKind {
  return KINDS.includes(value as NotificationKind)
    ? (value as NotificationKind)
    : 'system'
}

interface NotificationRow {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  is_read: boolean
  created_at: string
}

export function notificationFromRow(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    kind: normalizeKind(row.kind),
    title: row.title,
    body: row.body,
    link: row.link,
    read: Boolean(row.is_read),
    createdAt: row.created_at,
  }
}

export function unreadCount(notifications: AppNotification[]): number {
  return notifications.filter((item) => !item.read).length
}

function isMissingTable(message: string): boolean {
  return /notifications|relation|schema cache|does not exist/i.test(message)
}

export async function fetchNotifications(): Promise<{
  status: NotificationsStatus
  notifications: AppNotification[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, title, body, link, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) {
    return {
      status: isMissingTable(error.message) ? 'unavailable' : 'error',
      notifications: [],
      error: error.message,
    }
  }
  return {
    status: 'ready',
    notifications: ((data ?? []) as NotificationRow[]).map(
      notificationFromRow
    ),
    error: null,
  }
}

export async function markNotificationRead(
  id: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', id)
  return { error: error?.message ?? null }
}

export async function markAllNotificationsRead(): Promise<{
  error: string | null
}> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('user_id', auth.user.id)
    .eq('is_read', false)
  return { error: error?.message ?? null }
}
