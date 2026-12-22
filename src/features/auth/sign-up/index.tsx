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
import { SignUpForm } from './components/sign-up-form'

export function SignUp() {
  const { t } = useI18n()
  return (
    <AuthLayout>
      <Card className='w-full max-w-md gap-5 rounded-[1.75rem] border-0 shadow-none glass-panel'>
        <CardHeader className='gap-3'>
          <p className='inline-flex w-fit items-center gap-2 rounded-full bg-tint-mint px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-teal uppercase'>
            {t('auth.join')}
          </p>
          <CardTitle className='font-display text-[2rem] leading-none tracking-tight'>
            {t('auth.create_account')}
          </CardTitle>
          <CardDescription>
            {t('auth.signup_desc')} <br />
            {t('auth.already_account')}{' '}
            <Link
              to='/sign-in'
              className='font-semibold text-brand underline-offset-4 hover:underline'
            >
              {t('auth.signin')}
            </Link>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignUpForm />
        </CardContent>
        <CardFooter>
          <p className='px-8 text-center text-sm text-muted-foreground'>
            By creating an account, you agree to our{' '}
            <a
              href='/terms'
              className='font-semibold text-brand underline-offset-4 hover:underline'
            >
              Terms of Service
            </a>{' '}
            and{' '}
            <a
              href='/privacy'
              className='font-semibold text-brand underline-offset-4 hover:underline'
            >
              Privacy Policy
            </a>
            .
          </p>
        </CardFooter>
      </Card>
    </AuthLayout>
  )
}
