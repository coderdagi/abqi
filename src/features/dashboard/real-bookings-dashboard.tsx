import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

export function RealBookingsDashboard({
  name,
  title,
}: {
  name: string
  title: string
}) {
  const { t } = useI18n()
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  function load() {
    setBookings(null)
    setError(null)
    fetchMyBookings().then(({ bookings: rows, error: err }) => {
      setBookings(rows)
      setError(err)
    })
  }

  useEffect(() => {
    let cancelled = false
    fetchMyBookings().then(({ bookings: rows, error: err }) => {
      if (cancelled) return
      setBookings(rows)
      setError(err)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const upcoming = (bookings ?? []).filter((b) =>
    ['requested', 'accepted', 'awaiting_verification', 'confirmed'].includes(
      b.status
    )
  )
  const completed = (bookings ?? []).filter((b) => b.status === 'completed')
  return (
    <>
      <Header />
      <Main className='space-y-4'>
        <div>
          <h1 className='text-2xl font-semibold'>
            {t('dash.welcome_name', { title, name })}
          </h1>
          <p className='text-sm text-muted-foreground'>{t('dash.real_sub')}</p>
        </div>
        {error && (
          <EmptyState
            tone='error'
            title={t('dash.load_error')}
            description={error}
            action={{ label: t('state.try_again'), onClick: load }}
            secondaryAction={{
              label: t('state.go_bookings'),
              to: '/bookings',
            }}
          />
        )}
        {bookings === null && !error ? (
          <LoadingState rows={2} />
        ) : bookings !== null ? (
          <>
            <div className='grid gap-4 sm:grid-cols-3'>
              <Card>
                <CardHeader>
                  <CardTitle className='text-sm'>
                    {t('dash.upcoming_open')}
                  </CardTitle>
                </CardHeader>
                <CardContent className='text-3xl font-semibold'>
                  {upcoming.length}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className='text-sm'>
                    {t('dash.completed_lessons')}
                  </CardTitle>
                </CardHeader>
                <CardContent className='text-3xl font-semibold'>
                  {completed.length}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className='text-sm'>
                    {t('dash.all_bookings')}
                  </CardTitle>
                </CardHeader>
                <CardContent className='text-3xl font-semibold'>
                  {bookings.length}
                </CardContent>
              </Card>
            </div>
            <Card>
              <CardHeader>
                <CardTitle>{t('dash.your_bookings')}</CardTitle>
              </CardHeader>
              <CardContent className='space-y-3 text-sm'>
                {bookings.length === 0 ? (
                  <EmptyState
                    title={t('easy.no_bookings')}
                    description={t('dash.no_bookings_next')}
                    action={{
                      label: t('state.find_teacher'),
                      to: '/teachers',
                    }}
                  />
                ) : (
                  <>
                    {bookings.slice(0, 10).map((b) => (
                      <div
                        key={b.id}
                        className='flex flex-wrap justify-between gap-2 border-b pb-2 last:border-0'
                      >
                        <span>
                          {b.subject} · {b.teacherName} · {b.childName}
                        </span>
                        <span className='text-muted-foreground'>
                          {b.date} {b.time} · {t(`status.${b.status}`)}
                        </span>
                      </div>
                    ))}
                    <Button asChild variant='outline' className='min-h-11'>
                      <Link to='/bookings'>{t('state.go_bookings')}</Link>
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </>
        ) : null}
      </Main>
    </>
  )
}
