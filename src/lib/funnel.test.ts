import { describe, expect, it } from 'vitest'
import { summarizeFunnel, type FunnelDayRow } from './funnel'

const rows: FunnelDayRow[] = [
  { day: '2026-12-28', event: 'sign_in_started', count: 10 },
  { day: '2026-12-27', event: 'sign_in_started', count: 10 },
  { day: '2026-12-28', event: 'sign_in_finished', count: 8 },
  { day: '2026-12-28', event: 'request_sent', count: 4 },
  { day: '2026-12-28', event: 'payment_reference_submitted', count: 2 },
  { day: '2026-12-28', event: 'booking_confirmed', count: 1 },
  // Outside the 7-day window ending 2026-12-28, inside 30 days.
  { day: '2026-12-01', event: 'sign_in_started', count: 100 },
]

describe('summarizeFunnel', () => {
  it('sums the last 7 days and computes step conversion', () => {
    const summary = summarizeFunnel(rows, 7, '2026-12-28')
    expect(summary.map((step) => step.count)).toEqual([20, 8, 4, 2, 1])
    expect(summary[0].conversionFromPrevious).toBeNull()
    expect(summary[1].conversionFromPrevious).toBe(40)
    expect(summary[4].conversionFromPrevious).toBe(50)
  })

  it('includes older rows in the 30-day window', () => {
    const summary = summarizeFunnel(rows, 30, '2026-12-28')
    expect(summary[0].count).toBe(120)
  })

  it('reports unknown conversion instead of dividing by zero', () => {
    const summary = summarizeFunnel([], 7, '2026-12-28')
    expect(summary.every((step) => step.count === 0)).toBe(true)
    expect(
      summary.every((step) => step.conversionFromPrevious === null)
    ).toBe(true)
  })
})
