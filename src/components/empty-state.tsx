import type { ReactNode } from 'react'
import { Link, type LinkProps } from '@tanstack/react-router'
import { AlertTriangle, Inbox, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { HelpContact } from '@/components/help-contact'

export type EmptyStateAction = {
  label: string
  /** Internal route, e.g. '/teachers'. Omit when using onClick. */
  to?: LinkProps['to'] | (string & {})
  onClick?: () => void
}

function ActionButton({
  action,
  variant,
}: {
  action: EmptyStateAction
  variant: 'default' | 'outline'
}) {
  if (action.to) {
    return (
      <Button asChild variant={variant} className='min-h-11 w-full sm:w-auto'>
        <Link to={action.to as LinkProps['to']}>{action.label}</Link>
      </Button>
    )
  }
  return (
    <Button
      variant={variant}
      className='min-h-11 w-full sm:w-auto'
      onClick={action.onClick}
    >
      {action.label}
    </Button>
  )
}

/**
 * The one empty / error state for every screen (plan.md Phase 1):
 * what is empty, one plain next-action button, and the tap-to-call help
 * line. `tone='error'` only changes the icon/colour — the next step and
 * help are always there, so no screen is a dead end.
 */
export function EmptyState({
  icon: Icon,
  image,
  title,
  description,
  action,
  secondaryAction,
  tone = 'empty',
  showHelp = true,
  className,
  children,
}: {
  icon?: LucideIcon
  /** Colourful illustration (ui-crops) shown instead of the icon. */
  image?: string
  title: string
  description?: string
  action?: EmptyStateAction
  secondaryAction?: EmptyStateAction
  tone?: 'empty' | 'error'
  /** @deprecated ignored — Lucide icon is shown instead. */
  emoji?: string
  showHelp?: boolean
  className?: string
  children?: ReactNode
}) {
  const FallbackIcon = tone === 'error' ? AlertTriangle : Inbox
  const ShownIcon = Icon ?? FallbackIcon
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn(
        'grid place-items-center rounded-2xl border border-dashed border-border px-4 py-10 text-center',
        tone === 'error' && 'border-destructive/30 bg-destructive/5',
        className
      )}
    >
      {image ? (
        <img
          src={image}
          alt=''
          aria-hidden
          loading='lazy'
          decoding='async'
          className='max-h-44 w-auto pop-in rounded-2xl object-cover shadow-soft'
        />
      ) : (
        <div
          aria-hidden='true'
          className={cn(
            'grid size-14 place-items-center rounded-full',
            tone === 'error'
              ? 'bg-destructive/10 text-destructive'
              : 'bg-muted text-muted-foreground'
          )}
        >
          <ShownIcon className='size-6' />
        </div>
      )}
      <p className='mt-3 text-base font-semibold'>{title}</p>
      {description && (
        <p className='mt-1 max-w-md text-sm leading-6 text-muted-foreground'>
          {description}
        </p>
      )}
      {children}
      {(action || secondaryAction) && (
        <div className='mt-4 flex w-full flex-col items-center justify-center gap-2 sm:w-auto sm:flex-row'>
          {action && <ActionButton action={action} variant='default' />}
          {secondaryAction && (
            <ActionButton action={secondaryAction} variant='outline' />
          )}
        </div>
      )}
      {showHelp && <HelpContact className='mt-3' />}
    </div>
  )
}

/**
 * Loading state with words (not only skeletons) plus the help line, so a
 * slow connection never looks like a broken, empty page.
 */
export function LoadingState({
  rows = 3,
  className,
}: {
  rows?: number
  className?: string
}) {
  const { t } = useI18n()
  return (
    <div className={cn('space-y-4', className)} aria-busy='true'>
      <p className='text-sm text-muted-foreground' role='status'>
        {t('common.loading')}
      </p>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className='h-32 w-full rounded-2xl' />
      ))}
      <HelpContact />
    </div>
  )
}
