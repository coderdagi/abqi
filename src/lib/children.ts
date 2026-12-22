/**
 * Real children/family data — backed by `public.children` in Supabase
 * (RLS: a parent can only see and manage their own children; admins/owners
 * can read all). Replaces the sample `children` array in `src/lib/db.ts`.
 */
import { supabase } from './supabase'

export interface Child {
  id: string
  parentId: string
  name: string
  grade: string
  birthYear: number | null
  subjects: string[]
  consent: string
}

export interface ChildInput {
  name: string
  grade: string | null
  birthYear: number | null
  subjects: string[]
  consent: string | null
}

interface ChildRow {
  id: string
  parent_id: string
  name: string
  grade: string | null
  birth_year: number | null
  subjects: string[] | null
  consent: string | null
}

function fromRow(row: ChildRow): Child {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    grade: row.grade ?? '',
    birthYear: row.birth_year,
    subjects: row.subjects ?? [],
    consent: row.consent ?? '',
  }
}

/** The signed-in parent's own children. */
export async function fetchMyChildren(): Promise<{
  children: Child[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('children')
    .select('*')
    .order('name', { ascending: true })
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load children:', error.message)
    return { children: [], error: error.message }
  }
  return { children: (data as ChildRow[]).map(fromRow), error: null }
}

export async function createChild(
  input: ChildInput
): Promise<{ child: Child | null; error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { child: null, error: 'You must be signed in.' }
  const { data, error } = await supabase
    .from('children')
    .insert({
      parent_id: auth.user.id,
      name: input.name,
      grade: input.grade,
      birth_year: input.birthYear,
      subjects: input.subjects,
      consent: input.consent,
    })
    .select('*')
    .single()
  if (error) return { child: null, error: error.message }
  return { child: fromRow(data as ChildRow), error: null }
}

export async function updateChild(
  id: string,
  input: ChildInput
): Promise<{ child: Child | null; error: string | null }> {
  const { data, error } = await supabase
    .from('children')
    .update({
      name: input.name,
      grade: input.grade,
      birth_year: input.birthYear,
      subjects: input.subjects,
      consent: input.consent,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) return { child: null, error: error.message }
  return { child: fromRow(data as ChildRow), error: null }
}

export async function deleteChild(id: string): Promise<{ error: string | null }> {
  // A child with open bookings cannot be removed — bookings.child_id is a
  // FK without ON DELETE CASCADE from this side, so Postgres raises a
  // foreign-key violation (23503) which we surface as a clear message.
  const { error } = await supabase.from('children').delete().eq('id', id)
  if (error) {
    if (error.code === '23503') {
      return { error: 'This child has bookings — cancel them first.' }
    }
    return { error: error.message }
  }
  return { error: null }
}
