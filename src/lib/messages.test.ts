import { describe, expect, it } from 'vitest'
import { canMessageBooking, messageFromRow } from './messages'

describe('canMessageBooking', () => {
  it('allows messaging while the booking is live or completed', () => {
    for (const status of [
      'requested',
      'accepted',
      'awaiting_verification',
      'confirmed',
      'completed',
      'refunded',
    ]) {
      expect(canMessageBooking(status)).toBe(true)
    }
  })

  it('closes messaging for cancelled and declined bookings', () => {
    expect(canMessageBooking('cancelled')).toBe(false)
    expect(canMessageBooking('declined')).toBe(false)
  })
})

describe('messageFromRow', () => {
  it('maps a database row to the client shape', () => {
    expect(
      messageFromRow({
        id: 'm1',
        conversation_id: 'c1',
        sender_id: 'u1',
        body: 'Hello',
        created_at: '2027-01-01T00:00:00Z',
        read_at: null,
      })
    ).toEqual({
      id: 'm1',
      conversationId: 'c1',
      senderId: 'u1',
      body: 'Hello',
      createdAt: '2027-01-01T00:00:00Z',
      readAt: null,
    })
  })
})
