import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { toAuthUser, type ApiUser } from '@/lib/api-auth'
import { cn } from '@/lib/utils'
import { TelegramLoginButton } from '@/components/telegram-login-button'

interface UserAuthFormProps extends React.HTMLAttributes<HTMLDivElement> {
  redirectTo?: string
}

/** Only allow internal redirect targets (no open-redirect via ?redirect=). */
function safeRedirect(redirectTo?: string): string {
  if (
    redirectTo &&
    redirectTo.startsWith('/') &&
    !redirectTo.startsWith('//')
  ) {
    return redirectTo
  }
  return '/dashboard'
}

/**
 * Telegram-only sign-in. No email, password or code: the official Telegram
 * widget proves identity, the Edge Function verifies it, and Supabase holds
 * the session.
 */
export function UserAuthForm({
  className,
  redirectTo,
  ...props
}: UserAuthFormProps) {
  const navigate = useNavigate()
  const { auth } = useAuthStore()

  function handleSuccess({
    user,
    isNewUser,
  }: {
    user: ApiUser
    isNewUser: boolean
  }) {
    auth.setUser(toAuthUser(user, !isNewUser))
    auth.resetAccessToken()
    toast.success(`Welcome${isNewUser ? '' : ' back'}, ${user.name}!`)
    navigate({
      to: isNewUser ? '/welcome' : safeRedirect(redirectTo),
      replace: true,
    })
  }

  return (
    <div className={cn('grid gap-4', className)} {...props}>
      <TelegramLoginButton
        onSuccess={handleSuccess}
        onError={(message) => toast.error(message)}
      />
      <p className='text-center text-sm text-muted-foreground'>
        One tap with your Telegram account — no password, no email code.
      </p>
    </div>
  )
}
