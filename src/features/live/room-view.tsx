import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, MonitorUp, PhoneOff, RefreshCw, Users, Video, VideoOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useWebrtcRoom, type UseWebrtcRoomOptions } from './use-webrtc-room'

function VideoTile({ stream, name, muted = false, mirrored = false, placeholder }: {
  stream: MediaStream | null; name: string; muted?: boolean; mirrored?: boolean; placeholder?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [, setTick] = useState(0)
  useEffect(() => { if (ref.current) ref.current.srcObject = stream }, [stream])
  useEffect(() => {
    if (!stream) return
    const bump = () => setTick((t) => t + 1)
    stream.getTracks().forEach((t) => { t.addEventListener('mute', bump); t.addEventListener('unmute', bump); t.addEventListener('ended', bump) })
    return () => stream.getTracks().forEach((t) => { t.removeEventListener('mute', bump); t.removeEventListener('unmute', bump); t.removeEventListener('ended', bump) })
  }, [stream])
  const video = stream?.getVideoTracks()[0]
  const showVideo = !!video && video.enabled && video.readyState === 'live' && !video.muted
  return (
    <div className='relative aspect-video overflow-hidden rounded-xl bg-neutral-900'>
      {stream && <video ref={ref} autoPlay playsInline muted={muted} className={`h-full w-full object-cover ${mirrored ? 'scale-x-[-1]' : ''} ${showVideo ? '' : 'invisible'}`} />}
      {!showVideo && <div className='absolute inset-0 grid place-items-center px-3 text-center text-sm text-white/70'>{placeholder ?? (stream?.getAudioTracks().length ? 'Audio only — camera off' : 'Connecting…')}</div>}
      <span className='absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-medium text-white'>{name}</span>
    </div>
  )
}

export function LiveRoomView({ roomId, userId, name, mode, onLeave }: {
  roomId: string; userId: string; name: string; mode: UseWebrtcRoomOptions['mode']; onLeave: () => void
}) {
  const { localStream, peers, micOn, camOn, toggleMic, toggleCam, status, error, mediaMode, mediaError, retryMedia, sharing, toggleShare } =
    useWebrtcRoom({ roomId, userId, name, mode, enabled: true })
  const canShare = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia
  return (
    <div className='space-y-4'>
      {status === 'connecting' && <p className='text-sm text-muted-foreground'>Connecting to the live room…</p>}
      {status === 'error' && (
        <div className='rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm'>
          <p className='text-destructive'>{error}</p>
          <Button size='sm' className='mt-2' onClick={retryMedia}><RefreshCw className='me-1 size-4' /> Retry connection</Button>
        </div>
      )}
      {mediaError && status !== 'error' && (
        <div className='rounded-xl border bg-muted/40 p-3 text-sm space-y-2'>
          <p>{mediaError}</p>
          <p className='text-muted-foreground'>Chrome on computer: click the tune/lock icon left of the address → Site settings → Camera and Microphone → Allow → tap Retry. Android Chrome: ⋮ → Settings → Site settings → Camera/Microphone → allow abqi.org.et. Also close other apps using the camera.</p>
          <Button size='sm' variant='outline' onClick={retryMedia}><RefreshCw className='me-1 size-4' /> Retry camera/mic</Button>
        </div>
      )}
      <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
        {mode !== 'recv-only' && (
          <VideoTile stream={localStream} name={`${name} (you)`} muted mirrored
            placeholder={status === 'connecting' ? 'Starting camera…' : mediaMode === 'audio-only' ? 'Audio only — camera off' : mediaMode === 'none' ? 'No camera/mic — you can still see and hear' : 'Camera off'} />
        )}
        {peers.map((peer) => (
          <VideoTile key={peer.userId} stream={peer.stream} name={peer.name}
            placeholder={peer.connectionState === 'failed' || peer.connectionState === 'disconnected' ? 'Reconnecting…' : peer.stream ? 'Audio only — camera off' : 'Connecting…'} />
        ))}
        {mode === 'recv-only' && peers.length === 0 && (
          <div className='grid aspect-video place-items-center rounded-xl border border-dashed text-sm text-muted-foreground sm:col-span-2 lg:col-span-3'>Waiting for the host to go live…</div>
        )}
      </div>
      <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3'>
        <span className='flex items-center gap-1.5 text-sm text-muted-foreground'><Users className='size-4' />{peers.length + 1} in the room</span>
        <div className='flex flex-wrap gap-2'>
          {mode !== 'recv-only' && (<>
            <Button size='sm' variant={micOn ? 'outline' : 'secondary'} onClick={toggleMic} aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'} title='Microphone'>{micOn ? <Mic className='size-4' /> : <MicOff className='size-4' />}</Button>
            <Button size='sm' variant={camOn ? 'outline' : 'secondary'} onClick={toggleCam} aria-label={camOn ? 'Turn camera off' : 'Turn camera on'} title='Camera'>{camOn ? <Video className='size-4' /> : <VideoOff className='size-4' />}</Button>
            {canShare && <Button size='sm' variant={sharing ? 'secondary' : 'outline'} onClick={() => void toggleShare()} aria-label={sharing ? 'Stop sharing screen' : 'Share screen'} title='Share screen'><MonitorUp className='size-4' /></Button>}
          </>)}
          <Button size='sm' variant='destructive' onClick={onLeave}><PhoneOff className='me-1 size-4' /> Leave</Button>
        </div>
      </div>
      <p className='text-xs text-muted-foreground'>Left by mistake? Tap Join class again to rejoin.</p>
    </div>
  )
}
