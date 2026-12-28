import { GraduationCap, Presentation, Users } from 'lucide-react'
import type { SignupRole } from '@/lib/api-auth'
import { cn } from '@/lib/utils'

interface RoleChoiceProps {
  value: SignupRole | null
  onChange: (role: SignupRole) => void
  disabled?: boolean
}

/**
 * Required first choice for every new Abqi account: Teacher or Student
 * (big buttons, nothing pre-selected). Parent stays as a smaller third
 * option because parent accounts and parent bookings already exist.
 */
export function RoleChoice({ value, onChange, disabled }: RoleChoiceProps) {
  const primary = [
    {
      role: 'teacher' as const,
      label: 'Teacher',
      hint: 'I teach students',
      Icon: Presentation,
    },
    {
      role: 'learner' as const,
      label: 'Student',
      hint: 'I want to learn',
      Icon: GraduationCap,
    },
  ]
  return (
    <div className='grid gap-2'>
      <p className='text-center text-base font-semibold'>
        I am a Teacher or a Student?
      </p>
      <div className='grid grid-cols-2 gap-3' role='radiogroup' aria-label='Choose Teacher or Student'>
        {primary.map(({ role, label, hint, Icon }) => (
          <button
            key={role}
            type='button'
            role='radio'
            aria-checked={value === role}
            disabled={disabled}
            onClick={() => onChange(role)}
            className={cn(
              'flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-4 text-center transition',
              value === role
                ? 'border-primary bg-primary/10 text-foreground'
                : 'border-border bg-background text-muted-foreground hover:border-primary/50',
              disabled && 'pointer-events-none opacity-50'
            )}
          >
            <Icon className='size-8' aria-hidden />
            <span className='text-lg font-bold'>{label}</span>
            <span className='text-xs'>{hint}</span>
          </button>
        ))}
      </div>
      <button
        type='button'
        role='radio'
        aria-checked={value === 'parent'}
        disabled={disabled}
        onClick={() => onChange('parent')}
        className={cn(
          'mx-auto flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition',
          value === 'parent'
            ? 'border-primary bg-primary/10 text-foreground'
            : 'border-border text-muted-foreground hover:border-primary/50',
          disabled && 'pointer-events-none opacity-50'
        )}
      >
        <Users className='size-4' aria-hidden /> I am a Parent
      </button>
    </div>
  )
}
