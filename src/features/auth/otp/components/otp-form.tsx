import { useEffect, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { syncAuthFromSupabaseSession } from '@/lib/auth-sync'
import { useI18n } from '@/lib/i18n'
import { supabase } from '@/lib/supabase'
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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
  InputOTPSeparator,
} from '@/components/ui/input-otp'
import { PasswordInput } from '@/components/password-input'

// Matches the live project's Auth → Email OTP length/expiry settings
// (Authentication → Providers → Email in the Supabase dashboard).
const OTP_LENGTH = 8
const OTP_EXPIRY_SECONDS = 3600
const RESEND_COOLDOWN_SECONDS = 60

const codeSchema = z.object({
  otp: z
    .string()
    .min(OTP_LENGTH, `Please enter the ${OTP_LENGTH}-digit code.`)
    .max(OTP_LENGTH, `Please enter the ${OTP_LENGTH}-digit code.`),
})

const passwordSchema = z
  .object({
    password: z.string().min(7, 'Password must be at least 7 characters long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match.",
    path: ['confirmPassword'],
  })

function formatCountdown(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

type OtpFormProps = React.HTMLAttributes<HTMLFormElement> & {
  email?: string
  purpose?: 'signup' | 'recovery'
}

export function OtpForm({
  className,
  email,
  purpose = 'signup',
  ...props
}: OtpFormProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [step, setStep] = useState<'code' | 'password'>('code')
  // Reset every time a fresh code goes out, to restart both countdowns.
  const [sentAt, setSentAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const elapsed = Math.floor((now - sentAt) / 1000)
  const expiryRemaining = Math.max(0, OTP_EXPIRY_SECONDS - elapsed)
  const resendRemaining = Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed)
  const expired = expiryRemaining <= 0

  const codeForm = useForm<z.infer<typeof codeSchema>>({
    resolver: zodResolver(codeSchema),
    defaultValues: { otp: '' },
  })
  // eslint-disable-next-line react-hooks/incompatible-library
  const otp = codeForm.watch('otp')

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  async function onVerify(data: z.infer<typeof codeSchema>) {
    if (!email) {
      toast.error('Missing email — go back and try again.')
      return
    }
    setIsLoading(true)
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: data.otp,
      type: purpose,
    })
    setIsLoading(false)
    if (error) {
      toast.error(error.message || 'That code is invalid or has expired.')
      return
    }

    if (purpose === 'recovery') {
      setStep('password')
      return
    }

    await syncAuthFromSupabaseSession()
    toast.success('Your email is verified.')
    navigate({ to: '/dashboard' })
  }

  async function onSetPassword(data: z.infer<typeof passwordSchema>) {
    setIsLoading(true)
    const { error } = await supabase.auth.updateUser({
      password: data.password,
    })
    setIsLoading(false)
    if (error) {
      toast.error(error.message || 'Could not set your new password.')
      return
    }
    await syncAuthFromSupabaseSession()
    toast.success('Password updated.')
    navigate({ to: '/dashboard' })
  }

  async function handleResend() {
    if (!email || resendRemaining > 0) return
    setIsResending(true)
    const { error } =
      purpose === 'signup'
        ? await supabase.auth.resend({ type: 'signup', email })
        : await supabase.auth.resetPasswordForEmail(email)
    setIsResending(false)
    if (error) {
      toast.error(error.message || 'Could not resend the code.')
      return
    }
    setSentAt(Date.now())
    codeForm.reset()
    toast.success(`New code sent to ${email}.`)
  }

  if (step === 'password') {
    return (
      <Form {...passwordForm}>
        <form
          onSubmit={passwordForm.handleSubmit(onSetPassword)}
          className={cn('grid gap-3', className)}
        >
          <FormField
            control={passwordForm.control}
            name='password'
            render={({ field }) => (
              <FormItem>
                <FormLabel>New password</FormLabel>
                <FormControl>
                  <PasswordInput placeholder='********' {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={passwordForm.control}
            name='confirmPassword'
            render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm password</FormLabel>
                <FormControl>
                  <PasswordInput placeholder='********' {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button className='mt-2' disabled={isLoading}>
            {isLoading ? <Loader2 className='animate-spin' /> : null}
            Set new password
          </Button>
        </form>
      </Form>
    )
  }

  return (
    <Form {...codeForm}>
      <form
        onSubmit={codeForm.handleSubmit(onVerify)}
        className={cn('grid gap-2', className)}
        {...props}
      >
        <FormField
          control={codeForm.control}
          name='otp'
          render={({ field }) => (
            <FormItem>
              <FormLabel className='sr-only'>{t('auth.otp_label')}</FormLabel>
              <FormControl>
                <InputOTP
                  maxLength={OTP_LENGTH}
                  {...field}
                  containerClassName='justify-between sm:[&>[data-slot="input-otp-group"]>div]:w-10'
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                  </InputOTPGroup>
                  <InputOTPSeparator />
                  <InputOTPGroup>
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                    <InputOTPSlot index={6} />
                    <InputOTPSlot index={7} />
                  </InputOTPGroup>
                </InputOTP>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <p className='text-xs text-muted-foreground'>
          {expired
            ? 'This code has expired — request a new one below.'
            : `Code expires in ${formatCountdown(expiryRemaining)}.`}
        </p>

        <Button
          className='mt-2'
          disabled={otp.length < OTP_LENGTH || isLoading || expired}
        >
          {isLoading ? <Loader2 className='animate-spin' /> : null}
          {t('auth.verify')}
        </Button>

        <Button
          type='button'
          variant='ghost'
          size='sm'
          disabled={resendRemaining > 0 || isResending}
          onClick={handleResend}
        >
          {isResending
            ? 'Sending…'
            : resendRemaining > 0
              ? `Resend code in ${formatCountdown(resendRemaining)}`
              : 'Resend code'}
        </Button>
      </form>
    </Form>
  )
}
