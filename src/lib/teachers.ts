/**
 * Real teacher directory — backed by the `teachers` table in Supabase
 * (public.teachers, readable by anyone via RLS). This replaced the
 * hardcoded `teachers` array that used to live in `src/lib/db.ts`: every
 * row here is a real database row, written by the teacher themselves via
 * the "Advanced teacher profile" editor — there is no sample/seed data.
 */
import { supabase } from './supabase'

/**
 * Explicit directory columns — never `select('*')`, so a future private
 * column on `teachers` cannot leak through the public directory. Mirrors
 * the `public_teachers` view in the Phase 2 migration.
 */
const TEACHER_COLUMNS =
  'id, user_id, name, subjects, grades, rating, reviews, price_etb, area, online, in_person, verified, bio, free_times, headline, languages, experience_years, qualifications, certifications, cv_url, intro_video_url'
/** Phase 4 adds `category`; until migration 20261223140000 is applied the
 * column does not exist, so reads retry without it (category defaults to
 * 'tutoring') instead of breaking the whole directory. */
const TEACHER_COLUMNS_V4 = `${TEACHER_COLUMNS}, category`

/**
 * Offering category (Phase 4): academic tutoring for students vs skills
 * training for adult trainees — the repo's "students to teachers and
 * trainers to trainees". This is a directory attribute, not an auth role:
 * sign-up roles stay learner/parent/teacher and trainees use the adult
 * self-booking path.
 */
export type TeacherCategory = 'tutoring' | 'training'

export function normalizeCategory(value: unknown): TeacherCategory {
  return value === 'training' ? 'training' : 'tutoring'
}

export interface Teacher {
  id: string
  name: string
  subjects: string[]
  grades: string
  rating: number
  reviews: number
  priceEtb: number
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
  category: TeacherCategory
}

/** Everything a teacher can set about themselves from their own editor. */
export interface TeacherProfileInput {
  name: string
  subjects: string[]
  grades: string
  priceEtb: number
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
  category?: TeacherCategory
}

interface TeacherRow {
  id: string
  name: string
  subjects: string[] | null
  grades: string | null
  rating: number | string | null
  reviews: number | null
  price_etb: number | null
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
  category?: string | null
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
    category: normalizeCategory(row.category),
  }
}

/** Loads the full public teacher directory, best verified/rated first. */
export async function fetchTeachers(): Promise<{
  teachers: Teacher[]
  error: string | null
}> {
  let data: TeacherRow[] | null = null
  let error: { message: string } | null = null
  ;({ data, error } = await supabase
    .from('teachers')
    .select(TEACHER_COLUMNS_V4)
    .order('rating', { ascending: false })
    .order('reviews', { ascending: false }))
  if (error && /category|schema cache|column/i.test(error.message)) {
    ;({ data, error } = await supabase
      .from('teachers')
      .select(TEACHER_COLUMNS)
      .order('rating', { ascending: false })
      .order('reviews', { ascending: false }))
  }

  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load teacher directory:', error.message)
    return { teachers: [], error: error.message }
  }
  return { teachers: (data as TeacherRow[]).map(fromRow), error: null }
}

export async function fetchTeacherRowById(id: string): Promise<Teacher | null> {
  const { data, error } = await supabase
    .from('teachers')
    .select(TEACHER_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  if (error || !data) {
    if (error) {
      // eslint-disable-next-line no-console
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
    .select(TEACHER_COLUMNS)
    .eq('user_id', auth.user.id)
    .maybeSingle()
  if (error || !data) {
    if (error) {
      // eslint-disable-next-line no-console
      console.error('[supabase] failed to load own teacher row:', error.message)
    }
    return null
  }
  return fromRow(data as TeacherRow)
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
    return { teacher: null, error: 'You must be signed in to save a teacher profile.' }
  }

  const baseRow = {
    id: auth.user.id,
    user_id: auth.user.id,
    name: input.name,
    subjects: input.subjects,
    grades: input.grades,
    price_etb: input.priceEtb,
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
  }
  // Preferred shape once the Phase 4 migration adds `category`; until then
  // retry without it so profile saving keeps working (the chosen category
  // simply is not stored yet — it is not faked anywhere).
  let data: TeacherRow | null = null
  let error: { message: string } | null = null
  ;({ data, error } = await supabase
    .from('teachers')
    .upsert(
      { ...baseRow, category: normalizeCategory(input.category) },
      { onConflict: 'user_id' }
    )
    .select(TEACHER_COLUMNS_V4)
    .single())
  if (error && /category|schema cache|column/i.test(error.message)) {
    ;({ data, error } = await supabase
      .from('teachers')
      .upsert(baseRow, { onConflict: 'user_id' })
      .select(TEACHER_COLUMNS)
      .single())
  }

  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to save teacher profile:', error.message)
    return { teacher: null, error: error.message }
  }
  return { teacher: data ? fromRow(data) : null, error: null }
}

/** Removes the signed-in user's own directory row (un-lists them). */
export async function deleteOwnTeacherProfile(): Promise<{ error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.' }
  const { error } = await supabase.from('teachers').delete().eq('user_id', auth.user.id)
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to delete teacher profile:', error.message)
    return { error: error.message }
  }
  return { error: null }
}
