import { clearCookies } from '@/test-utils/cookies'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Matched requests open one private thread. These tests cover the two things
 * that can silently break: unread counters and duplicate threads per match.
 */
async function importThreadsStore() {
  const { useThreadsStore } = await import('./threads-store')
  return useThreadsStore
}

const newThread = {
  needId: 'need-test',
  needTitle: 'Vocal lessons for a beginner',
  subject: 'Vocal & singing',
  learnerName: 'Test Learner',
  learnerEmail: 'test@example.com',
  teacherName: 'Meron Tadesse',
  teacherEmail: 'meron.t@example.com',
  priceEtb: 450,
  availability: 'Sundays 9–11 AM · online',
}

describe('useThreadsStore', () => {
  beforeEach(() => {
    clearCookies()
    vi.resetModules()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: async () => ({}) }))
    )
  })

  it('starts from the seeded conversations', async () => {
    const store = await importThreadsStore()
    const threads = store.getState().threads

    expect(threads.length).toBeGreaterThan(0)
    expect(threads.every((thread) => thread.messages.length > 0)).toBe(true)
  })

  it('counts a new message as unread for the other side only', async () => {
    const store = await importThreadsStore()
    const thread = store.getState().threads[0]
    const before = thread.unread

    store
      .getState()
      .sendMessage(thread.id, 'teacher', 'Here is the class link.')

    const updated = store
      .getState()
      .threads.find((item) => item.id === thread.id)
    const last = updated?.messages[updated.messages.length - 1]
    expect(last?.body).toBe('Here is the class link.')
    expect(last?.from).toBe('teacher')
    expect(updated?.unread.learner).toBe(before.learner + 1)
    expect(updated?.unread.teacher).toBe(before.teacher)
  })

  it('marks a thread read for one side', async () => {
    const store = await importThreadsStore()
    const thread = store.getState().threads[0]

    store
      .getState()
      .sendMessage(thread.id, 'teacher', 'Did you see the worksheet?')
    store.getState().markRead(thread.id, 'learner')

    const updated = store
      .getState()
      .threads.find((item) => item.id === thread.id)
    expect(updated?.unread.learner).toBe(0)
  })

  it('reuses the thread for a matched need instead of opening a second one', async () => {
    const store = await importThreadsStore()
    const first = store.getState().ensureThread(newThread)
    const second = store.getState().ensureThread(newThread)

    expect(first.id).toBe(second.id)
    expect(
      store
        .getState()
        .threads.filter((item) => item.needId === newThread.needId)
    ).toHaveLength(1)
    expect(first.messages[0].from).toBe('system')
    expect(first.messages[0].body).toContain('Meron Tadesse')
  })

  it('scopes threads to the signed-in side', async () => {
    const store = await importThreadsStore()
    const { threadsForUser, unreadFor } = await import('./threads-store')
    const threads = store.getState().threads

    const teacherThreads = threadsForUser(
      threads,
      'teacher@abki.com',
      'teacher'
    )
    expect(
      teacherThreads.every(
        (thread) => thread.teacherEmail === 'teacher@abki.com'
      )
    ).toBe(true)
    expect(unreadFor(threads, 'teacher')).toBeGreaterThan(0)

    const adminThreads = threadsForUser(threads, 'admin@abki.com', 'admin')
    expect(adminThreads).toHaveLength(threads.length)
  })
})
