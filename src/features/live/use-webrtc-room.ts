/**
 * Deprecated: live lessons now use Jitsi Meet (see room-view.tsx).
 * This stub remains so old imports fail soft; do not add WebRTC back here.
 */
export interface UseWebrtcRoomOptions {
  roomId: string
  userId: string
  name: string
  mode: 'send-recv' | 'send-only' | 'recv-only'
  enabled: boolean
}
