import { useEffect } from 'react'
import { syncAuthFromApiSession } from '@/lib/auth-sync'
import { supabase } from '@/lib/supabase'

/**
 * Keeps the Zustand auth store in sync with the real Supabase session
 * (Telegram sign-in): syncs on mount, on Supabase auth-state changes
 * (sign-in/out, token refresh), and when the tab becomes visible again.
 * The `/_authenticated` route guard also runs the same sync itself.
 */
export function AuthSessionBridge() {
  useEffect(() => {
    void syncAuthFromApiSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void syncAuthFromApiSession()
    })

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncAuthFromApiSession()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [])

  return null
}
