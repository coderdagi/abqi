import { useState } from 'react'
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  EyeOff,
  Flag,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  repliesFor,
  useSupportStore,
  type SupportKind,
  type SupportPost,
  type SupportRoom,
} from '@/stores/support-store'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { relativeTime, tintFor } from '@/features/needs/lib'
import {
  QUICK_REPLIES,
  ROOM_KINDS,
  ROOM_META,
  STAGE_OPTIONS,
  KIND_META,
  RULES,
} from './lib'

export type Viewer = {
  name: string
  email: string
  role: string
  isOps: boolean
}

function KindPill({ kind }: { kind: SupportKind }) {
  const meta = KIND_META[kind]
  const Icon = meta.icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
        meta.tint
      )}
    >
      <Icon className='size-3' /> {meta.label}
    </span>
  )
}

function StatusPill({ post }: { post: SupportPost }) {
  if (post.status === 'resolved')
    return (
      <Badge
        variant='outline'
        className='gap-1 border-transparent bg-tint-mint font-medium text-success'
      >
        <CheckCircle2 className='size-3' /> Answered
      </Badge>
    )
  if (post.status === 'closed')
    return (
      <Badge
        variant='outline'
        className='bg-muted font-medium text-muted-foreground'
      >
        Closed
      </Badge>
    )
  return (
    <Badge
      variant='outline'
      className='border-transparent bg-tint-lilac font-medium text-brand'
    >
      Needs help
    </Badge>
  )
}

/* ------------------------------------------------------------------ */
/* Post card                                                          */
/* ------------------------------------------------------------------ */

export function PostCard({
  post,
  replyCount,
  viewerEmail,
  isOps = false,
  onOpen,
}: {
  post: SupportPost
  replyCount: number
  viewerEmail: string
  isOps?: boolean
  onOpen: () => void
}) {
  const toggleHelpful = useSupportStore((s) => s.toggleHelpful)
  const helped = post.helpfulBy.includes(viewerEmail)
  // Your own post cannot be marked helpful by you — points only come from others.
  const isOwn = post.authorEmail === viewerEmail

  return (
    <article className='flex flex-col gap-3 rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft sm:p-5'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='flex flex-wrap items-center gap-2'>
          <KindPill kind={post.kind} />
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
              tintFor(post.subject)
            )}
          >
            {post.subject}
          </span>
          <span className='rounded-full border border-border/70 px-2.5 py-1 text-[0.68rem] text-muted-foreground'>
            {post.stage}
          </span>
        </div>
        <div className='flex flex-wrap items-center gap-1.5'>
          {isOps && post.flagged && (
            <Badge
              variant='outline'
              className='gap-1 border-destructive/30 bg-tint-blush text-destructive'
            >
              <Flag className='size-3' /> Flagged
            </Badge>
          )}
          {isOps && post.hidden && (
            <Badge
              variant='outline'
              className='gap-1 bg-muted text-muted-foreground'
            >
              <EyeOff className='size-3' /> Hidden
            </Badge>
          )}
          {post.pinned && (
            <Badge variant='outline' className='bg-tint-butter text-warning'>
              Pinned
            </Badge>
          )}
          <StatusPill post={post} />
        </div>
      </div>

      <div>
        <h3 className='font-display text-lg leading-snug font-semibold'>
          <button
            type='button'
            onClick={onOpen}
            className='text-start hover:text-brand'
          >
            {post.title}
          </button>
        </h3>
        <p className='mt-1 line-clamp-3 text-sm leading-6 text-muted-foreground'>
          {post.body}
        </p>
      </div>

      {(post.place || post.when) && (
        <div className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'>
          {post.place && (
            <span className='inline-flex items-center gap-1.5'>
              <MapPin className='size-3.5' /> {post.place}
            </span>
          )}
          {post.when && (
            <span className='inline-flex items-center gap-1.5'>
              <Sparkles className='size-3.5' /> {post.when}
            </span>
          )}
        </div>
      )}

      <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3'>
        <div className='flex items-center gap-2 text-xs text-muted-foreground'>
          <span
            className={cn(
              'grid size-7 place-items-center rounded-full text-[0.6rem] font-semibold',
              tintFor(post.authorName)
            )}
            aria-hidden
          >
            {post.anonymous
              ? '??'
              : post.authorName
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
          </span>
          <span className='truncate'>
            {isOwn ? (
              <span className='font-semibold text-brand'>
                You
                {post.anonymous ? ' · anonymous' : ` · ${post.authorName}`}
              </span>
            ) : post.anonymous ? (
              'Anonymous learner'
            ) : (
              post.authorName
            )}
            {post.authorRole === 'teacher' && !post.anonymous && (
              <BadgeCheck
                className='ms-1 inline size-3.5 text-teal'
                aria-label='Verified teacher'
              />
            )}
            {' · '}
            {relativeTime(post.createdAt)}
          </span>
        </div>
        <div className='flex items-center gap-1.5'>
          {isOwn ? (
            <span
              className='inline-flex items-center gap-1.5 px-2 text-xs text-muted-foreground'
              title='Others mark your post helpful — you cannot mark your own'
            >
              <ThumbsUp className='size-4' /> {post.helpfulBy.length}
            </span>
          ) : (
            <Button
              size='sm'
              variant='ghost'
              className={cn('gap-1.5', helped && 'text-brand')}
              aria-pressed={helped}
              onClick={() => {
                toggleHelpful(post.id, viewerEmail)
                toast.success(
                  helped ? 'Removed your helpful mark' : 'Marked as helpful'
                )
              }}
            >
              <ThumbsUp className={cn('size-4', helped && 'fill-current')} />
              {post.helpfulBy.length}
            </Button>
          )}
          <Button
            size='sm'
            variant='outline'
            className='gap-1.5'
            onClick={onOpen}
          >
            <MessageSquare className='size-4' /> {replyCount}
          </Button>
        </div>
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Post detail + replies                                              */
/* ------------------------------------------------------------------ */

export function PostDialog({
  post,
  open,
  onOpenChange,
  viewer,
}: {
  post: SupportPost | null
  open: boolean
  onOpenChange: (open: boolean) => void
  viewer: Viewer
}) {
  const posts = useSupportStore((s) => s.posts)
  const replies = useSupportStore((s) => s.replies)
  const addReply = useSupportStore((s) => s.addReply)
  const toggleReplyHelpful = useSupportStore((s) => s.toggleReplyHelpful)
  const acceptReply = useSupportStore((s) => s.acceptReply)
  const closePost = useSupportStore((s) => s.closePost)
  const reopenPost = useSupportStore((s) => s.reopenPost)
  const flagPost = useSupportStore((s) => s.flagPost)
  const togglePostHidden = useSupportStore((s) => s.togglePostHidden)
  const toggleReplyHidden = useSupportStore((s) => s.toggleReplyHidden)

  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!post) return null
  // Read the freshest copy so accept/helpful updates paint immediately.
  const current = posts.find((item) => item.id === post.id) ?? post
  const thread = repliesFor(post.id, replies).filter(
    (reply) => !reply.hidden || viewer.isOps
  )
  const isAuthor = current.authorEmail === viewer.email

  function send(body: string) {
    if (body.trim().length < 8) {
      setError('Write at least a short sentence.')
      return
    }
    setError(null)
    try {
      addReply({
        postId: current.id,
        body: body.trim(),
        authorName: viewer.name,
        authorEmail: viewer.email,
        authorRole: viewer.role,
        anonymous: false,
      })
    } catch {
      setError('This thread is closed. The author has to reopen it first.')
      return
    }
    setDraft('')
    toast.success(
      current.status === 'resolved' ? 'Follow-up posted' : 'Reply posted'
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[88svh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <div className='flex flex-wrap items-center gap-2'>
            <KindPill kind={current.kind} />
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
                tintFor(current.subject)
              )}
            >
              {current.subject}
            </span>
            <span className='rounded-full border border-border/70 px-2.5 py-1 text-[0.68rem] text-muted-foreground'>
              {current.stage}
            </span>
            <StatusPill post={current} />
          </div>
          <DialogTitle className='mt-1 font-display text-xl leading-snug'>
            {current.title}
          </DialogTitle>
          <DialogDescription>
            {current.anonymous ? 'Anonymous learner' : current.authorName}
            {current.anonymous && viewer.isOps && (
              <span className='text-brand'>
                {' '}
                · posted by {current.authorName} ({current.authorEmail})
              </span>
            )}{' '}
            · {relativeTime(current.createdAt)}
            {current.place ? ` · ${current.place}` : ''}
            {current.when ? ` · ${current.when}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <p className='rounded-2xl border border-border/70 bg-muted/40 p-4 leading-6'>
            {current.body}
          </p>

          {viewer.isOps && (
            <div className='flex flex-wrap gap-2 rounded-2xl border border-border/70 bg-tint-butter/40 p-3'>
              <Button
                size='sm'
                variant='outline'
                onClick={() => {
                  flagPost(current.id)
                  toast.success(
                    current.flagged ? 'Flag cleared' : 'Post flagged'
                  )
                }}
              >
                <Flag className='size-4' />
                {current.flagged ? 'Clear flag' : 'Flag post'}
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => {
                  togglePostHidden(current.id)
                  toast.success(
                    current.hidden ? 'Post restored' : 'Post hidden'
                  )
                }}
              >
                <EyeOff className='size-4' />
                {current.hidden ? 'Restore post' : 'Hide post'}
              </Button>
              {current.status !== 'closed' ? (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    closePost(current.id)
                    toast.success('Thread closed')
                  }}
                >
                  Close thread
                </Button>
              ) : (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    reopenPost(current.id)
                    toast.success('Thread reopened')
                  }}
                >
                  Reopen thread
                </Button>
              )}
            </div>
          )}

          {current.status === 'resolved' && (
            <div className='rounded-2xl border border-success/30 bg-tint-mint/40 p-3 text-xs leading-5 text-muted-foreground'>
              <span className='font-semibold text-success'>
                Answer accepted.
              </span>{' '}
              The thread stays open for follow-ups.
              {current.kind === 'cover'
                ? ' Swap the address and phone numbers privately once you agree — never on the board.'
                : ' Keep logistics here so the next person with the same question can follow along.'}
            </div>
          )}

          <div className='flex items-center justify-between gap-2'>
            <p className='text-sm font-semibold'>
              {thread.length} {thread.length === 1 ? 'reply' : 'replies'}
            </p>
            <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
              <ThumbsUp className='size-3.5' /> {current.helpfulBy.length} found
              this helpful
            </span>
          </div>

          <div className='space-y-3'>
            {thread.length === 0 && (
              <div className='rounded-2xl border border-dashed border-border p-5 text-center'>
                <p className='font-medium'>No replies yet</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  {ROOM_KINDS.students.includes(current.kind)
                    ? 'Be the first to help — a short, specific answer beats a long one.'
                    : 'Be the first colleague to answer.'}
                </p>
              </div>
            )}
            {thread.map((reply) => {
              const accepted = current.acceptedReplyId === reply.id
              const helped = reply.helpfulBy.includes(viewer.email)
              return (
                <article
                  key={reply.id}
                  className={cn(
                    'rounded-2xl border p-4',
                    accepted
                      ? 'border-success/40 bg-tint-mint/50'
                      : 'border-border/70 bg-card'
                  )}
                >
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <p className='flex items-center gap-1.5 text-sm font-semibold'>
                      {reply.authorName}
                      {reply.authorRole === 'teacher' && (
                        <BadgeCheck
                          className='size-4 text-teal'
                          aria-label='Verified teacher'
                        />
                      )}
                      {accepted && (
                        <Badge
                          variant='outline'
                          className='ms-1 gap-1 border-transparent bg-tint-mint text-success'
                        >
                          <Check className='size-3' /> Accepted answer
                        </Badge>
                      )}
                    </p>
                    <span className='text-[0.68rem] text-muted-foreground'>
                      {relativeTime(reply.createdAt)}
                    </span>
                  </div>
                  <p className='mt-1.5 leading-6'>{reply.body}</p>
                  <div className='mt-2 flex flex-wrap items-center gap-1.5'>
                    {reply.authorEmail === viewer.email ? (
                      <span className='inline-flex items-center gap-1.5 px-2 text-xs text-muted-foreground'>
                        <ThumbsUp className='size-4' />
                        {reply.helpfulBy.length > 0
                          ? reply.helpfulBy.length
                          : 'Your reply'}
                        {reply.helpfulBy.length > 0 && ' found this helpful'}
                      </span>
                    ) : (
                      <Button
                        size='sm'
                        variant='ghost'
                        className={cn('gap-1.5', helped && 'text-brand')}
                        aria-pressed={helped}
                        onClick={() => {
                          toggleReplyHelpful(reply.id, viewer.email)
                          toast.success(
                            helped
                              ? 'Removed your helpful mark'
                              : `Thanks — that is +1 helpful point for ${reply.authorName.split(' ')[0]}`
                          )
                        }}
                      >
                        <ThumbsUp
                          className={cn('size-4', helped && 'fill-current')}
                        />
                        {reply.helpfulBy.length > 0
                          ? reply.helpfulBy.length
                          : 'Helpful'}
                      </Button>
                    )}
                    {isAuthor &&
                      current.status === 'open' &&
                      reply.authorEmail !== viewer.email &&
                      !accepted && (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => {
                            acceptReply(current.id, reply.id)
                            toast.success('Accepted — the thread is resolved')
                          }}
                        >
                          Accept answer
                        </Button>
                      )}
                    {viewer.isOps && (
                      <Button
                        size='sm'
                        variant='ghost'
                        className='text-muted-foreground'
                        onClick={() => {
                          toggleReplyHidden(reply.id)
                          toast.success(
                            reply.hidden ? 'Reply restored' : 'Reply hidden'
                          )
                        }}
                      >
                        <EyeOff className='size-4' />
                        {reply.hidden ? 'Restore' : 'Hide'}
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>

          {current.status !== 'closed' && (
            <div className='space-y-2 rounded-2xl border border-border/70 bg-card p-3'>
              <div className='flex flex-wrap gap-1.5'>
                {QUICK_REPLIES[current.kind].map((quick) => (
                  <button
                    key={quick}
                    type='button'
                    onClick={() => send(quick)}
                    className='rounded-full border border-border/70 bg-background px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground'
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <Textarea
                rows={3}
                value={draft}
                maxLength={600}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={
                  isAuthor
                    ? 'Add a follow-up to your post…'
                    : `Reply to ${current.anonymous ? 'this learner' : current.authorName.split(' ')[0]}…`
                }
                aria-label='Your reply'
              />
              {error && <p className='text-sm text-destructive'>{error}</p>}
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <p className='inline-flex items-center gap-1.5 text-[0.68rem] text-muted-foreground'>
                  <ShieldCheck className='size-3.5' /> No phone numbers or
                  addresses — keep it on Abki.
                </p>
                <Button onClick={() => send(draft)} className='gap-1.5'>
                  <Send className='size-4' /> Post reply
                </Button>
              </div>
            </div>
          )}

          {isAuthor && (
            <div className='flex flex-wrap gap-2 border-t border-border/70 pt-3'>
              {current.status === 'resolved' && (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    reopenPost(current.id)
                    toast.success('Answer released — pick another whenever')
                  }}
                >
                  Change the accepted answer
                </Button>
              )}
              {current.status === 'closed' ? (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => reopenPost(current.id)}
                >
                  Reopen this post
                </Button>
              ) : (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    closePost(current.id)
                    toast.success(
                      'Post closed — thanks for keeping the board tidy'
                    )
                  }}
                >
                  Close my post
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Ask / offer dialog                                                 */
/* ------------------------------------------------------------------ */

export function AskDialog({
  room,
  open,
  onOpenChange,
  viewer,
  subjects,
  onPosted,
}: {
  room: SupportRoom
  open: boolean
  onOpenChange: (open: boolean) => void
  viewer: Viewer
  subjects: readonly string[]
  onPosted: (post: SupportPost) => void
}) {
  const createPost = useSupportStore((s) => s.createPost)
  const kinds = ROOM_KINDS[room]
  const stages = STAGE_OPTIONS[room]
  const [kind, setKind] = useState<SupportKind>(kinds[0])
  const [subject, setSubject] = useState(subjects[0] ?? 'Mathematics')
  const [stage, setStage] = useState<string>(stages[0])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [place, setPlace] = useState('')
  const [when, setWhen] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The dialog stays mounted while ops switch rooms, so the previous choice has
  // to be clamped — otherwise a student kind could be posted to the teacher lounge.
  const activeKind: SupportKind = kinds.includes(kind) ? kind : kinds[0]
  const activeStage = stages.includes(stage) ? stage : stages[0]
  const needsLogistics = activeKind === 'buddy' || activeKind === 'cover'

  function submit() {
    if (title.trim().length < 8) return setError('Give it a clear title.')
    if (body.trim().length < 20)
      return setError('Add a sentence or two of detail.')
    if (needsLogistics && !when.trim())
      return setError(
        activeKind === 'cover'
          ? 'Add the date and time of the lesson.'
          : 'Add when you can study.'
      )
    setError(null)
    const post = createPost({
      room,
      kind: activeKind,
      title: title.trim(),
      body: body.trim(),
      subject,
      stage: activeStage,
      place: needsLogistics ? place.trim() || 'Online' : undefined,
      when: needsLogistics ? when.trim() : undefined,
      authorName: viewer.name,
      authorEmail: viewer.email,
      authorRole: viewer.role,
      anonymous: room === 'students' ? anonymous : false,
    })
    onPosted(post)
    toast.success('Posted — your circle can see it now')
    setTitle('')
    setBody('')
    setPlace('')
    setWhen('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[88svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle className='font-display text-xl'>
            {room === 'students'
              ? 'Ask your circle'
              : 'Post to the teacher lounge'}
          </DialogTitle>
          <DialogDescription>{ROOM_META[room].description}</DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
            {kinds.map((option) => {
              const meta = KIND_META[option]
              const Icon = meta.icon
              const active = activeKind === option
              return (
                <button
                  key={option}
                  type='button'
                  onClick={() => setKind(option)}
                  aria-pressed={active}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-2xl border p-3 text-start transition-colors',
                    active
                      ? 'border-brand/50 bg-brand-soft/60'
                      : 'border-border/70 hover:border-brand/30'
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 place-items-center rounded-xl',
                      meta.tint
                    )}
                  >
                    <Icon className='size-4' />
                  </span>
                  <span className='text-sm font-semibold'>{meta.label}</span>
                  <span className='text-[0.68rem] leading-4 text-muted-foreground'>
                    {meta.hint}
                  </span>
                </button>
              )
            })}
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='support-title'>Title</Label>
            <Input
              id='support-title'
              value={title}
              maxLength={110}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                activeKind === 'cover'
                  ? 'Cover needed: Thursday 6 PM physics (Bole)'
                  : activeKind === 'buddy'
                    ? 'Study buddy for grade 8 maths, Tuesdays'
                    : activeKind === 'tip'
                      ? 'What worked for you in the exam?'
                      : activeKind === 'resource'
                        ? 'Free: worksheet template + marking rubric'
                        : activeKind === 'mentor'
                          ? 'Mentoring available: exam-prep pacing'
                          : 'What do you want help with?'
              }
            />
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='support-body'>Details</Label>
            <Textarea
              id='support-body'
              rows={4}
              maxLength={600}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={
                room === 'students'
                  ? 'Where you are stuck, what you already tried, and what would help.'
                  : 'Lesson, topic, what you need covered and what you will hand over.'
              }
            />
            <p className='text-xs text-muted-foreground'>{body.length}/600</p>
          </div>

          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='support-subject'>Subject</Label>
              <select
                id='support-subject'
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {subjects.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='support-stage'>
                {room === 'students' ? 'Grade' : 'Levels you teach'}
              </Label>
              <select
                id='support-stage'
                value={activeStage}
                onChange={(event) => setStage(event.target.value)}
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {stages.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            {needsLogistics && (
              <>
                <div className='space-y-1.5'>
                  <Label htmlFor='support-when'>
                    {activeKind === 'cover'
                      ? 'Lesson date & time'
                      : 'When you can study'}
                  </Label>
                  <Input
                    id='support-when'
                    value={when}
                    onChange={(event) => setWhen(event.target.value)}
                    placeholder={
                      activeKind === 'cover'
                        ? 'Thu 6:00–7:00 PM'
                        : 'Tuesdays 4–5 PM'
                    }
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='support-place'>Area or format</Label>
                  <Input
                    id='support-place'
                    value={place}
                    onChange={(event) => setPlace(event.target.value)}
                    placeholder={
                      activeKind === 'cover' ? 'Bole, Addis Ababa' : 'Online'
                    }
                  />
                </div>
              </>
            )}
          </div>

          {room === 'students' && (
            <label className='flex items-start gap-2 rounded-2xl border border-border/70 bg-muted/40 p-3 text-xs'>
              <input
                type='checkbox'
                checked={anonymous}
                onChange={(event) => setAnonymous(event.target.checked)}
                className='mt-0.5 size-4 accent-[var(--brand)]'
              />
              <span>
                <span className='font-semibold'>Post anonymously</span> — your
                name is hidden, but the answer stays visible to everyone.
                Teachers and ops can still see who posted.
              </span>
            </label>
          )}

          {error && <p className='text-sm text-destructive'>{error}</p>}

          <DialogFooter className='gap-2 sm:gap-2'>
            <Button variant='outline' onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={submit} className='gap-1.5'>
              <Send className='size-4' />
              {room === 'students' ? 'Post to my circle' : 'Post to the lounge'}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Rules side panel                                                   */
/* ------------------------------------------------------------------ */

export function RulesCard({ room }: { room: SupportRoom }) {
  return (
    <div className='rounded-[1.5rem] border border-border/70 bg-tint-lilac/40 p-4'>
      <p className='inline-flex items-center gap-1.5 text-sm font-semibold'>
        <ShieldCheck className='size-4 text-brand' />
        How this room stays safe
      </p>
      <ul className='mt-2 space-y-1.5 text-xs leading-5 text-muted-foreground'>
        {RULES[room].map((rule) => (
          <li key={rule} className='flex items-start gap-1.5'>
            <Check
              className='mt-0.5 size-3 shrink-0 text-brand/70'
              aria-hidden
            />
            {rule}
          </li>
        ))}
      </ul>
      <p className='mt-3 text-[0.68rem] text-muted-foreground'>
        {room === 'students'
          ? 'Need a verified teacher instead? Post a learning request and teachers approach you.'
          : 'Need a learner? Open the student-needs board and approach a request.'}
      </p>
    </div>
  )
}
