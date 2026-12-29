import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

/**
 * Native WebRTC video calling for a live room — no external video service,
 * no external account. Signaling (SDP offers/answers, ICE candidates) rides
 * on a *private* Supabase Realtime channel named `live-room:<roomId>`,
 * locked down by RLS on `realtime.messages` (see
 * `supabase/migrations/..._live_rooms_realtime_authorization.sql`): only
 * someone who could already read that room's row can join the signaling.
 *
 * `mode`:
 *  - 'send-recv' — a real 1:1/small-group lesson call, everyone sends and
 *    receives audio/video (mesh of peer connections).
 *  - 'send-only' — the host of a broadcast class: sends camera/mic, never
 *    requests anyone else's.
 *  - 'recv-only' — a broadcast viewer: watches the host, sends nothing.
 */

export interface RemotePeer {
  userId: string
  name: string
  stream: MediaStream | null
  connectionState: RTCPeerConnectionState | 'new'
}

export type MediaMode = 'video' | 'audio-only' | 'video-only' | 'none' | 'recv-only'

export interface UseWebrtcRoomOptions {
  roomId: string
  userId: string
  name: string
  mode: 'send-recv' | 'send-only' | 'recv-only'
  /** Only connects once this is true (e.g. once the room's status is 'live'). */
  enabled: boolean
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

type SignalPayload =
  | { kind: 'offer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: 'answer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: 'candidate'; from: string; to: string; candidate: RTCIceCandidateInit }

export function useWebrtcRoom({ roomId, userId, name, mode, enabled }: UseWebrtcRoomOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [peers, setPeers] = useState<Record<string, RemotePeer>>({})
  const [micOn, setMicOn] = useState(mode !== 'recv-only')
  const [camOn, setCamOn] = useState(mode !== 'recv-only')
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error'>(
    'connecting'
  )
  const [error, setError] = useState<string | null>(null)
  const [mediaMode, setMediaMode] = useState<MediaMode>(mode === 'recv-only' ? 'recv-only' : 'none')
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  const channelRef = useRef<RealtimeChannel | null>(null)
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)
  const peerNamesRef = useRef<Record<string, string>>({})
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())
  const screenStreamRef = useRef<MediaStream | null>(null)
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null)

  const sendSignal = useCallback((payload: SignalPayload) => {
    channelRef.current?.send({ type: 'broadcast', event: 'signal', payload })
  }, [])

  const closePeer = useCallback((peerId: string) => {
    pcsRef.current.get(peerId)?.close()
    pcsRef.current.delete(peerId)
    pendingCandidatesRef.current.delete(peerId)
    setPeers((prev) => {
      if (!(peerId in prev)) return prev
      const next = { ...prev }
      delete next[peerId]
      return next
    })
  }, [])

  const ensurePeerConnection = useCallback(
    (peerId: string, peerName: string) => {
      const existing = pcsRef.current.get(peerId)
      if (existing) return existing

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
      pcsRef.current.set(peerId, pc)

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current)
        }
      }
      // Always be able to receive, even joining with no camera/mic.
      const kinds = new Set(localStreamRef.current?.getTracks().map((t) => t.kind) ?? [])
      if (!kinds.has('audio')) pc.addTransceiver('audio', { direction: 'recvonly' })
      if (!kinds.has('video')) pc.addTransceiver('video', { direction: 'recvonly' })

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal({
            kind: 'candidate',
            from: userId,
            to: peerId,
            candidate: event.candidate.toJSON(),
          })
        }
      }
      pc.ontrack = (event) => {
        setPeers((prev) => {
          const old = prev[peerId]?.stream
          const stream = event.streams[0] ?? old ?? new MediaStream()
          if (!event.streams[0] && !stream.getTracks().includes(event.track)) stream.addTrack(event.track)
          return { ...prev, [peerId]: { userId: peerId, name: peerNamesRef.current[peerId] ?? peerName, stream: new MediaStream(stream.getTracks()), connectionState: pc.connectionState } }
        })
      }
      pc.onconnectionstatechange = () => {
        setPeers((prev) => prev[peerId] ? { ...prev, [peerId]: { ...prev[peerId], connectionState: pc.connectionState } } : prev)
        if (pc.connectionState === 'failed') {
          // One ICE restart attempt instead of dropping the peer.
          try { pc.restartIce() } catch { closePeer(peerId) }
          if (userId < peerId) void initiateRef.current?.(peerId, peerNamesRef.current[peerId] ?? peerName)
        }
        if (pc.connectionState === 'closed') closePeer(peerId)
      }

      setPeers((prev) =>
        prev[peerId] ? { ...prev, [peerId]: { ...prev[peerId], name: peerName } } : { ...prev, [peerId]: { userId: peerId, name: peerName, stream: null, connectionState: 'new' as const } }
      )
      return pc
    },
    [closePeer, mode, sendSignal, userId]
  )

  const flushCandidates = useCallback((peerId: string) => {
    const pc = pcsRef.current.get(peerId)
    const queued = pendingCandidatesRef.current.get(peerId)
    if (!pc || !queued) return
    for (const candidate of queued) {
      pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }
    pendingCandidatesRef.current.delete(peerId)
  }, [])

  const initiate = useCallback(
    async (peerId: string, peerName: string) => {
      const pc = ensurePeerConnection(peerId, peerName)
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        sendSignal({ kind: 'offer', from: userId, to: peerId, sdp: offer })
      } catch {
        closePeer(peerId)
      }
    },
    [closePeer, ensurePeerConnection, sendSignal, userId]
  )

  const initiateRef = useRef<typeof initiate | null>(null)
  initiateRef.current = initiate

  const handleSignal = useCallback(
    (payload: SignalPayload) => {
      if (payload.to !== userId) return
      if (payload.kind === 'offer') {
        const peerName = peerNamesRef.current[payload.from] ?? 'Participant'
        const pc = ensurePeerConnection(payload.from, peerName)
        pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          .then(() => pc.createAnswer())
          .then((answer) => pc.setLocalDescription(answer).then(() => answer))
          .then((answer) => {
            sendSignal({ kind: 'answer', from: userId, to: payload.from, sdp: answer })
            flushCandidates(payload.from)
          })
          .catch(() => closePeer(payload.from))
      } else if (payload.kind === 'answer') {
        const pc = pcsRef.current.get(payload.from)
        pc?.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          .then(() => flushCandidates(payload.from))
          .catch(() => closePeer(payload.from))
      } else if (payload.kind === 'candidate') {
        const pc = pcsRef.current.get(payload.from)
        if (pc?.remoteDescription) {
          pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
        } else {
          const queue = pendingCandidatesRef.current.get(payload.from) ?? []
          queue.push(payload.candidate)
          pendingCandidatesRef.current.set(payload.from, queue)
        }
      }
    },
    [closePeer, ensurePeerConnection, flushCandidates, sendSignal, userId]
  )

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    // Captured once: these Map objects are mutated in place (never
    // reassigned), so the reference below still points at the live,
    // up-to-date map when cleanup runs.
    const pcs = pcsRef.current
    const pending = pendingCandidatesRef.current

    async function start() {
      setStatus('connecting')
      setError(null)

      if (mode !== 'recv-only') {
        // Fallback ladder: never block joining the room on permissions.
        const attempts: Array<{ constraints: MediaStreamConstraints; mode: MediaMode }> = [
          { constraints: { audio: true, video: true }, mode: 'video' },
          { constraints: { audio: true, video: false }, mode: 'audio-only' },
          { constraints: { audio: false, video: true }, mode: 'video-only' },
        ]
        let got: MediaStream | null = null
        let lastError: unknown = null
        for (const a of attempts) {
          try { got = await navigator.mediaDevices.getUserMedia(a.constraints); setMediaMode(a.mode); break }
          catch (e) { lastError = e }
        }
        if (cancelled) { got?.getTracks().forEach((t) => t.stop()); return }
        if (got) {
          localStreamRef.current = got
          cameraTrackRef.current = got.getVideoTracks()[0] ?? null
          setLocalStream(got)
          setMicOn(got.getAudioTracks().length > 0)
          setCamOn(got.getVideoTracks().length > 0)
          if (got.getVideoTracks().length === 0) setMediaError('Camera is off or blocked. You joined with audio only — others can hear you.')
          else if (got.getAudioTracks().length === 0) setMediaError('Microphone is off or blocked. You joined with camera only.')
        } else {
          setMediaMode('none'); setMicOn(false); setCamOn(false)
          const denied = lastError instanceof DOMException && (lastError.name === 'NotAllowedError' || lastError.name === 'SecurityError')
          setMediaError(denied
            ? 'Camera/microphone permission is blocked. You joined without them — you can still see and hear others. Allow permission, then tap Retry.'
            : 'No camera/microphone found. You joined without them — you can still see and hear others.')
        }
      }

      const channel = supabase.channel(`live-room:${roomId}`, {
        config: { private: true, presence: { key: userId } },
      })
      channelRef.current = channel

      channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
        handleSignal(payload as SignalPayload)
      })

      channel.on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ name: string }>()
        const nextNames: Record<string, string> = {}
        for (const [key, entries] of Object.entries(state)) {
          nextNames[key] = entries[0]?.name ?? 'Participant'
        }
        peerNamesRef.current = nextNames

        for (const peerId of Object.keys(nextNames)) {
          if (peerId === userId) continue
          if (pcsRef.current.has(peerId)) continue
          // Deterministic initiator pick so exactly one side sends the
          // offer per pair, however many people are already in the room.
          if (userId < peerId) {
            void initiate(peerId, nextNames[peerId])
          } else {
            ensurePeerConnection(peerId, nextNames[peerId])
          }
        }
      })

      channel.on('presence', { event: 'leave' }, ({ key }) => {
        closePeer(key)
      })

      channel.subscribe((subscribeStatus) => {
        if (cancelled) return
        if (subscribeStatus === 'SUBSCRIBED') {
          setStatus('connected')
          void channel.track({ name })
        } else if (subscribeStatus === 'CHANNEL_ERROR' || subscribeStatus === 'TIMED_OUT') {
          setStatus('error')
          setError('Could not connect to the live room. Please try again.')
        }
      })
    }

    void start()

    return () => {
      cancelled = true
      channelRef.current?.unsubscribe()
      channelRef.current = null
      for (const pc of pcs.values()) pc.close()
      pcs.clear()
      pending.clear()
      screenStreamRef.current?.getTracks().forEach((t) => t.stop()); screenStreamRef.current = null
      localStreamRef.current?.getTracks().forEach((t) => t.stop())
      localStreamRef.current = null
      setLocalStream(null)
      setPeers({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, roomId, userId, retryCount])

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream?.getAudioTracks().length) { retryMedia(); return }
    const next = !micOn
    stream.getAudioTracks().forEach((t) => (t.enabled = next))
    setMicOn(next)
  }, [micOn])

  const toggleCam = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream?.getVideoTracks().length) { retryMedia(); return }
    const next = !camOn
    stream.getVideoTracks().forEach((t) => (t.enabled = next))
    setCamOn(next)
  }, [camOn])

  const retryMedia = useCallback(() => setRetryCount((c) => c + 1), [])

  const toggleShare = useCallback(async () => {
    if (sharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
      screenStreamRef.current = null
      setSharing(false)
      const cam = cameraTrackRef.current
      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((x) => x.track?.kind === 'video')
        if (sender && cam) void sender.replaceTrack(cam).catch(() => {})
      }
      if (localStreamRef.current) setLocalStream(new MediaStream(localStreamRef.current.getTracks()))
      return
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
      const track = screen.getVideoTracks()[0]
      if (!track) return
      screenStreamRef.current = screen
      setSharing(true)
      track.onended = () => { setSharing(false); screenStreamRef.current = null
        const cam = cameraTrackRef.current
        for (const pc of pcsRef.current.values()) { const sender = pc.getSenders().find((x) => x.track?.kind === 'video'); if (sender && cam) void sender.replaceTrack(cam).catch(() => {}) }
        if (localStreamRef.current) setLocalStream(new MediaStream(localStreamRef.current.getTracks()))
      }
      let added = false
      for (const [peerId, pc] of pcsRef.current) {
        const sender = pc.getSenders().find((x) => x.track?.kind === 'video')
        if (sender) void sender.replaceTrack(track).catch(() => {})
        else { pc.addTrack(track, screen); added = true; void initiate(peerId, peerNamesRef.current[peerId] ?? 'Participant') }
      }
      void added
      const preview = new MediaStream([...(localStreamRef.current?.getAudioTracks() ?? []), track])
      setLocalStream(preview)
    } catch { setMediaError('Screen share was cancelled or blocked. Camera/mic are unchanged.') }
  }, [sharing, initiate])

  return {
    localStream, mediaMode, mediaError, retryMedia, sharing, toggleShare,
    peers: Object.values(peers),
    micOn,
    camOn,
    toggleMic,
    toggleCam,
    status,
    error,
  }
}
