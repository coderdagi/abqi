/**
 * Real in-app messaging — backed by `public.conversations`,
 * `public.messages` and `public.message_blocks` in Supabase (see
 * supabase/migrations/20270101090000_messaging.sql).
 *
 * One private conversation per booking, between the teacher and the
 * learner/parent who booked. RLS enforces who can read/send; staff can
 * read every conversation for safety oversight but cannot send as a
 * party. New messages notify the recipient in-app + Telegram DM from a
 * database trigger (no message body in the DM).
 */
import { supabase } from './supabase'

export interface ConversationSummary {
  id: string
  bookingId: string
  teacherId: string
  learnerId: string
  teacherName: string
  learnerName: string
  /** The other party (for staff oversight this is the teacher). */
  otherId: string
  otherName: string
  otherAvatarUrl: string | null
  subject: string
  bookingStatus: string
  lastMessageAt: string
  createdAt: string
  lastMessageBody: string | null
  lastMessageSenderId: string | null
  unreadCount: number
  blockedByMe: boolean
  messagingBlocked: boolean
}

export interface ChatMessage {
  id: string
  conversationId: string
  senderId: string
  body: string
  createdAt: string
  readAt: string | null
}

interface SummaryRow {
  id: string
  booking_id: string
  teacher_id: string
  learner_id: string
  teacher_name: string
  learner_name: string
  other_id: string
  other_name: string
  other_avatar_url: string | null
  subject: string | null
  booking_status: string
  last_message_at: string
  created_at: string
  last_message_body: string | null
  last_message_sender_id: string | null
  unread_count: number
  blocked_by_me: boolean
  messaging_blocked: boolean
}

interface MessageRow {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  created_at: string
  read_at: string | null
}

function summaryFromRow(row: SummaryRow): ConversationSummary {
  return {
    id: row.id,
    bookingId: row.booking_id,
    teacherId: row.teacher_id,
    learnerId: row.learner_id,
    teacherName: row.teacher_name,
    learnerName: row.learner_name,
    otherId: row.other_id,
    otherName: row.other_name,
    otherAvatarUrl: row.other_avatar_url,
    subject: row.subject ?? '',
    bookingStatus: row.booking_status,
    lastMessageAt: row.last_message_at,
    createdAt: row.created_at,
    lastMessageBody: row.last_message_body,
    lastMessageSenderId: row.last_message_sender_id,
    unreadCount: row.unread_count ?? 0,
    blockedByMe: row.blocked_by_me,
    messagingBlocked: row.messaging_blocked,
  }
}

export function messageFromRow(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.read_at,
  }
}

/** Messaging is open while the booking is not cancelled/declined. */
export function canMessageBooking(status: string): boolean {
  return status !== 'cancelled' && status !== 'declined'
}

export async function fetchMyConversations(): Promise<{
  conversations: ConversationSummary[]
  error: string | null
}> {
  const { data, error } = await supabase.rpc('list_my_conversations')
  if (error) return { conversations: [], error: error.message }
  return {
    conversations: ((data ?? []) as SummaryRow[]).map(summaryFromRow),
    error: null,
  }
}

export async function fetchConversation(
  conversationId: string
): Promise<{ conversation: ConversationSummary | null; error: string | null }> {
  const { data, error } = await supabase.rpc('get_conversation', {
    p_conversation_id: conversationId,
  })
  if (error) return { conversation: null, error: error.message }
  const row = ((data ?? []) as SummaryRow[])[0]
  return { conversation: row ? summaryFromRow(row) : null, error: null }
}

/**
 * Open (or fetch) the conversation for a booking, then the caller routes
 * to /messages/:id. Only the booking parties can do this — the RPC
 * raises a plain-language error otherwise.
 */
export async function openBookingConversation(
  bookingId: string
): Promise<{ conversationId: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('get_or_create_conversation', {
    p_booking_id: bookingId,
  })
  if (error) return { conversationId: null, error: error.message }
  const row = data as { id?: string } | null
  return {
    conversationId: row?.id ?? null,
    error: row?.id ? null : 'Conversation not found.',
  }
}

export async function fetchMessages(
  conversationId: string
): Promise<{ messages: ChatMessage[]; error: string | null }> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, conversation_id, sender_id, body, created_at, read_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(500)
  if (error) return { messages: [], error: error.message }
  return {
    messages: ((data ?? []) as MessageRow[]).map(messageFromRow),
    error: null,
  }
}

export async function sendMessage(
  conversationId: string,
  body: string
): Promise<{ message: ChatMessage | null; error: string | null }> {
  const trimmed = body.trim()
  if (!trimmed) return { message: null, error: 'Write a message first.' }
  if (trimmed.length > 2000) {
    return {
      message: null,
      error: 'Message is too long (2000 characters max).',
    }
  }
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { message: null, error: 'You must be signed in.' }
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: auth.user.id,
      body: trimmed,
    })
    .select('id, conversation_id, sender_id, body, created_at, read_at')
    .single()
  if (error) return { message: null, error: error.message }
  return { message: messageFromRow(data as MessageRow), error: null }
}

export async function markConversationRead(
  conversationId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('mark_conversation_read', {
    p_conversation_id: conversationId,
  })
  return { error: error ? error.message : null }
}

export async function fetchUnreadMessageCount(): Promise<number> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return 0
  const { count, error } = await supabase
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .neq('sender_id', auth.user.id)
    .is('read_at', null)
  return error ? 0 : (count ?? 0)
}

export async function blockUser(
  blockedId: string
): Promise<{ error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase
    .from('message_blocks')
    .insert({ blocker_id: auth.user.id, blocked_id: blockedId })
  // Already blocked is fine.
  if (error && !/duplicate|unique/i.test(error.message)) {
    return { error: error.message }
  }
  return { error: null }
}

export async function unblockUser(
  blockedId: string
): Promise<{ error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase
    .from('message_blocks')
    .delete()
    .eq('blocker_id', auth.user.id)
    .eq('blocked_id', blockedId)
  return { error: error ? error.message : null }
}

/** Report into the staff safety queue; message body is not copied. */
export async function reportConversation(
  conversationId: string,
  message: string,
  messageId?: string | null
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('report_conversation', {
    p_conversation_id: conversationId,
    p_message: message.trim() || null,
    p_message_id: messageId ?? null,
  })
  return { error: error ? error.message : null }
}

/**
 * Realtime: new/updated messages in one thread. RLS decides delivery.
 * Returns an unsubscribe function.
 */
export function subscribeToThread(
  conversationId: string,
  onMessage: (message: ChatMessage, event: 'INSERT' | 'UPDATE') => void
): () => void {
  const channel = supabase
    .channel(`messages-${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          onMessage(
            messageFromRow(payload.new as MessageRow),
            payload.eventType
          )
        }
      }
    )
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}

/** Realtime: any message change visible to me (for unread counts/list). */
export function subscribeToMyMessages(onChange: () => void): () => void {
  const channel = supabase
    .channel('messages-mine')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'conversations' },
      () => onChange()
    )
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}
