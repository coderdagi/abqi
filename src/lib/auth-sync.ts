import { useAuthStore } from '@/stores/auth-store'
import { fetchCurrentUser, toAuthUser, type ApiUser } from '@/lib/api-auth'

/**
 * Mirrors the real Supabase session into `useAuthStore`, which is what the rest
 * of the app (and the `/_authenticated` route guard) actually reads.
 *
 * The session itself is held by Supabase Auth (Telegram sign-in) while
 * `useAuthStore` persists a display snapshot in a
 * plain cookie for fast, synchronous reads. Those two can drift: the
 * snapshot cookie can expire while the session is still valid, the session
 * can expire (or be signed out in another tab) while a snapshot remains, or
 * this is the first paint of a fresh tab. Call this before trusting an
 * "unauthenticated" read from the store so a still-valid session isn't
 * bounced to the sign-in page, and a dead one doesn't linger.
 *
 * Returns whether the user is authenticated once this resolves. When the
 * server cannot be reached the snapshot is left untouched and the return
 * value just reflects it — an outage must not sign everyone out locally.
 */
export async function syncAuthFromApiSession(): Promise<boolean> {
  const { auth } = useAuthStore.getState()
  const current = auth.user

  let user: ApiUser | null
  try {
    user = await fetchCurrentUser()
  } catch {
    return Boolean(current)
  }

  if (!user) {
    if (current) auth.reset()
    return false
  }

  // Clear any legacy token cookie left over from the previous auth system.
  if (auth.accessToken) auth.resetAccessToken()

  // Telegram accounts have no contact email; identity is the account id.
  const sameAccount =
    current &&
    current.accountNo === String(user.id).slice(0, 8).toUpperCase()
  if (
    sameAccount &&
    !user.roleChoicePending &&
    current.name === user.name &&
    current.role.join(',') === (user.roles?.length ? user.roles : [user.role]).join(',')
  ) {
    // Snapshot already reflects this session (keeps onboardingCompleted).
    return true
  }

  auth.setUser(
    toAuthUser(
      user,
      // A brand-new Google account must choose Teacher/Student/Parent
      // first: onboardingCompleted=false sends it to /welcome, where
      // the role choice is required (no silent learner default).
      // Otherwise keep the same account's snapshot flag, default true
      // (don't force /welcome on an existing user on a new device).
      user.roleChoicePending
        ? false
        : sameAccount
          ? (current.onboardingCompleted ?? true)
          : true
    )
  )
  return true
}
