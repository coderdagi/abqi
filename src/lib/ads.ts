import {
  customAddressFromRow,
  customAddressToRow,
  type CustomAddress,
} from './custom-address'
import { normalizePriceType, type PriceType } from './pricing'
import { avatarOrDefault, bannerForSubject } from './default-images'
import { supabase } from './supabase'

export type { CustomAddress }
export type { PriceType }

export type AdFormat = 'online' | 'in-person' | 'both'
export type AdStatus = 'active' | 'paused' | 'hidden'

export interface TeacherAd {
  id: string
  userId: string
  teacherName: string
  teacherAvatar: string
  title: string
  subject: string
  description: string
  priceEtb: number
  priceType: PriceType
  format: AdFormat
  area: string
  level: string
  durationMinutes: number
  imageUrls: string[]
  status: AdStatus
  createdAt: string
  /** Exact custom address — only on own/staff (manageable) views. */
  customAddress: CustomAddress | null
}

export interface AdInput {
  title: string
  subject: string
  description: string
  priceEtb: number
  priceType: PriceType
  format: AdFormat
  area: string
  level: string
  durationMinutes: number
  imageUrls: string[]
  status: 'active' | 'paused'
  /** Exact custom address when area is "Other"; null clears it. */
  customAddress?: CustomAddress | null
}

interface AdRow {
  id: string
  user_id: string
  title: string
  subject: string
  description: string
  price_etb: number
  price_type: string | null
  format: AdFormat
  area: string
  level: string
  duration_minutes: number
  image_urls: string[] | null
  status: AdStatus
  created_at: string
}

function fromRow(
  row: AdRow,
  names: Map<string, { name: string; avatar: string }>
): TeacherAd {
  const teacher = names.get(row.user_id)
  return {
    id: row.id,
    userId: row.user_id,
    teacherName: teacher?.name ?? 'Abqi teacher',
    teacherAvatar: avatarOrDefault(teacher?.avatar, row.user_id),
    title: row.title,
    subject: row.subject,
    description: row.description,
    priceEtb: row.price_etb,
    priceType: normalizePriceType(row.price_type),
    format: row.format,
    area: row.area,
    level: row.level,
    durationMinutes: row.duration_minutes,
    imageUrls: row.image_urls?.length ? row.image_urls : [bannerForSubject(row.subject)],
    status: row.status,
    createdAt: row.created_at,
    customAddress: null,
  }
}

async function teacherNames(rows: AdRow[]) {
  const ids = [...new Set(rows.map((r) => r.user_id))]
  const map = new Map<string, { name: string; avatar: string }>()
  if (!ids.length) return map
  const { data } = await supabase
    .from('public_teacher_profiles')
    .select('id,name,avatar_url')
    .in('id', ids)
  for (const p of data ?? []) {
    map.set(p.id as string, {
      name: (p.name as string) || 'Abqi teacher',
      avatar: (p.avatar_url as string) || '',
    })
  }
  // Own/staff views may include unverified teachers not in the public view.
  const missing = ids.filter((id) => !map.has(id))
  if (missing.length) {
    const { data: teachers } = await supabase
      .from('teachers')
      .select('user_id,name')
      .in('user_id', missing)
    for (const t of teachers ?? []) {
      map.set(t.user_id as string, {
        name: (t.name as string) || 'Abqi teacher',
        avatar: '',
      })
    }
  }
  return map
}

async function toAds(rows: AdRow[] | null): Promise<TeacherAd[]> {
  const list = rows ?? []
  const names = await teacherNames(list)
  return list.map((r) => fromRow(r, names))
}

/** Public ads (RLS: active + verified teacher only), newest first. */
export async function fetchAds(): Promise<{
  ads: TeacherAd[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('teacher_ads')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return { ads: [], error: error.message }
  return { ads: await toAds(data as AdRow[]), error: null }
}

export async function fetchAd(id: string): Promise<TeacherAd | null> {
  const { data, error } = await supabase
    .from('teacher_ads')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null
  const [ad] = await toAds([data as AdRow])
  return ad ?? null
}

/** Signed-in teacher's own ads (any status), or all ads for staff. */
export async function fetchManageableAds(): Promise<TeacherAd[]> {
  const { data, error } = await supabase
    .from('teacher_ads')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return []
  const ads = await toAds(data as AdRow[])
  // Attach exact custom addresses the viewer may see (own ads / staff).
  // Public fetchAds/fetchAd never do this: listings show sub-city + city.
  if (ads.length) {
    const { data: privateRows } = await supabase
      .from('ad_private_addresses')
      .select('ad_id,city,sub_city,kebele,landmark')
      .in(
        'ad_id',
        ads.map((ad) => ad.id)
      )
    const byAd = new Map(
      (privateRows ?? []).map((row) => [
        row.ad_id as string,
        customAddressFromRow(row),
      ])
    )
    for (const ad of ads) ad.customAddress = byAd.get(ad.id) ?? null
  }
  return ads
}

async function saveAdCustomAddress(
  adId: string,
  customAddress: CustomAddress | null | undefined
): Promise<string | null> {
  if (customAddress === undefined) return null
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return 'Sign in as a teacher first.'
  const { error } = customAddress
    ? await supabase.from('ad_private_addresses').upsert(
        {
          ad_id: adId,
          user_id: auth.user.id,
          ...customAddressToRow(customAddress),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'ad_id' }
      )
    : await supabase.from('ad_private_addresses').delete().eq('ad_id', adId)
  return error?.message ?? null
}

function toRow(input: AdInput) {
  return {
    title: input.title.trim(),
    subject: input.subject,
    description: input.description.trim(),
    price_etb: input.priceEtb,
    price_type: input.priceType,
    format: input.format,
    area: input.area.trim(),
    level: input.level.trim(),
    duration_minutes: input.durationMinutes,
    image_urls: input.imageUrls.slice(0, 6),
    status: input.status,
  }
}

export async function createAd(
  input: AdInput
): Promise<{ error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'Sign in as a teacher first.' }
  const { data, error } = await supabase
    .from('teacher_ads')
    .insert({ ...toRow(input), user_id: auth.user.id })
    .select('id')
    .single()
  if (error || !data)
    return { error: error?.message ?? 'Could not post the ad.' }
  return {
    error: await saveAdCustomAddress(data.id as string, input.customAddress),
  }
}

export async function updateAd(
  id: string,
  input: AdInput
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('teacher_ads')
    .update(toRow(input))
    .eq('id', id)
  if (error) return { error: error.message }
  return { error: await saveAdCustomAddress(id, input.customAddress) }
}

export async function setAdStatus(
  id: string,
  status: AdStatus
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('teacher_ads')
    .update({ status })
    .eq('id', id)
  return { error: error?.message ?? null }
}

export async function deleteAd(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('teacher_ads').delete().eq('id', id)
  return { error: error?.message ?? null }
}
