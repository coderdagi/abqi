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
import { Button } from '@/components/ui/button'
import { RoleChoice } from '@/components/role-choice'
import { recordSignInStarted } from '@/lib/funnel'

interface TelegramLoginButtonProps {
  /** Role chosen before sign-in; honoured server-side only for new profiles. */
  role?: SignupRole
  /** Block sign-in until the caller has a required choice (sign-up). */
  disabled?: boolean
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
  role,
  disabled,
  onSuccess,
  onError,
}: TelegramLoginButtonProps) {
  const botUsername = telegramBotUsername()
  const clientId = telegramClientId()
  const legacyRef = useRef<HTMLDivElement>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [oidcReady, setOidcReady] = useState(false)
  const [useLegacy, setUseLegacy] = useState(!clientId)
  const [loadError, setLoadError] = useState<string | null>(null)
  // New Telegram account reached sign-in without a role: server replies
  // role_required, we keep the verified credential in memory only and
  // retry once the user picks Teacher / Student / Parent.
  const [pendingPayload, setPendingPayload] = useState<
    { id_token: string } | TelegramAuthPayload | null
  >(null)
  const [chosenRole, setChosenRole] = useState<SignupRole | null>(null)
  const reactId = useId().replace(/[^A-Za-z0-9]/g, '')
  const callbackName = `__abqiTelegramAuth_${reactId}`

  // Latest props for callbacks without reloading anything.
  const handlerRef = useRef({ role, onSuccess, onError })
  handlerRef.current = { role, onSuccess, onError }

  const finish = useCallback(
    (
      payload: { id_token: string } | TelegramAuthPayload,
      roleOverride?: SignupRole
    ) => {
      // Aggregate counter only; throttled so the OIDC tap below and
      // this payload can never double-count one attempt.
      recordSignInStarted()
      const { role: currentRole, onSuccess: ok, onError: fail } =
        handlerRef.current
      setIsLoading(true)
      telegramLogin(payload, roleOverride ?? currentRole)
        .then((result) => {
          setPendingPayload(null)
          ok(result)
        })
        .catch((err: unknown) => {
          if (err instanceof ApiAuthError && err.code === 'role_required') {
            setPendingPayload(payload)
            return
          }
          fail?.(
            err instanceof Error
              ? err.message
              : 'Telegram sign-in failed. Please try again.'
          )
        })
        .finally(() => setIsLoading(false))
    },
    []
  )

  const onOidcResult = useCallback(
    (data: OidcResult) => {
      if (!data?.id_token) {
        handlerRef.current.onError?.(
          data?.error || 'Telegram sign-in failed. Please try again.'
        )
        return
      }
      finish({ id_token: data.id_token })
    },
    [finish]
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
    recordSignInStarted()
    const api = (window as { Telegram?: { Login?: TelegramLoginApi } })
      .Telegram?.Login
    if (!api) {
      setLoadError(
        'Telegram login is still loading or was blocked. ' +
          'Use the backup button below, or refresh the page.'
      )
      setUseLegacy(true)
      return
    }
    try {
      api.open(onOidcResult)
    } catch {
      handlerRef.current.onError?.(
        'Telegram sign-in could not open. Please try again.'
      )
    }
  }

  return (
    <div className='grid justify-items-center gap-2'>
      {clientId && !useLegacy ? (
        <button
          type='button'
          className='tg-auth-button'
          onClick={openOidc}
          disabled={isLoading || disabled}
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
          {oidcReady ? 'Log in with Telegram' : 'Loading Telegram…'}
        </button>
      ) : null}
      {useLegacy ? (
        <div
          ref={legacyRef}
          aria-label='Log in with Telegram'
          aria-disabled={disabled || undefined}
          style={
            disabled
              ? { opacity: 0.5, pointerEvents: 'none' }
              : undefined
          }
        />
      ) : null}
      {pendingPayload ? (
        <div className='grid w-full max-w-sm gap-2'>
          <p className='text-center text-sm text-muted-foreground'>
            You are new to Abqi. Choose one to create your account:
          </p>
          <RoleChoice
            value={chosenRole}
            disabled={isLoading}
            onChange={(picked) => {
              setChosenRole(picked)
              finish(pendingPayload, picked)
            }}
          />
        </div>
      ) : null}
      {loadError ? (
        <p className='max-w-sm text-center text-sm text-destructive'>
          {loadError}
        </p>
      ) : null}
      {isLoading ? (
        <p className='flex items-center gap-2 text-sm text-muted-foreground'>
          <Loader2 className='size-4 animate-spin' /> Signing you in…
        </p>
      ) : null}
    </div>
  )
}
