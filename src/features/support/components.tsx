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
import { useI18n } from '@/lib/i18n'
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
  ROOM_KINDS,
  STAGE_OPTIONS,
  kindMeta,
  quickReplies,
  roomMeta,
  rules,
  stageLabel,
} from './lib'

export type Viewer = {
  name: string
  email: string
  role: string
  isOps: boolean
}

function KindPill({ kind }: { kind: SupportKind }) {
  const { t } = useI18n()
  const meta = kindMeta(kind, t)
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
  const { t } = useI18n()
  if (post.status === 'resolved')
    return (
      <Badge
        variant='outline'
        className='gap-1 border-transparent bg-tint-mint font-medium text-success'
      >
        <CheckCircle2 className='size-3' /> {t('support.status.resolved')}
      </Badge>
    )
  if (post.status === 'closed')
    return (
      <Badge
        variant='outline'
        className='bg-muted font-medium text-muted-foreground'
      >
        {t('support.status.closed')}
      </Badge>
    )
  return (
    <Badge
      variant='outline'
      className='border-transparent bg-tint-lilac font-medium text-brand'
    >
      {t('support.status.open')}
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
  const { t } = useI18n()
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
            {stageLabel(post.stage, t)}
          </span>
        </div>
        <div className='flex flex-wrap items-center gap-1.5'>
          {isOps && post.flagged && (
            <Badge
              variant='outline'
              className='gap-1 border-destructive/30 bg-tint-blush text-destructive'
            >
              <Flag className='size-3' /> {t('support.moderation.flagged')}
            </Badge>
          )}
          {isOps && post.hidden && (
            <Badge
              variant='outline'
              className='gap-1 bg-muted text-muted-foreground'
            >
              <EyeOff className='size-3' /> {t('support.moderation.hidden')}
            </Badge>
          )}
          {post.pinned && (
            <Badge variant='outline' className='bg-tint-butter text-warning'>
              {t('support.pinned')}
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
                {post.anonymous
                  ? t('support.anonymous_self')
                  : `${t('support.you')} · ${post.authorName}`}
              </span>
            ) : post.anonymous ? (
              t('support.anonymous')
            ) : (
              post.authorName
            )}
            {post.authorRole === 'teacher' && !post.anonymous && (
              <BadgeCheck
                className='ms-1 inline size-3.5 text-teal'
                aria-label={t('support.verified_teacher')}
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
              title={t('support.own_points_hint')}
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
                  helped
                    ? t('support.helpful_removed')
                    : t('support.helpful_toast')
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
  const { t } = useI18n()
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
      setError(t('support.reply_min'))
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
      setError(t('support.thread_closed'))
      return
    }
    setDraft('')
    toast.success(
      current.status === 'resolved'
        ? t('support.followup_posted')
        : t('support.reply_posted')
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
            {current.anonymous ? t('support.anonymous') : current.authorName}
            {current.anonymous && viewer.isOps && (
              <span className='text-brand'>
                {' '}
                ·{' '}
                {t('support.ops_anonymous', {
                  name: current.authorName,
                  email: current.authorEmail,
                })}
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
                    current.flagged
                      ? t('support.unflag_toast')
                      : t('support.flagged_toast')
                  )
                }}
              >
                <Flag className='size-4' />
                {current.flagged
                  ? t('support.clear_flag')
                  : t('support.flag_post')}
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => {
                  togglePostHidden(current.id)
                  toast.success(
                    current.hidden
                      ? t('support.restored_toast')
                      : t('support.hidden_toast')
                  )
                }}
              >
                <EyeOff className='size-4' />
                {current.hidden
                  ? t('support.restore_post')
                  : t('support.hide_post')}
              </Button>
              {current.status !== 'closed' ? (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    closePost(current.id)
                    toast.success(t('support.thread_closed_toast'))
                  }}
                >
                  {t('support.close_thread')}
                </Button>
              ) : (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    reopenPost(current.id)
                    toast.success(t('support.thread_reopened_toast'))
                  }}
                >
                  {t('support.reopen_thread')}
                </Button>
              )}
            </div>
          )}

          {current.status === 'resolved' && (
            <div className='rounded-2xl border border-success/30 bg-tint-mint/40 p-3 text-xs leading-5 text-muted-foreground'>
              <span className='font-semibold text-success'>
                {t('support.accepted_banner')}
              </span>{' '}
              {current.kind === 'cover'
                ? t('support.accepted_banner_cover')
                : t('support.accepted_banner_other')}
            </div>
          )}

          <div className='flex items-center justify-between gap-2'>
            <p className='text-sm font-semibold'>
              {thread.length}{' '}
              {thread.length === 1
                ? t('support.reply_one')
                : t('support.reply_many')}
            </p>
            <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
              <ThumbsUp className='size-3.5' />{' '}
              {t('support.reply_helpful_hint', {
                count: current.helpfulBy.length,
              })}
            </span>
          </div>

          <div className='space-y-3'>
            {thread.length === 0 && (
              <div className='rounded-2xl border border-dashed border-border p-5 text-center'>
                <p className='font-medium'>{t('support.no_replies')}</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  {ROOM_KINDS.students.includes(current.kind)
                    ? t('support.no_replies_hint_students')
                    : t('support.no_replies_hint_teachers')}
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
                          aria-label={t('support.verified_teacher')}
                        />
                      )}
                      {accepted && (
                        <Badge
                          variant='outline'
                          className='ms-1 gap-1 border-transparent bg-tint-mint text-success'
                        >
                          <Check className='size-3' />{' '}
                          {t('support.accepted_answer')}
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
                          ? t('support.reply_helpful_hint', {
                              count: reply.helpfulBy.length,
                            })
                          : t('support.your_reply')}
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
                              ? t('support.helpful_removed')
                              : t('support.helpful_plus', {
                                  name: reply.authorName.split(' ')[0],
                                })
                          )
                        }}
                      >
                        <ThumbsUp
                          className={cn('size-4', helped && 'fill-current')}
                        />
                        {reply.helpfulBy.length > 0
                          ? reply.helpfulBy.length
                          : t('common.helpful')}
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
                            toast.success(t('support.accept_toast'))
                          }}
                        >
                          {t('support.accept')}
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
                            reply.hidden
                              ? t('support.reply_restored_toast')
                              : t('support.reply_hidden_toast')
                          )
                        }}
                      >
                        <EyeOff className='size-4' />
                        {reply.hidden
                          ? t('support.restore_reply')
                          : t('support.hide_reply')}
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
                {quickReplies(current.kind, t).map((quick) => (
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
                    ? t('support.reply_placeholder_author')
                    : t('support.reply_placeholder', {
                        name: current.anonymous
                          ? t('support.this_learner')
                          : current.authorName.split(' ')[0],
                      })
                }
                aria-label={t('support.your_reply')}
              />
              {error && <p className='text-sm text-destructive'>{error}</p>}
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <p className='inline-flex items-center gap-1.5 text-[0.68rem] text-muted-foreground'>
                  <ShieldCheck className='size-3.5' /> {t('support.no_contact')}
                </p>
                <Button onClick={() => send(draft)} className='gap-1.5'>
                  <Send className='size-4' /> {t('support.post_reply')}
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
                    toast.success(t('support.change_answer_toast'))
                  }}
                >
                  {t('support.change_answer')}
                </Button>
              )}
              {current.status === 'closed' ? (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => reopenPost(current.id)}
                >
                  {t('support.reopen')}
                </Button>
              ) : (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    closePost(current.id)
                    toast.success(t('support.close_toast'))
                  }}
                >
                  {t('support.close_my_post')}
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
  const { t } = useI18n()
  const createPost = useSupportStore((s) => s.createPost)
  const roomCopy = roomMeta(room, t)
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
    if (title.trim().length < 8) return setError(t('support.err_title'))
    if (body.trim().length < 20) return setError(t('support.err_body'))
    if (needsLogistics && !when.trim())
      return setError(
        activeKind === 'cover'
          ? t('support.err_when_cover')
          : t('support.err_when_buddy')
      )
    setError(null)
    const post = createPost({
      room,
      kind: activeKind,
      title: title.trim(),
      body: body.trim(),
      subject,
      stage: activeStage,
      place: needsLogistics
        ? place.trim() || t('support.ask.online')
        : undefined,
      when: needsLogistics ? when.trim() : undefined,
      authorName: viewer.name,
      authorEmail: viewer.email,
      authorRole: viewer.role,
      anonymous: room === 'students' ? anonymous : false,
    })
    onPosted(post)
    toast.success(t('support.posted_toast'))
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
              ? t('support.ask.students')
              : t('support.ask.teachers')}
          </DialogTitle>
          <DialogDescription>{roomCopy.description}</DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
            {kinds.map((option) => {
              const meta = kindMeta(option, t)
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
            <Label htmlFor='support-title'>
              {t('support.ask.title_label')}
            </Label>
            <Input
              id='support-title'
              value={title}
              maxLength={110}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                activeKind === 'cover'
                  ? t('support.ask.title_ph.cover')
                  : activeKind === 'buddy'
                    ? t('support.ask.title_ph.buddy')
                    : activeKind === 'tip'
                      ? t('support.ask.title_ph.tip')
                      : activeKind === 'resource'
                        ? t('support.ask.title_ph.resource')
                        : activeKind === 'mentor'
                          ? t('support.ask.title_ph.mentor')
                          : t('support.ask.title_ph.question')
              }
            />
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='support-body'>
              {t('support.ask.details_label')}
            </Label>
            <Textarea
              id='support-body'
              rows={4}
              maxLength={600}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={
                room === 'students'
                  ? t('support.ask.details_ph.students')
                  : t('support.ask.details_ph.teachers')
              }
            />
            <p className='text-xs text-muted-foreground'>{body.length}/600</p>
          </div>

          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='support-subject'>
                {t('support.ask.subject')}
              </Label>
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
                {room === 'students'
                  ? t('support.ask.grade')
                  : t('support.ask.levels')}
              </Label>
              <select
                id='support-stage'
                value={activeStage}
                onChange={(event) => setStage(event.target.value)}
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {stages.map((item) => (
                  <option key={item} value={item}>
                    {stageLabel(item, t)}
                  </option>
                ))}
              </select>
            </div>
            {needsLogistics && (
              <>
                <div className='space-y-1.5'>
                  <Label htmlFor='support-when'>
                    {activeKind === 'cover'
                      ? t('support.ask.when_cover')
                      : t('support.ask.when_buddy')}
                  </Label>
                  <Input
                    id='support-when'
                    value={when}
                    onChange={(event) => setWhen(event.target.value)}
                    placeholder={
                      activeKind === 'cover'
                        ? t('support.ask.when_ph_cover')
                        : t('support.ask.when_ph_buddy')
                    }
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='support-place'>{t('support.ask.area')}</Label>
                  <Input
                    id='support-place'
                    value={place}
                    onChange={(event) => setPlace(event.target.value)}
                    placeholder={
                      activeKind === 'cover'
                        ? t('support.ask.place_ph_cover')
                        : t('support.ask.online')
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
                <span className='font-semibold'>
                  {t('support.ask.anonymous')}
                </span>{' '}
                — {t('support.ask.anonymous_note')}
              </span>
            </label>
          )}

          {error && <p className='text-sm text-destructive'>{error}</p>}

          <DialogFooter className='gap-2 sm:gap-2'>
            <Button variant='outline' onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={submit} className='gap-1.5'>
              <Send className='size-4' />
              {room === 'students'
                ? t('support.ask.submit_students')
                : t('support.ask.submit_teachers')}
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
  const { t } = useI18n()
  return (
    <div className='rounded-[1.5rem] border border-border/70 bg-tint-lilac/40 p-4'>
      <p className='inline-flex items-center gap-1.5 text-sm font-semibold'>
        <ShieldCheck className='size-4 text-brand' />
        {t('support.rules_title')}
      </p>
      <ul className='mt-2 space-y-1.5 text-xs leading-5 text-muted-foreground'>
        {rules(room, t).map((rule) => (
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
          ? t('support.need_teacher')
          : t('support.need_learner')}
      </p>
    </div>
  )
}
