import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

type OtpFormProps = React.HTMLAttributes<HTMLDivElement> & {
  email?: string
  purpose?: 'signup' | 'recovery'
}

/**
 * Email codes are retired: Abqi sign-in is Telegram-only. This legacy route
 * explains that instead of asking for a code that will never arrive.
 */
export function OtpForm({ className, ...props }: OtpFormProps) {
  const { email: _email, purpose: _purpose, ...rest } = props
  return (
    <div className={cn('grid gap-4', className)} {...rest}>
      <p className='text-sm text-muted-foreground'>
        Abqi no longer sends email codes. Sign in with Telegram instead — one
        tap, no code to type.
      </p>
      <Button asChild className='h-12 w-full text-base'>
        <Link to='/sign-in'>Sign in with Telegram</Link>
      </Button>
    </div>
  )
}
