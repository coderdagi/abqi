import { useEffect, useState } from 'react'
import { CheckCircle2, ClipboardCheck, QrCode, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import {
  checkInWithCode,
  confirmAttendance,
  createLessonCheckin,
  listAttendance,
  type AttendanceRow,
  type LessonCheckin,
} from '@/lib/attendance'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { HelpContact } from '@/components/help-contact'
import { QrCard } from '@/components/qr-card'

function StatusPill({ status }: { status: AttendanceRow['status'] }) {
  const label =
    status === 'confirmed'
      ? 'Present — confirmed'
      : status === 'rejected'
        ? 'Not confirmed'
        : 'Waiting for teacher'
  const cls =
    status === 'confirmed'
      ? 'bg-tint-mint text-success'
      : status === 'rejected'
        ? 'bg-destructive/10 text-destructive'
        : 'bg-tint-butter text-warning'
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}>
      {label}
    </span>
  )
}

export function AttendanceSections() {
  const role = useAuthStore((s) => s.auth.user?.role[0])
  const isTeacher = role === 'teacher' || role === 'admin' || role === 'owner'
  const [bookings, setBookings] = useState<Booking[]>([])
  const [rows, setRows] = useState<AttendanceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [openCheckin, setOpenCheckin] = useState<{
    booking: Booking
    checkin: LessonCheckin
  } | null>(null)

  function load() {
    Promise.all([fetchMyBookings(), listAttendance()]).then(([b, a]) => {
      setBookings(b.bookings)
      setRows(a.rows)
      setLoading(false)
    })
  }
  useEffect(load, [])

  const inPersonLessons = bookings.filter(
    (b) => b.format === 'In person' && b.status === 'confirmed'
  )
  const pending = rows.filter((r) => r.status === 'pending')

  async function openQr(booking: Booking) {
    setBusy(true)
    const { checkin, error } = await createLessonCheckin(booking.id)
    setBusy(false)
    if (error || !checkin) toast.error(error ?? 'Could not open check-in.')
    else setOpenCheckin({ booking, checkin })
  }

  async function submitCode() {
    if (code.trim().length !== 6) {
      toast.error('Enter the 6-digit code your teacher shows you.')
      return
    }
    setBusy(true)
    const { error } = await checkInWithCode(code)
    setBusy(false)
    if (error) toast.error(error)
    else {
      toast.success('Checked in. Your teacher will confirm your attendance.')
      setCode('')
      load()
    }
  }

  async function decide(row: AttendanceRow, confirm: boolean) {
    setBusy(true)
    const { error } = await confirmAttendance(row.checkinId, confirm)
    setBusy(false)
    if (error) toast.error(error)
    else {
      toast.success(confirm ? 'Attendance confirmed.' : 'Attendance not confirmed.')
      load()
    }
  }

  return (
    <>

        {isTeacher && (
          <Card>
            <CardHeader>
              <CardTitle>Teacher: open check-in for a lesson</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3'>
              {loading ? (
                <p className='text-sm text-muted-foreground'>Loading…</p>
              ) : inPersonLessons.length === 0 ? (
                <p className='text-sm text-muted-foreground'>
                  No confirmed in-person lessons yet. When a student books and
                  payment is approved, the lesson appears here.
                </p>
              ) : (
                inPersonLessons.map((b) => (
                  <div
                    key={b.id}
                    className='flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm'
                  >
                    <span>
                      <strong>{b.subject}</strong> · {b.childName} · {b.date}{' '}
                      {b.time}
                    </span>
                    <Button size='sm' disabled={busy} onClick={() => openQr(b)}>
                      <QrCode className='me-1 size-4' /> Show QR + code
                    </Button>
                  </div>
                ))
              )}

              {openCheckin && (
                <div className='space-y-3'>
                  <QrCard
                    title='Scan to check in'
                    description={`${openCheckin.booking.subject} · ${openCheckin.booking.childName}. Code works for 3 hours; opening again makes a new code.`}
                    url={`${window.location.origin}/checkin/${openCheckin.checkin.sessionId}?code=${openCheckin.checkin.code}`}
                    fileName={`checkin-${openCheckin.booking.subject}.png`}
                  />
                  <p className='text-center text-sm'>
                    Or enter this code:{' '}
                    <strong className='font-mono text-2xl tracking-[0.3em]'>
                      {openCheckin.checkin.code}
                    </strong>
                  </p>
                </div>
              )}

              {pending.length > 0 && (
                <div className='space-y-2'>
                  <h2 className='font-medium'>Waiting for your confirmation</h2>
                  {pending.map((r) => (
                    <div
                      key={r.checkinId}
                      className='flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm'
                    >
                      <span>
                        {r.childName} · {r.subject} · checked in{' '}
                        {new Date(r.checkedInAt).toLocaleTimeString()}
                      </span>
                      <span className='flex gap-2'>
                        <Button size='sm' disabled={busy} onClick={() => decide(r, true)}>
                          <CheckCircle2 className='me-1 size-4' /> Present
                        </Button>
                        <Button
                          size='sm'
                          variant='outline'
                          disabled={busy}
                          onClick={() => decide(r, false)}
                        >
                          <XCircle className='me-1 size-4' /> Not present
                        </Button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!isTeacher && (
          <Card>
            <CardHeader>
              <CardTitle>Student / parent: check in with code</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3'>
              <p className='text-sm text-muted-foreground'>
                Scan your teacher's QR code, or type the 6-digit code here.
                Your teacher then confirms you are present.
              </p>
              <div className='flex flex-col gap-2 sm:flex-row'>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode='numeric'
                  placeholder='6-digit code'
                  aria-label='6-digit check-in code'
                  className='font-mono text-lg tracking-[0.3em]'
                />
                <Button disabled={busy} onClick={submitCode}>
                  <ClipboardCheck className='me-1 size-4' /> I'm here — check me in
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>
              {role === 'parent'
                ? "Your child's attendance"
                : isTeacher
                  ? 'Attendance history'
                  : 'My attendance'}
            </CardTitle>
          </CardHeader>
          <CardContent className='space-y-2'>
            {loading ? (
              <p className='text-sm text-muted-foreground'>Loading…</p>
            ) : rows.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                No attendance yet. It appears here after check-in.
              </p>
            ) : (
              rows.map((r) => (
                <div
                  key={r.checkinId}
                  className='flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm'
                >
                  <span>
                    <strong>{r.childName}</strong> · {r.subject} ·{' '}
                    {r.bookingDate} · checked in{' '}
                    {new Date(r.checkedInAt).toLocaleString()}
                  </span>
                  <StatusPill status={r.status} />
                </div>
              ))
            )}
            <HelpContact className='justify-start' />
          </CardContent>
        </Card>
    </>
  )
}

export function AttendancePage() {
  return (
    <>
      <Header />
      <Main className='space-y-4'>
        <div>
          <h1 className='text-2xl font-semibold'>Attendance</h1>
          <p className='text-sm text-muted-foreground'>
            In-person lessons: teacher shows a QR code, student scans it or
            enters the 6-digit code, teacher confirms. Parents see the result
            here. Meeting address and location sharing are on the In-person
            page.
          </p>
        </div>
        <AttendanceSections />
      </Main>
    </>
  )
}
