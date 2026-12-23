import { useEffect, useMemo, useState } from 'react'
import { Link, getRouteApi } from '@tanstack/react-router'
import {
  ChevronDown,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Video,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useTeachersStore } from '@/stores/teachers-store'
import { useAuthStore } from '@/stores/auth-store'
import {
  allowedBookingAudiences,
  validateBookingConsent,
  type BookingAudience,
} from '@/lib/consent'
import { createBooking } from '@/lib/bookings'
import { fetchMyChildren, type Child } from '@/lib/children'
import { areas, subjects } from '@/lib/db'
import { fetchTeacherReviews, type Review } from '@/lib/reviews'
import { useI18n } from '@/lib/i18n'
import type { Teacher } from '@/lib/teachers'
import { blockUser, submitSafetyReport } from '@/lib/trust'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/dashboard/page-header'

type SortKey = 'rating' | 'price_low' | 'price_high'

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
}

function Stars({ value, reviews }: { value: number; reviews: number }) {
  const { t } = useI18n()
  if (reviews === 0) {
    return (
      <span className='rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground'>
        {t('phase3.new_teacher')}
      </span>
    )
  }
  return (
    <span className='flex items-center gap-1 text-sm font-medium'>
      <Star className='size-4 fill-warning text-warning' />
      {value.toFixed(1)}
    </span>
  )
}

function TeacherProfile({
  teacher,
  onOpenChange,
  startRequest = false,
  publicMode = false,
}: {
  teacher: Teacher
  onOpenChange: (open: boolean) => void
  startRequest?: boolean
  /** Public discovery: browsing is open, booking/contact require sign-in. */
  publicMode?: boolean
}) {
  const authUser = useAuthStore((state) => state.auth.user)
  const signedIn = Boolean(authUser)
  const audiences = allowedBookingAudiences(authUser?.role[0])
  const [audience, setAudience] = useState<BookingAudience>(
    audiences.includes('child') && !audiences.includes('self')
      ? 'child'
      : audiences[0] === 'child'
        ? 'child'
        : 'self'
  )
  const [parentalConsent, setParentalConsent] = useState(false)
  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewsStatus, setReviewsStatus] = useState<'loading' | 'ready'>(
    'loading'
  )
  useEffect(() => {
    let cancelled = false
    fetchTeacherReviews(teacher.id).then((result) => {
      if (cancelled) return
      setReviews(result.reviews)
      setReviewsStatus('ready')
    })
    return () => {
      cancelled = true
    }
  }, [teacher.id])
  const [showForm, setShowForm] = useState(startRequest)
  const [subject, setSubject] = useState(teacher.subjects[0] ?? 'Homework help')
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('16:00')
  const [endTime, setEndTime] = useState('17:00')
  const [format, setFormat] = useState<'online' | 'in-person'>('online')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [children, setChildren] = useState<Child[]>([])
  const { t } = useI18n()
  const [reportOpen, setReportOpen] = useState(false)
  const [reportText, setReportText] = useState('')
  const [reportBusy, setReportBusy] = useState(false)
  const [childrenStatus, setChildrenStatus] = useState<
    'loading' | 'ready' | 'error'
  >('loading')
  const [childId, setChildId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!showForm || audience !== 'child') return
    let cancelled = false
    fetchMyChildren().then((result) => {
      if (cancelled) return
      setChildren(result.children)
      setChildId((current) => current || (result.children[0]?.id ?? ''))
      setChildrenStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [showForm, audience])

  const today = new Date().toISOString().slice(0, 10)

  async function submitReport() {
    setReportBusy(true)
    const result = await submitSafetyReport({
      kind: 'safety',
      message: reportText,
      reportedUserId: teacher.id,
    })
    setReportBusy(false)
    if (result.ok) {
      toast.success(t('trust.report_sent'))
      setReportOpen(false)
      setReportText('')
      return
    }
    if (result.unavailable) {
      // Trust tables not applied yet: honest email fallback (PR #2 path).
      toast.info(t('trust.report_email_fallback'))
      window.location.href =
        'mailto:help@abqi.et?subject=' +
        encodeURIComponent('Abqi safety report') +
        '&body=' +
        encodeURIComponent(
          `Teacher: ${teacher.name} (${teacher.id})\n\n${reportText}`
        )
      return
    }
    toast.error(result.error)
  }

  async function blockTeacher() {
    const result = await blockUser(teacher.id)
    if (result.ok) {
      toast.success(t('trust.blocked'))
      onOpenChange(false)
    } else if (result.unavailable) {
      toast.error(t('trust.block_failed'))
    } else {
      toast.error(result.error)
    }
  }

  async function submitRequest() {
    if (!signedIn) return setError(t('phase3.sign_in_to_book'))
    if (audiences.length === 0)
      return setError(t('phase3.booking_not_for_role'))
    if (audience === 'child' && !childId)
      return setError('Add a child profile before requesting a lesson.')
    if (validateBookingConsent({ audience, parentalConsent })) {
      return setError(t('phase3.parental_consent_required'))
    }
    if (!date) return setError('Pick a date for the lesson.')
    if (endTime <= startTime)
      return setError('End time must be after start time.')
    setError(null)
    const child =
      audience === 'child' ? children.find((c) => c.id === childId) : undefined
    if (audience === 'child' && !child)
      return setError('Pick which child this lesson is for.')
    setSubmitting(true)
    const { error: bookingError } = await createBooking({
      childId: child?.id ?? null,
      childName: child?.name ?? authUser?.name ?? 'Learner',
      bookingFor: audience,
      teacherId: teacher.id,
      teacherName: teacher.name,
      subject: `${subject} · ${teacher.grades}`,
      date,
      time: `${startTime}–${endTime}`,
      format: format === 'online' ? 'Online' : 'In person',
      area: format === 'online' ? 'Online' : 'Addis Ababa',
      priceEtb: teacher.priceEtb,
      note: note || undefined,
    })
    setSubmitting(false)
    if (bookingError) {
      setError(bookingError)
      return
    }
    toast.success(`Request sent to ${teacher.name} — reply within 24h`)
    onOpenChange(false)
  }
  return (
    <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-lg'>
      <DialogHeader>
        <DialogTitle className='flex items-center gap-2'>
          {teacher.name}
          {teacher.verified ? (
            <Badge variant='secondary' className='gap-1 text-teal'>
              <ShieldCheck className='size-3.5' aria-hidden />
              {t('common.verified')}
            </Badge>
          ) : (
            <Badge variant='outline'>{t('trust.verification_pending')}</Badge>
          )}
        </DialogTitle>
        <DialogDescription>
          {teacher.subjects.join(' · ')} · {teacher.grades}
        </DialogDescription>
      </DialogHeader>
      <div className='space-y-4 text-sm'>
        {showForm ? (
          <>
            <p className='font-medium'>Request a lesson with {teacher.name}</p>
            {audiences.length > 1 && (
              <div className='space-y-1.5'>
                <Label>{t('phase3.booking_for')}</Label>
                <div className='flex gap-2'>
                  {audiences.map((option) => (
                    <button
                      key={option}
                      type='button'
                      onClick={() => setAudience(option)}
                      className={cn(
                        'flex-1 rounded-xl border px-3 py-2 text-sm transition-colors',
                        audience === option
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground'
                      )}
                    >
                      {option === 'self'
                        ? t('phase3.booking_for_self')
                        : t('phase3.booking_for_child')}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {audience === 'self' && (
              <p className='rounded-xl border border-border bg-muted/40 p-3 text-muted-foreground'>
                {t('phase3.self_booking_note')}
              </p>
            )}
            {audience === 'child' && (
            <div className='space-y-1.5'>
              <Label>Child</Label>
              {childrenStatus === 'loading' && (
                <p className='text-sm text-muted-foreground'>
                  Loading your children…
                </p>
              )}
              {childrenStatus !== 'loading' && children.length === 0 && (
                <p className='text-sm text-muted-foreground'>
                  You need to add a child profile before requesting a lesson.{' '}
                  <Link to='/children' className='font-medium text-primary underline'>
                    Add a child
                  </Link>
                </p>
              )}
              {children.length > 0 && (
                <Select value={childId} onValueChange={setChildId}>
                  <SelectTrigger>
                    <SelectValue placeholder='Choose a child' />
                  </SelectTrigger>
                  <SelectContent>
                    {children.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                        {c.grade ? ` · ${c.grade}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            )}
            <div className='space-y-1.5'>
              <Label>Subject</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {teacher.subjects.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className='grid gap-3 sm:grid-cols-3'>
              <div className='space-y-1.5'>
                <Label htmlFor='req-date'>Date</Label>
                <Input
                  id='req-date'
                  type='date'
                  min={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='req-start'>Start</Label>
                <Input
                  id='req-start'
                  type='time'
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='req-end'>End</Label>
                <Input
                  id='req-end'
                  type='time'
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>
            <div className='space-y-1.5'>
              <Label>Format</Label>
              <div className='flex gap-2'>
                {(['online', 'in-person'] as const).map((f) => (
                  <button
                    key={f}
                    type='button'
                    onClick={() => setFormat(f)}
                    className={cn(
                      'flex-1 rounded-xl border px-3 py-2 text-sm capitalize transition-colors',
                      format === f
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground'
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='req-note'>Note (optional)</Label>
              <Textarea
                id='req-note'
                rows={3}
                maxLength={300}
                placeholder='What should the teacher focus on?'
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <p className='text-xs text-muted-foreground'>{note.length}/300</p>
            </div>
            {audience === 'child' && (
              <label className='flex cursor-pointer items-start gap-2 rounded-xl border border-border p-3 text-sm'>
                <Checkbox
                  checked={parentalConsent}
                  onCheckedChange={(checked) =>
                    setParentalConsent(checked === true)
                  }
                  aria-label={t('phase3.parental_consent')}
                />
                <span>{t('phase3.parental_consent')}</span>
              </label>
            )}
            {error && (
              <p role='alert' className='text-sm text-destructive'>
                {error}
              </p>
            )}
            <div className='flex flex-col gap-2 sm:flex-row'>
              <Button
                className='flex-1'
                onClick={submitRequest}
                disabled={submitting || (audience === 'child' && children.length === 0)}
              >
                {submitting ? 'Sending…' : 'Send request'}
              </Button>
              <Button
                variant='outline'
                className='flex-1'
                onClick={() => setShowForm(false)}
              >
                Back
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className='flex flex-wrap items-center gap-3'>
              <Stars value={teacher.rating} reviews={teacher.reviews} />
              <span className='text-muted-foreground'>
                {reviews.length} review{reviews.length === 1 ? '' : 's'}
              </span>
              <span className='font-semibold'>
                ETB {teacher.priceEtb} / lesson
              </span>
            </div>
            <p className='leading-6 text-muted-foreground'>{teacher.bio}</p>
            <div className='flex flex-wrap gap-2'>
              {teacher.subjects.map((subject) => (
                <Badge key={subject} variant='secondary'>
                  {subject}
                </Badge>
              ))}
            </div>
            <div className='space-y-2 rounded-xl border p-3'>
              <p className='font-medium'>Free times</p>
              <ul className='space-y-1 text-muted-foreground'>
                {teacher.freeTimes.map((time) => (
                  <li key={time}>{time}</li>
                ))}
              </ul>
            </div>
            <div className='space-y-2'>
              <p className='font-medium'>Reviews</p>
              {reviewsStatus === 'loading' && (
                <p className='text-sm text-muted-foreground'>
                  Loading reviews…
                </p>
              )}
              {reviewsStatus === 'ready' && reviews.length === 0 && (
                <p className='text-sm text-muted-foreground'>
                  No reviews yet — reviews appear here once a parent rates a
                  completed lesson with {teacher.name.split(' ')[0]}.
                </p>
              )}
              {reviews.map((review) => (
                <div key={review.id} className='rounded-xl border p-3'>
                  <div className='flex items-center justify-between gap-2'>
                    <span className='font-medium'>{review.reviewerName}</span>
                    <span className='flex items-center gap-1 text-xs text-muted-foreground'>
                      <Star className='size-3 fill-warning text-warning' />
                      {review.stars}
                    </span>
                  </div>
                  {review.body && (
                    <p className='mt-1 text-muted-foreground'>
                      {review.body}
                    </p>
                  )}
                  {review.reply && (
                    <div className='mt-2 rounded-lg border-s-2 border-brand/40 bg-card/70 p-2.5'>
                      <p className='text-[0.65rem] font-semibold tracking-[0.12em] text-brand uppercase'>
                        {teacher.name.split(' ')[0]} replied
                      </p>
                      <p className='mt-0.5 text-sm text-muted-foreground'>
                        {review.reply.body}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className='flex flex-col gap-2 sm:flex-row'>
              {publicMode && !signedIn ? (
                <Link
                  to='/sign-in'
                  search={{ redirect: '/discover' }}
                  className={cn(buttonVariants(), 'flex-1')}
                >
                  {t('phase3.sign_in_to_book')}
                </Link>
              ) : (
                <Button className='flex-1' onClick={() => setShowForm(true)}>
                  Request lesson
                </Button>
              )}
              <Button
                variant='outline'
                className='flex-1'
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
            </div>
            {signedIn && (
            <div className='space-y-2 border-t pt-3'>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => setReportOpen((open) => !open)}
                >
                  {t('trust.report_teacher')}
                </Button>
                <Button size='sm' variant='ghost' onClick={blockTeacher}>
                  {t('trust.block')}
                </Button>
              </div>
              {reportOpen && (
                <div className='space-y-2'>
                  <Textarea
                    rows={3}
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder={t('trust.report_placeholder')}
                    aria-label={t('trust.report_teacher')}
                  />
                  <Button
                    size='sm'
                    onClick={submitReport}
                    disabled={reportBusy || reportText.trim().length < 10}
                  >
                    {t('trust.report_submit')}
                  </Button>
                </div>
              )}
            </div>
            )}
          </>
        )}
      </div>
    </DialogContent>
  )
}

export function TeachersPage() {
  const route = getRouteApi('/_authenticated/teachers/')
  const navigate = route.useNavigate()
  const { subject, teacher } = route.useSearch()
  return (
    <TeachersDirectory
      subjectParam={subject}
      teacherParam={teacher}
      onSubjectChange={(next) =>
        navigate({
          search: (prev) => ({ ...prev, subject: next }),
          replace: true,
        })
      }
      onClearSearch={() => navigate({ search: {}, replace: true })}
    />
  )
}

/** Public read-only discovery at /discover — no account needed to browse. */
export function PublicTeachersPage() {
  const route = getRouteApi('/discover')
  const navigate = route.useNavigate()
  const { subject, teacher } = route.useSearch()
  return (
    <TeachersDirectory
      publicMode
      subjectParam={subject}
      teacherParam={teacher}
      onSubjectChange={(next) =>
        navigate({
          search: (prev) => ({ ...prev, subject: next }),
          replace: true,
        })
      }
      onClearSearch={() => navigate({ search: {}, replace: true })}
    />
  )
}

function TeachersDirectory({
  publicMode = false,
  subjectParam,
  teacherParam,
  onSubjectChange,
  onClearSearch,
}: {
  publicMode?: boolean
  subjectParam?: string
  teacherParam?: string
  onSubjectChange: (subject: string | undefined) => void
  onClearSearch: () => void
}) {
  const { t } = useI18n()
  const signedIn = useAuthStore((state) => Boolean(state.auth.user))

  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState(() =>
    subjectParam && (subjects as readonly string[]).includes(subjectParam)
      ? subjectParam
      : 'all'
  )
  const [area, setArea] = useState('all')
  const [format, setFormat] = useState('all')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [sort, setSort] = useState<SortKey>('rating')
  // ?teacher=t1 (from the landing page) opens that profile straight away.
  const [filtersOpen, setFiltersOpen] = useState(false)
  // `undefined` = no explicit user choice yet (fall back to the ?teacher=
  // deep link once it resolves); `null` = explicitly closed by the user.
  const [selectedOverride, setSelectedOverride] = useState<
    Teacher | null | undefined
  >(undefined)
  const [requestOnOpen, setRequestOnOpen] = useState(false)

  // Real teacher directory from Supabase, fetched once and shared across
  // pages via useTeachersStore.
  const {
    teachers,
    status: teachersStatus,
    load: loadTeachers,
  } = useTeachersStore()
  useEffect(() => {
    loadTeachers()
  }, [loadTeachers])

  const deepLinkedTeacher = useMemo(
    () =>
      teacherParam
        ? (teachers.find((item) => item.id === teacherParam) ?? null)
        : null,
    [teacherParam, teachers]
  )
  const selected =
    selectedOverride !== undefined ? selectedOverride : deepLinkedTeacher
  const setSelected = setSelectedOverride

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = teachers.filter((teacher) => {
      if (
        q &&
        !teacher.name.toLowerCase().includes(q) &&
        !teacher.subjects.some((s) => s.toLowerCase().includes(q))
      ) {
        return false
      }
      if (subject !== 'all' && !teacher.subjects.includes(subject)) return false
      if (area !== 'all' && teacher.area !== area) return false
      if (format === 'online' && !teacher.online) return false
      if (format === 'in_person' && !teacher.inPerson) return false
      if (verifiedOnly && !teacher.verified) return false
      return true
    })

    return filtered.sort((a, b) => {
      if (sort === 'price_low') return a.priceEtb - b.priceEtb
      if (sort === 'price_high') return b.priceEtb - a.priceEtb
      return b.rating - a.rating
    })
  }, [teachers, query, subject, area, format, verifiedOnly, sort])

  const hasFilters =
    query !== '' ||
    subject !== 'all' ||
    area !== 'all' ||
    format !== 'all' ||
    verifiedOnly

  const activeFilters =
    [subject, area, format].filter((v) => v !== 'all').length +
    (verifiedOnly ? 1 : 0)

  function clearFilters() {
    setQuery('')
    setSubject('all')
    setArea('all')
    setFormat('all')
    setVerifiedOnly(false)
    onClearSearch()
  }

  const selectClass = cn(
    buttonVariants({ variant: 'outline' }),
    'w-full justify-start bg-background font-normal sm:w-auto dark:bg-background'
  )

  // Shared filter controls: rendered inline on desktop, in a sheet on phones.
  const filterFields = (
    <>
      <select
        className={selectClass}
        value={subject}
        onChange={(event) => {
          const next = event.target.value
          setSubject(next)
          onSubjectChange(next === 'all' ? undefined : next)
        }}
        aria-label='Filter by subject'
      >
        <option value='all'>All subjects</option>
        {subjects.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={area}
        onChange={(event) => setArea(event.target.value)}
        aria-label='Filter by area'
      >
        <option value='all'>All areas</option>
        {areas.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={format}
        onChange={(event) => setFormat(event.target.value)}
        aria-label='Filter by format'
      >
        <option value='all'>Online & in person</option>
        <option value='online'>Online only</option>
        <option value='in_person'>In person only</option>
      </select>
      <select
        className={selectClass}
        value={sort}
        onChange={(event) => setSort(event.target.value as SortKey)}
        aria-label='Sort teachers'
      >
        <option value='rating'>Sort: highest rated</option>
        <option value='price_low'>Sort: lowest price</option>
        <option value='price_high'>Sort: highest price</option>
      </select>
      <label className='flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-normal'>
        <Checkbox
          checked={verifiedOnly}
          onCheckedChange={(checked) => setVerifiedOnly(checked === true)}
          aria-label={t('trust.verified_only')}
        />
        {t('trust.verified_only')}
      </label>
    </>
  )

  return (
    <>
      <main id='content' className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <PageHeader
          art='learning'
          eyebrow='Find teachers'
          title='Teachers near you'
          description='Filter by subject, area and format — online or in person in Addis Ababa. Verification is being rolled out: only profiles with a Verified badge have completed Abqi checks, so check the badge before booking.'
          actions={
            <span className='rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft'>
              {results.length} of {teachers.length} teachers
            </span>
          }
        />
        {publicMode && !signedIn && (
          <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/80 px-4 py-3 text-sm shadow-soft'>
            <p>{t('phase3.public_browsing_note')}</p>
            <Link
              to='/sign-up'
              className={cn(buttonVariants({ size: 'sm' }))}
            >
              {t('phase3.create_account')}
            </Link>
          </div>
        )}
        {/* Search + filters */}
        <div className='space-y-3 rounded-[1.75rem] border border-border/70 bg-card/80 p-3 shadow-soft backdrop-blur sm:p-4'>
          <div className='relative'>
            <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Search by name or subject…'
              className='ps-9'
              aria-label='Search teachers'
            />
          </div>
          <div className='hidden grid-cols-1 gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-4'>
            {filterFields}
          </div>

          {/* Phones: one Filters button opens a bottom sheet */}
          <div className='flex items-center gap-2 sm:hidden'>
            <Button
              variant='outline'
              className='h-11 flex-1 justify-between px-4'
              onClick={() => setFiltersOpen(true)}
            >
              <span className='inline-flex items-center gap-2'>
                <SlidersHorizontal className='size-4' />
                Filters
                {activeFilters > 0 && (
                  <span className='grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[0.65rem] font-semibold text-primary-foreground'>
                    {activeFilters}
                  </span>
                )}
              </span>
              <ChevronDown className='size-4 opacity-60' />
            </Button>
            {hasFilters && (
              <Button variant='ghost' size='sm' onClick={clearFilters}>
                Clear
              </Button>
            )}
          </div>
          {hasFilters && (
            <Button
              variant='ghost'
              size='sm'
              onClick={clearFilters}
              className='hidden sm:inline-flex'
            >
              <X className='me-1 size-4' /> Clear filters
            </Button>
          )}
        </div>

        {/* Results */}
        {teachersStatus === 'loading' || teachersStatus === 'idle' ? (
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className='h-56 animate-pulse rounded-[1.75rem] border border-border/70 bg-card/60 shadow-soft'
              />
            ))}
          </div>
        ) : teachersStatus === 'error' ? (
          <div className='rounded-[1.75rem] border border-border/70 bg-card p-8 text-center shadow-soft'>
            <p className='mt-1 font-display text-lg font-semibold'>
              Couldn't load the teacher directory
            </p>
            <p className='mt-1 text-sm text-muted-foreground'>
              Check your connection and try again.
            </p>
            <Button className='mt-4' variant='outline' onClick={loadTeachers}>
              Retry
            </Button>
          </div>
        ) : results.length === 0 ? (
          <div className='rounded-[1.75rem] border border-border/70 bg-card p-8 text-center shadow-soft'>
            <img
              src='/images/brand/empty-state.webp'
              alt=''
              aria-hidden
              className='mx-auto w-40 rounded-[1.5rem]'
            />
            <p className='mt-3 font-display text-lg font-semibold'>
              No teachers match your filters
            </p>
            <p className='mt-1 text-sm text-muted-foreground'>
              Try another subject or clear the filters.
            </p>
            <Button className='mt-4' variant='outline' onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        ) : (
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {results.map((teacher, index) => (
              <article
                key={teacher.id}
                className={cn(
                  'flex flex-col gap-3 rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card',
                  index % 3 === 1 && 'sm:mt-4',
                  index % 3 === 2 && 'sm:mt-8'
                )}
              >
                <div className='flex items-start gap-3'>
                  <span
                    className={cn(
                      'grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold',
                      [
                        'bg-tint-lilac text-brand',
                        'bg-tint-peach text-on-tint',
                        'bg-tint-mint text-success',
                        'bg-tint-butter text-warning',
                      ][index % 4]
                    )}
                  >
                    {initials(teacher.name)}
                  </span>
                  <div className='min-w-0 flex-1'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <h2 className='truncate font-semibold'>{teacher.name}</h2>
                      {teacher.verified ? (
                        <Badge
                          variant='secondary'
                          className='shrink-0 gap-1 text-teal'
                        >
                          <ShieldCheck className='size-3.5' aria-hidden />
                          {t('common.verified')}
                        </Badge>
                      ) : (
                        <Badge variant='outline' className='shrink-0'>
                          {t('trust.verification_pending')}
                        </Badge>
                      )}
                    </div>
                    <p className='text-sm text-muted-foreground'>
                      {teacher.grades}
                    </p>
                  </div>
                  <Stars value={teacher.rating} reviews={teacher.reviews} />
                </div>

                <div className='flex flex-wrap gap-1.5'>
                  {teacher.subjects.map((item) => (
                    <Badge key={item} variant='secondary'>
                      {item}
                    </Badge>
                  ))}
                </div>

                <p className='line-clamp-2 text-sm leading-6 text-muted-foreground'>
                  {teacher.bio}
                </p>

                <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground'>
                  <span className='flex items-center gap-1'>
                    <MapPin className='size-4' /> {teacher.area}
                  </span>
                  {teacher.online && (
                    <span className='flex items-center gap-1'>
                      <Video className='size-4' /> Online
                    </span>
                  )}
                </div>

                <div className='mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-3'>
                  <span className='shrink-0 font-semibold whitespace-nowrap'>
                    ETB {teacher.priceEtb}{' '}
                    <span className='text-xs font-normal text-muted-foreground'>
                      / lesson
                    </span>
                  </span>
                  <div className='flex w-full gap-2 sm:w-auto'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='flex-1 sm:flex-none'
                      onClick={() => setSelected(teacher)}
                    >
                      View profile
                    </Button>
                    {publicMode && !signedIn ? (
                      <Link
                        to='/sign-in'
                        search={{ redirect: '/discover' }}
                        className={cn(
                          buttonVariants({ size: 'sm' }),
                          'flex-1 sm:flex-none'
                        )}
                      >
                        {t('phase3.sign_in_to_book')}
                      </Link>
                    ) : (
                      <Button
                        size='sm'
                        className='flex-1 sm:flex-none'
                        onClick={() => {
                          setRequestOnOpen(true)
                          setSelected(teacher)
                        }}
                      >
                        Request lesson
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Teacher profiles are listed by teachers themselves — check each profile's verification status before booking.
        </p>
      </main>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null)
            setRequestOnOpen(false)
          }
        }}
      >
        {selected && (
          <TeacherProfile
            teacher={selected}
            publicMode={publicMode}
            startRequest={requestOnOpen}
            onOpenChange={(open) => {
              if (!open) {
                setSelected(null)
                setRequestOnOpen(false)
              }
            }}
          />
        )}
      </Dialog>
      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side='bottom' className='sm:max-w-none'>
          <SheetHeader className='px-1 pb-1 text-start'>
            <SheetTitle className='font-display text-xl tracking-tight'>
              Filter teachers
            </SheetTitle>
            <SheetDescription>
              {results.length} of {teachers.length} teachers match.
            </SheetDescription>
          </SheetHeader>
          <div className='grid gap-2.5 px-1 pt-2'>{filterFields}</div>
          <div className='mt-4 flex items-center gap-2 px-1'>
            <Button
              variant='outline'
              className='flex-1'
              onClick={() => {
                clearFilters()
                setFiltersOpen(false)
              }}
            >
              Clear all
            </Button>
            <Button className='flex-1' onClick={() => setFiltersOpen(false)}>
              Show {results.length} teachers
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
