import { useAuthStore } from '@/stores/auth-store'
import { fetchOwnProfile, supabase } from '@/lib/supabase'

/**
 * Mirrors the real Supabase session into `useAuthStore`, which is what the
 * rest of the app (and the `/_authenticated` route guard) actually reads.
 *
 * Supabase keeps its own session in localStorage with a long-lived refresh
 * token, while `useAuthStore` persists a shorter-lived cookie snapshot for
 * fast, synchronous reads. Those two can drift — e.g. the cookie expires
 * before the Supabase session does, or this is the very first paint of a
 * fresh tab and the store hasn't been hydrated yet. Call this before trusting
 * an "unauthenticated" read from the store so a still-valid Supabase session
 * isn't bounced to the sign-in page.
 *
 * Returns whether the user is authenticated once this resolves.
 */
export async function syncAuthFromSupabaseSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  const session = data.session
  const current = useAuthStore.getState().auth.user

  if (!session) {
    if (current) useAuthStore.getState().auth.reset()
    return false
  }

  if (current && current.email === session.user.email) {
    // Store already reflects this session; make sure the token is current.
    useAuthStore.getState().auth.setAccessToken(session.access_token)
    return true
  }

  const profile = await fetchOwnProfile()
  const name = profile?.name || session.user.email?.split('@')[0] || 'there'
  useAuthStore.getState().auth.setUser({
    accountNo: session.user.id.slice(0, 8).toUpperCase(),
    email: session.user.email ?? '',
    name,
    role: [profile?.role ?? 'learner'],
    exp: (session.expires_at ?? Date.now() / 1000 + 3600) * 1000,
    // Default true (don't force) when the profile row can't be read — only
    // a confirmed `false` from the database should send someone to /welcome.
    onboardingCompleted: profile?.onboarding_completed ?? true,
  })
  useAuthStore.getState().auth.setAccessToken(session.access_token)
  return true
}
