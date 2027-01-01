import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Loader2, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { useI18n } from '@/lib/i18n'
import { canMessageBooking, openBookingConversation } from '@/lib/messages'
import { Button } from '@/components/ui/button'

/**
 * "Message" button for a booking card: opens (or creates) the private
 * conversation for that booking and routes to the thread. Hidden for
 * cancelled/declined bookings, where messaging is closed.
 */
export function MessageBookingButton({
  bookingId,
  bookingStatus,
  label,
  variant = 'outline',
  className,
}: {
  bookingId: string
  bookingStatus: string
  label?: string
  variant?: 'default' | 'outline' | 'ghost' | 'secondary'
  className?: string
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  if (!canMessageBooking(bookingStatus)) return null

  async function open() {
    setBusy(true)
    const { conversationId, error } = await openBookingConversation(bookingId)
    setBusy(false)
    if (error || !conversationId) {
      toast.error(error ?? t('msg.open_failed'))
      return
    }
    void navigate({
      to: '/messages/$conversationId',
      params: { conversationId },
    })
  }

  return (
    <Button
      type='button'
      size='sm'
      variant={variant}
      className={className ?? 'min-h-11'}
      disabled={busy}
      onClick={() => void open()}
    >
      {busy ? (
        <Loader2 className='me-1 size-4 animate-spin' aria-hidden='true' />
      ) : (
        <MessageSquare className='me-1 size-4' aria-hidden='true' />
      )}
      {label ?? t('msg.message')}
    </Button>
  )
}
