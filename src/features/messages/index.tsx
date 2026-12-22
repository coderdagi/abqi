import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, getRouteApi } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCheck,
  Coins,
  Info,
  MessageSquare,
  Search,
  Send,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  lastMessage,
  sideForRole,
  sortThreads,
  threadsForUser,
  unreadFor,
  useThreadsStore,
  type Thread,
  type ThreadMessage,
} from '@/stores/threads-store'
import { formatDate, formatTime, useI18n, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/dashboard/page-header'
import { initials, relativeTime, tintFor } from '@/features/needs/lib'

type Translate = (key: string, vars?: Record<string, string | number>) => string

function timeLabel(iso: string, lang: Lang) {
  return formatTime(iso, lang)
}

function dayLabel(iso: string, lang: Lang, t: Translate) {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (sameDay(date, today)) return t('messages.today')
  if (sameDay(date, yesterday)) return t('messages.yesterday')
  return formatDate(iso, lang, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function groupByDay(messages: ThreadMessage[], lang: Lang, t: Translate) {
  const groups: { day: string; items: ThreadMessage[] }[] = []
  for (const message of messages) {
    const day = dayLabel(message.at, lang, t)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.items.push(message)
    else groups.push({ day, items: [message] })
  }
  return groups
}

const QUICK_REPLIES: Record<'learner' | 'teacher', string[]> = {
  learner: ['messages.qr_move', 'messages.qr_materials', 'messages.qr_thanks'],
  teacher: ['messages.qr_link', 'messages.qr_worksheet', 'messages.qr_move'],
}

function Bubble({
  message,
  mine,
  otherName,
}: {
  message: ThreadMessage
  mine: boolean
  otherName: string
}) {
  const { lang } = useI18n()
  if (message.from === 'system') {
    return (
      <div className='my-3 flex justify-center'>
        <p
          dir='auto'
          className='max-w-[85%] rounded-full border border-border/70 bg-muted/60 px-3.5 py-1.5 text-center text-[0.72rem] text-muted-foreground'
        >
          {message.body}
        </p>
      </div>
    )
  }
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] sm:max-w-[75%]',
          mine ? 'text-end' : 'text-start'
        )}
      >
        {!mine && (
          <p className='mb-1 text-[0.68rem] font-semibold tracking-wide text-muted-foreground uppercase'>
            {message.from === 'teacher' ? otherName : otherName}
          </p>
        )}
        <div
          dir='auto'
          className={cn(
            'inline-block rounded-[1.25rem] px-4 py-2.5 text-sm leading-6 shadow-soft',
            mine
              ? 'rounded-br-md bg-primary text-primary-foreground'
              : 'rounded-bl-md border border-border/70 bg-card text-foreground'
          )}
        >
          {message.body}
        </div>
        <p className='mt-1 text-[0.68rem] text-muted-foreground'>
          {timeLabel(message.at, lang)}
        </p>
      </div>
    </div>
  )
}

function Conversation({
  thread,
  side,
  isOps,
  onBack,
}: {
  thread: Thread
  side: 'learner' | 'teacher'
  isOps: boolean
  onBack: () => void
}) {
  const { t, lang } = useI18n()
  const sendMessage = useThreadsStore((s) => s.sendMessage)
  const markRead = useThreadsStore((s) => s.markRead)
  const [draft, setDraft] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const otherName = side === 'teacher' ? thread.learnerName : thread.teacherName
  const groups = useMemo(
    () => groupByDay(thread.messages, lang, t),
    [thread.messages, lang, t]
  )

  useEffect(() => {
    if (!isOps) markRead(thread.id, side)
  }, [thread.id, side, isOps, markRead])

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [thread.messages.length, thread.id])

  function send(body: string) {
    if (isOps) return
    if (!body.trim()) return
    sendMessage(thread.id, side, body)
    setDraft('')
  }

  return (
    <div className='flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-soft'>
      {/* header */}
      <div className='flex items-start gap-3 border-b border-border/70 p-3 sm:p-4'>
        <button
          type='button'
          onClick={onBack}
          aria-label={t('messages.back_aria')}
          className='grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted md:hidden'
        >
          <ArrowLeft className='size-4' />
        </button>
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold',
            tintFor(otherName)
          )}
          aria-hidden
        >
          {initials(otherName)}
        </span>
        <div className='min-w-0 flex-1'>
          <p className='truncate font-semibold'>{otherName}</p>
          <p className='truncate text-xs text-muted-foreground'>
            {thread.needTitle}
          </p>
          <div className='mt-1.5 flex flex-wrap items-center gap-1.5'>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[0.65rem] font-semibold',
                tintFor(thread.subject)
              )}
            >
              {thread.subject}
            </span>
            <Badge variant='outline' className='gap-1 text-[0.65rem]'>
              <Coins className='size-3' /> ETB {thread.priceEtb}
            </Badge>
            <Badge variant='outline' className='gap-1 text-[0.65rem]'>
              <CalendarClock className='size-3' /> {thread.availability}
            </Badge>
          </div>
        </div>
        <Button
          asChild
          size='sm'
          variant='outline'
          className='hidden sm:inline-flex'
        >
          <Link to='/needs' search={{ need: thread.needId }}>
            {t('messages.view_request')}
          </Link>
        </Button>
      </div>

      {isOps && (
        <p className='flex items-start gap-2 border-b border-border/70 bg-tint-butter/50 px-4 py-2 text-xs text-warning'>
          <Info className='size-3.5 shrink-0' /> {t('messages.ops_note')}
        </p>
      )}

      {/* messages */}
      <div
        ref={scroller}
        className='min-h-0 flex-1 space-y-1 overflow-y-auto p-3 sm:p-4'
      >
        {groups.map((group) => (
          <div key={group.day}>
            <div className='my-3 flex items-center gap-3'>
              <span className='h-px flex-1 bg-border/70' />
              <span className='text-[0.68rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase'>
                {group.day}
              </span>
              <span className='h-px flex-1 bg-border/70' />
            </div>
            {group.items.map((message) => (
              <Bubble
                key={message.id}
                message={message}
                mine={message.from === side}
                otherName={otherName}
              />
            ))}
          </div>
        ))}
      </div>

      {/* composer */}
      {!isOps && (
        <div className='space-y-2 border-t border-border/70 p-3 sm:p-4'>
          {/* phones: one swipeable row instead of three stacked lines */}
          <div className='-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0'>
            {QUICK_REPLIES[side].map((key) => (
              <button
                key={key}
                type='button'
                onClick={() => send(t(key))}
                className='shrink-0 rounded-full border border-border/70 bg-background px-3 py-1.5 text-xs whitespace-nowrap text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground'
              >
                {t(key)}
              </button>
            ))}
          </div>
          <div className='flex items-end gap-2'>
            <Textarea
              rows={2}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  send(draft)
                  toast.success(t('messages.sent_toast'))
                }
              }}
              placeholder={t('messages.message_ph', {
                name: otherName.split(' ')[0],
              })}
              className='min-h-11 flex-1 resize-none'
              aria-label={t('messages.message_ph', {
                name: otherName.split(' ')[0],
              })}
            />
            <Button
              onClick={() => {
                send(draft)
                toast.success(t('messages.sent_toast'))
              }}
              disabled={!draft.trim()}
              aria-label={t('messages.send_aria')}
              className='size-11 shrink-0 rounded-full p-0'
            >
              <Send className='size-4' />
            </Button>
          </div>
          <p className='flex items-start gap-1.5 text-[0.68rem] text-muted-foreground'>
            <CheckCheck className='mt-0.5 size-3.5 shrink-0' />{' '}
            {t('messages.privacy_note')}
          </p>
        </div>
      )}
    </div>
  )
}

export function MessagesPage() {
  const { t } = useI18n()
  const route = getRouteApi('/_authenticated/messages/')
  const { thread: threadParam } = route.useSearch()
  const user = useAuthStore((s) => s.auth.user)
  const threads = useThreadsStore((s) => s.threads)
  const role = user?.role[0] ?? 'learner'
  const email = user?.email
  const isOps = role === 'admin' || role === 'owner'
  const side = sideForRole(role)

  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(
    threadParam ?? null
  )

  const visible = useMemo(
    () => sortThreads(threadsForUser(threads, email, role)),
    [threads, email, role]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return visible
    return visible.filter(
      (thread) =>
        thread.needTitle.toLowerCase().includes(q) ||
        thread.subject.toLowerCase().includes(q) ||
        thread.learnerName.toLowerCase().includes(q) ||
        thread.teacherName.toLowerCase().includes(q) ||
        thread.messages.some((message) =>
          message.body.toLowerCase().includes(q)
        )
    )
  }, [visible, query])

  const selected = visible.find((thread) => thread.id === selectedId) ?? null
  const unread = unreadFor(visible, role)

  return (
    <>
      <div className={cn(selected && 'max-md:hidden')}>
        <PageHeader
          art='learning'
          eyebrow={t('messages.eyebrow')}
          title={t('messages.page_title')}
          description={t('messages.desc')}
          actions={
            <>
              {unread > 0 && (
                <span className='rounded-full bg-tint-lilac px-3.5 py-1.5 text-sm font-semibold text-brand shadow-soft'>
                  {t('messages.unread_count', { count: unread })}
                </span>
              )}
              <Link
                to='/needs'
                className='inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft transition-colors hover:text-foreground'
              >
                <MessageSquare className='size-4' />{' '}
                {t('messages.requests_link')}
                <ArrowRight className='size-3.5' />
              </Link>
            </>
          }
        />
      </div>

      <main className='mx-auto w-full max-w-[92rem] p-4 sm:p-6 lg:p-8'>
        <div
          className={cn(
            'grid gap-4 md:grid-cols-[20rem_1fr] lg:grid-cols-[23rem_1fr]',
            selected &&
              'max-md:h-[calc(100svh-6.5rem-env(safe-area-inset-bottom))]'
          )}
        >
          {/* thread list */}
          <div
            className={cn(
              'flex min-h-0 min-w-0 flex-col gap-3 rounded-[1.75rem] border border-border/70 bg-card/80 p-3 shadow-soft backdrop-blur',
              selected && 'max-md:hidden'
            )}
          >
            <div className='relative'>
              <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('messages.search_ph')}
                className='ps-9'
                aria-label={t('messages.search_ph')}
              />
            </div>

            {filtered.length === 0 ? (
              <div className='rounded-2xl border border-dashed border-border p-6 text-center'>
                <p className='font-medium'>{t('messages.empty_title')}</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  {t('messages.empty_sub')}
                </p>
                <Button asChild size='sm' variant='outline' className='mt-3'>
                  <Link to='/needs'>{t('messages.go_requests')}</Link>
                </Button>
              </div>
            ) : (
              <ul className='max-h-[60svh] space-y-1 overflow-y-auto md:max-h-none'>
                {filtered.map((thread) => {
                  const last = lastMessage(thread)
                  const other =
                    side === 'teacher' ? thread.learnerName : thread.teacherName
                  const unreadCount = isOps
                    ? 0
                    : side === 'teacher'
                      ? thread.unread.teacher
                      : thread.unread.learner
                  const active = thread.id === selectedId
                  return (
                    <li key={thread.id}>
                      <button
                        type='button'
                        onClick={() => setSelectedId(thread.id)}
                        aria-current={active ? 'true' : undefined}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-2xl p-2.5 text-start transition-colors',
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'hover:bg-muted'
                        )}
                      >
                        <span
                          className={cn(
                            'grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold',
                            tintFor(other)
                          )}
                          aria-hidden
                        >
                          {initials(other)}
                        </span>
                        <span className='min-w-0 flex-1'>
                          <span className='flex items-baseline justify-between gap-2'>
                            <span className='truncate text-sm font-semibold'>
                              {other}
                            </span>
                            <span
                              className={cn(
                                'shrink-0 text-[0.65rem]',
                                active
                                  ? 'text-primary-foreground/70'
                                  : 'text-muted-foreground'
                              )}
                            >
                              {last ? relativeTime(last.at) : ''}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'mt-0.5 line-clamp-1 text-xs',
                              active
                                ? 'text-primary-foreground/75'
                                : 'text-muted-foreground'
                            )}
                          >
                            {last?.body}
                          </span>
                          <span className='mt-1 flex items-center gap-1.5'>
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[0.6rem] font-semibold',
                                active
                                  ? 'bg-primary-foreground/15 text-primary-foreground'
                                  : tintFor(thread.subject)
                              )}
                            >
                              {thread.subject}
                            </span>
                            {unreadCount > 0 && (
                              <span className='ms-auto grid min-w-5 place-items-center rounded-full bg-destructive px-1.5 text-[0.6rem] font-bold text-white'>
                                {unreadCount}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* conversation */}
          <div
            className={cn(
              'flex min-w-0 flex-col md:min-h-[70svh]',
              selected ? 'min-h-0 max-md:h-full' : 'max-md:hidden'
            )}
          >
            {selected ? (
              <Conversation
                key={selected.id}
                thread={selected}
                side={side}
                isOps={isOps}
                onBack={() => setSelectedId(null)}
              />
            ) : (
              <div className='flex flex-1 flex-col items-center justify-center rounded-[1.75rem] border border-border/70 bg-card p-8 text-center shadow-soft'>
                <img
                  src='/images/brand/empty-state.webp'
                  alt=''
                  aria-hidden
                  className='w-36 rounded-[1.5rem]'
                />
                <p className='mt-3 font-display text-lg font-semibold'>
                  {t('messages.pick_title')}
                </p>
                <p className='mt-1 max-w-sm text-sm text-muted-foreground'>
                  {t('messages.pick_sub')}{' '}
                  {side === 'teacher'
                    ? t('messages.pick_teacher')
                    : t('messages.pick_learner')}
                </p>
                <div className='mt-4 flex flex-wrap justify-center gap-2'>
                  <Button asChild variant='outline'>
                    <Link to='/needs'>{t('messages.open_requests')}</Link>
                  </Button>
                  <Button asChild>
                    <Link to={side === 'teacher' ? '/needs' : '/teachers'}>
                      {side === 'teacher'
                        ? t('messages.find_learners')
                        : t('messages.find_teacher')}
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {!isOps && (
          <p
            className={cn(
              'mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground',
              selected && 'max-md:hidden'
            )}
          >
            <span className='inline-flex items-start gap-1.5'>
              <Video className='mt-0.5 size-3.5 shrink-0' />{' '}
              {t('messages.note_links')}
            </span>
            <span className='inline-flex items-start gap-1.5'>
              <CheckCheck className='mt-0.5 size-3.5 shrink-0' />{' '}
              {t('messages.note_guardian')}
            </span>
          </p>
        )}
      </main>
    </>
  )
}
