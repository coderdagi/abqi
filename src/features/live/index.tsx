import { useEffect, useState } from 'react'
import { Plus, Radio, Trash2, Video } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  createBroadcastRoom,
  deleteRoom,
  fetchBroadcastRooms,
  updateRoomStatus,
  type LiveRoom,
} from '@/lib/live-rooms'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { PageHero } from '@/components/dashboard/page-hero'
import { Link, useNavigate } from '@tanstack/react-router'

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
  const [rooms, setRooms] = useState<LiveRoom[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [startsAt, setStartsAt] = useState(defaultStart)
  const [description, setDescription] = useState('')
  const navigate = useNavigate()

  const authUser = useAuthStore((s) => s.auth.user)
  const role = authUser?.role[0]
  const isStaff = role === 'admin' || role === 'owner'
  const canManage = role === 'teacher' || isStaff
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setCurrentUserId(data.user?.id ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function load() {
    setStatus('loading')
    fetchBroadcastRooms().then((result) => {
      setRooms(result.rooms)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  useEffect(() => {
    let cancelled = false
    fetchBroadcastRooms().then((result) => {
      if (cancelled) return
      setRooms(result.rooms)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const liveNow = rooms.filter((r) => r.status === 'live')
  const upcoming = rooms.filter((r) => r.status === 'scheduled')
  const ended = rooms.filter((r) => r.status === 'ended')

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      toast.error('Title is required')
      return
    }
    setBusy(true)
    const when = startsAt ? new Date(startsAt) : new Date()
    const { error: createError } = await createBroadcastRoom({
      title: title.trim(),
      subject: subject.trim() || undefined,
      description: description.trim() || undefined,
      scheduledAt: when.toISOString(),
    })
    setBusy(false)
    if (createError) {
      toast.error(createError)
      return
    }
    toast.success('Live class scheduled')
    setTitle('')
    setSubject('')
    setDescription('')
    setStartsAt(defaultStart())
    setShowForm(false)
    load()
  }

  async function changeStatus(room: LiveRoom, next: LiveRoom['status']) {
    const { error: statusError } = await updateRoomStatus(room.id, next)
    if (statusError) {
      toast.error(statusError)
      return
    }
    toast.success(
      next === 'live'
        ? `"${room.title}" is live`
        : next === 'ended'
          ? `"${room.title}" ended`
          : 'Status updated'
    )
    load()
    if (next === 'live')
      navigate({
        to: '/video-class',
        search: { room: room.id, title: room.title, subject: room.subject, host: room.hostName, mode: 'send-only' },
      })
  }

  async function remove(room: LiveRoom) {
    const { error: deleteError } = await deleteRoom(room.id)
    if (deleteError) {
      toast.error(deleteError)
      return
    }
    toast.success('Live class removed')
    load()
  }

  function renderRoom(room: LiveRoom, featured = false) {
    const isHost = currentUserId !== null && (room.hostId === currentUserId || isStaff)
    return (
      <Card key={room.id} className={featured ? 'overflow-hidden' : undefined}>
        <CardHeader className='flex flex-row flex-wrap items-start justify-between gap-2 space-y-0'>
          <div className='min-w-0'>
            <div className='flex flex-wrap items-center gap-2'>
              <Badge className={statusClass(room.status)}>
                {room.status === 'live' && (
                  <span className='me-1 inline-block size-1.5 animate-pulse rounded-full bg-white' />
                )}
                {STATUS_LABEL[room.status] ?? room.status}
              </Badge>
              {room.subject && (
                <span className='text-xs text-muted-foreground'>{room.subject}</span>
              )}
            </div>
            <CardTitle className='mt-2 text-base sm:text-lg'>{room.title}</CardTitle>
            <p className='mt-1 text-sm text-muted-foreground'>
              {room.hostName} · {formatWhen(room.scheduledAt)}
            </p>
          </div>
        </CardHeader>
        <CardContent className='space-y-4'>
          {room.description && (
            <p className='text-sm text-muted-foreground'>{room.description}</p>
          )}
          <div className='flex flex-wrap gap-2'>
            {room.status === 'live' && (
              <Button size='sm' asChild>
                <Link
                  to='/video-class'
                  search={{
                    room: room.id,
                    title: room.title,
                    subject: room.subject,
                    host: room.hostName,
                    mode: isHost ? 'send-only' : 'recv-only',
                  }}
                >
                  <Video className='me-1 size-4' /> Join
                </Link>
              </Button>
            )}
            {canManage && isHost && room.status !== 'live' && (
              <Button size='sm' onClick={() => changeStatus(room, 'live')}>
                <Radio className='me-1 size-4' /> Go live
              </Button>
            )}
            {canManage && isHost && room.status === 'live' && (
              <Button size='sm' variant='outline' onClick={() => changeStatus(room, 'ended')}>
                End class
              </Button>
            )}
            {canManage && isHost && room.status === 'ended' && (
              <Button size='sm' variant='outline' onClick={() => changeStatus(room, 'scheduled')}>
                Reschedule
              </Button>
            )}
            {canManage && isHost && (
              <Button
                size='sm'
                variant='ghost'
                className='text-destructive'
                onClick={() => remove(room)}
              >
                <Trash2 className='me-1 size-4' /> Delete
              </Button>
            )}
          </div>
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
              Watch &amp; teach live, right here
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Video class opens on its own page, then Jitsi Meet in a new tab — no extra account.
            </p>
          </div>
          {canManage && (
            <Button size='sm' onClick={() => setShowForm((v) => !v)}>
              <Plus className='me-1 size-4' /> {showForm ? 'Close' : 'Schedule class'}
            </Button>
          )}
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>Could not load live classes</p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {canManage && showForm && (
          <form
            onSubmit={handleCreate}
            className='space-y-4 rounded-2xl border bg-card p-4 sm:p-5'
          >
            <div>
              <h2 className='font-semibold'>New live class</h2>
              <p className='text-sm text-muted-foreground'>
                Students join from Live classes or My Lessons once you go live.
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
              <Button type='button' variant='outline' onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        {status === 'loading' && (
          <div className='space-y-4'>
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className='h-40 w-full rounded-2xl' />
            ))}
          </div>
        )}

        {status === 'ready' && (
          <>
            {liveNow.length > 0 && (
              <section className='space-y-4'>
                <h2 className='text-lg font-semibold'>Live now</h2>
                {liveNow.map((room) => renderRoom(room, true))}
              </section>
            )}

            <section className='space-y-4'>
              <h2 className='text-lg font-semibold'>Upcoming</h2>
              {upcoming.length === 0 ? (
                <div className='rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground'>
                  No upcoming live classes yet.
                </div>
              ) : (
                upcoming.map((room) => renderRoom(room))
              )}
            </section>

            {ended.length > 0 && (
              <section className='space-y-4'>
                <h2 className='text-lg font-semibold'>Past broadcasts</h2>
                {ended.map((room) => renderRoom(room))}
              </section>
            )}
          </>
        )}
      </main>

    </>
  )
}
