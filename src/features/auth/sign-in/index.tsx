import { Link, useSearch } from '@tanstack/react-router'
import { AuthLayout } from '../auth-layout'
import { UserAuthForm } from './components/user-auth-form'

export function SignIn() {
  const { redirect } = useSearch({ from: '/(auth)/sign-in' })

  return (
    <AuthLayout>
      <div className='rounded-[1.75rem] p-6 glass-panel sm:p-8'>
        <div className='mb-6'>
          <p className='inline-flex items-center gap-2 rounded-full bg-tint-lilac px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-brand uppercase'>
            Welcome back
          </p>
          <h1 className='mt-4 font-display text-[2rem] leading-none font-semibold tracking-tight'>
            Sign in to continue
          </h1>
          <p className='mt-2 text-sm text-muted-foreground'>
            Your lessons, bookings and progress are waiting.
          </p>
        </div>

        <UserAuthForm redirectTo={redirect} />

        <p className='mt-6 text-center text-sm text-muted-foreground'>
          New to Abki?{' '}
          <Link
            to='/sign-up'
            className='font-semibold text-brand underline-offset-4 hover:underline'
          >
            Create an account
          </Link>
        </p>
      </div>

      <p className='mt-6 px-4 text-center text-[0.7rem] leading-5 text-muted-foreground/80'>
        By signing in you agree to our{' '}
        <a
          href='/terms'
          className='underline underline-offset-2 hover:text-foreground'
        >
          Terms of Service
        </a>{' '}
        and{' '}
        <a
          href='/privacy'
          className='underline underline-offset-2 hover:text-foreground'
        >
          Privacy Policy
        </a>
        .
      </p>
    </AuthLayout>
  )
}
