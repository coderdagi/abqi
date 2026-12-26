import { useEffect, useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  telegramBotUsername,
  telegramLogin,
  type ApiUser,
  type SignupRole,
  type TelegramAuthPayload,
} from '@/lib/api-auth'
import { Button } from '@/components/ui/button'

interface TelegramLoginButtonProps {
  /** Role chosen before sign-in; honoured server-side only for new profiles. */
  role?: SignupRole
  onSuccess: (result: { user: ApiUser; isNewUser: boolean }) => void
  onError?: (message: string) => void
}

/**
 * Official Telegram Login Widget (https://core.telegram.org/widgets/login-legacy).
 * Loads https://telegram.org/js/telegram-widget.js?22 with
 * data-telegram-login=<bot username>; Telegram calls back with the signed
 * payload, which is exchanged for a Supabase session via the telegram-auth
 * Edge Function. The bot domain must be set in @BotFather (/setdomain).
 *
 * When VITE_TELEGRAM_BOT_USERNAME is unset this renders an honest disabled
 * state instead of a button that cannot work.
 */
export function TelegramLoginButton({
  role,
  onSuccess,
  onError,
}: TelegramLoginButtonProps) {
  const botUsername = telegramBotUsername()
  const containerRef = useRef<HTMLDivElement>(null)
  const [isLoading, setIsLoading] = useState(false)
  const reactId = useId().replace(/[^A-Za-z0-9]/g, '')
  const callbackName = `__abqiTelegramAuth_${reactId}`

  // Latest props for the widget callback without reloading the widget.
  const handlerRef = useRef({ role, onSuccess, onError })
  handlerRef.current = { role, onSuccess, onError }

  useEffect(() => {
    if (!botUsername || !containerRef.current) return
    const container = containerRef.current

    const globals = window as unknown as Record<string, unknown>
    globals[callbackName] = (payload: TelegramAuthPayload) => {
      const { role: currentRole, onSuccess: ok, onError: fail } =
        handlerRef.current
      setIsLoading(true)
      telegramLogin(payload, currentRole)
        .then(ok)
        .catch((err: unknown) => {
          fail?.(
            err instanceof Error
              ? err.message
              : 'Telegram sign-in failed. Please try again.'
          )
        })
        .finally(() => setIsLoading(false))
    }

    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.setAttribute('data-telegram-login', botUsername)
    script.setAttribute('data-size', 'large')
    script.setAttribute('data-radius', '12')
    script.setAttribute('data-onauth', `${callbackName}(user)`)
    container.appendChild(script)

    return () => {
      delete globals[callbackName]
      container.replaceChildren()
    }
  }, [botUsername, callbackName])

  if (!botUsername) {
    return (
      <div className='grid gap-2'>
        <Button type='button' disabled className='h-12 w-full text-base'>
          Sign in with Telegram
        </Button>
        <p className='text-center text-sm text-muted-foreground'>
          Telegram login is not configured yet. Please check back soon.
        </p>
      </div>
    )
  }

  return (
    <div className='grid justify-items-center gap-2'>
      <div ref={containerRef} aria-label='Sign in with Telegram' />
      {isLoading ? (
        <p className='flex items-center gap-2 text-sm text-muted-foreground'>
          <Loader2 className='size-4 animate-spin' /> Signing you in…
        </p>
      ) : null}
    </div>
  )
}
