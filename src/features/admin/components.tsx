import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageHero, type HeroArt } from '@/components/dashboard/page-hero'

export function AdminHeader({
  title,
  subtitle,
  action,
  art = 'operations',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  art?: HeroArt
}) {
  return (
    <PageHero art={art}>
      <div className='flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
        <div className='min-w-0'>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            <span className='size-1.5 rounded-full bg-brand' />
            Operations
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            {title}
          </h1>
          {subtitle && (
            <p className='mt-2 max-w-2xl text-sm text-muted-foreground'>
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
    </PageHero>
  )
}

export function PageMain({ children }: { children: ReactNode }) {
  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      {children}
      <p className='pb-2 text-center text-xs text-muted-foreground'>
        Admin queues show real records only — unavailable queues say so explicitly.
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
