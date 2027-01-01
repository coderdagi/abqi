/**
 * Real in-app notifications — backed by `public.notifications` in
 * Supabase (see supabase/migrations/*_notifications.sql).
 *
 * Rows are inserted only by database triggers on booking/payment
 * changes (and by staff/service role); the signed-in user can read
 * their own rows and mark them read. RLS enforces all of this — the
 * queries below are additionally scoped to the current user.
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
  | 'verification'
  | 'message'
  | 'course'
  | 'travel'

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  /** In-app path to open, e.g. '/bookings'. Null when there is none. */
  link: string | null
  bookingId: string | null
  read: boolean
  createdAt: string
}

interface NotificationRow {
  id: string
  kind: string
  title: string
  body: string | null
  link: string | null
  booking_id: string | null
  read_at: string | null
  created_at: string
}

const KINDS: readonly NotificationKind[] = [
  'booking',
  'payment',
  'lesson',
  'payout',
  'need',
  'support',
  'system',
  'verification',
  'message',
  'course',
  'travel',
]

function fromRow(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    kind: KINDS.includes(row.kind as NotificationKind)
      ? (row.kind as NotificationKind)
      : 'system',
    title: row.title,
    body: row.body ?? '',
    link: row.link,
    bookingId: row.booking_id,
    read: row.read_at !== null,
    createdAt: row.created_at,
  }
}

export async function fetchMyNotifications(): Promise<{
  notifications: AppNotification[]
  error: string | null
}> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { notifications: [], error: null }
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, title, body, link, booking_id, read_at, created_at')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) {
    if (import.meta.env.DEV)
      console.error('[supabase] failed to load notifications:', error.message)
    return { notifications: [], error: error.message }
  }
  return {
    notifications: (data as NotificationRow[]).map(fromRow),
    error: null,
  }
}

export async function markNotificationRead(
  id: string
): Promise<{ error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', auth.user.id)
    .is('read_at', null)
  return { error: error ? error.message : null }
}

export async function markAllNotificationsRead(): Promise<{
  error: string | null
}> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', auth.user.id)
    .is('read_at', null)
  return { error: error ? error.message : null }
}
