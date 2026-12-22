import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Loader2, Lock, Mail, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { IconFacebook, IconGithub } from '@/assets/brand-icons'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { fetchOwnProfile, supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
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

/** Real Supabase sign-in — the only path. No demo/mock accounts exist. */
async function attemptSignIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  if (error || !data.user) {
    throw new Error(error?.message || 'Could not sign in.')
  }

  const profile = await fetchOwnProfile()
  const name = profile?.name || data.user.email?.split('@')[0] || 'there'
  const role = profile?.role || 'learner'

  return {
    user: {
      accountNo: data.user.id.slice(0, 8).toUpperCase(),
      email: data.user.email ?? email,
      name,
      role: [role],
      exp: Date.now() + 24 * 60 * 60 * 1000,
      onboardingCompleted: profile?.onboarding_completed ?? true,
    },
    token: data.session?.access_token ?? '',
    message: `Welcome back, ${name}!`,
  }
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

  function onSubmit(data: z.infer<typeof formSchema>) {
    setIsLoading(true)

    toast.promise(attemptSignIn(data.email, data.password), {
      loading: t('auth.signing_in'),
      success: (result) => {
        setIsLoading(false)

        auth.setUser(result.user)
        auth.setAccessToken(result.token)

        const targetPath = redirectTo || '/dashboard'
        navigate({ to: targetPath, replace: true })

        return result.message
      },
      error: (err: unknown) => {
        setIsLoading(false)
        return err instanceof Error ? err.message : 'Could not sign in.'
      },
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
      </form>
    </Form>
  )
}
