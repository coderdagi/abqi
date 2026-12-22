import { useEffect, useRef } from 'react'
import { Mic, MicOff, PhoneOff, Users, Video, VideoOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useWebrtcRoom, type UseWebrtcRoomOptions } from './use-webrtc-room'

function VideoTile({
  stream,
  name,
  muted = false,
  mirrored = false,
  placeholder,
}: {
  stream: MediaStream | null
  name: string
  muted?: boolean
  mirrored?: boolean
  placeholder?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream
  }, [stream])

  return (
    <div className='relative aspect-video overflow-hidden rounded-xl bg-neutral-900'>
      {stream ? (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={muted}
          className={`h-full w-full object-cover ${mirrored ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className='grid h-full w-full place-items-center text-sm text-white/60'>
          {placeholder ?? 'Connecting…'}
        </div>
      )}
      <span className='absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-medium text-white'>
        {name}
      </span>
    </div>
  )
}

export function LiveRoomView({
  roomId,
  userId,
  name,
  mode,
  onLeave,
}: {
  roomId: string
  userId: string
  name: string
  mode: UseWebrtcRoomOptions['mode']
  onLeave: () => void
}) {
  const { localStream, peers, micOn, camOn, toggleMic, toggleCam, status, error } =
    useWebrtcRoom({ roomId, userId, name, mode, enabled: true })

  return (
    <div className='space-y-4'>
      {status === 'connecting' && (
        <p className='text-sm text-muted-foreground'>Connecting to the live room…</p>
      )}
      {status === 'error' && (
        <p className='text-sm text-destructive'>{error}</p>
      )}

      <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
        {mode !== 'recv-only' && (
          <VideoTile
            stream={localStream}
            name={`${name} (you)`}
            muted
            mirrored
            placeholder={status === 'connecting' ? 'Starting camera…' : 'Camera off'}
          />
        )}
        {peers.map((peer) => (
          <VideoTile key={peer.userId} stream={peer.stream} name={peer.name} />
        ))}
        {mode === 'recv-only' && peers.length === 0 && (
          <div className='grid aspect-video place-items-center rounded-xl border border-dashed text-sm text-muted-foreground sm:col-span-2 lg:col-span-3'>
            Waiting for the host to go live…
          </div>
        )}
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3'>
        <span className='flex items-center gap-1.5 text-sm text-muted-foreground'>
          <Users className='size-4' />
          {peers.length + 1} in the room
        </span>
        <div className='flex gap-2'>
          {mode !== 'recv-only' && (
            <>
              <Button size='sm' variant={micOn ? 'outline' : 'secondary'} onClick={toggleMic}>
                {micOn ? <Mic className='size-4' /> : <MicOff className='size-4' />}
              </Button>
              <Button size='sm' variant={camOn ? 'outline' : 'secondary'} onClick={toggleCam}>
                {camOn ? <Video className='size-4' /> : <VideoOff className='size-4' />}
              </Button>
            </>
          )}
          <Button size='sm' variant='destructive' onClick={onLeave}>
            <PhoneOff className='me-1 size-4' /> Leave
          </Button>
        </div>
      </div>
    </div>
  )
}
