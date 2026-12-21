import { useMemo, useState } from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import {
  EyeOff,
  Flag,
  HeartHandshake,
  Inbox,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Users,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import {
  helpfulPoints,
  repliesFor,
  useSupportStore,
  type SupportKind,
  type SupportRoom,
} from '@/stores/support-store'
import { subjects } from '@/lib/db'
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/dashboard/page-header'
import {
  AskDialog,
  PostCard,
  PostDialog,
  RulesCard,
  type Viewer,
} from './components'
import { kindMeta, roomMeta, ROOM_KINDS, tips } from './lib'

// `subjects` already carries vocal, coding and language conversation — dedupe so
// the select never renders two identical options.
const SUBJECTS: string[] = Array.from(
  new Set([...subjects, 'Exam prep', 'Study skills'])
)

function displayName(email: string | undefined) {
  if (!email) return 'Hana M.'
  const account = DEMO_ACCOUNTS.find((item) => item.email === email)
  if (account) return account.name
  const local = email.split('@')[0].replace(/[._-]+/g, ' ')
  return local.replace(/\b\w/g, (char) => char.toUpperCase())
}

function StatStrip({
  items,
}: {
  items: { label: string; value: string; hint?: string }[]
}) {
  return (
    <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
      {items.map((item) => (
        <div
          key={item.label}
          className='rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft'
        >
          <p className='text-[0.68rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase'>
            {item.label}
          </p>
          <p className='mt-1 font-display text-2xl font-semibold tracking-tight'>
            {item.value}
          </p>
          {item.hint ? (
            <p className='mt-0.5 text-xs text-muted-foreground'>{item.hint}</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}

function RoomView({
  room,
  viewer,
  postParam,
  switcher,
  onDismissPost,
}: {
  room: SupportRoom
  viewer: Viewer
  postParam?: string
  switcher?: React.ReactNode
  onDismissPost?: () => void
}) {
  const posts = useSupportStore((s) => s.posts)
  const replies = useSupportStore((s) => s.replies)

  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<SupportKind | 'all'>('all')
  const [onlyUnanswered, setOnlyUnanswered] = useState(false)
  const [moderation, setModeration] = useState<'all' | 'flagged' | 'hidden'>(
    'all'
  )
  const [askOpen, setAskOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(postParam ?? null)

  const { t } = useI18n()
  const meta = roomMeta(room, t)
  const roomTips = tips(room, t)

  const roomPosts = useMemo(
    () =>
      posts
        .filter((post) => post.room === room && (viewer.isOps || !post.hidden))
        .sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
          if (a.status !== b.status) return a.status === 'open' ? -1 : 1
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
        }),
    [posts, room, viewer.isOps]
  )

  // Ops switch rooms while the kind chip stays selected — clamp it to the room
  // so the board never looks empty for no reason.
  const activeKind: SupportKind | 'all' =
    kind === 'all' || ROOM_KINDS[room].includes(kind) ? kind : 'all'

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return roomPosts.filter((post) => {
      if (activeKind !== 'all' && post.kind !== activeKind) return false
      if (moderation === 'flagged' && !post.flagged) return false
      if (moderation === 'hidden' && !post.hidden) return false
      if (onlyUnanswered && repliesFor(post.id, replies).length > 0)
        return false
      if (
        q &&
        !post.title.toLowerCase().includes(q) &&
        !post.body.toLowerCase().includes(q) &&
        !post.subject.toLowerCase().includes(q) &&
        !post.authorName.toLowerCase().includes(q)
      )
        return false
      return true
    })
  }, [roomPosts, activeKind, moderation, onlyUnanswered, query, replies])

  const selected =
    posts.find(
      (post) =>
        post.id === selectedId &&
        post.room === room &&
        (viewer.isOps || !post.hidden)
    ) ?? null
  const visibleReplies = (postId: string) =>
    repliesFor(postId, replies).filter((reply) => viewer.isOps || !reply.hidden)
      .length
  const myPosts = roomPosts.filter((post) => post.authorEmail === viewer.email)
  const answered = roomPosts.filter((post) => post.status === 'resolved').length
  const openCount = roomPosts.filter((post) => post.status === 'open').length
  const points = helpfulPoints(viewer.email, posts, replies)
  // Count only replies the viewer can see — hidden ones leave the room.
  const responseCount = roomPosts.reduce(
    (sum, post) => sum + visibleReplies(post.id),
    0
  )

  return (
    <>
      <PageHeader
        art={meta.art}
        eyebrow={meta.eyebrow}
        title={meta.title}
        description={meta.description}
        actions={
          <>
            {switcher}
            <Button onClick={() => setAskOpen(true)} className='gap-1.5'>
              <Plus className='size-4' />
              {viewer.isOps
                ? t('support.new_post')
                : room === 'students'
                  ? t('support.ask.circle')
                  : t('support.ask.lounge')}
            </Button>
            {!switcher && (
              <span className='rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft'>
                {meta.label}
              </span>
            )}
          </>
        }
      />

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <StatStrip
          items={[
            {
              label: t('support.stat.open'),
              value: String(openCount),
              hint: t('support.stat.open_hint'),
            },
            {
              label: t('support.stat.answered'),
              value: String(answered),
              hint: t('support.stat.answered_hint'),
            },
            {
              label: t('support.stat.replies'),
              value: String(responseCount),
              hint: t('support.stat.replies_hint'),
            },
            {
              label: t('support.stat.points'),
              value: String(points),
              hint:
                points > 0
                  ? t('support.stat.points_hint')
                  : t('support.stat.points_empty'),
            },
          ]}
        />

        <div className='grid gap-4 lg:grid-cols-[1fr_19rem]'>
          <div className='space-y-4'>
            {/* filters */}
            <div className='space-y-3 rounded-[1.5rem] border border-border/70 bg-card/80 p-3 shadow-soft backdrop-blur'>
              <div className='relative'>
                <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('support.search_placeholder')}
                  className='ps-9'
                  aria-label={t('support.search_aria')}
                />
              </div>
              <div className='flex flex-wrap gap-1.5'>
                <button
                  type='button'
                  onClick={() => setKind('all')}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                    activeKind === 'all'
                      ? 'border-brand/40 bg-brand-soft/60 text-brand'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t('support.filter.everything')}
                </button>
                {ROOM_KINDS[room].map((option) => {
                  const optionMeta = kindMeta(option, t)
                  const Icon = optionMeta.icon
                  return (
                    <button
                      key={option}
                      type='button'
                      onClick={() => setKind(option)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                        activeKind === option
                          ? 'border-brand/40 bg-brand-soft/60 text-brand'
                          : 'border-border/70 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <Icon className='size-3.5' /> {optionMeta.label}
                    </button>
                  )
                })}
                <button
                  type='button'
                  onClick={() => setOnlyUnanswered((value) => !value)}
                  aria-pressed={onlyUnanswered}
                  className={cn(
                    'ms-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                    onlyUnanswered
                      ? 'border-brand/40 bg-brand-soft/60 text-brand'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Inbox className='size-3.5' />{' '}
                  {t('support.filter.unanswered')}
                </button>
              </div>
              {viewer.isOps && (
                <div className='flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2'>
                  <span className='text-[0.68rem] font-semibold tracking-[0.1em] text-muted-foreground uppercase'>
                    {t('support.moderation')}
                  </span>
                  {(
                    [
                      {
                        id: 'all',
                        label: t('support.filter.everything'),
                        icon: Inbox,
                      },
                      {
                        id: 'flagged',
                        label: t('support.moderation.flagged'),
                        icon: Flag,
                      },
                      {
                        id: 'hidden',
                        label: t('support.moderation.hidden'),
                        icon: EyeOff,
                      },
                    ] as const
                  ).map((option) => {
                    const Icon = option.icon
                    return (
                      <button
                        key={option.id}
                        type='button'
                        onClick={() => setModeration(option.id)}
                        aria-pressed={moderation === option.id}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                          moderation === option.id
                            ? 'border-destructive/40 bg-tint-blush text-destructive'
                            : 'border-border/70 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <Icon className='size-3.5' /> {option.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className='rounded-[1.75rem] border border-border/70 bg-card p-8 text-center shadow-soft'>
                <img
                  src='/images/brand/empty-state.webp'
                  alt=''
                  aria-hidden
                  className='mx-auto w-36 rounded-[1.5rem]'
                />
                <p className='mt-3 font-display text-lg font-semibold'>
                  {moderation === 'flagged'
                    ? t('support.empty_flagged')
                    : moderation === 'hidden'
                      ? t('support.empty_hidden')
                      : t('support.empty_filter')}
                </p>
                <p className='mx-auto mt-1 max-w-sm text-sm text-muted-foreground'>
                  {moderation === 'all'
                    ? t('support.empty_filter_sub')
                    : t('support.empty_mod_sub')}
                </p>
                <div className='mt-4 flex flex-wrap justify-center gap-2'>
                  <Button
                    variant='outline'
                    onClick={() => {
                      setKind('all')
                      setQuery('')
                      setOnlyUnanswered(false)
                      setModeration('all')
                    }}
                  >
                    {t('support.clear_filters')}
                  </Button>
                  <Button onClick={() => setAskOpen(true)} className='gap-1.5'>
                    <Plus className='size-4' /> {t('support.post')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className='grid gap-4 xl:grid-cols-2'>
                {filtered.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    replyCount={visibleReplies(post.id)}
                    viewerEmail={viewer.email}
                    isOps={viewer.isOps}
                    onOpen={() => setSelectedId(post.id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* side rail */}
          <div className='space-y-3'>
            <RulesCard room={room} />

            <div className='rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft'>
              <p className='inline-flex items-center gap-1.5 text-sm font-semibold'>
                <Users className='size-4 text-brand' />{' '}
                {t('support.your_posts')}
              </p>
              {myPosts.length === 0 ? (
                <p className='mt-2 text-xs leading-5 text-muted-foreground'>
                  {t('support.your_posts_empty')}
                </p>
              ) : (
                <ul className='mt-2 space-y-2'>
                  {myPosts.slice(0, 4).map((post) => (
                    <li key={post.id}>
                      <button
                        type='button'
                        onClick={() => setSelectedId(post.id)}
                        className='w-full rounded-xl p-2 text-start transition-colors hover:bg-muted'
                      >
                        <span className='line-clamp-2 text-xs font-medium'>
                          {post.title}
                        </span>
                        <span className='mt-0.5 flex items-center gap-1.5 text-[0.65rem] text-muted-foreground'>
                          <MessageSquare className='size-3' />
                          {visibleReplies(post.id)} {t('support.reply_many')} ·{' '}
                          {post.status === 'resolved'
                            ? t('support.status.resolved')
                            : post.status === 'closed'
                              ? t('support.status.closed')
                              : t('support.status.open')}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <Button
                size='sm'
                variant='outline'
                className='mt-3 w-full gap-1.5'
                onClick={() => setAskOpen(true)}
              >
                <Plus className='size-4' /> {t('support.new_post')}
              </Button>
            </div>

            <div className='rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft'>
              <p className='inline-flex items-center gap-1.5 text-sm font-semibold'>
                <Sparkles className='size-4 text-brand' />
                {room === 'students'
                  ? t('support.tips_title.students')
                  : t('support.tips_title.teachers')}
              </p>
              <ul className='mt-2 space-y-1.5 text-xs leading-5 text-muted-foreground'>
                {roomTips.map((tip) => (
                  <li key={tip} className='flex items-start gap-1.5'>
                    <ThumbsUp
                      className='mt-0.5 size-3 shrink-0 text-brand/70'
                      aria-hidden
                    />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>

            {viewer.isOps && (
              <div className='rounded-[1.5rem] border border-destructive/30 bg-tint-blush/50 p-4'>
                <p className='inline-flex items-center gap-1.5 text-sm font-semibold text-destructive'>
                  <Flag className='size-4' /> {t('support.moderation')}
                </p>
                <p className='mt-1 text-xs leading-5 text-muted-foreground'>
                  {t('support.report_note')}{' '}
                  {t('support.flagged_count', {
                    count: roomPosts.filter((post) => post.flagged).length,
                  })}
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <AskDialog
        room={room}
        open={askOpen}
        onOpenChange={setAskOpen}
        viewer={viewer}
        subjects={SUBJECTS}
        onPosted={(post) => setSelectedId(post.id)}
      />
      <PostDialog
        post={selected}
        open={Boolean(selected)}
        onOpenChange={(value) => {
          if (value) return
          setSelectedId(null)
          onDismissPost?.()
        }}
        viewer={viewer}
      />
    </>
  )
}

export function SupportPage() {
  const { t } = useI18n()
  const route = getRouteApi('/_authenticated/support/')
  const navigate = useNavigate()
  const { post: postParam, room: roomParam } = route.useSearch()
  const user = useAuthStore((s) => s.auth.user)
  const role = user?.role[0] ?? 'learner'
  const isOps = role === 'admin' || role === 'owner'
  const viewer: Viewer = {
    name: displayName(user?.email),
    email: user?.email ?? 'learner@abki.com',
    role,
    isOps,
  }

  // A deep link wins: `?post=sp-6` opens the teacher lounge it belongs to.
  const postRoom = useSupportStore((s) =>
    s.posts.find((post) => post.id === postParam)
  )?.room

  // Closing a thread drops `?post=` so the same notification link opens it again.
  const dismissPost = () => {
    if (!postParam) return
    navigate({
      to: '/support',
      search: (prev) => ({ ...prev, post: undefined }),
      replace: true,
    })
  }

  const [room, setRoom] = useState<SupportRoom>(() => {
    if (isOps) return postRoom ?? roomParam ?? 'students'
    // Students never land in the teachers room, even by URL.
    if (role === 'teacher') return 'teachers'
    return 'students'
  })

  if (isOps) {
    return (
      <RoomView
        room={room}
        viewer={viewer}
        postParam={postParam}
        onDismissPost={dismissPost}
        switcher={
          <div className='inline-flex rounded-full border border-border/70 bg-card/80 p-1 shadow-soft'>
            {(['students', 'teachers'] as const).map((option) => (
              <button
                key={option}
                type='button'
                onClick={() => setRoom(option)}
                aria-pressed={room === option}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                  room === option
                    ? 'bg-brand text-brand-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {option === 'students' ? (
                  <Users className='size-3.5' />
                ) : (
                  <HeartHandshake className='size-3.5' />
                )}
                {option === 'students'
                  ? t('support.room.students')
                  : t('support.room.teachers')}
              </button>
            ))}
          </div>
        }
      />
    )
  }

  return (
    <RoomView
      room={room}
      viewer={viewer}
      postParam={postParam}
      onDismissPost={dismissPost}
    />
  )
}
