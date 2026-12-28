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
        Telegram accounts have no password to reset — sign in with Telegram. If an admin gave you a username and password and you forgot it, ask that admin or the owner to reset it for you.
      </p>
      <Button asChild className='h-12 w-full text-base'>
        <Link to='/sign-in'>Go to sign-in</Link>
      </Button>
    </div>
  )
}
