import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { syncAuthFromSupabaseSession } from '@/lib/auth-sync'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { canAccessRoute } from '@/lib/route-guards'
import { DEMO_MODE } from '@/lib/runtime-config'

/** Per-route role guard mirroring permissions.ts (Phase 3). */
function enforceRouteGuard(pathname: string) {
  const role = useAuthStore.getState().auth.user?.role[0]
  if (!canAccessRoute(role, pathname, DEMO_MODE)) {
    throw redirect({ to: '/403' })
  }
}

/** Every onboarding-exempt route: the splash itself, and signing out. */
function needsOnboardingRedirect(pathname: string): boolean {
  return !pathname.startsWith('/welcome')
}

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const { auth } = useAuthStore.getState()
    // Fast path: the store already reflects a signed-in session (the common
    // case while navigating around the app), no need to wait on Supabase.
    if (auth.accessToken && auth.user) {
      if (
        auth.user.onboardingCompleted === false &&
        needsOnboardingRedirect(location.pathname)
      ) {
        throw redirect({ to: '/welcome' })
      }
      enforceRouteGuard(location.pathname)
      return
    }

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
    const refreshed = useAuthStore.getState().auth.user
    if (
      refreshed?.onboardingCompleted === false &&
      needsOnboardingRedirect(location.pathname)
    ) {
      throw redirect({ to: '/welcome' })
    }
    enforceRouteGuard(location.pathname)
  },
  component: AuthenticatedLayout,
})
