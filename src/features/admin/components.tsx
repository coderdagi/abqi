import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function AdminHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <header className='border-b border-border/60 bg-background/70 px-4 py-5 backdrop-blur sm:px-6 lg:px-10'>
      <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            Operations
          </p>
          <h1 className='mt-3 font-display text-3xl font-semibold tracking-tight'>
            {title}
          </h1>
          {subtitle && (
            <p className='mt-1 text-sm text-muted-foreground'>{subtitle}</p>
          )}
        </div>
        {action}
      </div>
    </header>
  )
}

export function PageMain({ children }: { children: ReactNode }) {
  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      {children}
      <p className='pb-2 text-center text-xs text-muted-foreground'>
        Sample data · Phase 1 preview
      </p>
    </main>
  )
}

export function StatCard({
  label,
  value,
  hint,
  hintClass,
}: {
  label: string
  value: ReactNode
  hint?: string
  hintClass?: string
}) {
  return (
    <Card>
      <CardContent className='p-5'>
        <p className='text-sm text-muted-foreground'>{label}</p>
        <p className='mt-1 text-2xl font-semibold'>{value}</p>
        {hint && (
          <p
            className={cn('mt-1 text-xs', hintClass ?? 'text-muted-foreground')}
          >
            {hint}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export function StatusBadge({
  children,
  tone = 'muted',
}: {
  children: ReactNode
  tone?: 'muted' | 'success' | 'warning' | 'danger' | 'primary'
}) {
  const tones = {
    muted: 'bg-muted text-muted-foreground',
    success: 'bg-tint-mint text-success',
    warning: 'bg-tint-butter text-warning',
    danger: 'bg-destructive/10 text-destructive',
    primary: 'bg-tint-lilac text-primary',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium',
        tones[tone]
      )}
    >
      {children}
    </span>
  )
}

export function SectionCard({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && (
          <p className='text-sm text-muted-foreground'>{description}</p>
        )}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
