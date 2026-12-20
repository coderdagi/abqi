import { useMemo, useState } from 'react'
import { Clock3, Inbox, MapPin, Video } from 'lucide-react'
import { toast } from 'sonner'
import {
  useRequestsStore,
  hydrateRequestsFromApi,
  type LessonRequest,
} from '@/stores/requests-store'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHero } from '@/components/dashboard/page-hero'

function when(r: LessonRequest) {
  const d = new Date(`${r.date}T00:00:00`)
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function timeLeft(r: LessonRequest) {
  const created = new Date(r.createdAt).getTime()
  const hrs = Math.max(0, 24 - Math.round((Date.now() - created) / 3_600_000))
  return hrs > 0 ? `${hrs}h left` : 'due now'
}

function RequestCard({
  request,
  onAccept,
  onDecline,
}: {
  request: LessonRequest
  onAccept: () => void
  onDecline: () => void
}) {
  const pending = request.status === 'pending'
  return (
    <Card>
      <CardContent className='space-y-3 p-5'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div>
            <p className='font-semibold'>{request.learnerName}</p>
            <p className='text-sm text-muted-foreground'>{request.subject}</p>
          </div>
          <Badge
            variant='outline'
            className={cn(
              'font-medium',
              request.status === 'pending' && 'bg-tint-butter text-warning',
              request.status === 'accepted' && 'bg-tint-mint text-success',
              request.status === 'declined' && 'bg-muted text-muted-foreground'
            )}
          >
            {request.status === 'pending'
              ? timeLeft(request)
              : request.status === 'accepted'
                ? 'Accepted'
                : 'Declined'}
          </Badge>
        </div>

        <div className='flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground'>
          <span className='flex items-center gap-1'>
            <Clock3 className='size-4' /> {when(request)} · {request.startTime}–
            {request.endTime}
          </span>
          <span className='flex items-center gap-1'>
            <MapPin className='size-4' /> {request.area}
          </span>
          <span className='flex items-center gap-1'>
            <Video className='size-4' />{' '}
            {request.format === 'online' ? 'Online' : 'In person'}
          </span>
        </div>

        {request.note && (
          <p className='rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground'>
            {request.note}
          </p>
        )}

        <div className='flex flex-wrap gap-2'>
          {pending ? (
            <>
              <Button onClick={onAccept}>Accept</Button>
              <Button variant='outline' onClick={onDecline}>
                Decline
              </Button>
            </>
          ) : request.status === 'accepted' ? (
            <Button
              variant='outline'
              onClick={() => toast.success('Message sent (preview)')}
            >
              Message learner
            </Button>
          ) : (
            <span className='text-sm text-muted-foreground'>
              You declined this request.
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export function RequestsPage() {
  const requests = useRequestsStore((s) => s.requests)
  const setStatus = useRequestsStore((s) => s.setStatus)

  // Pull server-side requests on first mount (no-op when offline).
  hydrateRequestsFromApi()
  const [tab, setTab] = useState('pending')

  const counts = useMemo(
    () => ({
      pending: requests.filter((r) => r.status === 'pending').length,
      accepted: requests.filter((r) => r.status === 'accepted').length,
      declined: requests.filter((r) => r.status === 'declined').length,
      all: requests.length,
    }),
    [requests]
  )

  const list = (status: 'pending' | 'accepted' | 'declined' | 'all') =>
    status === 'all' ? requests : requests.filter((r) => r.status === status)

  function handleAccept(r: LessonRequest) {
    setStatus(r.id, 'accepted')
    toast.success(`Request from ${r.learnerName} accepted (preview)`)
  }

  function handleDecline(r: LessonRequest) {
    setStatus(r.id, 'declined')
    toast.success(`Request from ${r.learnerName} declined (preview)`)
  }

  return (
    <>
      <PageHero art='teaching'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Teaching
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Lesson requests
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Accept or decline before the timer runs out — replies are expected
          within 24h.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value='pending'>
              Pending ({counts.pending})
            </TabsTrigger>
            <TabsTrigger value='accepted'>
              Accepted ({counts.accepted})
            </TabsTrigger>
            <TabsTrigger value='declined'>
              Declined ({counts.declined})
            </TabsTrigger>
            <TabsTrigger value='all'>All ({counts.all})</TabsTrigger>
          </TabsList>

          {(['pending', 'accepted', 'declined', 'all'] as const).map((key) => (
            <TabsContent key={key} value={key} className='space-y-4'>
              {list(key).length === 0 ? (
                <div className='grid place-items-center rounded-2xl border border-dashed border-border py-12 text-center'>
                  <Inbox className='size-8 text-muted-foreground' />
                  <p className='mt-3 text-sm font-medium'>
                    No {key === 'all' ? '' : key} requests
                  </p>
                  <p className='mt-1 text-sm text-muted-foreground'>
                    New lesson requests from learners appear here.
                  </p>
                </div>
              ) : (
                list(key).map((r) => (
                  <RequestCard
                    key={r.id}
                    request={r}
                    onAccept={() => handleAccept(r)}
                    onDecline={() => handleDecline(r)}
                  />
                ))
              )}
            </TabsContent>
          ))}
        </Tabs>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
