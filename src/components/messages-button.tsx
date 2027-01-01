import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useMessagesStore } from '@/stores/messages-store'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'

/**
 * Shortcut to Messages with the real unread count (public.messages,
 * RLS-scoped, realtime-refreshed).
 */
export function MessagesButton() {
  const { t } = useI18n()
  const unread = useMessagesStore((s) => s.unreadCount)
  const watch = useMessagesStore((s) => s.watch)

  useEffect(() => {
    watch()
  }, [watch])

  return (
    <Button
      asChild
      variant='ghost'
      size='icon'
      className='relative size-9 rounded-full text-muted-foreground hover:text-foreground'
    >
      <Link
        to='/messages'
        aria-label={
          unread > 0 ? t('msg.unread', { count: unread }) : t('nav.messages')
        }
      >
        <MessageSquare className='size-[1.15rem]' />
        {unread > 0 && (
          <span className='absolute end-1 top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground shadow-sm'>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
    </Button>
  )
}
