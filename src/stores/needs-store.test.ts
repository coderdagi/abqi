import { clearCookies } from '@/test-utils/cookies'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Workflow coverage for the student-needs board:
 * post → approach → accept (one teacher wins, the rest are declined) → review.
 */
async function importNeedsStore() {
  const { useNeedsStore } = await import('./needs-store')
  return useNeedsStore
}

const newNeed = {
  title: 'Vocal lessons for a beginner',
  subject: 'Vocal & singing',
  level: 'beginner' as const,
  goal: 'I sing in a choir and want to stop my voice shaking on stage.',
  format: 'both' as const,
  area: 'Bole, Addis Ababa',
  budgetEtb: 450,
  frequency: 'Once a week',
  schedule: 'Sunday mornings',
  learnerName: 'Test Learner',
  learnerEmail: 'test@example.com',
  forName: 'Myself',
}

const baseOffer = {
  teacherId: 't11',
  teacherEmail: 'meron.t@example.com',
  teacherName: 'Meron Tadesse',
  rating: 4.9,
  priceEtb: 450,
  availability: 'Sundays 9–11 AM · online',
  message:
    'We start with breathing and posture, then two warm-ups you can repeat.',
  format: 'online' as const,
}

describe('useNeedsStore', () => {
  beforeEach(() => {
    clearCookies()
    vi.resetModules()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: async () => ({}) }))
    )
  })

  it('starts from the seeded board', async () => {
    const store = await importNeedsStore()
    const { needs, offers } = store.getState()

    expect(needs.length).toBeGreaterThan(0)
    expect(offers.length).toBeGreaterThan(0)
    expect(needs.some((need) => need.subject === 'Vocal & singing')).toBe(true)
  })

  it('posts a need as open and persists it for the next visit', async () => {
    const store = await importNeedsStore()
    const created = store.getState().postNeed(newNeed)

    expect(created.status).toBe('open')
    expect(created.learnerEmail).toBe('test@example.com')
    expect(store.getState().needs[0].id).toBe(created.id)

    // A fresh import (new page load) reads the cookie copy back.
    vi.resetModules()
    const reloaded = await importNeedsStore()
    expect(
      reloaded.getState().needs.some((need) => need.id === created.id)
    ).toBe(true)
  })

  it('matches the learner with one teacher and declines the others', async () => {
    const store = await importNeedsStore()
    const need = store.getState().postNeed(newNeed)

    const first = store.getState().sendOffer({ ...baseOffer, needId: need.id })
    const second = store.getState().sendOffer({
      ...baseOffer,
      needId: need.id,
      teacherId: 't10',
      teacherName: 'Hanna Wolde',
      teacherEmail: 'teacher@abqi.com',
      priceEtb: 400,
    })

    expect(
      store.getState().offers.filter((offer) => offer.needId === need.id)
    ).toHaveLength(2)

    store.getState().acceptOffer(first.id)

    const offers = store
      .getState()
      .offers.filter((offer) => offer.needId === need.id)
    const winner = offers.find((offer) => offer.id === first.id)
    const loser = offers.find((offer) => offer.id === second.id)
    const matched = store.getState().needs.find((item) => item.id === need.id)

    expect(winner?.status).toBe('accepted')
    expect(loser?.status).toBe('declined')
    expect(matched?.status).toBe('matched')
    expect(matched?.matchedTeacherName).toBe('Meron Tadesse')
    expect(matched?.matchedOfferId).toBe(first.id)
  })

  it('withdraws an approach and keeps it out of the live count', async () => {
    const store = await importNeedsStore()
    const need = store.getState().postNeed(newNeed)
    const offer = store.getState().sendOffer({
      ...baseOffer,
      needId: need.id,
      teacherEmail: 'teacher@abqi.com',
    })

    store.getState().withdrawOffer(offer.id)
    const withdrawn = store
      .getState()
      .offers.find((item) => item.id === offer.id)

    expect(withdrawn?.status).toBe('withdrawn')
  })

  it('closes a need after the lesson and records the review', async () => {
    const store = await importNeedsStore()
    const need = store.getState().postNeed(newNeed)
    const offer = store.getState().sendOffer({ ...baseOffer, needId: need.id })
    store.getState().acceptOffer(offer.id)
    store.getState().completeNeed(need.id)

    const completed = store.getState().needs.find((item) => item.id === need.id)
    expect(completed?.status).toBe('closed')
    expect(completed?.completedAt).toBeTruthy()

    store.getState().leaveReview({
      needId: need.id,
      teacherId: 't11',
      teacherName: 'Meron Tadesse',
      by: 'Test Learner',
      stars: 5,
      text: 'Breathing technique fixed in three lessons.',
    })

    const reviewed = store.getState().needs.find((item) => item.id === need.id)
    const review = store.getState().reviews[0]

    expect(reviewed?.reviewed).toBe(true)
    expect(review.teacherName).toBe('Meron Tadesse')
    expect(review.stars).toBe(5)
  })

  it('lets the teacher reply to a review and ops moderate it', async () => {
    const store = await importNeedsStore()
    const need = store.getState().postNeed(newNeed)
    const offer = store.getState().sendOffer({ ...baseOffer, needId: need.id })
    store.getState().acceptOffer(offer.id)

    store.getState().leaveReview({
      needId: need.id,
      teacherId: 't11',
      teacherName: 'Meron Tadesse',
      by: 'Test Learner',
      stars: 5,
      text: 'Breathing technique fixed in three lessons.',
    })

    const review = store.getState().reviews[0]

    store
      .getState()
      .replyToReview(review.id, 'Thank you — keep practising the warm-ups!')
    const replied = store
      .getState()
      .reviews.find((item) => item.id === review.id)
    expect(replied?.reply).toContain('warm-ups')
    expect(replied?.replyAt).toBeTruthy()

    store.getState().flagReview(review.id)
    expect(
      store.getState().reviews.find((item) => item.id === review.id)?.flagged
    ).toBe(true)

    store.getState().toggleReviewHidden(review.id)
    expect(
      store.getState().reviews.find((item) => item.id === review.id)?.hidden
    ).toBe(true)
  })
})
