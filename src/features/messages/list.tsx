import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { MessageSquare, Search } from 'lucide-react'
import { uiMessages } from '@/assets/ui-messages'
import { useMessagesStore } from '@/stores/messages-store'
import { formatDate, formatTime, useI18n, type Lang } from '@/lib/i18n'
import {
  fetchMyConversations,
  subscribeToMyMessages,
  type ConversationSummary,
} from '@/lib/messages'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Input } from '@/components/ui/input'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

export function conversationTime(
  iso: string,
  lang: Lang,
  t: (key: string) => string
): string {
  const date = new Date(iso)
  const now = new Date()
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (diffDays === 0) return formatTime(date, lang)
  if (diffDays === 1) return t('msg.yesterday')
  return formatDate(date, lang, { day: 'numeric', month: 'short' })
}

export function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/**
 * Messages list: one conversation per booking with the teacher or the
 * learner/parent. Unread badge, last message, time and search. Staff see
 * every conversation (read-only oversight) in the same list.
 */
export function MessagesPage() {
  const { t, lang } = useI18n()
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const loadUnread = useMessagesStore((s) => s.load)

  function load() {
    fetchMyConversations().then((result) => {
      setConversations(result.conversations)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    void loadUnread()
  }

  useEffect(() => {
    let cancelled = false
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setMyId(data.user?.id ?? null)
    })
    fetchMyConversations().then((result) => {
      if (cancelled) return
      setConversations(result.conversations)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    const unsubscribe = subscribeToMyMessages(() => {
      fetchMyConversations().then((result) => {
        if (cancelled || result.error) return
        setConversations(result.conversations)
      })
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((c) =>
      [c.otherName, c.teacherName, c.learnerName, c.subject]
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [conversations, query])

  return (
    <>
      <Header />
      <Main className='mx-auto w-full max-w-3xl space-y-4 pb-28 sm:pb-8'>
        <div>
          <h1 className='flex items-center gap-2 text-2xl font-semibold'>
            <MessageSquare className='size-6' aria-hidden='true' />
            {t('nav.messages')}
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            {t('msg.subtitle')}
          </p>
        </div>

        <div className='relative'>
          <Search
            className='pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
            aria-hidden='true'
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('msg.search')}
            aria-label={t('msg.search')}
            className='min-h-11 ps-9'
          />
        </div>

        {status === 'loading' && <LoadingState rows={3} />}
        {status === 'error' && (
          <EmptyState
            tone='error'
            icon={MessageSquare}
            title={t('msg.load_error')}
            description={error ?? undefined}
            action={{ label: t('state.try_again'), onClick: load }}
            secondaryAction={{ label: t('nav.bookings'), to: '/bookings' }}
          />
        )}

        {status === 'ready' && conversations.length === 0 && (
          <EmptyState
            icon={MessageSquare}
            image={uiMessages}
            title={t('msg.empty_title')}
            description={t('msg.empty_desc')}
            action={{ label: t('nav.bookings'), to: '/bookings' }}
            secondaryAction={{
              label: t('nav.find_teachers'),
              to: '/teachers',
            }}
          />
        )}

        {status === 'ready' &&
          conversations.length > 0 &&
          visible.length === 0 && (
            <EmptyState
              icon={Search}
              title={t('msg.no_results')}
              action={{ label: t('msg.back'), onClick: () => setQuery('') }}
            />
          )}

        {status === 'ready' && visible.length > 0 && (
          <ul className='divide-y divide-border rounded-xl border bg-card'>
            {visible.map((conversation) => {
              const unread = conversation.unreadCount > 0
              const lastMine =
                conversation.lastMessageSenderId !== null &&
                conversation.lastMessageSenderId === myId
              return (
                <li key={conversation.id}>
                  <Link
                    to='/messages/$conversationId'
                    params={{ conversationId: conversation.id }}
                    className='flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                  >
                    <Avatar className='size-11 shrink-0'>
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
                    <span className='min-w-0 flex-1'>
                      <span className='flex items-baseline justify-between gap-2'>
                        <span
                          className={cn(
                            'truncate',
                            unread ? 'font-semibold' : 'font-medium'
                          )}
                        >
                          {conversation.otherName}
                        </span>
                        <span className='shrink-0 text-xs text-muted-foreground'>
                          {conversationTime(
                            conversation.lastMessageAt,
                            lang,
                            t
                          )}
                        </span>
                      </span>
                      {conversation.subject && (
                        <span className='block truncate text-xs text-muted-foreground'>
                          {conversation.subject}
                        </span>
                      )}
                      <span
                        className={cn(
                          'block truncate text-sm',
                          unread
                            ? 'font-medium text-foreground'
                            : 'text-muted-foreground'
                        )}
                      >
                        {conversation.lastMessageBody
                          ? `${lastMine ? `${t('msg.you')}: ` : ''}${conversation.lastMessageBody}`
                          : t('msg.no_messages_yet')}
                      </span>
                    </span>
                    {unread && (
                      <span
                        aria-label={t('msg.unread', {
                          count: conversation.unreadCount,
                        })}
                        className='grid min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground'
                      >
                        {conversation.unreadCount > 9
                          ? '9+'
                          : conversation.unreadCount}
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Main>
    </>
  )
}
