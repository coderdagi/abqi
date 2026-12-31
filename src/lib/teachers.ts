/**
 * Real teacher directory — backed by the `teachers` table in Supabase
 * (public.teachers, readable by anyone via RLS). This replaced the
 * hardcoded `teachers` array that used to live in `src/lib/db.ts`: every
 * row here is a real database row, written by the teacher themselves via
 * the "Advanced teacher profile" editor — there is no sample/seed data.
 */
import {
  customAddressFromRow,
  customAddressToRow,
  type CustomAddress,
} from './custom-address'
import { normalizePriceType, type PriceType } from './pricing'
import { avatarOrDefault } from './default-images'
import { supabase } from './supabase'

export type { CustomAddress }
export type { PriceType }

export interface Teacher {
  id: string
  name: string
  subjects: string[]
  grades: string
  rating: number
  reviews: number
  priceEtb: number
  priceType: PriceType
  area: string
  online: boolean
  inPerson: boolean
  verified: boolean
  bio: string
  freeTimes: string[]
  headline: string
  languages: string[]
  experienceYears: number | null
  qualifications: string
  certifications: string
  cvUrl: string
  introVideoUrl: string
  avatarUrl: string
  userId: string
  verificationStatus: VerificationStatus
  verificationRejectionReason: string
  verificationSubmittedAt: string | null
  verificationReviewedAt: string | null
  /** Exact custom address — only populated on the owner's own row. */
  customAddress: CustomAddress | null
}

export type VerificationStatus = 'missing' | 'pending' | 'verified' | 'rejected'

/** Everything a teacher can set about themselves from their own editor. */
export interface TeacherProfileInput {
  name: string
  subjects: string[]
  grades: string
  priceEtb: number
  priceType: PriceType
  area: string
  online: boolean
  inPerson: boolean
  bio: string
  freeTimes: string[]
  headline: string
  languages: string[]
  experienceYears: number | null
  qualifications: string
  certifications: string
  cvUrl: string
  introVideoUrl: string
  /** Exact custom address when area is "Other"; null clears it. */
  customAddress?: CustomAddress | null
}

interface TeacherRow {
  id: string
  name: string
  subjects: string[] | null
  grades: string | null
  rating: number | string | null
  reviews: number | null
  price_etb: number | null
  price_type: string | null
  area: string | null
  online: boolean | null
  in_person: boolean | null
  verified: boolean | null
  bio: string | null
  free_times: string[] | null
  headline: string | null
  languages: string[] | null
  experience_years: number | null
  qualifications: string | null
  certifications: string | null
  cv_url: string | null
  intro_video_url: string | null
  user_id: string | null
  verification_status: string | null
  verification_rejection_reason: string | null
  verification_submitted_at: string | null
  verification_reviewed_at: string | null
}

function fromRow(row: TeacherRow): Teacher {
  return {
    id: row.id,
    name: row.name,
    subjects: row.subjects ?? [],
    grades: row.grades ?? '',
    rating: Number(row.rating ?? 0),
    reviews: row.reviews ?? 0,
    priceEtb: row.price_etb ?? 0,
    priceType: normalizePriceType(row.price_type),
    area: row.area ?? '',
    online: Boolean(row.online),
    inPerson: Boolean(row.in_person),
    verified: Boolean(row.verified),
    bio: row.bio ?? '',
    freeTimes: row.free_times ?? [],
    headline: row.headline ?? '',
    languages: row.languages ?? [],
    experienceYears: row.experience_years,
    qualifications: row.qualifications ?? '',
    certifications: row.certifications ?? '',
    cvUrl: row.cv_url ?? '',
    introVideoUrl: row.intro_video_url ?? '',
    avatarUrl: '',
    userId: row.user_id ?? row.id,
    verificationStatus: ([
      'missing',
      'pending',
      'verified',
      'rejected',
    ].includes(row.verification_status ?? '')
      ? row.verification_status
      : row.verified
        ? 'verified'
        : 'missing') as VerificationStatus,
    verificationRejectionReason: row.verification_rejection_reason ?? '',
    verificationSubmittedAt: row.verification_submitted_at,
    verificationReviewedAt: row.verification_reviewed_at,
    customAddress: null,
  }
}

/** Loads the full public teacher directory, best verified/rated first. */
export async function fetchTeachers(): Promise<{
  teachers: Teacher[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('teachers')
    .select('*')
    .order('rating', { ascending: false })
    .order('reviews', { ascending: false })

  if (error) {
    if (import.meta.env.DEV)
      console.error(
        '[supabase] failed to load teacher directory:',
        error.message
      )
    return { teachers: [], error: error.message }
  }
  const teachers = (data as TeacherRow[]).map(fromRow)
  const { data: profiles } = await supabase
    .from('public_teacher_profiles')
    .select('id,avatar_url')
  const avatars = new Map(
    (profiles ?? []).map((p) => [
      p.id as string,
      (p.avatar_url as string) || '',
    ])
  )
  for (const teacher of teachers)
    teacher.avatarUrl = avatarOrDefault(avatars.get(teacher.id), teacher.id)
  return { teachers, error: null }
}

export async function fetchTeacherRowById(id: string): Promise<Teacher | null> {
  const { data, error } = await supabase
    .from('teachers')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) {
    if (error) {
      if (import.meta.env.DEV)
        console.error('[supabase] failed to load teacher:', error.message)
    }
    return null
  }
  return fromRow(data as TeacherRow)
}

/** The signed-in user's own directory row, or null if they haven't listed themselves yet. */
export async function fetchOwnTeacherRow(): Promise<Teacher | null> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null
  const { data, error } = await supabase
    .from('teachers')
    .select('*')
    .eq('user_id', auth.user.id)
    .maybeSingle()
  if (error || !data) {
    if (error) {
      if (import.meta.env.DEV)
        console.error(
          '[supabase] failed to load own teacher row:',
          error.message
        )
    }
    return null
  }
  const teacher = fromRow(data as TeacherRow)
  const { data: privateAddress } = await supabase
    .from('teacher_private_addresses')
    .select('city,sub_city,kebele,landmark')
    .eq('user_id', auth.user.id)
    .maybeSingle()
  teacher.customAddress = customAddressFromRow(privateAddress)
  return teacher
}

/**
 * Creates or updates the signed-in user's own directory row — this is the
 * only way a teacher appears in the public directory. One row per user,
 * enforced by a unique constraint + RLS (`auth.uid() = user_id`).
 */
export async function saveOwnTeacherProfile(
  input: TeacherProfileInput
): Promise<{ teacher: Teacher | null; error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) {
    return {
      teacher: null,
      error: 'You must be signed in to save a teacher profile.',
    }
  }

  const { data, error } = await supabase
    .from('teachers')
    .upsert(
      {
        id: auth.user.id,
        user_id: auth.user.id,
        name: input.name,
        subjects: input.subjects,
        grades: input.grades,
        price_etb: input.priceEtb,
        price_type: input.priceType,
        area: input.area,
        online: input.online,
        in_person: input.inPerson,
        bio: input.bio,
        free_times: input.freeTimes,
        headline: input.headline,
        languages: input.languages,
        experience_years: input.experienceYears,
        qualifications: input.qualifications,
        certifications: input.certifications,
        cv_url: input.cvUrl,
        intro_video_url: input.introVideoUrl,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single()

  if (error) {
    if (import.meta.env.DEV)
      console.error('[supabase] failed to save teacher profile:', error.message)
    return { teacher: null, error: error.message }
  }
  // Exact custom address lives in its own private table (RLS: owner,
  // staff, confirmed booking parties) — never in the public teachers row,
  // whose `area` holds only "Sub-city, City". Switching back to a preset
  // area clears the private row.
  if (input.customAddress !== undefined) {
    const { error: addressError } = input.customAddress
      ? await supabase.from('teacher_private_addresses').upsert(
          {
            user_id: auth.user.id,
            ...customAddressToRow(input.customAddress),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )
      : await supabase
          .from('teacher_private_addresses')
          .delete()
          .eq('user_id', auth.user.id)
    if (addressError) return { teacher: null, error: addressError.message }
  }
  const teacher = fromRow(data as TeacherRow)
  teacher.customAddress = input.customAddress ?? null
  return { teacher, error: null }
}

/** Removes the signed-in user's own directory row (un-lists them). */
export async function deleteOwnTeacherProfile(): Promise<{
  error: string | null
}> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase
    .from('teachers')
    .delete()
    .eq('user_id', auth.user.id)
  if (error) {
    if (import.meta.env.DEV)
      console.error(
        '[supabase] failed to delete teacher profile:',
        error.message
      )
    return { error: error.message }
  }
  return { error: null }
}
