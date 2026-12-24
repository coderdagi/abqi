import { useEffect, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiForgot, apiResend, apiReset, apiVerify } from '@/lib/api-auth'
import { syncAuthFromApiSession } from '@/lib/auth-sync'
import { useI18n } from '@/lib/i18n'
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

// The Abqi API emails a 6-digit code for both signup and password reset.
// Code expiry is enforced by the server; the UI only throttles resends.
const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 60

const codeSchema = z.object({
  otp: z
    .string()
    .min(OTP_LENGTH, `Please enter the ${OTP_LENGTH}-digit code.`)
    .max(OTP_LENGTH, `Please enter the ${OTP_LENGTH}-digit code.`),
})

const passwordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters long.'),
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
  // Recovery only: the code is submitted together with the new password
  // (POST /api/auth/reset), so it is kept from the code step.
  const [recoveryCode, setRecoveryCode] = useState('')
  // Reset every time a fresh code goes out, to restart the resend cooldown.
  const [sentAt, setSentAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const elapsed = Math.floor((now - sentAt) / 1000)
  const resendRemaining = Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed)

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

    if (purpose === 'recovery') {
      // No server call yet: the reset endpoint takes code + new password
      // together, so collect the password first. A wrong/expired code is
      // reported by the server on submit and sends the user back here.
      setRecoveryCode(data.otp)
      setStep('password')
      return
    }

    setIsLoading(true)
    try {
      const user = await apiVerify(email, data.otp)
      if (user && (await syncAuthFromApiSession())) {
        // Brand-new account: send them through the /welcome splash.
        const { auth } = useAuthStore.getState()
        if (auth.user) {
          auth.setUser({ ...auth.user, onboardingCompleted: false })
        }
        toast.success('Your email is verified.')
        navigate({ to: '/dashboard' })
      } else {
        // Verified, but the server did not start a session.
        toast.success('Your email is verified.')
        navigate({ to: '/sign-in' })
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'That code is invalid or has expired.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function onSetPassword(data: z.infer<typeof passwordSchema>) {
    if (!email) {
      toast.error('Missing email — go back and try again.')
      return
    }
    setIsLoading(true)
    try {
      const user = await apiReset(email, recoveryCode, data.password)
      toast.success('Password updated.')
      if (user && (await syncAuthFromApiSession())) {
        navigate({ to: '/dashboard' })
      } else {
        navigate({ to: '/sign-in' })
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Could not set your new password.'
      )
      // Most likely a wrong/expired code — back to the code step so the
      // user can re-enter it or request a fresh one.
      setStep('code')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleResend() {
    if (!email || resendRemaining > 0) return
    setIsResending(true)
    try {
      if (purpose === 'signup') {
        await apiResend(email)
      } else {
        await apiForgot(email)
      }
      setSentAt(Date.now())
      codeForm.reset()
      toast.success(`New code sent to ${email}.`)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not resend the code.'
      )
    } finally {
      setIsResending(false)
    }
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
                  </InputOTPGroup>
                  <InputOTPSeparator />
                  <InputOTPGroup>
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          className='mt-2'
          disabled={otp.length < OTP_LENGTH || isLoading}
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
