import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LiveRoomView } from './room-view'

/**
 * Shows the Jitsi Meet video class launcher in a dialog (opens in a new tab; meet.ffmuc.net blocks embedding), resolving the signed-in
 * user's real id + display name first — no extra sign-in or account.
 */
export function LiveRoomDialog({
  open,
  onOpenChange,
  roomId,
  title,
  mode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  roomId: string | null
  title: string
  mode: 'send-recv' | 'send-only' | 'recv-only'
}) {
  const [identity, setIdentity] = useState<{ userId: string; name: string } | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    supabase.auth.getUser().then(async ({ data }) => {
      if (cancelled || !data.user) return
      const { data: profile } = await supabase
        .from('profiles')
        .select('name')
        .eq('id', data.user.id)
        .maybeSingle()
      if (cancelled) return
      setIdentity({ userId: data.user.id, name: profile?.name || 'You' })
    })
    return () => {
      cancelled = true
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {roomId && identity ? (
          <LiveRoomView
            roomId={roomId}
            userId={identity.userId}
            name={identity.name}
            mode={mode}
            onLeave={() => onOpenChange(false)}
          />
        ) : (
          <p className='text-sm text-muted-foreground'>Preparing the room…</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
