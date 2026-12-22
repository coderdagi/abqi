import { useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { fetchOwnProfile, supabase } from '@/lib/supabase'

/**
 * Keeps the Zustand auth store in sync with the real Supabase session.
 *
 * Supabase persists its own session in localStorage and refreshes tokens on
 * its own schedule — this bridge mirrors that into `useAuthStore` (which the
 * rest of the app already reads) and clears it on sign-out, including a
 * sign-out triggered from another tab.
 */
export function AuthSessionBridge() {
  useEffect(() => {
    let cancelled = false

    async function hydrate() {
      const { data } = await supabase.auth.getSession()
      const session = data.session
      const current = useAuthStore.getState().auth.user
      if (!session) {
        if (current) useAuthStore.getState().auth.reset()
        return
      }
      if (current && current.email === session.user.email) return

      const profile = await fetchOwnProfile()
      if (cancelled) return
      const name =
        profile?.name || session.user.email?.split('@')[0] || 'there'
      useAuthStore.getState().auth.setUser({
        accountNo: session.user.id.slice(0, 8).toUpperCase(),
        email: session.user.email ?? '',
        name,
        role: [profile?.role ?? 'learner'],
        exp: (session.expires_at ?? Date.now() / 1000 + 3600) * 1000,
      })
      useAuthStore.getState().auth.setAccessToken(session.access_token)
    }

    void hydrate()

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        useAuthStore.getState().auth.reset()
        return
      }
      if (session) {
        useAuthStore.getState().auth.setAccessToken(session.access_token)
      }
    })

    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  return null
}
