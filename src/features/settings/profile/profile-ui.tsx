import type { ReactNode } from 'react'
import {
  Check,
  Loader2,
  Plus,
  RotateCcw,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { curriculumSubjects } from '@/lib/reference-data'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-sm', className)}>
      <span className='font-medium'>{label}</span>
      {children}
      {hint && <span className='text-xs text-muted-foreground'>{hint}</span>}
    </label>
  )
}

export function SectionCard({
  title,
  description,
  icon: Icon,
  children,
  className,
}: {
  title: string
  description?: string
  icon?: LucideIcon
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'space-y-4 rounded-[1.25rem] border border-border/60 bg-card/70 p-4 shadow-soft backdrop-blur sm:p-5',
        className
      )}
    >
      <div className='flex items-start gap-3'>
        {Icon && (
          <span className='grid size-9 shrink-0 place-items-center rounded-full bg-tint-lilac text-primary'>
            <Icon className='size-4.5' />
          </span>
        )}
        <div className='min-w-0'>
          <h3 className='font-display text-base font-semibold tracking-tight'>
            {title}
          </h3>
          {description && (
            <p className='mt-0.5 text-xs leading-5 text-muted-foreground'>
              {description}
            </p>
          )}
        </div>
      </div>
      {children}
    </section>
  )
}

export function EditorBanner({
  icon: Icon,
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon
  eyebrow: string
  title: string
  description: string
  children?: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'relative isolate overflow-hidden rounded-[1.5rem] border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-soft sm:p-5',
        className
      )}
    >
      <img
        src='/images/brand/wash-operations.webp'
        alt=''
        aria-hidden
        className='pointer-events-none absolute inset-y-0 end-0 -z-10 h-full w-2/3 [mask-image:linear-gradient(to_right,transparent,black_45%)] object-cover opacity-70 dark:opacity-25'
      />
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div className='flex min-w-0 items-start gap-3'>
          <span className='grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm'>
            <Icon className='size-5' />
          </span>
          <div className='min-w-0'>
            <p className='text-xs font-semibold tracking-wide text-primary uppercase'>
              {eyebrow}
            </p>
            <h2 className='mt-0.5 font-display text-xl leading-tight font-semibold tracking-tight'>
              {title}
            </h2>
            <p className='mt-1 max-w-xl text-sm leading-6 text-muted-foreground'>
              {description}
            </p>
          </div>
        </div>
        {children}
      </div>
    </section>
  )
}

export function ChipPicker({
  options,
  selected,
  onChange,
  allowCustom = false,
  customPlaceholder = 'Add another',
  allCurriculum = false,
}: {
  options: string[]
  selected: string[]
  onChange: (next: string[]) => void
  allowCustom?: boolean
  customPlaceholder?: string
  /** Show an "All Ethiopian curriculum" toggle marking every curriculum subject. */
  allCurriculum?: boolean
}) {
  const allCurriculumOn = curriculumSubjects.every((item) =>
    selected.includes(item)
  )
  function toggleAllCurriculum() {
    onChange(
      allCurriculumOn
        ? selected.filter(
            (item) =>
              !(curriculumSubjects as readonly string[]).includes(item)
          )
        : [...new Set([...selected, ...curriculumSubjects])]
    )
  }
  function toggle(option: string) {
    onChange(
      selected.includes(option)
        ? selected.filter((item) => item !== option)
        : [...selected, option]
    )
  }

  const extras = selected.filter((item) => !options.includes(item))

  return (
    <div className='space-y-2'>
      {allCurriculum && (
        <button
          type='button'
          aria-pressed={allCurriculumOn}
          onClick={toggleAllCurriculum}
          className={cn(
            'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
            allCurriculumOn
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-primary/50 bg-primary/10 text-primary hover:bg-primary/20'
          )}
        >
          {allCurriculumOn && <Check className='size-4' />}
          🇪🇹 All Ethiopian curriculum ({curriculumSubjects.length})
        </button>
      )}
      <div className='flex flex-wrap gap-2'>
        {[...options, ...extras].map((option) => {
          const active = selected.includes(option)
          return (
            <button
              key={option}
              type='button'
              aria-pressed={active}
              onClick={() => toggle(option)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
              )}
            >
              {active && <Check className='size-3' />}
              {option}
            </button>
          )
        })}
      </div>
      {allowCustom && (
        <CustomChipInput
          placeholder={customPlaceholder}
          onAdd={(value) => {
            if (!selected.includes(value)) onChange([...selected, value])
          }}
        />
      )}
    </div>
  )
}

function CustomChipInput({
  placeholder,
  onAdd,
}: {
  placeholder: string
  onAdd: (value: string) => void
}) {
  return (
    <form
      className='flex max-w-sm gap-2'
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const value = String(data.get('custom') ?? '').trim()
        if (!value) return
        onAdd(value.slice(0, 40))
        event.currentTarget.reset()
      }}
    >
      <Input name='custom' placeholder={placeholder} className='h-8' />
      <Button type='submit' size='sm' variant='outline'>
        <Plus className='size-3.5' />
        Add
      </Button>
    </form>
  )
}

export function SelectField({
  label,
  value,
  onValueChange,
  options,
  hint,
  className,
}: {
  label: string
  value: string
  onValueChange: (value: string) => void
  options: readonly string[]
  hint?: string
  className?: string
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger className='w-full'>
          <SelectValue placeholder='Select an option' />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

export function ToggleRow({
  label,
  hint,
  checked,
  onCheckedChange,
  icon: Icon,
}: {
  label: string
  hint?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  icon?: LucideIcon
}) {
  return (
    <div className='flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3 py-2.5'>
      <div className='flex min-w-0 items-center gap-2.5'>
        {Icon && <Icon className='size-4 shrink-0 text-muted-foreground' />}
        <div className='min-w-0'>
          <p className='text-sm font-medium'>{label}</p>
          {hint && <p className='text-xs text-muted-foreground'>{hint}</p>}
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

export function ListEditor({
  items,
  onChange,
  placeholder,
  addLabel,
  inputType = 'text',
  icon: Icon,
}: {
  items: string[]
  onChange: (next: string[]) => void
  placeholder: string
  addLabel: string
  inputType?: 'text' | 'url'
  icon?: LucideIcon
}) {
  return (
    <div className='space-y-2'>
      {items.map((item, index) => (
        <div key={index} className='flex items-center gap-2'>
          {Icon && <Icon className='size-4 shrink-0 text-muted-foreground' />}
          <Input
            type={inputType}
            value={item}
            placeholder={placeholder}
            onChange={(event) => {
              const next = [...items]
              next[index] = event.target.value
              onChange(next)
            }}
          />
          <Button
            type='button'
            size='icon'
            variant='ghost'
            aria-label='Remove item'
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <X className='size-4' />
          </Button>
        </div>
      ))}
      <Button
        type='button'
        size='sm'
        variant='outline'
        onClick={() => onChange([...items, ''])}
      >
        <Plus className='me-1.5 size-3.5' />
        {addLabel}
      </Button>
    </div>
  )
}

export function SaveBar({
  saving,
  label,
  onReset,
}: {
  saving: boolean
  label: string
  onReset?: () => void
}) {
  return (
    <div className='sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-background/95 p-3 shadow-sm backdrop-blur'>
      <Button type='submit' disabled={saving} className='min-w-36'>
        {saving && <Loader2 className='me-1.5 size-4 animate-spin' />}
        {saving ? 'Saving...' : label}
      </Button>
      {onReset && (
        <Button
          type='button'
          variant='outline'
          onClick={onReset}
          disabled={saving}
        >
          <RotateCcw className='me-1.5 size-3.5' />
          Reset changes
        </Button>
      )}
      <span className='ms-auto hidden text-xs text-muted-foreground sm:inline'>
        Saved securely to your Abqi account
      </span>
    </div>
  )
}

export function FormError({ message }: { message: string }) {
  if (!message) return null
  return (
    <div
      role='alert'
      className='rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
    >
      {message}
    </div>
  )
}

export function NotesTextarea({
  value,
  onChange,
  placeholder,
  rows = 4,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  rows?: number
}) {
  return (
    <Textarea
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      rows={rows}
      className='resize-y'
    />
  )
}

export function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className='rounded-xl border border-border bg-background/70 px-3 py-2'>
      <p className='text-[11px] font-medium tracking-wide text-muted-foreground uppercase'>
        {label}
      </p>
      <p className='mt-0.5 truncate text-sm font-semibold'>{value}</p>
    </div>
  )
}

export function RolePill({
  label,
  className,
}: {
  label: string
  className?: string
}) {
  return (
    <Badge variant='secondary' className={cn('capitalize', className)}>
      {label}
    </Badge>
  )
}
