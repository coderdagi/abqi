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
}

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

  const channelRef = useRef<RealtimeChannel | null>(null)
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)
  const peerNamesRef = useRef<Record<string, string>>({})
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())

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
      if (mode === 'recv-only') {
        pc.addTransceiver('audio', { direction: 'recvonly' })
        pc.addTransceiver('video', { direction: 'recvonly' })
      }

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
        setPeers((prev) => ({
          ...prev,
          [peerId]: { userId: peerId, name: peerName, stream: event.streams[0] ?? null },
        }))
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerId)
        }
      }

      setPeers((prev) =>
        prev[peerId] ? prev : { ...prev, [peerId]: { userId: peerId, name: peerName, stream: null } }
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
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: true,
          })
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop())
            return
          }
          localStreamRef.current = stream
          setLocalStream(stream)
        } catch {
          if (cancelled) return
          setError(
            'Could not access your camera/microphone. Check your browser permissions and try again.'
          )
          setStatus('error')
          return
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
      localStreamRef.current?.getTracks().forEach((t) => t.stop())
      localStreamRef.current = null
      setLocalStream(null)
      setPeers({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, roomId, userId])

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream) return
    const next = !micOn
    stream.getAudioTracks().forEach((t) => (t.enabled = next))
    setMicOn(next)
  }, [micOn])

  const toggleCam = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream) return
    const next = !camOn
    stream.getVideoTracks().forEach((t) => (t.enabled = next))
    setCamOn(next)
  }, [camOn])

  return {
    localStream,
    peers: Object.values(peers),
    micOn,
    camOn,
    toggleMic,
    toggleCam,
    status,
    error,
  }
}
