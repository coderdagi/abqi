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
import { ForgotPasswordForm } from './components/forgot-password-form'

export function ForgotPassword() {
  const { t } = useI18n()
  return (
    <AuthLayout>
      <Card className='w-full max-w-md gap-5 rounded-[1.75rem] border-0 shadow-none glass-panel'>
        <CardHeader className='gap-3'>
          <p className='inline-flex w-fit items-center gap-2 rounded-full bg-tint-lilac px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-brand uppercase'>
            {t('auth.password_help')}
          </p>
          <CardTitle className='font-display text-[2rem] leading-none tracking-tight'>
            Password help
          </CardTitle>
          <CardDescription>Telegram or admin-given username now.</CardDescription>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm />
        </CardContent>
        <CardFooter>
          <p className='mx-auto px-8 text-center text-sm text-balance text-muted-foreground'>
            {t('auth.no_account_q')}{' '}
            <Link
              to='/sign-up'
              className='font-semibold text-brand underline-offset-4 hover:underline'
            >
              {t('auth.signup')}
            </Link>
            .
          </p>
        </CardFooter>
      </Card>
    </AuthLayout>
  )
}
