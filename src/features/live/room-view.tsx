import { useEffect, useRef, useState } from 'react'
import { ExternalLink, PhoneOff } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Third-party video call: Jitsi Meet (meet.jit.si) via its iframe API.
 * No API key, no custom WebRTC/camera handling — Jitsi owns mute, camera,
 * screen share, chat and permission prompts.
 *
 * The room name is derived from the live_rooms row id (a UUID only the
 * booking's teacher/student or broadcast host can read under RLS), so the
 * room is unique per booking and unguessable.
 */

type JitsiApi = {
  dispose: () => void
  addEventListener: (event: string, cb: () => void) => void
}

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiApi
  }
}

let scriptPromise: Promise<void> | null = null
function loadJitsiScript(): Promise<void> {
  if (window.JitsiMeetExternalAPI) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://meet.jit.si/external_api.js'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => { scriptPromise = null; reject(new Error('load failed')) }
      document.head.appendChild(script)
    })
  }
  return scriptPromise
}

export function jitsiRoomName(roomId: string): string {
  return `abqi-${roomId.replace(/[^a-zA-Z0-9]/g, '')}`
}

export function LiveRoomView({ roomId, name, mode, onLeave }: {
  roomId: string; userId: string; name: string; mode: 'send-recv' | 'send-only' | 'recv-only'; onLeave: () => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<JitsiApi | null>(null)
  const leaveRef = useRef(onLeave)
  leaveRef.current = onLeave
  const [failed, setFailed] = useState(false)

  const roomName = jitsiRoomName(roomId)
  const fallbackUrl = `https://meet.jit.si/${roomName}#userInfo.displayName=${encodeURIComponent(name)}`

  useEffect(() => {
    let cancelled = false
    loadJitsiScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.JitsiMeetExternalAPI) return
        const api = new window.JitsiMeetExternalAPI('meet.jit.si', {
          roomName,
          parentNode: containerRef.current,
          width: '100%',
          height: '100%',
          userInfo: { displayName: name },
          configOverwrite: {
            prejoinConfig: { enabled: false },
            startWithAudioMuted: mode === 'recv-only',
            startWithVideoMuted: mode === 'recv-only',
            disableDeepLinking: true,
            subject: 'Abqi lesson',
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            SHOW_WATERMARK_FOR_GUESTS: false,
            TOOLBAR_BUTTONS: [
              'microphone', 'camera', 'desktop', 'chat', 'raisehand',
              'tileview', 'fullscreen', 'hangup',
            ],
          },
        })
        apiRef.current = api
        api.addEventListener('readyToClose', () => leaveRef.current())
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      apiRef.current?.dispose()
      apiRef.current = null
    }
    // Room identity is fixed for the dialog's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomName])

  return (
    <div className='space-y-3'>
      {failed ? (
        <div className='grid aspect-video place-items-center rounded-xl border border-dashed p-4 text-center text-sm'>
          <div className='space-y-3'>
            <p>Video could not load here. Open the class in a new tab instead:</p>
            <Button asChild>
              <a href={fallbackUrl} target='_blank' rel='noreferrer'>
                <ExternalLink className='me-1 size-4' /> Open video class
              </a>
            </Button>
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className='h-[65vh] min-h-[420px] w-full overflow-hidden rounded-xl bg-neutral-900 [&>iframe]:h-full [&>iframe]:w-full [&>iframe]:border-0'
          aria-label='Abqi video class'
        />
      )}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <a
          href={fallbackUrl}
          target='_blank'
          rel='noreferrer'
          className='inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline'
        >
          <ExternalLink className='size-4' /> Open in new tab
        </a>
        <Button size='sm' variant='destructive' onClick={onLeave}>
          <PhoneOff className='me-1 size-4' /> Leave
        </Button>
      </div>
      <p className='text-xs text-muted-foreground'>
        Video by Jitsi Meet. Use its buttons for microphone, camera, screen share and chat.
        Left by mistake? Tap Join class again to rejoin.
      </p>
    </div>
  )
}
