import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/**
 * There is no password to reset anymore: Abqi sign-in is Telegram-only.
 * This legacy route explains that instead of asking for an email.
 */
export function ForgotPasswordForm({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('grid gap-4', className)} {...props}>
      <p className='text-sm text-muted-foreground'>
        Abqi no longer uses passwords or email codes. Sign in with the
        Telegram account you registered with — there is nothing to reset.
      </p>
      <Button asChild className='h-12 w-full text-base'>
        <Link to='/sign-in'>Sign in with Telegram</Link>
      </Button>
    </div>
  )
}
