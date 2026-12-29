import { useEffect, useState } from 'react'
import { CheckCircle2, Clock3, XCircle } from 'lucide-react'
import {
  checkInToSession,
  fetchCheckinSession,
  type CheckinSession,
} from '@/lib/supabase'
import { checkInWithCode } from '@/lib/attendance'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHero } from '@/components/dashboard/page-hero'

type State = 'loading' | 'ready' | 'missing' | 'checking' | 'done' | 'error'

/**
 * Student-facing lesson check-in page — what a scanned attendance QR code
 * opens. Lives under /_authenticated, so an unauthenticated scan bounces
 * through sign-in first and lands back here to complete the check-in.
 */
export function LessonCheckin({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<CheckinSession | null>(null)
  const [state, setState] = useState<State>('loading')
  const [message, setMessage] = useState<string | null>(null)
  const [code, setCode] = useState(
    () => new URLSearchParams(window.location.search).get('code') ?? ''
  )

  useEffect(() => {
    let cancelled = false
    fetchCheckinSession(sessionId).then((s) => {
      if (cancelled) return
      setSession(s)
      setState(s ? 'ready' : 'missing')
    })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  async function handleCheckIn() {
    setState('checking')
    // Booking lessons need the teacher's 6-digit code (in the QR link or
    // typed below); legacy generic sessions check in by link alone.
    const result = code.trim()
      ? await checkInWithCode(code, sessionId).then((r) => ({
          ok: !r.error,
          message: r.error ?? 'Waiting for your teacher to confirm.',
        }))
      : await checkInToSession(sessionId)
    if (result.ok) {
      setMessage(result.message ?? null)
      setState('done')
    } else {
      setMessage(result.message ?? 'Could not check you in.')
      setState('error')
    }
  }

  return (
    <>
      <PageHero art='family'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            Lesson check-in
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            Scan and go
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            Confirm you're here — your teacher then confirms your attendance.
          </p>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-xl space-y-6 p-4 sm:p-6 lg:p-8'>
        <Card>
          <CardHeader>
            <CardTitle>
              {state === 'loading' ? (
                <Skeleton className='h-6 w-40' />
              ) : session ? (
                session.title
              ) : (
                'Session not found'
              )}
            </CardTitle>
            {session && (
              <p className='text-sm text-muted-foreground'>
                {session.session_date}
                {!session.is_open && ' · closed'}
              </p>
            )}
          </CardHeader>
          <CardContent className='flex flex-col items-center gap-4 p-6 text-center'>
            {state === 'loading' && (
              <Skeleton className='size-16 rounded-full' />
            )}

            {state === 'missing' && (
              <>
                <XCircle className='size-12 text-muted-foreground' />
                <p className='text-sm text-muted-foreground'>
                  This check-in link looks invalid or has expired. Ask your
                  teacher to show the QR code again.
                </p>
              </>
            )}

            {(state === 'ready' || state === 'checking') && session && (
              <>
                {session.is_open ? (
                  <>
                    <Clock3 className='size-12 text-brand' />
                    <p className='text-sm text-muted-foreground'>
                      Tap below to mark yourself present for{' '}
                      <strong className='text-foreground'>
                        {session.title}
                      </strong>
                      .
                    </p>
                    <Input
                      value={code}
                      onChange={(e) =>
                        setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      inputMode='numeric'
                      placeholder='6-digit code from your teacher'
                      aria-label='6-digit check-in code'
                      className='text-center font-mono text-lg tracking-[0.3em]'
                    />
                    <Button
                      size='lg'
                      variant='brand'
                      onClick={handleCheckIn}
                      disabled={state === 'checking'}
                      className='w-full'
                    >
                      {state === 'checking'
                        ? 'Checking in…'
                        : "I'm here — check me in"}
                    </Button>
                  </>
                ) : (
                  <>
                    <XCircle className='size-12 text-muted-foreground' />
                    <p className='text-sm text-muted-foreground'>
                      This check-in session is closed. Let your teacher know
                      if you were marked absent by mistake.
                    </p>
                  </>
                )}
              </>
            )}

            {state === 'done' && (
              <>
                <CheckCircle2 className='size-12 text-success' />
                <p className='text-sm font-medium'>You're checked in.</p>
                {message && (
                  <p className='text-xs text-muted-foreground'>{message}</p>
                )}
              </>
            )}

            {state === 'error' && (
              <>
                <XCircle className='size-12 text-destructive' />
                <p className='text-sm text-muted-foreground'>{message}</p>
                <Button variant='outline' onClick={handleCheckIn}>
                  Try again
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  )
}
