import { Link } from '@tanstack/react-router'
import { MessagesSquare } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { unreadFor, useThreadsStore } from '@/stores/threads-store'
import { Button } from '@/components/ui/button'

/**
 * Header shortcut to the matched-request conversations, with the unread count
 * for the signed-in side (learner/parent or teacher).
 */
export function MessagesButton() {
  const role = useAuthStore((s) => s.auth.user?.role[0])
  const threads = useThreadsStore((s) => s.threads)
  const unread = unreadFor(threads, role)

  return (
    <Button
      asChild
      variant='ghost'
      size='icon'
      className='relative size-9 rounded-full text-muted-foreground hover:text-foreground'
    >
      <Link
        to='/messages'
        aria-label={unread > 0 ? `Messages, ${unread} unread` : 'Messages'}
      >
        <MessagesSquare className='size-[1.15rem]' />
        {unread > 0 && (
          <span className='absolute end-1 top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground shadow-sm'>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
    </Button>
  )
}
