import { Mail, Phone, Send } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** The one Abqi help line — shown tap-to-call wherever users get stuck. */
export const HELP_PHONE_DISPLAY = '0995270894'
export const HELP_PHONE_HREF = 'tel:+251995270894'
export const HELP_EMAIL = 'help@abqi.et'
export const HELP_TELEGRAM_URL = 'https://t.me/Abqibot?startapp=help'

/**
 * Shared help row: "Need help? Call 0995270894" (tap to call), with an
 * optional email link. Use on every empty / error / not-connected state so
 * no screen is a dead end.
 */
export function HelpContact({
  showEmail = false,
  className,
}: {
  showEmail?: boolean
  className?: string
}) {
  const { t } = useI18n()
  return (
    <p
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground',
        className
      )}
    >
      <span>{t('easy.need_help_call')}</span>
      <a
        href={HELP_PHONE_HREF}
        className='inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline'
      >
        <Phone className='size-4' aria-hidden='true' />
        <span dir='ltr'>{HELP_PHONE_DISPLAY}</span>
      </a>
      <span aria-hidden='true'>·</span>
      <a
        href={HELP_TELEGRAM_URL}
        target='_blank'
        rel='noreferrer'
        className='inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline'
      >
        <Send className='size-4' aria-hidden='true' />
        @Abqibot
      </a>
      {showEmail && (
        <>
          <span aria-hidden='true'>·</span>
          <a
            href={`mailto:${HELP_EMAIL}`}
            className='inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline'
          >
            <Mail className='size-4' aria-hidden='true' />
            {HELP_EMAIL}
          </a>
        </>
      )}
    </p>
  )
}
