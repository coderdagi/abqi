/**
 * Real teacher reviews and replies — backed by `public.reviews` and
 * `public.review_replies` in Supabase (see `supabase/migrations/`). Every
 * review is tied to a real completed booking and a real reviewer; the
 * teacher's aggregate rating and review count are recomputed by a database
 * trigger, never set by hand. This replaces the fabricated
 * `teachers.recent_reviews` jsonb blob and the client-only "board reviews"
 * shown on the old teacher profile dialog.
 */
import { fetchOwnProfile, supabase } from './supabase'

export interface ReviewReply {
  id: string
  reviewId: string
  teacherId: string
  body: string
  createdAt: string
  updatedAt: string
}

export interface Review {
  id: string
  bookingId: string
  teacherId: string
  reviewerId: string
  reviewerName: string
  stars: number
  body: string
  createdAt: string
  updatedAt: string
  reply: ReviewReply | null
}

interface ReviewReplyRow {
  id: string
  review_id: string
  teacher_id: string
  body: string
  created_at: string
  updated_at: string
}

interface ReviewRow {
  id: string
  booking_id: string
  teacher_id: string
  reviewer_id: string
  reviewer_name: string
  stars: number
  body: string
  created_at: string
  updated_at: string
  review_replies: ReviewReplyRow[] | ReviewReplyRow | null
}

function replyFromRow(row: ReviewReplyRow): ReviewReply {
  return {
    id: row.id,
    reviewId: row.review_id,
    teacherId: row.teacher_id,
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function fromRow(row: ReviewRow): Review {
  const replyRow = Array.isArray(row.review_replies)
    ? (row.review_replies[0] ?? null)
    : row.review_replies
  return {
    id: row.id,
    bookingId: row.booking_id,
    teacherId: row.teacher_id,
    reviewerId: row.reviewer_id,
    reviewerName: row.reviewer_name,
    stars: row.stars,
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reply: replyRow ? replyFromRow(replyRow) : null,
  }
}

/** Every real review for a teacher's public profile, newest first. */
export async function fetchTeacherReviews(teacherId: string): Promise<{
  reviews: Review[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('reviews')
    .select('*, review_replies(*)')
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load teacher reviews:', error.message)
    return { reviews: [], error: error.message }
  }
  return { reviews: (data as ReviewRow[]).map(fromRow), error: null }
}

/** Reviews left about the signed-in teacher — for their own reply inbox. */
export async function fetchMyReceivedReviews(): Promise<{
  reviews: Review[]
  error: string | null
}> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { reviews: [], error: 'You must be signed in.' }
  return fetchTeacherReviews(auth.user.id)
}

/**
 * Submits a real review for a completed booking. RLS enforces the booking
 * belongs to the signed-in parent, is `completed`, and is assigned to the
 * teacher being rated — this is the only real gate for leaving a review.
 */
export async function submitReview(input: {
  bookingId: string
  teacherId: string
  stars: number
  body: string
}): Promise<{ review: Review | null; error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { review: null, error: 'You must be signed in.' }
  const profile = await fetchOwnProfile()
  const reviewerName = profile?.name || auth.user.email?.split('@')[0] || 'A parent'

  const { data, error } = await supabase
    .from('reviews')
    .insert({
      booking_id: input.bookingId,
      teacher_id: input.teacherId,
      reviewer_id: auth.user.id,
      reviewer_name: reviewerName,
      stars: input.stars,
      body: input.body,
    })
    .select('*, review_replies(*)')
    .single()
  if (error) return { review: null, error: error.message }
  return { review: fromRow(data as ReviewRow), error: null }
}

/** Edits the signed-in reviewer's own review (same booking-ownership gate). */
export async function updateReview(
  reviewId: string,
  input: { stars: number; body: string }
): Promise<{ review: Review | null; error: string | null }> {
  const { data, error } = await supabase
    .from('reviews')
    .update({ stars: input.stars, body: input.body })
    .eq('id', reviewId)
    .select('*, review_replies(*)')
    .single()
  if (error) return { review: null, error: error.message }
  return { review: fromRow(data as ReviewRow), error: null }
}

/**
 * Writes or edits the teacher's public reply to one of their reviews —
 * real commenting, one reply per review (upsert on the unique review_id).
 */
export async function replyToReview(
  reviewId: string,
  body: string
): Promise<{ reply: ReviewReply | null; error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { reply: null, error: 'You must be signed in.' }
  const { data, error } = await supabase
    .from('review_replies')
    .upsert(
      { review_id: reviewId, teacher_id: auth.user.id, body },
      { onConflict: 'review_id' }
    )
    .select('*')
    .single()
  if (error) return { reply: null, error: error.message }
  return { reply: replyFromRow(data as ReviewReplyRow), error: null }
}

export async function deleteReviewReply(
  reviewId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('review_replies')
    .delete()
    .eq('review_id', reviewId)
  return { error: error?.message ?? null }
}
