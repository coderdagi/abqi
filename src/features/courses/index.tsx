import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  GraduationCap,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { fetchMyChildren, type Child } from '@/lib/children'
import {
  cancelEnrollment,
  createCourse,
  deleteCourse,
  enrolInCourse,
  fetchCourses,
  fetchEnrollments,
  fetchManageableCourses,
  setCourseStatus,
  submitCoursePayment,
  updateCourse,
  type Course,
  type CourseFormat,
  type CourseInput,
  type CourseStatus,
  type Enrollment,
} from '@/lib/courses'
import { useI18n } from '@/lib/i18n'
import { paymentMethods, paymentsConfigured } from '@/lib/payment-config'
import { areas, subjects } from '@/lib/reference-data'
import { supabase } from '@/lib/supabase'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

const selectClass =
  'min-h-11 w-full rounded-md border bg-background px-3 text-sm'

function statusLabel(status: Enrollment['status'], t: (k: string) => string) {
  switch (status) {
    case 'awaiting_payment':
      return t('course.to_pay')
    case 'pending_verification':
      return t('course.checking')
    case 'enrolled':
      return t('course.enrolled')
    case 'rejected':
      return t('course.rejected')
    case 'cancelled':
      return t('course.cancelled')
  }
}

function PaymentBox({
  enrollment,
  onDone,
}: {
  enrollment: Enrollment
  onDone: () => void
}) {
  const { t } = useI18n()
  const [reference, setReference] = useState('')
  const [method, setMethod] = useState<'telebirr' | 'cbe'>(
    paymentMethods[0]?.id ?? 'telebirr'
  )
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')

  async function copy(account: string) {
    try {
      await navigator.clipboard.writeText(account)
      setCopied(account)
    } catch {
      toast.error('Copy failed — long-press the number to copy it.')
    }
  }

  async function send() {
    if (reference.trim().length < 4) {
      toast.error(t('course.reference'))
      return
    }
    setBusy(true)
    const { error } = await submitCoursePayment(
      enrollment.id,
      reference,
      method
    )
    setBusy(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(t('course.checking'))
    onDone()
  }

  if (!paymentsConfigured) {
    return (
      <p className='text-sm text-destructive'>
        Payments are not configured yet — call 0995270894 before paying.
      </p>
    )
  }
  return (
    <div className='space-y-3 rounded-xl border bg-muted/40 p-3 text-sm'>
      <p className='text-muted-foreground'>{t('course.pay_hint')}</p>
      <p className='text-2xl font-semibold'>
        ETB {enrollment.priceEtb.toLocaleString()}
      </p>
      {enrollment.paymentRejectReason && (
        <p className='text-destructive'>{enrollment.paymentRejectReason}</p>
      )}
      {paymentMethods.map((m) => (
        <div
          key={m.id}
          className='flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3'
        >
          <div className='min-w-0'>
            <p className='text-xs text-muted-foreground'>
              {m.label}
              {m.accountName ? ` · ${m.accountName}` : ''}
            </p>
            <p className='truncate text-lg font-semibold tracking-wide'>
              {m.account}
            </p>
          </div>
          <Button
            type='button'
            variant='outline'
            className='min-h-11 shrink-0'
            onClick={() => void copy(m.account)}
          >
            {copied === m.account ? (
              <Check className='me-1 size-4' />
            ) : (
              <Copy className='me-1 size-4' />
            )}
            {t('phase2.copy_account')}
          </Button>
        </div>
      ))}
      {paymentMethods.length > 1 && (
        <div className='flex gap-2'>
          {paymentMethods.map((m) => (
            <Button
              key={m.id}
              size='sm'
              className='min-h-11'
              aria-pressed={method === m.id}
              variant={method === m.id ? 'default' : 'outline'}
              onClick={() => setMethod(m.id)}
            >
              {m.label}
            </Button>
          ))}
        </div>
      )}
      <div className='space-y-1.5'>
        <Label htmlFor={`course-ref-${enrollment.id}`}>
          {t('course.reference')}
        </Label>
        <Input
          id={`course-ref-${enrollment.id}`}
          className='min-h-11'
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder={t('phase2.reference_example')}
          autoComplete='off'
        />
      </div>
      <Button
        className='min-h-11 w-full sm:w-auto'
        disabled={busy}
        onClick={send}
      >
        {t('course.send_reference')}
      </Button>
    </div>
  )
}

function CourseCard({
  course,
  canEnrol,
  children,
  onEnrolled,
}: {
  course: Course
  canEnrol: boolean
  children: Child[]
  onEnrolled: () => void
}) {
  const { t } = useI18n()
  const role = useAuthStore((s) => s.auth.user?.role?.[0] ?? '')
  const [childId, setChildId] = useState('')
  const [busy, setBusy] = useState(false)
  const formatLabel =
    course.format === 'online'
      ? t('course.online')
      : course.format === 'in-person'
        ? t('course.in_person')
        : t('course.both')

  async function enrol() {
    if (role === 'parent' && !childId) {
      toast.error(t('course.choose_child'))
      return
    }
    setBusy(true)
    const { enrollment, error } = await enrolInCourse(
      course.id,
      role === 'parent' ? childId : null
    )
    setBusy(false)
    if (error || !enrollment) {
      toast.error(error ?? 'Could not enrol.')
      return
    }
    toast.success(
      enrollment.status === 'enrolled'
        ? t('course.enrolled')
        : t('course.to_pay')
    )
    onEnrolled()
  }

  return (
    <article className='overflow-hidden rounded-xl border bg-card'>
      <img src={course.banner} alt='' className='h-36 w-full object-cover' />
      <div className='space-y-2 p-4'>
        <p className='text-lg font-bold text-primary'>
          {course.priceEtb > 0
            ? `ETB ${course.priceEtb.toLocaleString()}`
            : t('course.free')}
        </p>
        <h2 className='font-semibold'>{course.title}</h2>
        {course.description && (
          <p className='line-clamp-3 text-sm text-muted-foreground'>
            {course.description}
          </p>
        )}
        <p className='flex flex-wrap gap-2 text-sm text-muted-foreground'>
          <Badge variant='secondary'>{course.subject}</Badge>
          {course.level && <Badge variant='outline'>{course.level}</Badge>}
          <span className='inline-flex items-center gap-1'>
            <Video className='size-4' /> {formatLabel}
          </span>
          {course.area && (
            <span className='inline-flex items-center gap-1'>
              <MapPin className='size-4' /> {course.area}
            </span>
          )}
          {course.lessonsCount && (
            <span className='inline-flex items-center gap-1'>
              <BookOpen className='size-4' /> {course.lessonsCount}{' '}
              {t('course.lessons_count')}
            </span>
          )}
          {course.capacity && (
            <span className='inline-flex items-center gap-1'>
              <Users className='size-4' /> {course.capacity} {t('course.seats')}
            </span>
          )}
          {course.startsOn && <span>{course.startsOn}</span>}
        </p>
        <p className='flex items-center gap-2 text-sm'>
          <Avatar className='size-7'>
            {course.teacherAvatar ? (
              <AvatarImage
                src={course.teacherAvatar}
                alt={course.teacherName}
              />
            ) : null}
            <AvatarFallback>
              {course.teacherName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {course.teacherName}
          <ShieldCheck
            className='size-4 text-teal'
            aria-label='Verified teacher'
          />
        </p>
        {canEnrol && (
          <div className='space-y-2 pt-1'>
            {role === 'parent' && (
              <select
                aria-label={t('course.choose_child')}
                className={selectClass}
                value={childId}
                onChange={(e) => setChildId(e.target.value)}
              >
                <option value=''>{t('course.choose_child')}</option>
                {children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name}
                    {child.grade ? ` · ${child.grade}` : ''}
                  </option>
                ))}
              </select>
            )}
            <Button className='min-h-11 w-full' disabled={busy} onClick={enrol}>
              {t('course.enrol')}
            </Button>
          </div>
        )}
      </div>
    </article>
  )
}

const emptyInput: CourseInput = {
  title: '',
  subject: 'Mathematics',
  description: '',
  level: '',
  format: 'online',
  area: '',
  priceEtb: 0,
  lessonsCount: null,
  startsOn: null,
  capacity: null,
  status: 'draft',
}

function ManageCourses({
  courses,
  enrollments,
  onDone,
}: {
  courses: Course[]
  enrollments: Enrollment[]
  onDone: () => void
}) {
  const { t } = useI18n()
  const [editing, setEditing] = useState<Course | 'new' | null>(null)
  const [form, setForm] = useState<CourseInput>(emptyInput)
  const [busy, setBusy] = useState(false)

  function startEdit(course: Course | 'new') {
    setEditing(course)
    setForm(
      course === 'new'
        ? emptyInput
        : {
            title: course.title,
            subject: course.subject,
            description: course.description,
            level: course.level,
            format: course.format,
            area: course.area,
            priceEtb: course.priceEtb,
            lessonsCount: course.lessonsCount,
            startsOn: course.startsOn,
            capacity: course.capacity,
            status: course.status,
          }
    )
  }

  async function save() {
    if (form.title.trim().length < 3) {
      toast.error(t('course.title'))
      return
    }
    setBusy(true)
    const { error } =
      editing === 'new'
        ? await createCourse(form)
        : await updateCourse((editing as Course).id, form)
    setBusy(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(t('course.save'))
    setEditing(null)
    onDone()
  }

  async function act(fn: () => Promise<{ error: string | null }>) {
    const { error } = await fn()
    if (error) toast.error(error)
    else onDone()
  }

  const studentsFor = (courseId: string) =>
    enrollments.filter(
      (e) => e.courseId === courseId && e.status !== 'cancelled'
    )

  return (
    <section className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h2 className='text-xl font-semibold'>{t('course.my_courses')}</h2>
        {!editing && (
          <Button className='min-h-11' onClick={() => startEdit('new')}>
            {t('course.create')}
          </Button>
        )}
      </div>
      <p className='text-sm text-muted-foreground'>
        {t('course.publish_note')}
      </p>

      {editing && (
        <div className='space-y-3 rounded-xl border bg-card p-4'>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5 sm:col-span-2'>
              <Label htmlFor='course-title'>{t('course.title')}</Label>
              <Input
                id='course-title'
                className='min-h-11'
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-subject'>{t('course.subject')}</Label>
              <select
                id='course-subject'
                className={selectClass}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              >
                {subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-level'>{t('course.level')}</Label>
              <Input
                id='course-level'
                className='min-h-11'
                value={form.level}
                onChange={(e) => setForm({ ...form, level: e.target.value })}
                placeholder='Grade 9'
              />
            </div>
            <div className='space-y-1.5 sm:col-span-2'>
              <Label htmlFor='course-desc'>{t('course.description')}</Label>
              <Textarea
                id='course-desc'
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                rows={3}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-format'>{t('course.format')}</Label>
              <select
                id='course-format'
                className={selectClass}
                value={form.format}
                onChange={(e) =>
                  setForm({ ...form, format: e.target.value as CourseFormat })
                }
              >
                <option value='online'>{t('course.online')}</option>
                <option value='in-person'>{t('course.in_person')}</option>
                <option value='both'>{t('course.both')}</option>
              </select>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-area'>{t('course.area')}</Label>
              <select
                id='course-area'
                className={selectClass}
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
              >
                <option value=''>—</option>
                {areas.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-price'>{t('course.price')}</Label>
              <Input
                id='course-price'
                type='number'
                min={0}
                className='min-h-11'
                value={form.priceEtb}
                onChange={(e) =>
                  setForm({
                    ...form,
                    priceEtb: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-lessons'>{t('course.lessons')}</Label>
              <Input
                id='course-lessons'
                type='number'
                min={1}
                className='min-h-11'
                value={form.lessonsCount ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    lessonsCount: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-starts'>{t('course.starts')}</Label>
              <Input
                id='course-starts'
                type='date'
                className='min-h-11'
                value={form.startsOn ?? ''}
                onChange={(e) =>
                  setForm({ ...form, startsOn: e.target.value || null })
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-capacity'>{t('course.capacity')}</Label>
              <Input
                id='course-capacity'
                type='number'
                min={1}
                className='min-h-11'
                value={form.capacity ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    capacity: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='course-status'>{t('course.status')}</Label>
              <select
                id='course-status'
                className={selectClass}
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as CourseStatus })
                }
              >
                <option value='draft'>{t('course.draft')}</option>
                <option value='active'>{t('course.active')}</option>
                <option value='paused'>{t('course.paused')}</option>
              </select>
            </div>
          </div>
          <div className='flex flex-wrap gap-2'>
            <Button className='min-h-11' disabled={busy} onClick={save}>
              {t('course.save')}
            </Button>
            <Button
              variant='outline'
              className='min-h-11'
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {courses.length === 0 && !editing ? (
        <p className='text-sm text-muted-foreground'>{t('course.empty')}</p>
      ) : (
        <div className='space-y-3'>
          {courses.map((course) => {
            const students = studentsFor(course.id)
            return (
              <div
                key={course.id}
                className='space-y-2 rounded-xl border bg-card p-4'
              >
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div>
                    <p className='font-semibold'>{course.title}</p>
                    <p className='text-sm text-muted-foreground'>
                      {course.subject} ·{' '}
                      {course.priceEtb > 0
                        ? `ETB ${course.priceEtb.toLocaleString()}`
                        : t('course.free')}{' '}
                      · {t(`course.${course.status}`)}
                    </p>
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='min-h-11'
                      onClick={() => startEdit(course)}
                    >
                      {t('course.edit')}
                    </Button>
                    {course.status !== 'active' ? (
                      <Button
                        size='sm'
                        className='min-h-11'
                        onClick={() =>
                          act(() => setCourseStatus(course.id, 'active'))
                        }
                      >
                        {t('course.active')}
                      </Button>
                    ) : (
                      <Button
                        size='sm'
                        variant='outline'
                        className='min-h-11'
                        onClick={() =>
                          act(() => setCourseStatus(course.id, 'paused'))
                        }
                      >
                        {t('course.paused')}
                      </Button>
                    )}
                    <Button
                      size='sm'
                      variant='ghost'
                      className='min-h-11 text-destructive'
                      onClick={() => act(() => deleteCourse(course.id))}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                <p className='text-sm font-medium'>
                  {t('course.students')} (
                  {students.filter((s) => s.status === 'enrolled').length})
                </p>
                {students.length === 0 ? (
                  <p className='text-sm text-muted-foreground'>—</p>
                ) : (
                  <ul className='space-y-1 text-sm text-muted-foreground'>
                    {students.map((s) => (
                      <li key={s.id}>
                        {s.studentName} · {statusLabel(s.status, t)} · ETB{' '}
                        {s.priceEtb.toLocaleString()}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function CoursesPage() {
  const { t } = useI18n()
  const role = useAuthStore((s) => s.auth.user?.role?.[0] ?? '')
  const [courses, setCourses] = useState<Course[]>([])
  const [manageable, setManageable] = useState<Course[]>([])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [children, setChildren] = useState<Child[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [browse, mine, enrols] = await Promise.all([
      fetchCourses(),
      role === 'teacher'
        ? fetchManageableCourses()
        : Promise.resolve({ courses: [] as Course[], error: null }),
      fetchEnrollments(),
    ])
    setCourses(browse.courses)
    setManageable(
      myId ? mine.courses.filter((c) => c.teacherId === myId) : mine.courses
    )
    setEnrollments(enrols.enrollments)
    setError(browse.error ?? enrols.error)
    setStatus(browse.error || enrols.error ? 'error' : 'ready')
  }, [role, myId])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyId(data.user?.id ?? null))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount, same pattern as other data pages
    void load()
  }, [load])

  useEffect(() => {
    if (role === 'parent') {
      fetchMyChildren().then(({ children: rows }) => setChildren(rows))
    }
  }, [role])

  const filtered = useMemo(
    () =>
      courses.filter((course) => {
        const q = query.trim().toLowerCase()
        if (
          q &&
          !`${course.title} ${course.subject} ${course.description} ${course.teacherName}`
            .toLowerCase()
            .includes(q)
        )
          return false
        if (subject && course.subject !== subject) return false
        return true
      }),
    [courses, query, subject]
  )

  const myEnrollments = enrollments.filter(
    (e) => e.learnerId === myId && e.status !== 'cancelled'
  )
  const canEnrol = role === 'learner' || role === 'parent'

  return (
    <>
      <Header />
      <Main className='space-y-6 pb-28 sm:pb-8'>
        <header className='space-y-1'>
          <h1 className='flex items-center gap-2 text-2xl font-semibold'>
            <GraduationCap className='size-6' /> {t('nav.courses')}
          </h1>
          <p className='max-w-2xl text-sm text-muted-foreground'>
            {t('course.subtitle')}
          </p>
        </header>

        {status === 'error' && (
          <EmptyState
            tone='error'
            title={t('course.empty')}
            description={error ?? ''}
            action={{ label: 'Try again', onClick: () => void load() }}
          />
        )}

        {myEnrollments.length > 0 && (
          <section className='space-y-3'>
            <h2 className='text-xl font-semibold'>
              {t('course.my_enrolments')}
            </h2>
            {myEnrollments.map((enrollment) => (
              <div
                key={enrollment.id}
                className='space-y-3 rounded-xl border bg-card p-4'
              >
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div>
                    <p className='font-semibold'>{enrollment.courseTitle}</p>
                    <p className='text-sm text-muted-foreground'>
                      {enrollment.studentName} · ETB{' '}
                      {enrollment.priceEtb.toLocaleString()}
                    </p>
                  </div>
                  <Badge
                    variant={
                      enrollment.status === 'enrolled' ? 'default' : 'secondary'
                    }
                  >
                    {statusLabel(enrollment.status, t)}
                  </Badge>
                </div>
                {(enrollment.status === 'awaiting_payment' ||
                  enrollment.status === 'rejected') && (
                  <PaymentBox
                    enrollment={enrollment}
                    onDone={() => void load()}
                  />
                )}
                {enrollment.status !== 'enrolled' && (
                  <Button
                    variant='ghost'
                    className='min-h-11 text-destructive'
                    onClick={async () => {
                      const { error: cancelError } = await cancelEnrollment(
                        enrollment.id
                      )
                      if (cancelError) toast.error(cancelError)
                      else void load()
                    }}
                  >
                    {t('course.cancel_enrol')}
                  </Button>
                )}
              </div>
            ))}
          </section>
        )}

        <section className='space-y-3'>
          <h2 className='text-xl font-semibold'>{t('course.browse')}</h2>
          <div className='grid gap-2 sm:grid-cols-3'>
            <label className='relative sm:col-span-2'>
              <Search className='absolute top-3.5 left-3 size-4 text-muted-foreground' />
              <Input
                className='min-h-11 pl-9'
                placeholder={t('course.browse')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label={t('course.subject')}
              className={selectClass}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              <option value=''>{t('course.subject')}</option>
              {subjects.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {status === 'loading' ? (
            <Skeleton className='h-48 w-full rounded-2xl' />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title={t('course.empty')}
              description={t('course.empty_desc')}
              action={{ label: t('state.find_teacher'), to: '/teachers' }}
            />
          ) : (
            <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
              {filtered.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  canEnrol={canEnrol && course.teacherId !== myId}
                  children={children}
                  onEnrolled={() => void load()}
                />
              ))}
            </div>
          )}
        </section>

        {role === 'teacher' && (
          <ManageCourses
            courses={manageable}
            enrollments={enrollments}
            onDone={() => void load()}
          />
        )}
      </Main>
    </>
  )
}
