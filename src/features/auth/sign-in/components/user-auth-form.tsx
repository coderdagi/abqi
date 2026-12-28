import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  toAuthUser, usernameLogin, changeOwnPassword, type ApiUser,
} from '@/lib/api-auth'
import { cn } from '@/lib/utils'
import { TelegramLoginButton } from '@/components/telegram-login-button'
import { useI18n } from '@/lib/i18n'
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
  const { t } = useI18n()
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
      <form onSubmit={onChangePassword} className={cn('grid gap-4', className)}>
        <p className='text-sm text-muted-foreground'>
          First login: choose your own password to continue.
        </p>
        <div className='grid gap-1.5'>
          <label htmlFor='new-password' className='text-sm font-medium'>
            New password
          </label>
          <Input id='new-password' type='password' placeholder='New password (min 8 characters)'
            className='min-h-11'
            value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
            autoComplete='new-password' required minLength={8}
            aria-describedby='new-password-hint' />
          <p id='new-password-hint' className='text-xs text-muted-foreground'>
            At least 8 characters.
          </p>
        </div>
        <Button type='submit' className='min-h-11' disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Set password and continue'}</Button>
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
        <span className='h-px flex-1 bg-border' /> or use the username the admin gave you
        <span className='h-px flex-1 bg-border' />
      </div>
      <form onSubmit={onUsernameLogin} className='grid gap-3'>
        <div className='grid gap-1.5'>
          <label htmlFor='username' className='text-sm font-medium'>
            Username
          </label>
          <Input id='username' placeholder='Username' className='min-h-11' value={username}
            onChange={(e) => setUsername(e.target.value)} autoComplete='username' required />
        </div>
        <div className='grid gap-1.5'>
          <label htmlFor='password' className='text-sm font-medium'>
            Password
          </label>
          <Input id='password' type='password' placeholder='Password' className='min-h-11' value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete='current-password' required />
        </div>
        <Button type='submit' variant='outline' className='min-h-11' disabled={busy} aria-busy={busy}>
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
