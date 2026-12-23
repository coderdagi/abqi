import { describe, expect, it, vi } from 'vitest'

// Pure-logic tests: never construct a real Supabase client.
vi.mock('./supabase', () => ({ supabase: {} }))
import {
  canDecidePaymentReceipt,
  canDecideVerification,
  canTransitionBooking,
  canTransitionSafetyReport,
  isMissingBackendError,
  isUuid,
} from './trust'

describe('booking status transitions (mirror the DB guard trigger)', () => {
  it('lets a parent pay and cancel, never confirm their own payment', () => {
    expect(canTransitionBooking('accepted', 'awaiting_verification', 'parent')).toBe(true)
    expect(canTransitionBooking('requested', 'cancelled', 'parent')).toBe(true)
    expect(canTransitionBooking('awaiting_verification', 'confirmed', 'parent')).toBe(false)
    expect(canTransitionBooking('requested', 'accepted', 'parent')).toBe(false)
    expect(canTransitionBooking('confirmed', 'completed', 'parent')).toBe(false)
  })

  it('lets a teacher answer requests and complete confirmed lessons only', () => {
    expect(canTransitionBooking('requested', 'accepted', 'teacher')).toBe(true)
    expect(canTransitionBooking('requested', 'declined', 'teacher')).toBe(true)
    expect(canTransitionBooking('confirmed', 'completed', 'teacher')).toBe(true)
    expect(canTransitionBooking('awaiting_verification', 'confirmed', 'teacher')).toBe(false)
    expect(canTransitionBooking('accepted', 'awaiting_verification', 'teacher')).toBe(false)
  })

  it('lets staff verify/reject payments and refund, with terminal states final', () => {
    expect(canTransitionBooking('awaiting_verification', 'confirmed', 'staff')).toBe(true)
    expect(canTransitionBooking('awaiting_verification', 'accepted', 'staff')).toBe(true)
    expect(canTransitionBooking('completed', 'refunded', 'staff')).toBe(true)
    expect(canTransitionBooking('cancelled', 'confirmed', 'staff')).toBe(false)
    expect(canTransitionBooking('declined', 'accepted', 'staff')).toBe(false)
    expect(canTransitionBooking('refunded', 'confirmed', 'staff')).toBe(false)
  })

  it('treats a no-op status write as allowed (note/dispute updates)', () => {
    expect(canTransitionBooking('accepted', 'accepted', 'parent')).toBe(true)
  })
})

describe('trust decisions are staff-only-from-pending state machines', () => {
  it('verification: pending can be approved/rejected, decisions are final', () => {
    expect(canDecideVerification('pending', 'approved')).toBe(true)
    expect(canDecideVerification('pending', 'rejected')).toBe(true)
    expect(canDecideVerification('approved', 'rejected')).toBe(false)
    expect(canDecideVerification('rejected', 'approved')).toBe(false)
    expect(canDecideVerification('pending', 'pending')).toBe(false)
  })

  it('payment receipts: pending can be approved/rejected, decisions are final', () => {
    expect(canDecidePaymentReceipt('pending', 'approved')).toBe(true)
    expect(canDecidePaymentReceipt('pending', 'rejected')).toBe(true)
    expect(canDecidePaymentReceipt('approved', 'approved')).toBe(false)
    expect(canDecidePaymentReceipt('rejected', 'approved')).toBe(false)
  })

  it('safety reports: new -> triaging -> resolved/dismissed, then final', () => {
    expect(canTransitionSafetyReport('new', 'triaging')).toBe(true)
    expect(canTransitionSafetyReport('new', 'resolved')).toBe(true)
    expect(canTransitionSafetyReport('triaging', 'dismissed')).toBe(true)
    expect(canTransitionSafetyReport('resolved', 'triaging')).toBe(false)
    expect(canTransitionSafetyReport('dismissed', 'new')).toBe(false)
  })
})

describe('isMissingBackendError (graceful degradation before migrations run)', () => {
  it('detects missing tables/columns and schema-cache misses', () => {
    expect(isMissingBackendError({ code: '42P01', message: 'relation "public.safety_reports" does not exist' })).toBe(true)
    expect(isMissingBackendError({ code: 'PGRST205', message: "Could not find the table 'public.payment_receipts' in the schema cache" })).toBe(true)
    expect(isMissingBackendError({ code: 'PGRST204', message: "Could not find the 'txn_reference' column" })).toBe(true)
  })

  it('detects a missing storage bucket', () => {
    expect(isMissingBackendError({ message: 'Bucket not found' })).toBe(true)
    expect(isMissingBackendError({ message: 'bucket not found', status: 404 })).toBe(true)
  })

  it('does not mask real failures as unavailable', () => {
    expect(isMissingBackendError({ code: '23505', message: 'duplicate key value violates unique constraint' })).toBe(false)
    expect(isMissingBackendError({ code: '42501', message: 'new row violates row-level security policy' })).toBe(false)
    expect(isMissingBackendError({ message: 'Network request failed' })).toBe(false)
  })
})

describe('isUuid', () => {
  it('accepts profile uuids and rejects seed/legacy ids', () => {
    expect(isUuid('3f6b2c1e-1234-4abc-9def-0123456789ab')).toBe(true)
    expect(isUuid('t1')).toBe(false)
    expect(isUuid(null)).toBe(false)
    expect(isUuid(undefined)).toBe(false)
  })
})
