import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { syncAuthFromSupabaseSession } from '@/lib/auth-sync'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const { auth } = useAuthStore.getState()
    // Fast path: the store already reflects a signed-in session (the common
    // case while navigating around the app), no need to wait on Supabase.
    if (auth.accessToken && auth.user) return

    // Slow path: the store looks signed-out, but that can just mean it
    // hasn't been hydrated yet — e.g. a fresh tab opened straight to a deep
    // link, or a cookie that expired while the longer-lived Supabase session
    // is still valid. Check the real session before giving up on the user.
    const authenticated = await syncAuthFromSupabaseSession()
    if (!authenticated) {
      throw redirect({
        to: '/sign-in',
        search: { redirect: location.href },
      })
    }
  },
  component: AuthenticatedLayout,
})
