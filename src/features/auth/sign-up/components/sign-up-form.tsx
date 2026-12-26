import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { toAuthUser, type ApiUser, type SignupRole } from '@/lib/api-auth'
import { cn } from '@/lib/utils'
import { TelegramLoginButton } from '@/components/telegram-login-button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const SIGNUP_ROLES = [
  { value: 'learner', label: 'Learner' },
  { value: 'parent', label: 'Parent' },
  { value: 'teacher', label: 'Teacher' },
] as const

/**
 * Telegram-only sign-up: pick a role, then confirm with Telegram. The role
 * is sent with the signed Telegram payload and applied server-side only if
 * this Telegram account is new — an existing account keeps its role.
 */
export function SignUpForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const [role, setRole] = useState<SignupRole>('learner')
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
      <div className='grid gap-2'>
        <Label htmlFor='signup-role'>I am a...</Label>
        <Select
          value={role}
          onValueChange={(value) => setRole(value as SignupRole)}
        >
          <SelectTrigger id='signup-role' className='w-full'>
            <SelectValue placeholder='Select a role' />
          </SelectTrigger>
          <SelectContent>
            {SIGNUP_ROLES.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <TelegramLoginButton
        role={role}
        onSuccess={handleSuccess}
        onError={(message) => toast.error(message)}
      />
      <p className='text-center text-sm text-muted-foreground'>
        Your Abqi account is created from your Telegram account — no password,
        no email code.
      </p>
    </div>
  )
}
