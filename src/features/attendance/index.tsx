import { useEffect, useRef, useState } from 'react'
import { demoOnlyAction } from '@/lib/mutate'
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  QrCode,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  getCourses,
  getStudentsForCourse,
  markAttendance,
  updateAttendance,
  getAttendanceForCourse,
  getAttendanceStats,
  getTeacherIdForUser,
  type Attendance,
  type AttendanceStatus,
  type Child,
  type Course,
} from '@/lib/db'
import {
  closeCheckinSession,
  createCheckinSession,
  listSessionCheckins,
  type CheckinSession,
} from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PageHero } from '@/components/dashboard/page-hero'
import { QrCard } from '@/components/qr-card'

type AttendanceStats = ReturnType<typeof getAttendanceStats>

const STATUS_CONFIG: Record<
  AttendanceStatus,
  { label: string; className: string }
> = {
  present: { label: 'Present', className: 'bg-tint-mint text-success' },
  absent: { label: 'Absent', className: 'bg-muted text-muted-foreground' },
  late: { label: 'Late', className: 'bg-tint-butter text-warning' },
  excused: { label: 'Excused', className: 'bg-tint-lilac text-primary' },
}

const STATUS_KEYS = Object.keys(STATUS_CONFIG) as AttendanceStatus[]

function statusBadge(status: AttendanceStatus) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.present
  return <Badge className={cfg.className}>{cfg.label}</Badge>
}

function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function AttendancePage() {
  const { auth } = useAuthStore()
  const user = auth.user
  const role = (user?.role[0] ?? 'learner') as string
  const teacherId = user ? getTeacherIdForUser(user.email) : undefined

  const [tab, setTab] = useState<'mark' | 'history'>(
    role === 'teacher' ? 'mark' : 'history'
  )
  const [courseId, setCourseId] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({})

  const courses = getCourses()
  const myCourses =
    role === 'teacher' && teacherId
      ? courses.filter((c) => c.teacherId === teacherId)
      : courses
  const students: Child[] = courseId ? getStudentsForCourse(courseId) : []
  const records: Attendance[] = courseId ? getAttendanceForCourse(courseId) : []

  const today = new Date().toISOString().slice(0, 10)

  function handleMark(studentId: string, status: AttendanceStatus) {
    setMarks((prev) => ({ ...prev, [studentId]: status }))
  }

  function handleSave() {
    if (!courseId) return toast.error('Select a course first.')
    let saved = 0
    for (const student of students) {
      const status: AttendanceStatus = marks[student.id] ?? 'absent'
      const existing = records.find(
        (r) => r.studentId === student.id && r.date === date
      )
      if (existing) {
        updateAttendance(existing.id, status)
      } else {
        markAttendance({
          courseId,
          studentId: student.id,
          date,
          status,
          markedBy: teacherId ?? '',
        })
      }
      saved++
    }
    demoOnlyAction(
      `Attendance saved for ${saved} student${saved !== 1 ? 's' : ''}`
    )
  }

  const stats = courseId
    ? students.map((s) => ({ student: s, stats: getAttendanceStats(s.id) }))
    : []

  return (
    <>
      <PageHero art='family'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              Attendance
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              Class attendance
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Mark who attended each lesson and review attendance history.
            </p>
          </div>
          <div className='flex gap-2'>
            <Button
              size='sm'
              onClick={() => setTab('mark')}
              className={cn(
                tab === 'mark'
                  ? 'bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground'
                  : 'px-3 py-1.5 text-sm font-medium text-muted-foreground'
              )}
            >
              Mark attendance
            </Button>
            <Button
              size='sm'
              onClick={() => setTab('history')}
              className={cn(
                tab === 'history'
                  ? 'bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground'
                  : 'px-3 py-1.5 text-sm font-medium text-muted-foreground'
              )}
            >
              History
            </Button>
          </div>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {tab === 'mark' ? (
          <MarkTab
            role={role}
            courses={myCourses}
            courseId={courseId}
            setCourseId={setCourseId}
            date={date}
            setDate={setDate}
            students={students}
            marks={marks}
            setMarks={setMarks}
            handleMark={handleMark}
            handleSave={handleSave}
            today={today}
          />
        ) : (
          <HistoryTab students={students} records={records} stats={stats} />
        )}
        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Demo sample data — not your real figures yet
        </p>
      </main>
    </>
  )
}

/** Teacher-side per-lesson QR: students scan it and self check-in while it's open. */
function CheckinQrPanel({
  courseName,
  date,
}: {
  courseName: string
  date: string
}) {
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState<CheckinSession | null>(null)
  const [creating, setCreating] = useState(false)
  const [checkedInCount, setCheckedInCount] = useState(0)
  // Tracks whether the dialog is still open across the async create call —
  // state alone isn't enough since a stale closure would still see `open`
  // as true even after the teacher dismissed the dialog mid-creation.
  const openRef = useRef(false)

  useEffect(() => {
    if (!open || !session) return
    let cancelled = false
    const refresh = () =>
      listSessionCheckins(session.id).then((rows) => {
        if (!cancelled) setCheckedInCount(rows.length)
      })
    refresh()
    const interval = setInterval(refresh, 4000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [open, session])

  async function handleOpen() {
    setOpen(true)
    openRef.current = true
    if (session) return
    setCreating(true)
    const created = await createCheckinSession(courseName, date)
    setCreating(false)
    if (!created) {
      toast.error('Could not create a check-in session.')
      setOpen(false)
      return
    }
    if (!openRef.current) {
      // The teacher dismissed the dialog before this finished — there's no
      // UI left to close it later, so close the session immediately instead
      // of leaving an orphaned open check-in session nobody can reach.
      void closeCheckinSession(created.id)
      return
    }
    setSession(created)
  }

  async function handleClose() {
    openRef.current = false
    if (session) await closeCheckinSession(session.id)
    setOpen(false)
    setSession(null)
    setCheckedInCount(0)
  }

  const checkinUrl = session
    ? `${window.location.origin}/checkin/${session.id}`
    : ''

  return (
    <>
      <Button type='button' variant='outline' onClick={handleOpen}>
        <QrCode className='size-4' /> Check-in QR
      </Button>

      <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>Lesson check-in QR</DialogTitle>
            <DialogDescription>
              Show this code to your class. Students scan it to mark themselves
              present for {courseName} on {date}.
            </DialogDescription>
          </DialogHeader>

          {creating || !session ? (
            <div className='py-8 text-center text-sm text-muted-foreground'>
              Creating session…
            </div>
          ) : (
            <div className='space-y-4'>
              <QrCard
                title='Scan to check in'
                description='Open while taking attendance — closes when you leave this dialog.'
                url={checkinUrl}
                fileName={`checkin-${courseName}-${date}.png`}
              />
              <div className='flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm'>
                <span className='inline-flex items-center gap-1.5 font-medium'>
                  <Users className='size-4 text-brand' /> {checkedInCount}{' '}
                  checked in
                </span>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={handleClose}
                >
                  <X className='size-3.5' /> Close session
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function MarkTab({
  role,
  courses,
  courseId,
  setCourseId,
  date,
  setDate,
  students,
  marks,
  setMarks,
  handleMark,
  handleSave,
  today,
}: {
  role: string
  courses: Course[]
  courseId: string
  setCourseId: (v: string) => void
  date: string
  setDate: (v: string) => void
  students: Child[]
  marks: Record<string, AttendanceStatus>
  setMarks: (marks: Record<string, AttendanceStatus>) => void
  handleMark: (id: string, status: AttendanceStatus) => void
  handleSave: () => void
  today: string
}) {
  const selectedCourse = courses.find((c) => c.id === courseId)

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Mark attendance</CardTitle>
          <p className='text-sm text-muted-foreground'>
            Select a course and date, then mark each student — or let them self
            check in with a QR code.
          </p>
        </CardHeader>
        <CardContent className='space-y-4 p-4 sm:p-5'>
          <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium'>Course</label>
              <select
                className='block w-full rounded-xl border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none'
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value=''>Select a course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className='flex items-end space-y-1.5'>
              <label className='text-sm font-medium'>Date</label>
              <input
                type='date'
                className='rounded-xl border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none'
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className='flex flex-wrap items-end gap-2'>
              {role === 'teacher' && selectedCourse && (
                <CheckinQrPanel courseName={selectedCourse.name} date={date} />
              )}
              {courseId && students.length > 0 && (
                <Button
                  onClick={handleSave}
                  className='w-full sm:w-auto'
                  disabled={Object.keys(marks).length !== students.length}
                >
                  <CheckCircle2 className='me-1.5 size-4' /> Save attendance
                </Button>
              )}
            </div>
          </div>

          {courseId && students.length === 0 && (
            <div className='rounded-xl border bg-muted/50 p-6 text-center text-sm text-muted-foreground'>
              No enrolled students found for this course.
            </div>
          )}

          {courseId && students.length > 0 && (
            <div className='overflow-x-auto rounded-xl border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className='w-48'>Student</TableHead>
                    <TableHead className='w-20 text-center'>Grade</TableHead>
                    {STATUS_KEYS.map((status) => (
                      <TableHead key={status} className='text-center'>
                        <button
                          type='button'
                          onClick={() => {
                            setMarks(
                              students.reduce<Record<string, AttendanceStatus>>(
                                (acc, s) => ({ ...acc, [s.id]: status }),
                                {}
                              )
                            )
                          }}
                          className='flex items-center justify-center gap-1 text-xs font-medium hover:underline'
                        >
                          <span
                            className={`text-xs ${STATUS_CONFIG[status].className.split(' ')[0]}`}
                          >
                            {STATUS_CONFIG[status].label.slice(0, 1)}
                          </span>
                        </button>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => (
                    <TableRow key={student.id} className='border-b'>
                      <TableCell className='font-medium'>
                        {student.name}
                      </TableCell>
                      <TableCell className='text-center text-muted-foreground'>
                        {student.grade}
                      </TableCell>
                      {STATUS_KEYS.map((status) => (
                        <TableCell key={status} className='text-center'>
                          <button
                            type='button'
                            onClick={() => handleMark(student.id, status)}
                            className={cn(
                              'flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-sm transition-colors',
                              marks[student.id] === status
                                ? 'bg-primary text-primary-foreground ring-2 ring-primary'
                                : 'text-muted-foreground hover:bg-muted'
                            )}
                          >
                            <span
                              className={`font-medium ${marks[student.id] === status ? 'text-primary' : ''}`}
                            >
                              {STATUS_CONFIG[status].label.slice(0, 1)}
                            </span>
                          </button>
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className='mt-4 rounded-xl border bg-teal/5 p-4'>
        <p className='font-medium'>Quick marking</p>
        <p className='mt-1 text-sm text-muted-foreground'>
          Click a column header to mark all students with that status, then
          adjust individually.
        </p>
        <Button
          variant='outline'
          size='sm'
          className='mt-3'
          onClick={() => setMarks({})}
        >
          Clear selections
        </Button>
      </div>
    </>
  )
}

function HistoryTab({
  students,
  records,
  stats,
}: {
  students: Child[]
  records: Attendance[]
  stats: { student: Child; stats: AttendanceStats }[]
}) {
  return (
    <>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {students.map((student) => {
          const s = stats.find((x) => x.student.id === student.id)?.stats ?? {
            present: 0,
            absent: 0,
            late: 0,
            excused: 0,
            total: 0,
            rate: 0,
          }
          return (
            <Card key={student.id}>
              <CardContent className='p-5'>
                <div className='flex items-center justify-between'>
                  <div>
                    <p className='text-sm font-medium'>{student.name}</p>
                    <p className='text-xs text-muted-foreground'>
                      {student.grade}
                    </p>
                  </div>
                  <div className='text-right'>
                    <p className='font-semibold'>{s.rate}%</p>
                    <p className='text-xs text-muted-foreground'>attendance</p>
                  </div>
                </div>
                <div className='mt-4 flex items-center gap-2 text-xs'>
                  <span
                    className={`flex items-center gap-1 ${STATUS_CONFIG.present.className}`}
                  >
                    <CheckCircle2 className='size-3' /> {s.present}
                  </span>
                  <span
                    className={`flex items-center gap-1 ${STATUS_CONFIG.absent.className}`}
                  >
                    <AlertTriangle className='size-3' /> {s.absent}
                  </span>
                  <span
                    className={`flex items-center gap-1 ${STATUS_CONFIG.late.className}`}
                  >
                    <Clock className='size-3' /> {s.late}
                  </span>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Attendance history</CardTitle>
          <p className='text-sm text-muted-foreground'>
            All marked records for the selected course.
          </p>
        </CardHeader>
        <CardContent>
          <div className='overflow-x-auto'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className='text-center'>Status</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record) => {
                  const student = students.find(
                    (s) => s.id === record.studentId
                  )
                  return (
                    <TableRow key={record.id}>
                      <TableCell className='font-medium'>
                        {student?.name ?? record.studentId}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {record.date}
                      </TableCell>
                      <TableCell className='text-center'>
                        {statusBadge(record.status)}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {record.note ?? '—'}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          {records.length === 0 && (
            <div className='rounded-xl border bg-muted/50 p-8 text-center text-sm text-muted-foreground'>
              No attendance records yet.
            </div>
          )}
        </CardContent>
      </Card>
    </>
  )
}
