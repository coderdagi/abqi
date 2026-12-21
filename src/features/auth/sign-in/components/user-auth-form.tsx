import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Loader2, Lock, Mail, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { IconFacebook, IconGithub } from '@/assets/brand-icons'
import { useAuthStore } from '@/stores/auth-store'
import { DEMO_ACCOUNTS, getDemoAccount } from '@/lib/demo-accounts'
import { useI18n } from '@/lib/i18n'
import { sleep, cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'

const formSchema = z.object({
  email: z.email({
    error: (iss) => (iss.input === '' ? 'Please enter your email.' : undefined),
  }),
  password: z
    .string()
    .min(1, 'Please enter your password.')
    .min(7, 'Password must be at least 7 characters long.'),
})

interface UserAuthFormProps extends React.HTMLAttributes<HTMLFormElement> {
  redirectTo?: string
}

/** Session expiry — module scope so render stays pure (react-hooks/purity). */
function sessionExpiry(): number {
  return Date.now() + 24 * 60 * 60 * 1000 // 24 hours from now
}

export function UserAuthForm({
  className,
  redirectTo,
  ...props
}: UserAuthFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const navigate = useNavigate()
  const { auth } = useAuthStore()
  const { t } = useI18n()

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  async function attemptSignIn(email: string, password: string) {
    // 1) Real backend (server/ — `pnpm server`): sets the session cookie.
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (res.ok) {
        const { user } = (await res.json()) as {
          user: { email: string; role: string; name: string }
        }
        return {
          user: {
            accountNo: `${user.role.slice(0, 3).toUpperCase()}001`,
            email: user.email,
            role: [user.role],
            exp: sessionExpiry(),
          },
          token: 'api-session',
          message: `Welcome back, ${user.name}!`,
        }
      }
      // API answered but rejected the credentials: only short-circuit when it
      // is a real demo account (wrong password handled above) — otherwise
      // fall through to the preview mock so unknown emails still sign in.
      if (res.status !== 401 && res.status !== 404) throw new Error('api')
    } catch {
      // API unreachable — preview mode.
    }

    // 2) Mock fallback (Phase 1 preview — no backend running).
    await sleep(2000)
    const demoAccount = getDemoAccount(email)
    return {
      user: {
        accountNo: demoAccount
          ? `${demoAccount.role.slice(0, 3).toUpperCase()}001`
          : 'ACC001',
        email,
        role: demoAccount ? [demoAccount.role] : ['user'],
        exp: sessionExpiry(),
      },
      token: 'mock-access-token',
      message: demoAccount
        ? `Welcome back, ${demoAccount.name} (${demoAccount.label})!`
        : `Welcome back, ${email}!`,
    }
  }

  function onSubmit(data: z.infer<typeof formSchema>) {
    setIsLoading(true)

    const demoAccount = getDemoAccount(data.email)

    // Known demo account with a wrong password: reject instead of mock-succeeding
    if (demoAccount && demoAccount.password !== data.password) {
      setIsLoading(false)
      toast.error(
        `Incorrect password for the ${demoAccount.label.toLowerCase()} account.`
      )
      return
    }

    toast.promise(attemptSignIn(data.email, data.password), {
      loading: t('auth.signing_in'),
      success: (result) => {
        setIsLoading(false)

        // Set user and access token (API session or mock preview token)
        auth.setUser(result.user)
        auth.setAccessToken(result.token)

        // Redirect to the stored location or default to the dashboard
        const targetPath = redirectTo || '/dashboard'
        navigate({ to: targetPath, replace: true })

        return result.message
      },
      error: 'Error',
    })
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn('grid gap-4', className)}
        {...props}
      >
        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel className='text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase'>
                {t('common.email')}
              </FormLabel>
              <div className='relative'>
                <Mail className='pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <FormControl>
                  <Input
                    placeholder='name@example.com'
                    className='h-12 ps-11'
                    {...field}
                  />
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='password'
          render={({ field }) => (
            <FormItem>
              <div className='flex items-center justify-between'>
                <FormLabel className='text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase'>
                  {t('common.password')}
                </FormLabel>
                <Link
                  to='/forgot-password'
                  className='text-xs font-medium text-brand hover:underline'
                >
                  {t('auth.forgot')}
                </Link>
              </div>
              <div className='relative'>
                <Lock className='pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <FormControl>
                  <PasswordInput
                    placeholder='********'
                    className='[&_input]:h-12 [&_input]:ps-11'
                    {...field}
                  />
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <label
          htmlFor='remember-me'
          className='flex w-fit items-center gap-2.5 text-sm text-muted-foreground select-none'
        >
          <Checkbox id='remember-me' defaultChecked />
          {t('auth.remember')}
        </label>

        <Button
          type='submit'
          variant='brand'
          className='group mt-1 h-12 w-full justify-center gap-2 text-base'
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className='animate-spin' />
          ) : (
            <UserRound className='size-4 opacity-80' />
          )}
          {t('auth.signin')}
          {!isLoading ? (
            <span className='ms-1 grid size-7 place-items-center rounded-full bg-white/20'>
              <ArrowRight className='size-4 transition-transform group-hover:translate-x-0.5' />
            </span>
          ) : null}
        </Button>

        <div className='my-1 flex items-center gap-3 text-[0.62rem] font-semibold tracking-[0.18em] text-muted-foreground uppercase'>
          <span className='h-px flex-1 bg-border' />
          {t('auth.or_continue')}
          <span className='h-px flex-1 bg-border' />
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='outline'
            type='button'
            disabled={isLoading}
            className='h-11 bg-card/70'
          >
            <IconGithub className='h-4 w-4' /> GitHub
          </Button>
          <Button
            variant='outline'
            type='button'
            disabled={isLoading}
            className='h-11 bg-card/70'
          >
            <IconFacebook className='h-4 w-4' /> Facebook
          </Button>
        </div>

        <div className='mt-1 rounded-2xl border border-dashed border-border bg-muted/40 p-3'>
          <p className='mb-2 flex items-center justify-between text-[0.62rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase'>
            {t('auth.demo')}{' '}
            <span className='normal-case'>{t('auth.demo_tap')}</span>
          </p>
          <div className='flex flex-wrap gap-1.5'>
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type='button'
                disabled={isLoading}
                onClick={() => {
                  form.setValue('email', account.email, {
                    shouldValidate: true,
                  })
                  form.setValue('password', account.password, {
                    shouldValidate: true,
                  })
                }}
                className='rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-brand/40 hover:bg-accent'
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>
      </form>
    </Form>
  )
}
