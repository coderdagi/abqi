/**
 * Real, native live video rooms — backed by `public.live_rooms`. Replaces
 * the old "paste an external stream link" live-classes feature entirely:
 * a room here is just a database row, and the actual video call happens
 * over WebRTC with signaling on a Supabase Realtime private channel (see
 * `src/features/live/use-webrtc-room.ts`). No external service, no
 * separate account — only an existing Abqi sign-in is ever needed.
 */
import { supabase } from './supabase'

export type LiveRoomKind = 'lesson' | 'broadcast'
export type LiveRoomStatus = 'scheduled' | 'live' | 'ended'

export interface LiveRoom {
  id: string
  kind: LiveRoomKind
  bookingId: string | null
  hostId: string
  hostName: string
  title: string
  subject: string
  description: string
  status: LiveRoomStatus
  scheduledAt: string
  startedAt: string | null
  endedAt: string | null
  createdAt: string
}

interface LiveRoomRow {
  id: string
  kind: LiveRoomKind
  booking_id: string | null
  host_id: string
  host_name: string
  title: string
  subject: string | null
  description: string | null
  status: LiveRoomStatus
  scheduled_at: string
  started_at: string | null
  ended_at: string | null
  created_at: string
}

function fromRow(row: LiveRoomRow): LiveRoom {
  return {
    id: row.id,
    kind: row.kind,
    bookingId: row.booking_id,
    hostId: row.host_id,
    hostName: row.host_name,
    title: row.title,
    subject: row.subject ?? '',
    description: row.description ?? '',
    status: row.status,
    scheduledAt: row.scheduled_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
  }
}

/** Every broadcast class any signed-in user can discover and watch. */
export async function fetchBroadcastRooms(): Promise<{
  rooms: LiveRoom[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('live_rooms')
    .select('*')
    .eq('kind', 'broadcast')
    .order('scheduled_at', { ascending: false })
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load live classes:', error.message)
    return { rooms: [], error: error.message }
  }
  return { rooms: (data as LiveRoomRow[]).map(fromRow), error: null }
}

export async function createBroadcastRoom(input: {
  title: string
  subject?: string
  description?: string
  scheduledAt: string
}): Promise<{ room: LiveRoom | null; error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { room: null, error: 'You must be signed in.' }
  const { data: profile } = await supabase
    .from('profiles')
    .select('name')
    .eq('id', auth.user.id)
    .maybeSingle()

  const { data, error } = await supabase
    .from('live_rooms')
    .insert({
      kind: 'broadcast',
      host_id: auth.user.id,
      host_name: profile?.name || 'Teacher',
      title: input.title,
      subject: input.subject ?? null,
      description: input.description ?? null,
      scheduled_at: input.scheduledAt,
    })
    .select('*')
    .single()
  if (error) return { room: null, error: error.message }
  return { room: fromRow(data as LiveRoomRow), error: null }
}

/** Gets (or creates, if missing) the one real lesson room for a booking. */
export async function getOrCreateLessonRoom(input: {
  bookingId: string
  teacherId: string
  teacherName: string
  title: string
  subject: string
}): Promise<{ room: LiveRoom | null; error: string | null }> {
  const existing = await supabase
    .from('live_rooms')
    .select('*')
    .eq('booking_id', input.bookingId)
    .maybeSingle()
  if (existing.data) {
    return { room: fromRow(existing.data as LiveRoomRow), error: null }
  }

  const { data, error } = await supabase
    .from('live_rooms')
    .insert({
      kind: 'lesson',
      booking_id: input.bookingId,
      host_id: input.teacherId,
      host_name: input.teacherName,
      title: input.title,
      subject: input.subject,
    })
    .select('*')
    .single()
  if (error) {
    // A race with the other participant creating it at the same instant —
    // fetch what actually landed instead of failing the whole join.
    const retry = await supabase
      .from('live_rooms')
      .select('*')
      .eq('booking_id', input.bookingId)
      .maybeSingle()
    if (retry.data) return { room: fromRow(retry.data as LiveRoomRow), error: null }
    return { room: null, error: error.message }
  }
  return { room: fromRow(data as LiveRoomRow), error: null }
}

export async function updateRoomStatus(
  id: string,
  status: LiveRoomStatus
): Promise<{ room: LiveRoom | null; error: string | null }> {
  const patch: Record<string, unknown> = { status }
  if (status === 'live') patch.started_at = new Date().toISOString()
  if (status === 'ended') patch.ended_at = new Date().toISOString()
  const { data, error } = await supabase
    .from('live_rooms')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) return { room: null, error: error.message }
  return { room: fromRow(data as LiveRoomRow), error: null }
}

export async function deleteRoom(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('live_rooms').delete().eq('id', id)
  return { error: error?.message ?? null }
}
