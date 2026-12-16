import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { IconFacebook, IconGithub } from '@/assets/brand-icons'
import { useAuthStore } from '@/stores/auth-store'
import { DEMO_ACCOUNTS, getDemoAccount } from '@/lib/demo-accounts'
import { sleep, cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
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
      loading: 'Signing in...',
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
        className={cn('grid gap-3', className)}
        {...props}
      >
        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input placeholder='name@example.com' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='password'
          render={({ field }) => (
            <FormItem className='relative'>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput placeholder='********' {...field} />
              </FormControl>
              <FormMessage />
              <Link
                to='/forgot-password'
                className='absolute inset-e-0 -top-0.5 text-sm font-medium text-muted-foreground hover:opacity-75'
              >
                Forgot password?
              </Link>
            </FormItem>
          )}
        />
        <Button className='mt-2' disabled={isLoading}>
          {isLoading ? <Loader2 className='animate-spin' /> : <LogIn />}
          Sign in
        </Button>

        <div className='relative my-2'>
          <div className='absolute inset-0 flex items-center'>
            <span className='w-full border-t' />
          </div>
          <div className='relative flex justify-center text-xs uppercase'>
            <span className='bg-background px-2 text-muted-foreground'>
              Or continue with
            </span>
          </div>
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <Button variant='outline' type='button' disabled={isLoading}>
            <IconGithub className='h-4 w-4' /> GitHub
          </Button>
          <Button variant='outline' type='button' disabled={isLoading}>
            <IconFacebook className='h-4 w-4' /> Facebook
          </Button>
        </div>

        <div className='rounded-lg border border-dashed p-3'>
          <p className='mb-2 text-xs font-semibold text-muted-foreground uppercase'>
            Demo accounts — click to fill
          </p>
          <ul className='space-y-1'>
            {DEMO_ACCOUNTS.map((account) => (
              <li key={account.email}>
                <button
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
                  className='flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-xs hover:bg-muted'
                >
                  <span className='font-medium'>{account.label}</span>
                  <span className='truncate text-muted-foreground'>
                    {account.email} · {account.password}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </form>
    </Form>
  )
}
