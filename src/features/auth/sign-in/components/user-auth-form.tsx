import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  toAuthUser,
  usernameLogin,
  changeOwnPassword,
  miniAppTelegramLogin,
  fetchCurrentUser,
  ApiAuthError,
  type ApiUser,
  type SignupRole,
} from '@/lib/api-auth'
import {
  currentAppReturn,
  redirectToAppReturnIfRequested,
} from '@/lib/app-return'
import {
  completeRoleChoice,
  googleLogin,
  isGoogleEnabled,
  parseGoogleReturn,
} from '@/lib/google-auth'
import { useI18n } from '@/lib/i18n'
import { miniAppInitData } from '@/lib/telegram-miniapp'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { GoogleLoginButton } from '@/components/google-login-button'
import { RoleChoice } from '@/components/role-choice'
import { TelegramLoginButton } from '@/components/telegram-login-button'

interface UserAuthFormProps extends React.HTMLAttributes<HTMLDivElement> {
  redirectTo?: string
}

function safeRedirect(redirectTo?: string): string {
  if (redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//'))
    return redirectTo
  return '/dashboard'
}

/**
 * Sign-in: Telegram, Google, and username+password for accounts an
 * admin created manually. No email code / 2-step anywhere.
 * Google returns to this page (redirectTo = /sign-in): existing and
 * linked accounts go straight in; a brand-new Google account first
 * chooses Teacher / Student / Parent (multi-select) below.
 */
export function UserAuthForm({
  className,
  redirectTo,
  ...props
}: UserAuthFormProps) {
  const navigate = useNavigate()
  const { t } = useI18n()
  const { auth } = useAuthStore()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingUser, setPendingUser] = useState<ApiUser | null>(null)
  const [miniAppState, setMiniAppState] = useState<
    'idle' | 'signing-in' | 'choose-role' | 'unavailable'
  >('idle')
  const miniAppTried = useRef(false)
  const [inMiniApp] = useState(() => Boolean(miniAppInitData()))
  const [chosenRoles, setChosenRoles] = useState<SignupRole[]>([])
  const [newPassword, setNewPassword] = useState('')
  const [googleError, setGoogleError] = useState<string | null>(null)
  const [googlePendingUser, setGooglePendingUser] = useState<ApiUser | null>(
    null
  )
  const googleTried = useRef(false)

  async function finish(user: ApiUser, isNewUser = false) {
    auth.setUser(toAuthUser(user, !isNewUser))
    auth.resetAccessToken()
    toast.success(`Welcome${isNewUser ? '' : ' back'}, ${user.name}!`)
    // Expo app sign-in (?app_return=abqi://auth-callback): hand the
    // session back to the app instead of navigating on the web. This
    // runs after role choice / password change, so a brand-new user
    // still chooses roles first, then returns to the app.
    try {
      if (await redirectToAppReturnIfRequested()) return
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Sign-in finished, but returning to the Abqi app failed. Please try again.'
      )
      return
    }
    navigate({
      to: isNewUser ? '/welcome' : safeRedirect(redirectTo),
      replace: true,
    })
  }

  async function miniAppLogin(roles?: SignupRole[]) {
    const initData = miniAppInitData()
    if (!initData) return
    setMiniAppState('signing-in')
    try {
      // Link-first (attach to an existing Google/manual session), but
      // a 409 telegram_already_linked from a stale different session
      // retries without link and signs in as the Telegram account.
      const { user, isNewUser } = await miniAppTelegramLogin(initData, roles)
      await finish(user, isNewUser)
    } catch (err) {
      if (err instanceof ApiAuthError && err.code === 'role_required') {
        setMiniAppState('choose-role')
      } else if (
        err instanceof ApiAuthError &&
        err.code === 'token_not_configured'
      ) {
        setMiniAppState('unavailable')
      } else {
        setMiniAppState('idle')
        toast.error(
          err instanceof Error ? err.message : 'Telegram sign-in failed'
        )
      }
    }
  }

  useEffect(() => {
    // Remember a valid ?app_return=abqi://auth-callback for finish().
    currentAppReturn()
    if (miniAppTried.current) return
    miniAppTried.current = true
    if (miniAppInitData()) void miniAppLogin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Google OAuth return (?provider=google auto-start from the Mini App
  // external browser, or the redirect back from Google itself).
  useEffect(() => {
    if (googleTried.current) return
    googleTried.current = true
    const params = new URLSearchParams(window.location.search)
    if (params.get('provider') === 'google' && !miniAppInitData()) {
      if (!isGoogleEnabled()) {
        setGoogleError(
          'Google sign-in is not switched on yet. Use Telegram or your username, or call 0995270894.'
        )
        return
      }
      const roles = (params.get('roles') ?? '')
        .split(',')
        .filter(
          (r): r is SignupRole =>
            r === 'learner' || r === 'parent' || r === 'teacher'
        )
      void googleLogin(roles.length ? roles : undefined).catch((err) =>
        setGoogleError(
          err instanceof Error ? err.message : 'Google sign-in failed'
        )
      )
      return
    }
    const ret = parseGoogleReturn()
    if (ret.error) {
      setGoogleError(ret.error)
      return
    }
    if (!ret.isReturn) return
    void (async () => {
      // detectSessionInUrl exchanges the OAuth return asynchronously.
      let user: ApiUser | null = null
      for (let attempt = 0; attempt < 8 && !user; attempt++) {
        user = await fetchCurrentUser().catch(() => null)
        if (!user) await new Promise((r) => setTimeout(r, 400))
      }
      if (!user) {
        setGoogleError(
          'Google sign-in did not finish. Please try again, or use Telegram.'
        )
        return
      }
      if (user.roleChoicePending) {
        if (ret.roles.length > 0) {
          try {
            await completeRoleChoice(ret.roles)
            const refreshed = await fetchCurrentUser()
            if (refreshed) {
              await finish(refreshed, true)
              return
            }
          } catch {
            // Fall through to asking here.
          }
        }
        setGooglePendingUser(user)
        return
      }
      if (ret.isLink) {
        auth.setUser(toAuthUser(user))
        toast.success('Google is now linked to your Abqi account.')
        navigate({ to: '/settings/account', replace: true })
        return
      }
      await finish(user)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onGoogleRoleChoice() {
    if (!googlePendingUser || chosenRoles.length === 0) return
    setBusy(true)
    try {
      await completeRoleChoice(chosenRoles)
      const refreshed = await fetchCurrentUser()
      setGooglePendingUser(null)
      await finish(refreshed ?? googlePendingUser, true)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not save your roles'
      )
    }
    setBusy(false)
  }

  async function onUsernameLogin(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const user = await usernameLogin(username, password)
      if (user.mustChangePassword) setPendingUser(user)
      else await finish(user)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed')
    }
    setBusy(false)
  }

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await changeOwnPassword(newPassword)
      toast.success('Password changed')
      if (pendingUser)
        await finish({ ...pendingUser, mustChangePassword: false })
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not change password'
      )
    }
    setBusy(false)
  }

  if (pendingUser) {
    return (
      <form onSubmit={onChangePassword} className={cn('grid gap-4', className)}>
        <p className='text-sm text-muted-foreground'>
          First login: choose your own password to continue.
        </p>
        <div className='grid gap-1.5'>
          <label htmlFor='new-password' className='text-sm font-medium'>
            New password
          </label>
          <Input
            id='new-password'
            type='password'
            placeholder='New password (min 8 characters)'
            className='min-h-11'
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete='new-password'
            required
            minLength={8}
            aria-describedby='new-password-hint'
          />
          <p id='new-password-hint' className='text-xs text-muted-foreground'>
            At least 8 characters.
          </p>
        </div>
        <Button
          type='submit'
          className='min-h-11'
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? 'Saving…' : 'Set password and continue'}
        </Button>
      </form>
    )
  }

  return (
    <div className={cn('grid gap-4', className)} {...props}>
      {googleError && (
        <p
          role='alert'
          className='pop-in rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-center text-sm'
        >
          {googleError}
        </p>
      )}
      {googlePendingUser && (
        <div className='grid pop-in gap-3 rounded-lg border p-4'>
          <p className='text-center text-sm font-medium'>
            Welcome, {googlePendingUser.name}! New to Abqi — choose your roles
            to finish creating your account.
          </p>
          <RoleChoice value={chosenRoles} onChange={setChosenRoles} />
          <Button
            type='button'
            className='min-h-11'
            disabled={chosenRoles.length === 0 || busy}
            aria-busy={busy}
            onClick={() => void onGoogleRoleChoice()}
          >
            {busy ? 'Saving…' : 'Continue'}
          </Button>
        </div>
      )}
      {miniAppState === 'signing-in' && (
        <p className='pop-in rounded-lg border p-4 text-center text-sm'>
          Signing you in with Telegram…
        </p>
      )}
      {miniAppState === 'unavailable' && (
        <p className='pop-in rounded-lg border p-4 text-center text-sm text-muted-foreground'>
          Telegram Mini App sign-in is not switched on yet. Open abqi.org.et in
          your browser to sign in, or use the username below.
        </p>
      )}
      {miniAppState === 'choose-role' && (
        <div className='grid pop-in gap-3 rounded-lg border p-4'>
          <p className='text-center text-sm font-medium'>
            New to Abqi — choose your roles to create your account. Already have
            an account? Chosen roles are added to it.
          </p>
          <RoleChoice value={chosenRoles} onChange={setChosenRoles} />
          <Button
            type='button'
            className='min-h-11'
            disabled={chosenRoles.length === 0}
            onClick={() => void miniAppLogin(chosenRoles)}
          >
            Create account with Telegram
          </Button>
        </div>
      )}
      {/* Inside the Mini App initData sign-in above is the only Telegram
          path — the OAuth popup fails there, so never render it. */}
      {!inMiniApp && (
        <TelegramLoginButton
          onSuccess={({ user, isNewUser }) => void finish(user, isNewUser)}
        />
      )}
      {/* Google: hidden until the provider is enabled in Supabase and
          VITE_GOOGLE_ENABLED=true. In the Mini App it opens the device
          browser (Google blocks embedded WebViews). */}
      <GoogleLoginButton />
      <p className='text-center text-sm text-muted-foreground'>
        One tap with Telegram or Google — no password, no email code. Already
        have an Abqi account? Sign in with Telegram first, then link Google in
        Settings so both open the same account.
      </p>
      <div className='flex items-center gap-3 text-xs text-muted-foreground'>
        <span className='h-px flex-1 bg-border' /> or use the username the admin
        gave you
        <span className='h-px flex-1 bg-border' />
      </div>
      <form onSubmit={onUsernameLogin} className='grid gap-3'>
        <div className='grid gap-1.5'>
          <label htmlFor='username' className='text-sm font-medium'>
            Username
          </label>
          <Input
            id='username'
            placeholder='Username'
            className='min-h-11'
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete='username'
            required
          />
        </div>
        <div className='grid gap-1.5'>
          <label htmlFor='password' className='text-sm font-medium'>
            Password
          </label>
          <Input
            id='password'
            type='password'
            placeholder='Password'
            className='min-h-11'
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete='current-password'
            required
          />
        </div>
        <Button
          type='submit'
          variant='outline'
          className='min-h-11'
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? 'Signing in…' : 'Sign in with username'}
        </Button>
      </form>
      <p className='text-center text-sm text-muted-foreground'>
        {t('easy.need_help_call')}{' '}
        <a
          href='tel:+251995270894'
          className='inline-flex min-h-11 items-center font-semibold text-brand underline-offset-4 hover:underline'
        >
          0995270894
        </a>
      </p>
    </div>
  )
}
