import { useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { syncAuthFromSupabaseSession } from '@/lib/auth-sync'
import { supabase } from '@/lib/supabase'

/**
 * Keeps the Zustand auth store in sync with the real Supabase session.
 *
 * Supabase persists its own session in localStorage and refreshes tokens on
 * its own schedule — this bridge mirrors that into `useAuthStore` (which the
 * rest of the app already reads) and clears it on sign-out, including a
 * sign-out triggered from another tab. The `/_authenticated` route guard
 * additionally runs the same sync itself before redirecting, so a direct
 * deep link lands correctly even before this effect has had a chance to run.
 */
export function AuthSessionBridge() {
  useEffect(() => {
    void syncAuthFromSupabaseSession()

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
      sub.subscription.unsubscribe()
    }
  }, [])

  return null
}
