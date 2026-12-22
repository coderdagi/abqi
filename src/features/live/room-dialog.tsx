import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LiveRoomView } from './room-view'
import type { UseWebrtcRoomOptions } from './use-webrtc-room'

/**
 * Drops a native Abqi video room into a dialog, resolving the signed-in
 * user's real id + display name first (needed for WebRTC presence/signaling
 * identity) — no extra sign-in, no external account, ever.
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
  mode: UseWebrtcRoomOptions['mode']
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
      <DialogContent className='sm:max-w-3xl'>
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
