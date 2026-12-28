import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

export function RealBookingsDashboard({
  name,
  title,
}: {
  name: string
  title: string
}) {
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetchMyBookings().then(({ bookings: rows, error: err }) => {
      setBookings(rows)
      setError(err)
    })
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
            {title}, {name}
          </h1>
          <p className='text-sm text-muted-foreground'>
            Real bookings from your Abqi account. Nothing here is sample data.
          </p>
        </div>
        {error && (
          <p className='rounded-lg border border-destructive/30 p-3 text-sm'>
            Could not load bookings: {error}
          </p>
        )}
        {bookings === null ? (
          <Skeleton className='h-40 w-full' />
        ) : (
          <>
            <div className='grid gap-4 sm:grid-cols-3'>
              <Card>
                <CardHeader>
                  <CardTitle className='text-sm'>Upcoming / open</CardTitle>
                </CardHeader>
                <CardContent className='text-3xl font-semibold'>
                  {upcoming.length}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className='text-sm'>Completed lessons</CardTitle>
                </CardHeader>
                <CardContent className='text-3xl font-semibold'>
                  {completed.length}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className='text-sm'>All bookings</CardTitle>
                </CardHeader>
                <CardContent className='text-3xl font-semibold'>
                  {bookings.length}
                </CardContent>
              </Card>
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Your bookings</CardTitle>
              </CardHeader>
              <CardContent className='space-y-3 text-sm'>
                {bookings.length === 0 ? (
                  <>
                    <p className='text-muted-foreground'>
                      No bookings yet. When a lesson is requested or assigned
                      to you, it will appear here.
                    </p>
                    <Button asChild>
                      <Link to='/teachers'>Find a teacher</Link>
                    </Button>
                  </>
                ) : (
                  bookings.slice(0, 10).map((b) => (
                    <div
                      key={b.id}
                      className='flex flex-wrap justify-between gap-2 border-b pb-2 last:border-0'
                    >
                      <span>
                        {b.subject} · {b.teacherName} · {b.childName}
                      </span>
                      <span className='text-muted-foreground'>
                        {b.date} {b.time} · {b.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </>
        )}
      </Main>
    </>
  )
}
