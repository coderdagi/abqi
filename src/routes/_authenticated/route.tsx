import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { syncAuthFromApiSession } from '@/lib/auth-sync'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'

/** Every onboarding-exempt route: the splash itself, and signing out. */
function needsOnboardingRedirect(pathname: string): boolean {
  return !pathname.startsWith('/welcome')
}

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const { auth } = useAuthStore.getState()
    // Fast path: the store already reflects a signed-in session (the common
    // case while navigating around the app), no need to wait on the API.
    // The real session is an httpOnly cookie; the store is its snapshot.
    if (auth.user) {
      if (
        auth.user.onboardingCompleted === false &&
        needsOnboardingRedirect(location.pathname)
      ) {
        throw redirect({ to: '/welcome' })
      }
      return
    }

    // Slow path: the store looks signed-out, but that can just mean it
    // hasn't been hydrated yet — e.g. a fresh tab opened straight to a deep
    // link, or a snapshot cookie that expired while the httpOnly session
    // cookie is still valid. Check the real session before giving up.
    const authenticated = await syncAuthFromApiSession()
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
  },
  component: AuthenticatedLayout,
})
