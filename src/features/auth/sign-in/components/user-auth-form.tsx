import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  toAuthUser, usernameLogin, changeOwnPassword, type ApiUser,
} from '@/lib/api-auth'
import { cn } from '@/lib/utils'
import { TelegramLoginButton } from '@/components/telegram-login-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface UserAuthFormProps extends React.HTMLAttributes<HTMLDivElement> {
  redirectTo?: string
}

function safeRedirect(redirectTo?: string): string {
  if (redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//'))
    return redirectTo
  return '/dashboard'
}

/**
 * Sign-in: Telegram primary; username+password for accounts an admin
 * created manually. No email code / 2-step anywhere.
 */
export function UserAuthForm({ className, redirectTo, ...props }: UserAuthFormProps) {
  const navigate = useNavigate()
  const { auth } = useAuthStore()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingUser, setPendingUser] = useState<ApiUser | null>(null)
  const [newPassword, setNewPassword] = useState('')

  function finish(user: ApiUser, isNewUser = false) {
    auth.setUser(toAuthUser(user, !isNewUser))
    auth.resetAccessToken()
    toast.success(`Welcome${isNewUser ? '' : ' back'}, ${user.name}!`)
    navigate({ to: isNewUser ? '/welcome' : safeRedirect(redirectTo), replace: true })
  }

  async function onUsernameLogin(e: React.FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      const user = await usernameLogin(username, password)
      if (user.mustChangePassword) setPendingUser(user)
      else finish(user)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed')
    }
    setBusy(false)
  }

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      await changeOwnPassword(newPassword)
      toast.success('Password changed')
      if (pendingUser) finish({ ...pendingUser, mustChangePassword: false })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change password')
    }
    setBusy(false)
  }

  if (pendingUser) {
    return (
      <form onSubmit={onChangePassword} className={cn('grid gap-4', className)} {...props}>
        <p className='text-sm text-muted-foreground'>
          First login: choose your own password to continue.
        </p>
        <Input type='password' placeholder='New password (min 8 characters)'
          value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
          autoComplete='new-password' required />
        <Button type='submit' disabled={busy}>{busy ? 'Saving…' : 'Set password and continue'}</Button>
      </form>
    )
  }

  return (
    <div className={cn('grid gap-4', className)} {...props}>
      <TelegramLoginButton
        onSuccess={({ user, isNewUser }) => finish(user, isNewUser)}
        onError={(message) => toast.error(message)}
      />
      <p className='text-center text-sm text-muted-foreground'>
        One tap with your Telegram account — no password, no email code.
      </p>
      <div className='flex items-center gap-3 text-xs text-muted-foreground'>
        <span className='h-px flex-1 bg-border' /> or username given by admin
        <span className='h-px flex-1 bg-border' />
      </div>
      <form onSubmit={onUsernameLogin} className='grid gap-3'>
        <Input placeholder='Username' value={username}
          onChange={(e) => setUsername(e.target.value)} autoComplete='username' required />
        <Input type='password' placeholder='Password' value={password}
          onChange={(e) => setPassword(e.target.value)} autoComplete='current-password' required />
        <Button type='submit' variant='outline' disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in with username'}
        </Button>
      </form>
    </div>
  )
}
