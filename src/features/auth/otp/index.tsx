import { Link } from '@tanstack/react-router'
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

export function Otp() {
  const { t } = useI18n()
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
          <CardDescription>{t('auth.otp_desc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <OtpForm />
        </CardContent>
        <CardFooter>
          <p className='px-8 text-center text-sm text-muted-foreground'>
            {t('auth.otp_resend_q')}{' '}
            <Link
              to='/sign-in'
              className='font-semibold text-brand underline-offset-4 hover:underline'
            >
              {t('auth.otp_resend_link')}
            </Link>
            .
          </p>
        </CardFooter>
      </Card>
    </AuthLayout>
  )
}
