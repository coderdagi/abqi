import { useEffect, useState } from 'react'
import { fetchOwnProfile, type Profile } from '@/lib/supabase'

/** The signed-in user's real Supabase profile row (role, name, teacher slug…). */
export function useOwnProfile() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchOwnProfile()
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { profile, loading }
}
