/**
 * Current-user settings — real Supabase storage (profiles.name/phone/prefs).
 *
 * This used to call the Express API's `/api/me` endpoints. That server is
 * not deployed anywhere the production SPA can reach (Vercel serves static
 * files only), so every call silently failed there and the UI faked a
 * "(preview)" success — nothing a user typed into Settings was ever really
 * saved. `profiles` (RLS: a user can only read/update their own row) is now
 * the real, single source of truth, matching how auth/teachers already work.
 */
import { avatarOrDefault } from './default-images'
import { supabase } from './supabase'

/** Mirrors the old `/api/me` response shape so every caller stays unchanged. */
export interface Me {
  id: string | null
  name: string
  email: string
  role: string
  /** Every held role, active first: [role, ...additional_roles]. */
  roles: string[]
  phone: string
  avatarUrl: string
  status: string
  /** Brand-new Google account that has not chosen roles yet. */
  roleChoicePending: boolean
  createdAt: string | null
  prefs: Record<string, unknown>
}

interface ProfileRow {
  id: string
  email: string
  name: string
  role: string
  additional_roles?: string[] | null
  phone: string | null
  avatar_url?: string | null
  role_choice_pending?: boolean | null
  created_at: string
  prefs: Record<string, unknown> | null
}

function fromRow(row: ProfileRow): Me {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    roles: [
      ...new Set([
        row.role,
        ...(Array.isArray(row.additional_roles) ? row.additional_roles : []),
      ]),
    ],
    phone: row.phone ?? '',
    avatarUrl: avatarOrDefault(row.avatar_url, row.id),
    status: 'active',
    roleChoicePending: row.role_choice_pending === true,
    createdAt: row.created_at,
    prefs: row.prefs ?? {},
  }
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser()
  if (!data.user) throw new Error('Not signed in')
  return data.user.id
}

/**
 * Fetches the signed-in user's profile + saved preferences. The `email`
 * parameter is accepted only to keep the old call sites working — a real
 * session always resolves to the current user's own row (RLS forbids
 * reading anyone else's), so it is not sent anywhere.
 */
export async function fetchMe(_email?: string | null): Promise<Me> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()
  if (error) throw error
  return fromRow(data as ProfileRow)
}

/** Merge a patch into the stored prefs, one level deep per section — same contract the old API used. */
function mergePrefs(
  existing: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...existing }
  for (const [key, value] of Object.entries(patch)) {
    const prior = existing[key]
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      prior &&
      typeof prior === 'object' &&
      !Array.isArray(prior)
    ) {
      out[key] = { ...(prior as Record<string, unknown>), ...value }
    } else {
      out[key] = value
    }
  }
  return out
}

/** Updates name/phone and/or merges one or more preference sections. */
export async function patchMe(
  body: Record<string, unknown>,
  _email?: string | null
): Promise<Me> {
  const userId = await requireUserId()
  const { name, phone, prefs: prefsPatch, ...rest } = body as {
    name?: string
    phone?: string
    prefs?: Record<string, unknown>
    [key: string]: unknown
  }

  const update: Record<string, unknown> = { ...rest }
  if (typeof name === 'string') update.name = name
  if (typeof phone === 'string') update.phone = phone

  if (prefsPatch && typeof prefsPatch === 'object') {
    const { data: current, error: readError } = await supabase
      .from('profiles')
      .select('prefs')
      .eq('id', userId)
      .single()
    if (readError) throw readError
    update.prefs = mergePrefs(
      (current?.prefs as Record<string, unknown> | null) ?? {},
      prefsPatch
    )
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(update)
    .eq('id', userId)
    .select('*')
    .single()
  if (error) throw error
  return fromRow(data as ProfileRow)
}

/** Merge one settings section (notifications, appearance…) into saved prefs. */
export function savePrefs(
  section: string,
  data: Record<string, unknown>,
  email?: string | null
): Promise<Record<string, unknown>> {
  return savePrefsPatch({ [section]: data }, email)
}

/** Merge several preference sections (e.g. display + language) at once. */
export async function savePrefsPatch(
  patch: Record<string, unknown>,
  _email?: string | null
): Promise<Record<string, unknown>> {
  const me = await patchMe({ prefs: patch })
  return me.prefs
}
