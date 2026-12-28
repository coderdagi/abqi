import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { toAuthUser, type ApiUser, type SignupRole } from '@/lib/api-auth'
import { cn } from '@/lib/utils'
import { RoleChoice } from '@/components/role-choice'
import { TelegramLoginButton } from '@/components/telegram-login-button'

/**
 * Telegram-only sign-up. New users MUST choose Teacher or Student (Parent
 * is a smaller third option) before the Telegram button unlocks — nothing
 * is pre-selected and there is no silent default. The role is applied
 * server-side only if this Telegram account is new; existing accounts
 * keep their role.
 */
export function SignUpForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const [role, setRole] = useState<SignupRole | null>(null)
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
    toast.success(
      isNewUser
        ? `Welcome to Abqi, ${user.name}!`
        : `Welcome back, ${user.name}! You already have an account.`
    )
    navigate({ to: isNewUser ? '/welcome' : '/dashboard', replace: true })
  }

  return (
    <div className={cn('grid gap-4', className)} {...props}>
      <RoleChoice value={role} onChange={setRole} />
      <TelegramLoginButton
        role={role ?? undefined}
        disabled={!role}
        onSuccess={handleSuccess}
        onError={(message) => toast.error(message)}
      />
      <p className='text-center text-sm text-muted-foreground'>
        {role
          ? 'Now tap Log in with Telegram to create your account — no password, no email code.'
          : 'Choose Teacher or Student first, then continue with Telegram.'}
      </p>
    </div>
  )
}
