import { Check, GraduationCap, Presentation, Users } from 'lucide-react'
import type { SignupRole } from '@/lib/api-auth'
import { cn } from '@/lib/utils'

interface RoleChoiceProps {
  /** Selected roles — multi-select, at least one required by callers. */
  value: SignupRole[]
  onChange: (roles: SignupRole[]) => void
  disabled?: boolean
}

/**
 * Role choice for Abqi accounts: Teacher / Student / Parent toggles.
 * One account can hold more than one role (e.g. teach and learn), so
 * this is a multi-select — nothing is pre-selected and callers keep the
 * continue button disabled until at least one role is chosen.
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

  function toggle(role: SignupRole) {
    onChange(
      value.includes(role)
        ? value.filter((r) => r !== role)
        : [...value, role]
    )
  }

  return (
    <div className='grid gap-2'>
      <p className='text-center text-base font-semibold'>
        I am a Teacher or a Student?
      </p>
      <p className='text-center text-sm text-muted-foreground'>
        You can choose more than one.
      </p>
      <div
        className='grid grid-cols-2 gap-3'
        role='group'
        aria-label='Choose your roles: Teacher, Student or Parent'
      >
        {primary.map(({ role, label, hint, Icon }) => {
          const selected = value.includes(role)
          return (
            <button
              key={role}
              type='button'
              role='checkbox'
              aria-checked={selected}
              disabled={disabled}
              onClick={() => toggle(role)}
              className={cn(
                'relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-4 text-center transition',
                selected
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/50',
                disabled && 'pointer-events-none opacity-50'
              )}
            >
              {selected ? (
                <span className='absolute end-2 top-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground'>
                  <Check className='size-3.5' aria-hidden />
                </span>
              ) : null}
              <Icon className='size-8' aria-hidden />
              <span className='text-lg font-bold'>{label}</span>
              <span className='text-xs'>{hint}</span>
            </button>
          )
        })}
      </div>
      <button
        type='button'
        role='checkbox'
        aria-checked={value.includes('parent')}
        disabled={disabled}
        onClick={() => toggle('parent')}
        className={cn(
          'mx-auto flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition',
          value.includes('parent')
            ? 'border-primary bg-primary/10 text-foreground'
            : 'border-border text-muted-foreground hover:border-primary/50',
          disabled && 'pointer-events-none opacity-50'
        )}
      >
        {value.includes('parent') ? (
          <Check className='size-4' aria-hidden />
        ) : (
          <Users className='size-4' aria-hidden />
        )}{' '}
        I am a Parent
      </button>
    </div>
  )
}
