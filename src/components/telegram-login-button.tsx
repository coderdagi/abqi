import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  ApiAuthError,
  telegramBotUsername,
  telegramClientId,
  telegramLogin,
  type ApiUser,
  type SignupRole,
  type TelegramAuthPayload,
} from '@/lib/api-auth'
import { recordSignInStarted } from '@/lib/funnel'
import { miniAppInitData } from '@/lib/telegram-miniapp'
import { Button } from '@/components/ui/button'
import { RoleChoice } from '@/components/role-choice'

/** Deep link that opens Abqi inside @Abqibot (no OAuth popup needed). */
export const ABQI_BOT_SIGN_IN_URL = 'https://t.me/Abqibot?startapp=sign_in'

interface TelegramLoginButtonProps {
  /** Roles chosen before sign-in (multi-select). New accounts are created
   *  with them; existing accounts gain any they do not already hold. */
  roles?: SignupRole[]
  /** @deprecated single-role form of `roles`. */
  role?: SignupRole
  /** Block sign-in until the caller has a required choice (sign-up). */
  disabled?: boolean
  /** Settings "Link Telegram": attach to the signed-in account. */
  link?: boolean
  onSuccess: (result: { user: ApiUser; isNewUser: boolean }) => void
  onError?: (message: string) => void
}

type OidcResult = { id_token?: string; error?: string }

interface TelegramLoginApi {
  init: (
    options: { client_id: number; scope?: string[] },
    callback: (data: OidcResult) => void
  ) => void
  open: (callback?: (data: OidcResult) => void) => void
}

/**
 * Official Telegram Login (OIDC, https://core.telegram.org/bots/telegram-login).
 *
 * The telegram-login.js library does NOT render a button by itself: the
 * official snippet pairs the script with a separate
 * `<button class="tg-auth-button">` element, and the library only styles /
 * binds that element. Appending the script alone leaves an empty container,
 * so this component always renders its own visible button first, then loads
 * the library and drives it through the documented JS API
 * (Telegram.Login.init / .open).
 *
 * If the OIDC library fails to load (blocked script, network, or a missing
 * Trusted Origin in @BotFather), we fall back to the legacy Login Widget
 * (bot username + /setdomain) and show a clear error — never a silent blank.
 */
export function TelegramLoginButton({
  roles,
  role,
  disabled,
  link,
  onSuccess,
  onError,
}: TelegramLoginButtonProps) {
  const chosenRoles = roles ?? (role ? [role] : undefined)
  const botUsername = telegramBotUsername()
  const clientId = telegramClientId()
  const legacyRef = useRef<HTMLDivElement>(null)
  const [isLoading, setIsLoading] = useState(false)
  // OIDC popup is open and we are waiting for its callback. Guards
  // double-taps (two popups) and drives the watchdog below: a blocked
  // or closed popup never calls back, so without this the user is
  // left staring at a button that appears to do nothing.
  const [isOpening, setIsOpening] = useState(false)
  const popupWatchdog = useRef<number | null>(null)
  const [oidcReady, setOidcReady] = useState(false)
  const [useLegacy, setUseLegacy] = useState(!clientId)
  const [loadError, setLoadError] = useState<string | null>(null)
  // New Telegram account reached sign-in without a role: server replies
  // role_required, we keep the verified credential in memory only and
  // retry once the user picks Teacher / Student / Parent.
  const [pendingPayload, setPendingPayload] = useState<
    { id_token: string } | { init_data: string } | TelegramAuthPayload | null
  >(null)
  const [pendingRoles, setPendingRoles] = useState<SignupRole[]>([])
  const [authError, setAuthError] = useState<string | null>(null)
  const reactId = useId().replace(/[^A-Za-z0-9]/g, '')
  const callbackName = `__abqiTelegramAuth_${reactId}`

  // Latest props for callbacks without reloading anything.
  const handlerRef = useRef({ roles: chosenRoles, onSuccess, onError, link })
  handlerRef.current = { roles: chosenRoles, onSuccess, onError, link }

  const clearPopupWatchdog = useCallback(() => {
    if (popupWatchdog.current !== null) {
      window.clearTimeout(popupWatchdog.current)
      popupWatchdog.current = null
    }
    setIsOpening(false)
  }, [])

  const finish = useCallback(
    (
      payload:
        { id_token: string } | { init_data: string } | TelegramAuthPayload,
      rolesOverride?: SignupRole[]
    ) => {
      // Aggregate counter only; throttled so the OIDC tap below and
      // this payload can never double-count one attempt.
      recordSignInStarted()
      clearPopupWatchdog()
      const {
        roles: currentRoles,
        onSuccess: ok,
        onError: fail,
      } = handlerRef.current
      setIsLoading(true)
      setAuthError(null)
      telegramLogin(payload, rolesOverride ?? currentRoles, {
        link: handlerRef.current.link,
      })
        .then((result) => {
          setPendingPayload(null)
          ok(result)
        })
        .catch((err: unknown) => {
          if (err instanceof ApiAuthError && err.code === 'role_required') {
            setPendingPayload(payload)
            return
          }
          const message =
            err instanceof Error
              ? err.message
              : 'Telegram sign-in failed. Please try again.'
          // Never a dead end: show the error with retry + bot link below.
          setAuthError(message)
          fail?.(message)
        })
        .finally(() => setIsLoading(false))
    },
    [clearPopupWatchdog]
  )

  const onOidcResult = useCallback(
    (data: OidcResult) => {
      clearPopupWatchdog()
      if (!data?.id_token) {
        const message =
          data?.error || 'Telegram sign-in failed. Please try again.'
        setAuthError(message)
        handlerRef.current.onError?.(message)
        return
      }
      finish({ id_token: data.id_token })
    },
    [finish, clearPopupWatchdog]
  )

  // Load the OIDC library once; the visible button below is already in the
  // DOM, so the page is never blank while (or if) this loads.
  useEffect(() => {
    if (!clientId) return
    let cancelled = false
    const fail = () => {
      if (cancelled) return
      setLoadError(
        'Telegram login could not load. Showing the backup button below — ' +
          'if it also fails, the site origin may need adding in @BotFather ' +
          '(Login Widget → Trusted Origins).'
      )
      setUseLegacy(true)
    }
    const timer = window.setTimeout(() => {
      const api = (window as { Telegram?: { Login?: TelegramLoginApi } })
        .Telegram?.Login
      if (!api) fail()
    }, 8000)

    const script = document.createElement('script')
    script.src = 'https://oauth.telegram.org/js/telegram-login.js?6'
    script.async = true
    script.onload = () => {
      if (cancelled) return
      const api = (window as { Telegram?: { Login?: TelegramLoginApi } })
        .Telegram?.Login
      if (!api) {
        fail()
        return
      }
      try {
        api.init(
          { client_id: Number(clientId), scope: ['profile'] },
          onOidcResult
        )
        window.clearTimeout(timer)
        setOidcReady(true)
      } catch {
        fail()
      }
    }
    script.onerror = fail
    document.head.appendChild(script)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      script.remove()
    }
  }, [clientId, onOidcResult])

  // Legacy widget fallback (also the primary path when no Client ID is set).
  useEffect(() => {
    if (!useLegacy || !botUsername || !legacyRef.current) return
    const container = legacyRef.current
    const globals = window as unknown as Record<string, unknown>
    globals[callbackName] = (payload: TelegramAuthPayload) => finish(payload)

    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.setAttribute('data-telegram-login', botUsername)
    script.setAttribute('data-size', 'large')
    script.setAttribute('data-radius', '12')
    script.setAttribute('data-onauth', `${callbackName}(user)`)
    script.onerror = () =>
      setLoadError(
        'Telegram login could not load. Check your connection and refresh.'
      )
    container.appendChild(script)

    return () => {
      delete globals[callbackName]
      container.replaceChildren()
    }
  }, [useLegacy, botUsername, callbackName, finish])

  // Inside the Telegram Mini App the OAuth popup always fails with
  // "Authentication failed" — exchange the signed initData directly.
  const initData = miniAppInitData()
  if (initData) {
    return (
      <div className='grid justify-items-center gap-2'>
        <Button
          type='button'
          className='h-12 w-full max-w-sm text-base font-semibold'
          disabled={isLoading || disabled}
          aria-busy={isLoading}
          onClick={() => finish({ init_data: initData })}
        >
          {isLoading ? 'Signing you in…' : 'Continue with Telegram'}
        </Button>
        {pendingPayload ? (
          <div className='grid w-full max-w-sm pop-in gap-2'>
            <p className='text-center text-sm text-muted-foreground'>
              You are new to Abqi. Choose your roles to create your account:
            </p>
            <RoleChoice
              value={pendingRoles}
              disabled={isLoading}
              onChange={setPendingRoles}
            />
            <Button
              type='button'
              className='min-h-11'
              disabled={isLoading || pendingRoles.length === 0}
              onClick={() => finish(pendingPayload, pendingRoles)}
            >
              Create account
            </Button>
          </div>
        ) : null}
        {authError ? (
          <div className='grid max-w-sm pop-in gap-2 text-center'>
            <p className='text-sm text-destructive'>{authError}</p>
            <Button
              type='button'
              variant='outline'
              className='min-h-11'
              disabled={isLoading || disabled}
              onClick={() => finish({ init_data: initData })}
            >
              Try again
            </Button>
          </div>
        ) : null}
      </div>
    )
  }

  if (!botUsername && !clientId) {
    return (
      <div className='grid gap-2'>
        <Button type='button' disabled className='h-12 w-full text-base'>
          Log in with Telegram
        </Button>
        <p className='text-center text-sm text-muted-foreground'>
          Telegram login is not configured yet. Please check back soon.
        </p>
      </div>
    )
  }

  const openOidc = () => {
    if (isOpening || isLoading || disabled) return
    recordSignInStarted()
    const api = (window as { Telegram?: { Login?: TelegramLoginApi } }).Telegram
      ?.Login
    if (!api) {
      setLoadError(
        'Telegram login is still loading or was blocked. ' +
          'Use the backup button below, or refresh the page.'
      )
      setUseLegacy(true)
      return
    }
    try {
      setAuthError(null)
      setIsOpening(true)
      api.open(onOidcResult)
      // Blocked/closed popup = no callback ever. After 3 minutes
      // (enough for phone + code entry) surface a clear error with
      // Try again / backup button / @Abqibot instead of silence.
      popupWatchdog.current = window.setTimeout(() => {
        popupWatchdog.current = null
        setIsOpening(false)
        const message =
          'Telegram popup did not finish — it may have been blocked or closed. Allow popups for abqi.org.et and try again, use the backup button, or open @Abqibot.'
        setAuthError(message)
        handlerRef.current.onError?.(message)
      }, 180_000)
    } catch {
      setIsOpening(false)
      const message = 'Telegram sign-in could not open. Please try again.'
      setAuthError(message)
      handlerRef.current.onError?.(message)
    }
  }

  return (
    <div className='grid justify-items-center gap-2'>
      {clientId && !useLegacy ? (
        <button
          type='button'
          className='tg-auth-button'
          onClick={openOidc}
          disabled={isLoading || isOpening || disabled}
          aria-busy={isOpening || isLoading}
          aria-label='Sign in with Telegram'
          style={{
            background: '#119af5',
            color: '#fff',
            height: 44,
            padding: '0 28px',
            borderRadius: 22,
            fontWeight: 600,
            fontSize: 16,
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.5 : 1,
          }}
        >
          {isOpening
            ? 'Waiting for Telegram popup…'
            : oidcReady
              ? 'Log in with Telegram'
              : 'Loading Telegram…'}
        </button>
      ) : null}
      {useLegacy ? (
        <div
          ref={legacyRef}
          aria-label='Log in with Telegram'
          aria-disabled={disabled || undefined}
          style={disabled ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
        />
      ) : null}
      {pendingPayload ? (
        <div className='grid w-full max-w-sm pop-in gap-2'>
          <p className='text-center text-sm text-muted-foreground'>
            You are new to Abqi. Choose your roles to create your account:
          </p>
          <RoleChoice
            value={pendingRoles}
            disabled={isLoading}
            onChange={setPendingRoles}
          />
          <Button
            type='button'
            className='min-h-11'
            disabled={isLoading || pendingRoles.length === 0}
            onClick={() => finish(pendingPayload, pendingRoles)}
          >
            Create account
          </Button>
        </div>
      ) : null}
      {authError ? (
        <div className='grid max-w-sm pop-in gap-2 text-center' role='alert'>
          <p className='text-sm text-destructive'>
            Authentication failed. {authError}
          </p>
          <div className='flex flex-wrap justify-center gap-2'>
            <Button
              type='button'
              variant='outline'
              className='min-h-11'
              disabled={isLoading || disabled}
              onClick={openOidc}
            >
              Try again
            </Button>
            {!useLegacy ? (
              <Button
                type='button'
                variant='outline'
                className='min-h-11'
                disabled={isLoading || disabled}
                onClick={() => {
                  clearPopupWatchdog()
                  setAuthError(null)
                  setUseLegacy(true)
                }}
              >
                Use backup button
              </Button>
            ) : null}
            <Button asChild variant='outline' className='min-h-11'>
              <a href={ABQI_BOT_SIGN_IN_URL} target='_blank' rel='noreferrer'>
                Open @Abqibot
              </a>
            </Button>
          </div>
          <p className='text-xs text-muted-foreground'>
            Opening Abqi inside Telegram avoids the login popup.
          </p>
        </div>
      ) : null}
      {loadError ? (
        <div className='grid max-w-sm pop-in gap-2 text-center'>
          <p className='text-sm text-destructive'>{loadError}</p>
          <Button asChild variant='outline' className='min-h-11'>
            <a href={ABQI_BOT_SIGN_IN_URL} target='_blank' rel='noreferrer'>
              Open @Abqibot
            </a>
          </Button>
        </div>
      ) : null}
      {isLoading || isOpening ? (
        <p
          className='flex items-center gap-2 text-sm text-muted-foreground'
          role='status'
        >
          <Loader2 className='size-4 animate-spin' />{' '}
          {isLoading
            ? 'Signing you in…'
            : 'Finish in the Telegram popup — keep this page open.'}
        </p>
      ) : null}
    </div>
  )
}
