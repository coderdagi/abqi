import { useState } from 'react'
import { Check, Copy, ExternalLink, Video } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Third-party video call: Jitsi Meet (meet.ffmuc.net instance; meet.jit.si returned 502 and blocks embedding, verified 2026-12-29), opened in a new tab.
 * meet.ffmuc.net refuses to be embedded in an iframe ("refused to connect"),
 * so there is no embed here — one big button opens the room directly.
 * Jitsi owns mute, camera, screen share, chat and permission prompts.
 *
 * The room name is derived from the live_rooms row id (a UUID only the
 * booking's teacher/student or broadcast host can read under RLS), so the
 * room is unique per booking and unguessable. Do not share the link
 * publicly: anyone with the exact link can join.
 */

export function jitsiRoomName(roomId: string): string {
  return `abqi-${roomId.replace(/[^a-zA-Z0-9]/g, '')}`
}

export function LiveRoomView({ roomId, name, mode, onLeave }: {
  roomId: string; userId: string; name: string; mode: 'send-recv' | 'send-only' | 'recv-only'; onLeave: () => void
}) {
  const [copied, setCopied] = useState(false)
  const roomName = jitsiRoomName(roomId)
  const muted = mode === 'recv-only'
  const roomUrl =
    `https://meet.ffmuc.net/${roomName}` +
    `#userInfo.displayName=${encodeURIComponent(name)}` +
    `&config.prejoinConfig.enabled=false` +
    (muted ? '&config.startWithAudioMuted=true&config.startWithVideoMuted=true' : '')

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(roomUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the link is visible below to copy manually.
    }
  }

  return (
    <div className='space-y-4'>
      <div className='grid place-items-center gap-3 rounded-xl border border-dashed p-6 text-center'>
        <span className='grid size-14 place-items-center rounded-full bg-primary/10 text-primary'>
          <Video className='size-7' />
        </span>
        <p className='text-sm text-muted-foreground'>
          Your video class opens in a new tab (Jitsi Meet). Tap the button,
          allow camera and microphone there, and you are in.
        </p>
        <Button asChild size='lg' className='min-h-12 w-full text-base sm:w-auto sm:min-w-64'>
          <a href={roomUrl} target='_blank' rel='noreferrer'>
            <ExternalLink className='me-2 size-5' /> Open video class
          </a>
        </Button>
        <Button type='button' variant='outline' onClick={copyLink} className='min-h-11'>
          {copied ? <Check className='me-2 size-4' /> : <Copy className='me-2 size-4' />}
          {copied ? 'Link copied' : 'Copy class link'}
        </Button>
        <p className='max-w-full break-all text-xs text-muted-foreground'>{roomUrl}</p>
      </div>
      <ol className='list-decimal space-y-1 ps-5 text-sm text-muted-foreground'>
        <li>Tap <strong className='text-foreground'>Open video class</strong> — a new tab opens.</li>
        <li>Allow camera and microphone when the browser asks.</li>
        <li>Use Jitsi buttons for mute, camera, screen share and chat.</li>
        <li>Keep this tab open. Closed the class by mistake? Tap Join class again to rejoin.</li>
      </ol>
      <div className='flex justify-end'>
        <Button variant='outline' onClick={onLeave}>Close</Button>
      </div>
    </div>
  )
}
