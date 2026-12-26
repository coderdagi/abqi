import { Link } from '@tanstack/react-router'
import { Logo } from '@/assets/logo'
import { cn } from '@/lib/utils'
import dashboardDark from './assets/dashboard-dark.png'
import dashboardLight from './assets/dashboard-light.png'
import { UserAuthForm } from './components/user-auth-form'

export function SignIn2() {
  return (
    <div className='aurora relative grid min-h-svh flex-col items-center justify-center px-4 py-10 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-10 lg:px-10'>
      <div className='flex w-full flex-col items-center lg:items-end'>
        <div className='w-full max-w-md'>
          <div className='mb-6 flex items-center gap-2'>
            <Logo className='me-1' />
            <span className='font-display text-xl font-semibold tracking-tight'>
              Abqi
            </span>
          </div>

          <div className='rounded-[1.75rem] p-6 glass-panel sm:p-8'>
            <div className='mb-6'>
              <p className='inline-flex items-center gap-2 rounded-full bg-tint-lilac px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-brand uppercase'>
                Welcome back
              </p>
              <h1 className='mt-4 font-display text-[2rem] leading-none font-semibold tracking-tight'>
                Sign in
              </h1>
              <p className='mt-2 text-sm text-muted-foreground'>
                Sign in with your Telegram account — no password, no email code.
                Don't have an account?{' '}
                <Link
                  to='/sign-up'
                  className='font-semibold text-brand underline-offset-4 hover:underline'
                >
                  Sign up
                </Link>
              </p>
            </div>
            <UserAuthForm />
            <p className='mt-6 text-center text-[0.7rem] leading-5 text-muted-foreground/80'>
              By clicking sign in, you agree to our{' '}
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
          </div>
        </div>
      </div>

      <div
        className={cn(
          'relative mt-10 hidden h-full max-h-[38rem] w-full max-w-xl overflow-hidden rounded-[2rem] border border-border/60 bg-card/70 shadow-float lg:block',
          '[&>img]:absolute [&>img]:inset-0 [&>img]:size-full [&>img]:object-cover [&>img]:object-top-left [&>img]:select-none'
        )}
      >
        <img
          src={dashboardLight}
          className='dark:hidden'
          width={1024}
          height={1151}
          alt='Abqi dashboard preview'
        />
        <img
          src={dashboardDark}
          className='hidden dark:block'
          width={1024}
          height={1138}
          alt='Abqi dashboard preview'
        />
      </div>
    </div>
  )
}
