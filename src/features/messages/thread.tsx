import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Flag,
  Loader2,
  Send,
  ShieldAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { useMessagesStore } from '@/stores/messages-store'
import { formatDate, formatTime, useI18n } from '@/lib/i18n'
import {
  blockUser,
  canMessageBooking,
  fetchConversation,
  fetchMessages,
  markConversationRead,
  reportConversation,
  sendMessage,
  subscribeToThread,
  unblockUser,
  type ChatMessage,
  type ConversationSummary,
} from '@/lib/messages'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { initials } from './list'

function dayLabel(
  iso: string,
  lang: Parameters<typeof formatDate>[1],
  t: (key: string) => string
) {
  const date = new Date(iso)
  const now = new Date()
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (diffDays === 0) return t('msg.today')
  if (diffDays === 1) return t('msg.yesterday')
  return formatDate(date, lang)
}

/**
 * One conversation thread: realtime messages, send, read receipts,
 * block/unblock and report. Staff who are not a party get a read-only
 * oversight view (enforced in RLS, mirrored here).
 */
export function MessageThreadPage({
  conversationId,
}: {
  conversationId: string
}) {
  const { t, lang } = useI18n()
  const [conversation, setConversation] = useState<ConversationSummary | null>(
    null
  )
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [blockOpen, setBlockOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportText, setReportText] = useState('')
  const [reportBusy, setReportBusy] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const loadUnread = useMessagesStore((s) => s.load)

  function load() {
    setStatus('loading')
    Promise.all([
      fetchConversation(conversationId),
      fetchMessages(conversationId),
      supabase.auth.getUser(),
    ]).then(([conv, msgs, auth]) => {
      setMyId(auth.data.user?.id ?? null)
      setConversation(conv.conversation)
      setMessages(msgs.messages)
      const err = conv.error ?? msgs.error
      setError(err)
      setStatus(err ? 'error' : 'ready')
      if (!err && conv.conversation) {
        void markConversationRead(conversationId).then(() => loadUnread())
      }
    })
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchConversation(conversationId),
      fetchMessages(conversationId),
      supabase.auth.getUser(),
    ]).then(([conv, msgs, auth]) => {
      if (cancelled) return
      setMyId(auth.data.user?.id ?? null)
      setConversation(conv.conversation)
      setMessages(msgs.messages)
      const err = conv.error ?? msgs.error
      setError(err)
      setStatus(err ? 'error' : 'ready')
      if (!err && conv.conversation) {
        void markConversationRead(conversationId).then(() => loadUnread())
      }
    })
    const unsubscribe = subscribeToThread(conversationId, (message) => {
      setMessages((prev) => {
        const existing = prev.findIndex((m) => m.id === message.id)
        if (existing >= 0) {
          const next = [...prev]
          next[existing] = message
          return next
        }
        return [...prev, message].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        )
      })
      // A message arriving while the thread is open is read immediately.
      void markConversationRead(conversationId).then(() => loadUnread())
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, status])

  const isParty =
    conversation !== null &&
    myId !== null &&
    (myId === conversation.teacherId || myId === conversation.learnerId)
  const closed =
    conversation !== null && !canMessageBooking(conversation.bookingStatus)
  const canSend =
    isParty && !closed && !(conversation?.messagingBlocked ?? false)

  async function send() {
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    const { message, error: sendError } = await sendMessage(
      conversationId,
      body
    )
    setSending(false)
    if (sendError || !message) {
      toast.error(sendError ?? t('msg.open_failed'))
      return
    }
    setDraft('')
    setMessages((prev) =>
      prev.some((m) => m.id === message.id) ? prev : [...prev, message]
    )
  }

  async function toggleBlock() {
    if (!conversation) return
    const result = conversation.blockedByMe
      ? await unblockUser(conversation.otherId)
      : await blockUser(conversation.otherId)
    setBlockOpen(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success(
      conversation.blockedByMe ? t('msg.unblock_done') : t('msg.block_done')
    )
    load()
  }

  async function submitReport() {
    setReportBusy(true)
    const { error: reportError } = await reportConversation(
      conversationId,
      reportText
    )
    setReportBusy(false)
    if (reportError) {
      toast.error(reportError)
      return
    }
    setReportOpen(false)
    setReportText('')
    toast.success(t('msg.report_sent'))
  }

  return (
    <>
      <Header />
      <Main className='mx-auto flex w-full max-w-3xl flex-col gap-4 pb-28 sm:pb-8'>
        <div className='flex flex-wrap items-center gap-3'>
          <Button variant='ghost' size='sm' asChild className='min-h-11'>
            <Link to='/messages'>
              <ArrowLeft
                className='me-1 size-4 rtl:rotate-180'
                aria-hidden='true'
              />
              {t('msg.back')}
            </Link>
          </Button>
          {conversation && (
            <>
              <Avatar className='size-10 shrink-0'>
                {conversation.otherAvatarUrl ? (
                  <AvatarImage
                    src={conversation.otherAvatarUrl}
                    alt={conversation.otherName}
                  />
                ) : null}
                <AvatarFallback className='bg-muted text-sm font-semibold text-foreground'>
                  {initials(conversation.otherName)}
                </AvatarFallback>
              </Avatar>
              <div className='min-w-0 flex-1'>
                <h1 className='truncate text-lg font-semibold'>
                  {isParty
                    ? conversation.otherName
                    : `${conversation.learnerName} · ${conversation.teacherName}`}
                </h1>
                {conversation.subject && (
                  <p className='truncate text-sm text-muted-foreground'>
                    {conversation.subject}
                  </p>
                )}
              </div>
              {isParty && (
                <div className='flex gap-2'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    className='min-h-11'
                    onClick={() => setReportOpen(true)}
                  >
                    <Flag className='me-1 size-4' aria-hidden='true' />
                    {t('msg.report')}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    className='min-h-11'
                    onClick={() =>
                      conversation.blockedByMe
                        ? void toggleBlock()
                        : setBlockOpen(true)
                    }
                  >
                    <Ban className='me-1 size-4' aria-hidden='true' />
                    {conversation.blockedByMe
                      ? t('msg.unblock')
                      : t('msg.block')}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {status === 'loading' && <LoadingState rows={3} />}
        {status === 'error' && (
          <EmptyState
            tone='error'
            title={t('msg.thread_load_error')}
            description={error ?? undefined}
            action={{ label: t('state.try_again'), onClick: load }}
            secondaryAction={{ label: t('msg.back'), to: '/messages' }}
          />
        )}
        {status === 'ready' && !conversation && (
          <EmptyState
            title={t('msg.thread_load_error')}
            description={t('msg.not_found')}
            action={{ label: t('msg.back'), to: '/messages' }}
          />
        )}

        {status === 'ready' && conversation && (
          <>
            {!isParty && (
              <p className='flex items-start gap-2 rounded-xl border bg-muted/50 p-3 text-sm text-muted-foreground'>
                <ShieldAlert
                  className='mt-0.5 size-4 shrink-0'
                  aria-hidden='true'
                />
                {t('msg.staff_readonly')}
              </p>
            )}
            {conversation.messagingBlocked && isParty && (
              <p className='flex items-start gap-2 rounded-xl border bg-muted/50 p-3 text-sm text-muted-foreground'>
                <Ban className='mt-0.5 size-4 shrink-0' aria-hidden='true' />
                {conversation.blockedByMe
                  ? t('msg.blocked_by_me_note')
                  : t('msg.blocked_note')}
              </p>
            )}
            {closed && (
              <p className='rounded-xl border bg-muted/50 p-3 text-sm text-muted-foreground'>
                {t('msg.closed_note')}
              </p>
            )}

            <div className='space-y-3 rounded-xl border bg-card p-4'>
              {messages.length === 0 && (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                  {t('msg.no_messages_yet')}
                </p>
              )}
              {messages.map((message, index) => {
                const mine = message.senderId === myId
                const day = dayLabel(message.createdAt, lang, t)
                const showDay =
                  index === 0 ||
                  day !== dayLabel(messages[index - 1].createdAt, lang, t)
                return (
                  <div key={message.id}>
                    {showDay && (
                      <p className='py-1 text-center text-xs font-medium text-muted-foreground'>
                        {day}
                      </p>
                    )}
                    <div
                      className={cn(
                        'flex',
                        mine ? 'justify-end' : 'justify-start'
                      )}
                    >
                      <div
                        className={cn(
                          'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm sm:max-w-[75%]',
                          mine
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-foreground'
                        )}
                      >
                        <p className='break-words whitespace-pre-wrap'>
                          {message.body}
                        </p>
                        <p
                          className={cn(
                            'mt-1 flex items-center justify-end gap-1 text-[11px]',
                            mine
                              ? 'text-primary-foreground/80'
                              : 'text-muted-foreground'
                          )}
                        >
                          {formatTime(message.createdAt, lang)}
                          {mine &&
                            (message.readAt ? (
                              <span className='inline-flex items-center gap-0.5'>
                                <CheckCheck
                                  className='size-3.5'
                                  aria-hidden='true'
                                />
                                {t('msg.read')}
                              </span>
                            ) : (
                              <span className='inline-flex items-center gap-0.5'>
                                <Check
                                  className='size-3.5'
                                  aria-hidden='true'
                                />
                                {t('msg.sent')}
                              </span>
                            ))}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>

            {canSend && (
              <div className='flex items-end gap-2'>
                <Textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                  placeholder={t('msg.write_placeholder')}
                  aria-label={t('msg.write_placeholder')}
                  maxLength={2000}
                  rows={2}
                  className='min-h-11 flex-1 resize-none'
                />
                <Button
                  type='button'
                  className='min-h-11 shrink-0'
                  disabled={sending || !draft.trim()}
                  onClick={() => void send()}
                >
                  {sending ? (
                    <Loader2
                      className='me-1 size-4 animate-spin'
                      aria-hidden='true'
                    />
                  ) : (
                    <Send
                      className='me-1 size-4 rtl:-scale-x-100'
                      aria-hidden='true'
                    />
                  )}
                  {t('msg.send')}
                </Button>
              </div>
            )}
          </>
        )}
      </Main>

      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={t('msg.block_confirm_title')}
        desc={t('msg.block_confirm_desc')}
        confirmText={t('msg.block')}
        destructive
        handleConfirm={() => void toggleBlock()}
      />

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('msg.report_title')}</DialogTitle>
            <DialogDescription>{t('msg.report_sent')}</DialogDescription>
          </DialogHeader>
          <Textarea
            value={reportText}
            onChange={(event) => setReportText(event.target.value)}
            placeholder={t('msg.report_placeholder')}
            aria-label={t('msg.report_placeholder')}
            maxLength={4000}
            rows={4}
          />
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              className='min-h-11'
              onClick={() => setReportOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type='button'
              className='min-h-11'
              disabled={reportBusy || reportText.trim().length < 10}
              onClick={() => void submitReport()}
            >
              {reportBusy && (
                <Loader2
                  className='me-1 size-4 animate-spin'
                  aria-hidden='true'
                />
              )}
              {t('msg.report_send')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
