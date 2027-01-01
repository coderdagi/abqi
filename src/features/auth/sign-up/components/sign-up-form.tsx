import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  miniAppTelegramLogin,
  toAuthUser,
  type ApiUser,
  type SignupRole,
} from '@/lib/api-auth'
import {
  currentAppReturn,
  redirectToAppReturnIfRequested,
} from '@/lib/app-return'
import { roleLabel } from '@/lib/roles'
import { miniAppInitData } from '@/lib/telegram-miniapp'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { GoogleLoginButton } from '@/components/google-login-button'
import { RoleChoice } from '@/components/role-choice'
import { TelegramLoginButton } from '@/components/telegram-login-button'

/**
 * Telegram / Google sign-up. New users MUST choose at least one role —
 * Teacher, Student and/or Parent (multi-select, nothing pre-selected).
 * Chosen roles are applied server-side: a brand-new account is created
 * with them, an existing account gains any it did not already hold.
 *
 * Inside the Telegram Mini App there is NO OAuth popup (it fails there
 * with "Authentication failed"): the signed initData is exchanged
 * directly via telegramLogin({ init_data }, roles), exactly like
 * sign-in. Outside Telegram the official OAuth button is used, with
 * its own clear error + retry + "Open @Abqibot" fallback.
 */
export function SignUpForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const [roles, setRoles] = useState<SignupRole[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const { auth } = useAuthStore()
  // Captured once: initData does not change during the page's life.
  const [initData] = useState(() => miniAppInitData())

  // Remember a valid ?app_return=abqi://auth-callback (Expo app) so
  // it survives role choice and the Google redirect; handleSuccess
  // hands the session back to the app when sign-up finishes.
  useEffect(() => {
    currentAppReturn()
  }, [])

  async function handleSuccess({
    user,
    isNewUser,
  }: {
    user: ApiUser
    isNewUser: boolean
  }) {
    auth.setUser(toAuthUser(user, !isNewUser))
    auth.resetAccessToken()
    if (isNewUser) {
      toast.success(`Welcome to Abqi, ${user.name}!`)
    } else {
      const held = user.roles.map(roleLabel).join(', ')
      toast.success(
        `Welcome back, ${user.name}! You already have an account — it now has: ${held}.`
      )
    }
    try {
      if (await redirectToAppReturnIfRequested()) return
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Sign-in finished, but returning to the Abqi app failed. Please try again.'
      setError(message)
      toast.error(message)
      return
    }
    navigate({ to: isNewUser ? '/welcome' : '/dashboard', replace: true })
  }

  async function createWithMiniApp() {
    if (!initData || roles.length === 0 || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await miniAppTelegramLogin(initData, roles)
      await handleSuccess(result)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Telegram sign-up failed. Please try again.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('grid gap-4', className)} {...props}>
      <RoleChoice value={roles} onChange={setRoles} disabled={busy} />
      {initData ? (
        <>
          <Button
            type='button'
            className='h-14 w-full text-base font-semibold'
            disabled={roles.length === 0 || busy}
            aria-busy={busy}
            onClick={() => void createWithMiniApp()}
          >
            {busy ? (
              <>
                <Loader2 className='size-5 animate-spin' aria-hidden />
                Creating your account…
              </>
            ) : (
              'Create account with Telegram'
            )}
          </Button>
          {error ? (
            <div className='grid gap-2 text-center'>
              <p className='text-sm text-destructive'>{error}</p>
              <Button
                type='button'
                variant='outline'
                className='min-h-11'
                disabled={busy || roles.length === 0}
                onClick={() => void createWithMiniApp()}
              >
                Try again
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <TelegramLoginButton
          roles={roles}
          disabled={roles.length === 0}
          onSuccess={(result) => void handleSuccess(result)}
        />
      )}
      {/* Google with the roles above pre-chosen (applied on return to
          /sign-in for a brand-new account; existing accounts keep
          theirs). Hidden until Google is enabled in Supabase. */}
      <GoogleLoginButton
        roles={roles}
        disabled={roles.length === 0 || busy}
        label='Create account with Google'
      />
      <p className='text-center text-sm text-muted-foreground'>
        {roles.length > 0
          ? initData
            ? 'Now tap Create account with Telegram — no password, no email code.'
            : 'Now continue with Telegram or Google to create your account — no password, no email code.'
          : 'Choose Teacher, Student or Parent first, then continue with Telegram or Google.'}
      </p>
    </div>
  )
}
