import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { fetchOwnProfile, supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PasswordInput } from '@/components/password-input'
import { Checkbox } from '@/components/ui/checkbox'
import { consentMetadata } from '@/lib/consent'

const SIGNUP_ROLES = [
  { value: 'learner', label: 'Learner' },
  { value: 'parent', label: 'Parent' },
  { value: 'teacher', label: 'Teacher' },
] as const

const formSchema = z
  .object({
    name: z.string().min(2, 'Please enter your full name.'),
    email: z.email({
      error: (iss) =>
        iss.input === '' ? 'Please enter your email.' : undefined,
    }),
    role: z.enum(['learner', 'parent', 'teacher']),
    password: z
      .string()
      .min(1, 'Please enter your password.')
      .min(7, 'Password must be at least 7 characters long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    // Age gate + consent (Phase 3): self-serve accounts are 18+ only.
    ageDeclaration: z.enum(['adult', 'minor', '']),
    acceptedTerms: z.boolean(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match.",
    path: ['confirmPassword'],
  })
  .refine((data) => data.ageDeclaration !== '', {
    message: 'Please confirm your age.',
    path: ['ageDeclaration'],
  })
  .refine((data) => data.ageDeclaration !== 'minor', {
    message:
      'Abqi accounts are for adults (18+). Ask a parent or guardian to create an account and book for you.',
    path: ['ageDeclaration'],
  })
  .refine((data) => data.acceptedTerms, {
    message: 'Please accept the Terms and Privacy Policy.',
    path: ['acceptedTerms'],
  })

/** Real Supabase sign-up. A database trigger creates the profile row. */
async function createAccount(data: z.infer<typeof formSchema>) {
  const { data: signUpData, error } = await supabase.auth.signUp({
    email: data.email,
    password: data.password,
    options: {
      data: {
        name: data.name,
        role: data.role,
        ...consentMetadata({
          ageDeclaration: data.ageDeclaration,
          acceptedTerms: data.acceptedTerms,
        }),
      },
    },
  })
  if (error) throw new Error(error.message)
  if (!signUpData.user) {
    throw new Error('Account created — check your email to confirm it.')
  }

  // Session is only present when email confirmation is not required.
  if (!signUpData.session) {
    return { needsConfirmation: true as const }
  }

  const profile = await fetchOwnProfile()
  return {
    needsConfirmation: false as const,
    user: {
      accountNo: signUpData.user.id.slice(0, 8).toUpperCase(),
      email: signUpData.user.email ?? data.email,
      name: profile?.name ?? data.name,
      role: [profile?.role ?? data.role],
      exp: Date.now() + 24 * 60 * 60 * 1000,
      // A brand-new profile row always starts false — send them to /welcome.
      onboardingCompleted: profile?.onboarding_completed ?? false,
    },
    token: signUpData.session.access_token,
  }
}

export function SignUpForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLFormElement>) {
  const { t } = useI18n()
  const [isLoading, setIsLoading] = useState(false)
  const navigate = useNavigate()
  const { auth } = useAuthStore()

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: '',
      role: 'learner',
      password: '',
      confirmPassword: '',
      ageDeclaration: '',
      acceptedTerms: false,
    },
  })

  function onSubmit(data: z.infer<typeof formSchema>) {
    setIsLoading(true)

    toast.promise(createAccount(data), {
      loading: 'Creating account...',
      success: (result) => {
        setIsLoading(false)

        if (result.needsConfirmation) {
          navigate({
            to: '/otp',
            search: { email: data.email, purpose: 'signup' },
            replace: true,
          })
          return `We sent a code to ${data.email}.`
        }

        auth.setUser(result.user)
        auth.setAccessToken(result.token)
        navigate({ to: '/dashboard', replace: true })

        return `Account created for ${data.email}.`
      },
      error: (err: unknown) => {
        setIsLoading(false)
        return err instanceof Error ? err.message : 'Could not create account.'
      },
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
          name='name'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full name</FormLabel>
              <FormControl>
                <Input placeholder='Hana Mekonnen' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('common.email')}</FormLabel>
              <FormControl>
                <Input placeholder='name@example.com' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='role'
          render={({ field }) => (
            <FormItem>
              <FormLabel>I am a...</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger className='w-full'>
                    <SelectValue placeholder='Select a role' />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {SIGNUP_ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='password'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('common.password')}</FormLabel>
              <FormControl>
                <PasswordInput placeholder='********' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='confirmPassword'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('auth.confirm_password')}</FormLabel>
              <FormControl>
                <PasswordInput placeholder='********' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='ageDeclaration'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('phase3.age_gate_label')}</FormLabel>
              <div className='grid gap-2'>
                <label className='flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm'>
                  <input
                    type='radio'
                    name='ageDeclaration'
                    value='adult'
                    checked={field.value === 'adult'}
                    onChange={() => field.onChange('adult')}
                  />
                  {t('phase3.age_adult')}
                </label>
                <label className='flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm'>
                  <input
                    type='radio'
                    name='ageDeclaration'
                    value='minor'
                    checked={field.value === 'minor'}
                    onChange={() => field.onChange('minor')}
                  />
                  {t('phase3.age_minor')}
                </label>
              </div>
              {field.value === 'minor' && (
                <p role='alert' className='text-sm text-muted-foreground'>
                  {t('phase3.age_minor_note')}
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='acceptedTerms'
          render={({ field }) => (
            <FormItem>
              <label className='flex cursor-pointer items-start gap-2 text-sm'>
                <Checkbox
                  id='acceptedTerms'
                  checked={field.value}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                  aria-label={t('phase3.accept_terms')}
                />
                <span>
                  {t('phase3.accept_terms')}{' '}
                  <Link to='/terms' className='underline' target='_blank'>
                    {t('landing.terms')}
                  </Link>{' '}
                  ·{' '}
                  <Link to='/privacy' className='underline' target='_blank'>
                    {t('landing.privacy')}
                  </Link>
                </span>
              </label>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className='mt-2' disabled={isLoading}>
          {isLoading ? <Loader2 className='animate-spin' /> : <UserPlus />}
          {t('auth.create_account_cta')}
        </Button>

      </form>
    </Form>
  )
}
