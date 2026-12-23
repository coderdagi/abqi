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
import { areas, levelBands, subjects, type LevelBandId } from '@/lib/catalog'
import {
  DURATION_OPTIONS,
  fetchTeacherAvailability,
  fetchTeacherIdsWithAvailability,
  priceForDuration,
  slotsForDate,
  type TeacherAvailability,
  type TimeRange,
} from '@/lib/availability'
import {
  directoryLanguages,
  filterTeachers,
  type PriceBandId,
  type TeacherSortKey,
} from '@/lib/teacher-search'
import { fetchTeacherReviews, type Review } from '@/lib/reviews'
import { useI18n } from '@/lib/i18n'
import type { Teacher, TeacherCategory } from '@/lib/teachers'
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

type SortKey = TeacherSortKey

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
  const [duration, setDuration] = useState<number>(60)
  const [availability, setAvailability] = useState<TeacherAvailability | null>(
    null
  )
  const [selectedSlot, setSelectedSlot] = useState<TimeRange | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchTeacherAvailability(teacher.id).then((result) => {
      if (!cancelled) setAvailability(result)
    })
    return () => {
      cancelled = true
    }
  }, [teacher.id])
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

  const slots = useMemo(
    () =>
      availability?.status === 'ready' && date
        ? slotsForDate({
            date,
            windows: availability.windows,
            exceptions: availability.exceptions,
            minutes: duration,
          })
        : [],
    [availability, date, duration]
  )
  const hasPublishedAvailability =
    availability?.status === 'ready' && availability.windows.length > 0
  const totalPrice = priceForDuration(teacher.priceEtb, duration)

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
      return setError(t('phase4.add_child_first'))
    if (validateBookingConsent({ audience, parentalConsent })) {
      return setError(t('phase3.parental_consent_required'))
    }
    if (!date) return setError(t('phase4.pick_date'))
    const effectiveStart = selectedSlot?.startTime ?? startTime
    const effectiveEnd = selectedSlot?.endTime ?? endTime
    if (effectiveEnd <= effectiveStart)
      return setError(t('phase4.end_after_start'))
    setError(null)
    const child =
      audience === 'child' ? children.find((c) => c.id === childId) : undefined
    if (audience === 'child' && !child)
      return setError(t('phase4.pick_child'))
    setSubmitting(true)
    const { error: bookingError } = await createBooking({
      childId: child?.id ?? null,
      childName: child?.name ?? authUser?.name ?? 'Learner',
      bookingFor: audience,
      teacherId: teacher.id,
      teacherName: teacher.name,
      subject: `${subject} · ${teacher.grades}`,
      date,
      time: `${effectiveStart}–${effectiveEnd}`,
      durationMinutes: duration,
      startTime: effectiveStart,
      endTime: effectiveEnd,
      format: format === 'online' ? 'Online' : 'In person',
      area: format === 'online' ? 'Online' : teacher.area || 'Addis Ababa',
      priceEtb: totalPrice,
      note: note || undefined,
    })
    setSubmitting(false)
    if (bookingError) {
      setError(bookingError)
      return
    }
    toast.success(t('phase4.request_sent', { name: teacher.name }))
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
          <Badge variant='outline'>
            {teacher.category === 'training'
              ? t('phase4.trainer')
              : t('phase4.category_tutoring')}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          {teacher.subjects.join(' · ')} · {teacher.grades}
        </DialogDescription>
      </DialogHeader>
      <div className='space-y-4 text-sm'>
        {showForm ? (
          <>
            <p className='font-medium'>{t('phase4.request_with', { name: teacher.name })}</p>
            {audiences.length > 1 && (
              <div className='space-y-1.5'>
                <Label>{t('phase3.booking_for')}</Label>
                <div className='flex gap-2'>
                  {audiences.map((option) => (
                    <button
                      key={option}
                      type='button'
                      aria-pressed={audience === option}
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
              <Label htmlFor='req-child'>{t('phase4.child')}</Label>
              {childrenStatus === 'loading' && (
                <p className='text-sm text-muted-foreground' aria-live='polite'>
                  {t('phase4.loading_children')}
                </p>
              )}
              {childrenStatus !== 'loading' && children.length === 0 && (
                <p className='text-sm text-muted-foreground'>
                  {t('phase4.add_child_first')}{' '}
                  <Link to='/children' className='font-medium text-primary underline'>
                    Add a child
                  </Link>
                </p>
              )}
              {children.length > 0 && (
                <Select value={childId} onValueChange={setChildId}>
                  <SelectTrigger id='req-child'>
                    <SelectValue placeholder={t('phase4.choose_child')} />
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
              <Label htmlFor='req-subject'>{t('phase4.subject')}</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger id='req-subject'>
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
                <Label htmlFor='req-date'>{t('phase4.date')}</Label>
                <Input
                  id='req-date'
                  type='date'
                  min={today}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setSelectedSlot(null)
                  }}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='req-start'>{t('phase4.start')}</Label>
                <Input
                  id='req-start'
                  type='time'
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value)
                    setSelectedSlot(null)
                  }}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='req-end'>{t('phase4.end')}</Label>
                <Input
                  id='req-end'
                  type='time'
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value)
                    setSelectedSlot(null)
                  }}
                />
              </div>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='req-duration'>{t('phase4.duration')}</Label>
              <Select
                value={String(duration)}
                onValueChange={(value) => {
                  setDuration(Number(value))
                  setSelectedSlot(null)
                }}
              >
                <SelectTrigger id='req-duration'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DURATION_OPTIONS.map((minutes) => (
                    <SelectItem key={minutes} value={String(minutes)}>
                      {t('phase4.minutes_value', { minutes })} · ETB{' '}
                      {priceForDuration(teacher.priceEtb, minutes)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className='text-sm font-medium' aria-live='polite'>
                {t('phase4.total_price', { amount: totalPrice })}
              </p>
            </div>
            {hasPublishedAvailability ? (
              <div className='space-y-1.5'>
                <Label>{t('phase4.pick_slot')}</Label>
                {date && slots.length === 0 ? (
                  <p className='text-sm text-muted-foreground'>
                    {t('phase4.no_slots')}
                  </p>
                ) : (
                  <div className='flex flex-wrap gap-2'>
                    {slots.map((slot) => (
                      <button
                        key={`${slot.startTime}-${slot.endTime}`}
                        type='button'
                        aria-pressed={
                          selectedSlot?.startTime === slot.startTime
                        }
                        onClick={() => {
                          setSelectedSlot(slot)
                          setStartTime(slot.startTime)
                          setEndTime(slot.endTime)
                        }}
                        className={cn(
                          'min-h-11 rounded-xl border px-3 py-2 text-sm transition-colors',
                          selectedSlot?.startTime === slot.startTime
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border text-muted-foreground'
                        )}
                      >
                        {slot.startTime}–{slot.endTime}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className='rounded-xl border border-border bg-muted/40 p-3 text-muted-foreground'>
                {t('phase4.availability_not_set')}
              </p>
            )}
            <div className='space-y-1.5'>
              <Label>{t('phase4.format')}</Label>
              <div className='flex gap-2'>
                {(['online', 'in-person'] as const).map((f) => (
                  <button
                    key={f}
                    type='button'
                    aria-pressed={format === f}
                    onClick={() => setFormat(f)}
                    className={cn(
                      'flex-1 rounded-xl border px-3 py-2 text-sm capitalize transition-colors',
                      format === f
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground'
                    )}
                  >
                    {f === 'online'
                      ? t('phase4.online')
                      : t('phase4.in_person')}
                  </button>
                ))}
              </div>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='req-note'>{t('phase4.note_optional')}</Label>
              <Textarea
                id='req-note'
                rows={3}
                maxLength={300}
                placeholder={t('phase4.note_placeholder')}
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
              <p role='alert' aria-live='assertive' className='text-sm text-destructive'>
                {error}
              </p>
            )}
            <div className='flex flex-col gap-2 sm:flex-row'>
              <Button
                className='min-h-11 flex-1'
                onClick={submitRequest}
                disabled={submitting || (audience === 'child' && children.length === 0)}
              >
                {submitting ? t('phase4.sending') : t('phase4.send_request')}
              </Button>
              <Button
                variant='outline'
                className='min-h-11 flex-1'
                onClick={() => setShowForm(false)}
              >
                {t('common.back')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className='flex flex-wrap items-center gap-3'>
              <Stars value={teacher.rating} reviews={teacher.reviews} />
              <span className='text-muted-foreground'>
                {reviews.length} {t('phase4.reviews')}
              </span>
              <span className='font-semibold'>
                {t('phase4.per_hour', { amount: teacher.priceEtb })}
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
              <p className='font-medium'>{t('phase4.free_times')}</p>
              {teacher.freeTimes.length === 0 &&
              !hasPublishedAvailability ? (
                <p className='text-muted-foreground'>
                  {t('phase4.availability_not_set')}
                </p>
              ) : (
                <ul className='space-y-1 text-muted-foreground'>
                  {teacher.freeTimes.map((time) => (
                    <li key={time}>{time}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className='space-y-2'>
              <p className='font-medium'>{t('phase4.reviews')}</p>
              {reviewsStatus === 'loading' && (
                <p className='text-sm text-muted-foreground' aria-live='polite'>
                  {t('phase4.loading_reviews')}
                </p>
              )}
              {reviewsStatus === 'ready' && reviews.length === 0 && (
                <p className='text-sm text-muted-foreground'>
                  {t('phase4.no_reviews')}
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
                <Button
                  className='min-h-11 flex-1'
                  onClick={() => setShowForm(true)}
                >
                  {t('phase4.request_lesson')}
                </Button>
              )}
              <Button
                variant='outline'
                className='min-h-11 flex-1'
                onClick={() => onOpenChange(false)}
              >
                {t('common.close')}
              </Button>
            </div>
            {signedIn && (
            <div className='space-y-2 border-t pt-3'>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='sm'
                  variant='ghost'
                  aria-expanded={reportOpen}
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
  const [category, setCategory] = useState<TeacherCategory | 'all'>('all')
  const [level, setLevel] = useState<LevelBandId | 'all'>('all')
  const [language, setLanguage] = useState('all')
  const [priceBand, setPriceBand] = useState<PriceBandId>('any')
  const [hasAvailability, setHasAvailability] = useState(false)
  const [availableTeacherIds, setAvailableTeacherIds] =
    useState<Set<string> | null>(null)
  const [sort, setSort] = useState<SortKey>('rating')
  useEffect(() => {
    let cancelled = false
    fetchTeacherIdsWithAvailability().then((ids) => {
      if (!cancelled) setAvailableTeacherIds(ids)
    })
    return () => {
      cancelled = true
    }
  }, [])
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

  const languages = useMemo(() => directoryLanguages(teachers), [teachers])

  const results = useMemo(
    () =>
      filterTeachers(teachers, {
        query,
        subject,
        area,
        format,
        category,
        level,
        language,
        priceBand,
        verifiedOnly,
        hasAvailability,
        availableTeacherIds,
        sort,
      }),
    [
      teachers,
      query,
      subject,
      area,
      format,
      category,
      level,
      language,
      priceBand,
      verifiedOnly,
      hasAvailability,
      availableTeacherIds,
      sort,
    ]
  )

  const hasFilters =
    query !== '' ||
    subject !== 'all' ||
    area !== 'all' ||
    format !== 'all' ||
    category !== 'all' ||
    level !== 'all' ||
    language !== 'all' ||
    priceBand !== 'any' ||
    verifiedOnly ||
    hasAvailability

  const activeFilters =
    [subject, area, format, category, level, language].filter(
      (v) => v !== 'all'
    ).length +
    (priceBand !== 'any' ? 1 : 0) +
    (verifiedOnly ? 1 : 0) +
    (hasAvailability ? 1 : 0)

  function clearFilters() {
    setQuery('')
    setSubject('all')
    setArea('all')
    setFormat('all')
    setCategory('all')
    setLevel('all')
    setLanguage('all')
    setPriceBand('any')
    setVerifiedOnly(false)
    setHasAvailability(false)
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
        value={category}
        onChange={(event) =>
          setCategory(event.target.value as TeacherCategory | 'all')
        }
        aria-label={t('phase4.category_all')}
      >
        <option value='all'>{t('phase4.category_all')}</option>
        <option value='tutoring'>{t('phase4.category_tutoring')}</option>
        <option value='training'>{t('phase4.category_training')}</option>
      </select>
      <select
        className={selectClass}
        value={subject}
        onChange={(event) => {
          const next = event.target.value
          setSubject(next)
          onSubjectChange(next === 'all' ? undefined : next)
        }}
        aria-label={t('phase4.subject')}
      >
        <option value='all'>{t('phase4.all_subjects')}</option>
        {subjects.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={level}
        onChange={(event) =>
          setLevel(event.target.value as LevelBandId | 'all')
        }
        aria-label={t('phase4.level_all')}
      >
        <option value='all'>{t('phase4.level_all')}</option>
        {levelBands.map((band) => (
          <option key={band.id} value={band.id}>
            {band.label}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
        aria-label={t('phase4.language_all')}
      >
        <option value='all'>{t('phase4.language_all')}</option>
        {languages.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        value={priceBand}
        onChange={(event) => setPriceBand(event.target.value as PriceBandId)}
        aria-label={t('phase4.price_any')}
      >
        <option value='any'>{t('phase4.price_any')}</option>
        <option value='under_500'>{t('phase4.price_under_500')}</option>
        <option value='500_1000'>{t('phase4.price_500_1000')}</option>
        <option value='over_1000'>{t('phase4.price_over_1000')}</option>
      </select>
      <select
        className={selectClass}
        value={area}
        onChange={(event) => setArea(event.target.value)}
        aria-label={t('phase4.all_areas')}
      >
        <option value='all'>{t('phase4.all_areas')}</option>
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
        aria-label={t('phase4.format')}
      >
        <option value='all'>{t('phase4.format_all')}</option>
        <option value='online'>{t('phase4.online_only')}</option>
        <option value='in_person'>{t('phase4.in_person_only')}</option>
      </select>
      <select
        className={selectClass}
        value={sort}
        onChange={(event) => setSort(event.target.value as SortKey)}
        aria-label={t('phase4.sort_rating')}
      >
        <option value='rating'>{t('phase4.sort_rating')}</option>
        <option value='price_low'>{t('phase4.sort_price_low')}</option>
        <option value='price_high'>{t('phase4.sort_price_high')}</option>
        <option value='reviews'>{t('phase4.sort_reviews')}</option>
        <option value='experience'>{t('phase4.sort_experience')}</option>
      </select>
      <label className='flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-normal'>
        <Checkbox
          checked={verifiedOnly}
          onCheckedChange={(checked) => setVerifiedOnly(checked === true)}
          aria-label={t('trust.verified_only')}
        />
        {t('trust.verified_only')}
      </label>
      <label
        className={cn(
          'flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-normal',
          availableTeacherIds === null
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-pointer'
        )}
        title={
          availableTeacherIds === null
            ? t('phase4.availability_unavailable')
            : undefined
        }
      >
        <Checkbox
          checked={hasAvailability}
          disabled={availableTeacherIds === null}
          onCheckedChange={(checked) =>
            setHasAvailability(checked === true)
          }
          aria-label={t('phase4.has_availability')}
        />
        {t('phase4.has_availability')}
      </label>
    </>
  )

  return (
    <>
      <main id='content' className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <PageHeader
          art='learning'
          eyebrow={t('phase3.discover_teachers')}
          title={t('phase4.teachers_title')}
          description={t('phase4.teachers_sub')}
          actions={
            <span className='rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft'>
              <span aria-live='polite'>
                {t('phase4.of_teachers', {
                  shown: results.length,
                  total: teachers.length,
                })}
              </span>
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
              placeholder={t('phase4.search_placeholder')}
              className='ps-9'
              aria-label={t('phase4.search_placeholder')}
            />
          </div>
          <div className='hidden grid-cols-1 gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-5'>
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
                {t('common.filters')}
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
                {t('common.clear')}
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
              <X className='me-1 size-4' /> {t('phase4.clear_filters')}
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
              {t('phase4.load_failed')}
            </p>
            <p className='mt-1 text-sm text-muted-foreground'>
              {t('phase4.load_failed_sub')}
            </p>
            <Button
              className='mt-4 min-h-11'
              variant='outline'
              onClick={loadTeachers}
            >
              {t('phase3.retry')}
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
              {t('phase4.no_match')}
            </p>
            <p className='mt-1 text-sm text-muted-foreground'>
              {t('phase4.no_match_sub')}
            </p>
            <Button
              className='mt-4 min-h-11'
              variant='outline'
              onClick={clearFilters}
            >
              {t('phase4.clear_filters')}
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
                      <Badge variant='outline' className='shrink-0'>
                        {teacher.category === 'training'
                          ? t('phase4.trainer')
                          : t('phase4.category_tutoring')}
                      </Badge>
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
                      <Video className='size-4' /> {t('phase4.online')}
                    </span>
                  )}
                  {teacher.languages.length > 0 && (
                    <span>{teacher.languages.join(' · ')}</span>
                  )}
                </div>

                <div className='mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-3'>
                  <span className='shrink-0 font-semibold whitespace-nowrap'>
                    {t('phase4.per_hour', { amount: teacher.priceEtb })}
                  </span>
                  <div className='flex w-full gap-2 sm:w-auto'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='min-h-11 flex-1 sm:flex-none'
                      onClick={() => setSelected(teacher)}
                    >
                      {t('phase4.view_profile')}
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
                        className='min-h-11 flex-1 sm:flex-none'
                        onClick={() => {
                          setRequestOnOpen(true)
                          setSelected(teacher)
                        }}
                      >
                        {t('phase4.request_lesson')}
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          {t('phase4.directory_note')}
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
              {t('phase4.filter_teachers')}
            </SheetTitle>
            <SheetDescription>
              {t('phase4.of_teachers', {
                shown: results.length,
                total: teachers.length,
              })}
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
              {t('phase4.clear_filters')}
            </Button>
            <Button
              className='min-h-11 flex-1'
              onClick={() => setFiltersOpen(false)}
            >
              {t('phase4.show_results', { count: results.length })}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
