import { Link, getRouteApi } from '@tanstack/react-router'
import { useI18n } from '@/lib/i18n'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { AuthLayout } from '../auth-layout'
import { OtpForm } from './components/otp-form'

const route = getRouteApi('/(auth)/otp')

export function Otp() {
  const { t } = useI18n()
  const { email, purpose } = route.useSearch()

  return (
    <AuthLayout>
      <Card className='w-full max-w-md gap-5 rounded-[1.75rem] border-0 shadow-none glass-panel'>
        <CardHeader className='gap-3'>
          <p className='inline-flex w-fit items-center gap-2 rounded-full bg-tint-butter px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-warning uppercase'>
            {t('auth.one_more_step')}
          </p>
          <CardTitle className='font-display text-[2rem] leading-none tracking-tight'>
            {t('auth.two_factor')}
          </CardTitle>
          <CardDescription>
            {email
              ? `We sent a code to ${email}. Enter it below to continue.`
              : t('auth.otp_desc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OtpForm email={email} purpose={purpose} />
        </CardContent>
        <CardFooter>
          <p className='px-8 text-center text-sm text-muted-foreground'>
            Wrong email or stuck?{' '}
            <Link
              to='/sign-in'
              className='font-semibold text-brand underline-offset-4 hover:underline'
            >
              Back to sign in
            </Link>
            .
          </p>
        </CardFooter>
      </Card>
    </AuthLayout>
  )
}
