import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './ui/button'

type PasswordInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type'
> & {
  ref?: React.Ref<HTMLInputElement>
}

export function PasswordInput({
  className,
  disabled,
  ref,
  ...props
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = React.useState(false)

  return (
    <div className={cn('relative', className)}>
      <input
        type={showPassword ? 'text' : 'password'}
        className='flex h-12 w-full rounded-2xl border border-input bg-card/70 px-4 py-2 pe-12 text-sm shadow-soft transition-[color,box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-brand/60 focus-visible:ring-4 focus-visible:ring-brand/15 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50'
        ref={ref}
        disabled={disabled}
        {...props}
      />
      <Button
        type='button'
        size='icon-sm'
        variant='ghost'
        disabled={disabled}
        className='absolute inset-e-2 top-1/2 size-8 -translate-y-1/2 rounded-full text-muted-foreground hover:text-foreground'
        aria-pressed={showPassword}
        aria-label={showPassword ? 'Hide password' : 'Show password'}
        onClick={() => setShowPassword((prev) => !prev)}
      >
        {showPassword ? (
          <Eye size={17} aria-hidden />
        ) : (
          <EyeOff size={17} aria-hidden />
        )}
        <span className='sr-only'>
          {showPassword ? 'Hide password' : 'Show password'}
        </span>
      </Button>
    </div>
  )
}
