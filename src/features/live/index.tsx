import { useState } from 'react'
import { Copy, ExternalLink, Plus, Radio, Trash2, Video } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiPatch, apiPost } from '@/lib/api'
import { liveSessions as seedLive, type LiveSession } from '@/lib/db'
import { useLive } from '@/lib/use-live'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PageHero } from '@/components/dashboard/page-hero'
import { toEmbed } from './embed'

function StreamPlayer({ url, title }: { url: string; title: string }) {
  const embed = toEmbed(url)
  if (!embed) {
    return (
      <div className='grid aspect-video w-full place-items-center rounded-xl bg-muted text-sm text-muted-foreground'>
        Invalid stream link
      </div>
    )
  }
  if (embed.type === 'video') {
    return (
      <video
        className='aspect-video w-full rounded-xl bg-black'
        controls
        playsInline
        preload='metadata'
        src={embed.src}
      />
    )
  }
  return (
    <iframe
      src={embed.src}
      title={title}
      className='aspect-video w-full rounded-xl border-0 bg-black'
      allow='autoplay; fullscreen; picture-in-picture; encrypted-media; camera; microphone'
      allowFullScreen
      referrerPolicy='strict-origin-when-cross-origin'
    />
  )
}

function formatWhen(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
}

function defaultStart(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000)
  d.setMinutes(0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const STATUS_LABEL: Record<string, string> = {
  live: 'Live now',
  scheduled: 'Scheduled',
  ended: 'Ended',
}

function statusClass(status: string): string {
  if (status === 'live') return 'bg-red-600 text-white hover:bg-red-600'
  if (status === 'scheduled')
    return 'bg-tint-butter text-warning hover:bg-tint-butter'
  return 'bg-muted text-muted-foreground hover:bg-muted'
}

export function LivePage() {
  const [tick, setTick] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [streamUrl, setStreamUrl] = useState('')
  const [startsAt, setStartsAt] = useState(defaultStart)
  const [description, setDescription] = useState('')

  const authUser = useAuthStore((s) => s.auth.user)
  const role = authUser?.role[0]
  const canManage = role === 'teacher' || role === 'admin' || role === 'owner'

  const sessions = useLive<LiveSession[]>(`/live?r=${tick}`, seedLive)
  const liveNow = sessions.filter((s) => s.status === 'live')
  const upcoming = sessions.filter((s) => s.status === 'scheduled')
  const ended = sessions.filter((s) => s.status === 'ended')

  function refresh() {
    setTick((t) => t + 1)
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim() || !streamUrl.trim()) {
      toast.error('Title and stream link are required')
      return
    }
    setBusy(true)
    try {
      const when = startsAt ? new Date(startsAt) : new Date()
      await apiPost<LiveSession>('/live', {
        title: title.trim(),
        subject: subject.trim() || undefined,
        streamUrl: streamUrl.trim(),
        startsAt: when.toISOString(),
        description: description.trim() || undefined,
        status: 'scheduled',
      })
      toast.success('Live class scheduled')
      setTitle('')
      setSubject('')
      setStreamUrl('')
      setDescription('')
      setStartsAt(defaultStart())
      setShowForm(false)
      refresh()
    } catch {
      toast.error('Could not schedule the live class')
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(
    session: LiveSession,
    status: LiveSession['status']
  ) {
    try {
      await apiPatch(`/live/${session.id}`, { status })
      toast.success(
        status === 'live'
          ? `"${session.title}" is live`
          : status === 'ended'
            ? `"${session.title}" ended`
            : 'Status updated'
      )
      refresh()
    } catch {
      toast.error('Could not update the live class')
    }
  }

  async function remove(session: LiveSession) {
    try {
      await apiDelete(`/live/${session.id}`)
      toast.success('Live class removed')
      refresh()
    } catch {
      toast.error('Could not remove the live class')
    }
  }

  function copyLink(url: string) {
    navigator.clipboard
      ?.writeText(url)
      .then(() => toast.success('Stream link copied'))
      .catch(() => toast.error('Could not copy the link'))
  }

  function renderSession(session: LiveSession, featured = false) {
    return (
      <Card
        key={session.id}
        className={featured ? 'overflow-hidden' : undefined}
      >
        <CardHeader className='flex flex-row flex-wrap items-start justify-between gap-2 space-y-0'>
          <div className='min-w-0'>
            <div className='flex flex-wrap items-center gap-2'>
              <Badge className={statusClass(session.status)}>
                {session.status === 'live' && (
                  <span className='me-1 inline-block size-1.5 animate-pulse rounded-full bg-white' />
                )}
                {STATUS_LABEL[session.status] ?? session.status}
              </Badge>
              {session.subject && (
                <span className='text-xs text-muted-foreground'>
                  {session.subject}
                </span>
              )}
            </div>
            <CardTitle className='mt-2 text-base sm:text-lg'>
              {session.title}
            </CardTitle>
            <p className='mt-1 text-sm text-muted-foreground'>
              {session.teacherName} · {formatWhen(session.startsAt)}
            </p>
          </div>
          <div className='flex flex-wrap gap-2'>
            <Button
              size='sm'
              variant='ghost'
              onClick={() => copyLink(session.streamUrl)}
            >
              <Copy className='me-1 size-4' /> Copy link
            </Button>
            <Button size='sm' variant='ghost' asChild>
              <a
                href={session.streamUrl}
                target='_blank'
                rel='noopener noreferrer'
              >
                <ExternalLink className='me-1 size-4' /> Open
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className='space-y-4'>
          <StreamPlayer url={session.streamUrl} title={session.title} />
          {session.description && (
            <p className='text-sm text-muted-foreground'>
              {session.description}
            </p>
          )}
          {canManage && (
            <div className='flex flex-wrap gap-2 border-t pt-3'>
              {session.status !== 'live' && (
                <Button
                  size='sm'
                  onClick={() => void changeStatus(session, 'live')}
                >
                  <Radio className='me-1 size-4' /> Go live
                </Button>
              )}
              {session.status === 'live' && (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => void changeStatus(session, 'ended')}
                >
                  End class
                </Button>
              )}
              {session.status === 'ended' && (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => void changeStatus(session, 'scheduled')}
                >
                  Reschedule
                </Button>
              )}
              <Button
                size='sm'
                variant='ghost'
                className='text-destructive'
                onClick={() => void remove(session)}
              >
                <Trash2 className='me-1 size-4' /> Delete
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <PageHero art='teaching'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              Live classes
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              Watch &amp; teach live
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Embedded live streams for every teacher and student — no extra app
              needed.
            </p>
          </div>
          {canManage && (
            <Button size='sm' onClick={() => setShowForm((v) => !v)}>
              <Plus className='me-1 size-4' />{' '}
              {showForm ? 'Close' : 'Schedule class'}
            </Button>
          )}
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {canManage && showForm && (
          <form
            onSubmit={handleCreate}
            className='space-y-4 rounded-2xl border bg-card p-4 sm:p-5'
          >
            <div>
              <h2 className='font-semibold'>New live class</h2>
              <p className='text-sm text-muted-foreground'>
                Paste a YouTube, Jitsi, Twitch or direct video link (mp4/webm).
              </p>
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <label className='space-y-1.5 text-sm'>
                <span className='font-medium'>Title</span>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder='e.g. Fractions revision'
                  required
                />
              </label>
              <label className='space-y-1.5 text-sm'>
                <span className='font-medium'>Subject (optional)</span>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder='e.g. Mathematics · Grade 6'
                />
              </label>
              <label className='space-y-1.5 text-sm sm:col-span-2'>
                <span className='font-medium'>Stream link</span>
                <Input
                  type='url'
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder='https://www.youtube.com/watch?v=… or https://meet.jit.si/…'
                  required
                />
              </label>
              <label className='space-y-1.5 text-sm'>
                <span className='font-medium'>Starts at</span>
                <Input
                  type='datetime-local'
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </label>
              <label className='space-y-1.5 text-sm sm:col-span-2'>
                <span className='font-medium'>Description (optional)</span>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder='What will this class cover?'
                />
              </label>
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                <Video className='me-1 size-4' />
                {busy ? 'Saving…' : 'Schedule live class'}
              </Button>
              <Button
                type='button'
                variant='outline'
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {liveNow.length > 0 && (
          <section className='space-y-4'>
            <h2 className='text-lg font-semibold'>Live now</h2>
            {liveNow.map((session) => renderSession(session, true))}
          </section>
        )}

        <section className='space-y-4'>
          <h2 className='text-lg font-semibold'>Upcoming</h2>
          {upcoming.length === 0 ? (
            <div className='rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground'>
              No upcoming live classes yet.
            </div>
          ) : (
            upcoming.map((session) => renderSession(session))
          )}
        </section>

        {ended.length > 0 && (
          <section className='space-y-4'>
            <h2 className='text-lg font-semibold'>Past broadcasts</h2>
            {ended.map((session) => renderSession(session))}
          </section>
        )}
      </main>
    </>
  )
}
