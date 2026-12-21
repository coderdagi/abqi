import { clearCookies } from '@/test-utils/cookies'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Peer support has two separated rooms. The rules that must never regress:
 * a student post never lands in the teacher room, accepting an answer closes
 * the thread, and moderation hides content instead of deleting it.
 */
async function importStore() {
  const { useSupportStore } = await import('./support-store')
  return useSupportStore
}

const learnerPost = {
  room: 'students' as const,
  kind: 'question' as const,
  title: 'How do I factorise a quadratic quickly?',
  body: 'I keep losing marks on the last step.',
  subject: 'Mathematics',
  stage: 'IGCSE · Grade 10',
  authorName: 'Test Learner',
  authorEmail: 'test@example.com',
  authorRole: 'learner',
  anonymous: false,
  pinned: false,
  flagged: false,
  hidden: false,
}

describe('useSupportStore', () => {
  beforeEach(() => {
    clearCookies()
    vi.resetModules()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: async () => ({}) }))
    )
  })

  it('seeds both rooms, never mixing them', async () => {
    const store = await importStore()
    const { posts } = store.getState()

    expect(posts.some((post) => post.room === 'students')).toBe(true)
    expect(posts.some((post) => post.room === 'teachers')).toBe(true)
    expect(
      posts.every((post) =>
        post.room === 'students'
          ? ['question', 'buddy', 'tip'].includes(post.kind)
          : ['question', 'cover', 'mentor', 'resource'].includes(post.kind)
      )
    ).toBe(true)
  })

  it('creates a post in the room it was asked for', async () => {
    const store = await importStore()
    const created = store.getState().createPost(learnerPost)

    expect(created.id).toBeTruthy()
    expect(created.status).toBe('open')
    expect(
      store.getState().posts.find((post) => post.id === created.id)?.room
    ).toBe('students')
    expect(
      store.getState().posts.filter((post) => post.title === learnerPost.title)
    ).toHaveLength(1)
  })

  it('accepts an answer, resolves the thread and credits the author', async () => {
    const store = await importStore()
    const post = store.getState().createPost(learnerPost)
    const reply = store.getState().addReply({
      postId: post.id,
      body: 'Split the middle term first, then group.',
      authorName: 'Helper',
      authorEmail: 'helper@example.com',
      authorRole: 'learner',
      anonymous: false,
      hidden: false,
    })

    store.getState().toggleReplyHelpful(reply.id, 'test@example.com')
    store.getState().acceptReply(post.id, reply.id)

    const after = store.getState()
    const updated = after.posts.find((item) => item.id === post.id)
    expect(updated?.status).toBe('resolved')
    expect(updated?.acceptedReplyId).toBe(reply.id)
    expect(
      after.replies.find((item) => item.id === reply.id)?.helpfulBy
    ).toContain('test@example.com')
  })

  it('hides moderated content without deleting it', async () => {
    const store = await importStore()
    const post = store.getState().createPost(learnerPost)

    store.getState().togglePostHidden(post.id)

    const hidden = store.getState().posts.find((item) => item.id === post.id)
    expect(hidden).toBeDefined()
    expect(hidden?.hidden).toBe(true)
    expect(store.getState().posts).toHaveLength(11)
  })

  it('refuses to put a cover request in the students room', async () => {
    const store = await importStore()
    const created = store.getState().createPost({
      ...learnerPost,
      kind: 'cover',
      title: 'Cover needed: Thursday physics',
    })

    expect(created.kind).toBe('question')
  })

  it('only accepts an answer that belongs to the thread', async () => {
    const store = await importStore()
    const post = store.getState().createPost(learnerPost)
    const otherPost = store.getState().createPost({
      ...learnerPost,
      title: 'A different question about fractions',
    })
    const foreignReply = store.getState().addReply({
      postId: otherPost.id,
      body: 'This answer belongs somewhere else entirely.',
      authorName: 'Helper',
      authorEmail: 'helper@example.com',
      authorRole: 'learner',
      anonymous: false,
      hidden: false,
    })

    store.getState().acceptReply(post.id, foreignReply.id)

    const updated = store.getState().posts.find((item) => item.id === post.id)
    expect(updated?.status).toBe('open')
    expect(updated?.acceptedReplyId).toBeUndefined()
  })

  it('rejects replies on a closed thread until it is reopened', async () => {
    const store = await importStore()
    const post = store.getState().createPost(learnerPost)
    store.getState().closePost(post.id)

    expect(() =>
      store.getState().addReply({
        postId: post.id,
        body: 'Trying to answer a closed thread.',
        authorName: 'Helper',
        authorEmail: 'helper@example.com',
        authorRole: 'learner',
        anonymous: false,
        hidden: false,
      })
    ).toThrow()

    store.getState().reopenPost(post.id)
    store.getState().addReply({
      postId: post.id,
      body: 'Now the thread is open again.',
      authorName: 'Helper',
      authorEmail: 'helper@example.com',
      authorRole: 'learner',
      anonymous: false,
      hidden: false,
    })
    expect(
      store.getState().replies.filter((reply) => reply.postId === post.id)
    ).toHaveLength(1)
  })

  it('does not pay helpful points for marking your own work', async () => {
    const store = await importStore()
    const { helpfulPoints } = await import('./support-store')
    const post = store.getState().createPost(learnerPost)

    store.getState().toggleHelpful(post.id, learnerPost.authorEmail)

    const { posts, replies } = store.getState()
    expect(helpfulPoints(learnerPost.authorEmail, posts, replies)).toBe(0)
  })

  it('clears the accepted answer when a thread is reopened', async () => {
    const store = await importStore()
    const post = store.getState().posts.find((item) => item.id === 'sp-1')
    expect(post?.acceptedReplyId).toBeTruthy()

    store.getState().reopenPost('sp-1')

    const reopened = store.getState().posts.find((item) => item.id === 'sp-1')
    expect(reopened?.status).toBe('open')
    expect(reopened?.acceptedReplyId).toBeUndefined()
  })

  it('keeps replies scoped to their post', async () => {
    const store = await importStore()
    const { repliesFor } = await import('./support-store')
    const { posts, replies } = store.getState()
    const first = posts[0]
    const scoped = repliesFor(first.id, replies)

    expect(scoped.every((reply) => reply.postId === first.id)).toBe(true)
  })
})
