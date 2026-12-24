import { useEffect } from 'react'
import { syncAuthFromApiSession } from '@/lib/auth-sync'

/**
 * Keeps the Zustand auth store in sync with the real API session.
 *
 * The session is an httpOnly cookie, so there is no auth-state event stream
 * to subscribe to: this bridge re-checks `GET /api/auth/me` on mount and
 * whenever the tab becomes visible again, which also picks up a sign-out
 * (or sign-in) that happened in another tab. The `/_authenticated` route
 * guard additionally runs the same sync itself before redirecting, so a
 * direct deep link lands correctly even before this effect has run.
 */
export function AuthSessionBridge() {
  useEffect(() => {
    void syncAuthFromApiSession()

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncAuthFromApiSession()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [])

  return null
}
