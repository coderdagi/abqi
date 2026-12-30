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
import { useAuthStore } from '@/stores/auth-store'
import { useTeachersStore } from '@/stores/teachers-store'
import { loadBookingPrefs, saveBookingPrefs } from '@/lib/booking-prefs'
import { createBooking } from '@/lib/bookings'
import { fetchMyChildren, type Child } from '@/lib/children'
import {
  CUSTOM_AREA_VALUE,
  areaSelectionFor,
  customAreaOptions,
  emptyCustomAddress,
  resolveAreaSelection,
  validateCustomAddress,
  type CustomAddress,
} from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import {
  formatPrice,
  priceTypes,
  priceUnit,
  quantityMax,
  quantityStep,
} from '@/lib/pricing'
import {
  areas,
  curriculumSubjects,
  extraSkills,
  subjects,
} from '@/lib/reference-data'
import { fetchTeacherReviews, type Review } from '@/lib/reviews'
import type { Teacher } from '@/lib/teachers'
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
  SelectGroup,
  SelectItem,
  SelectLabel,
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
import { Textarea } from '@/components/ui/textarea'
import { AreaPicker } from '@/components/area-picker'
import { PageHeader } from '@/components/dashboard/page-header'

type SortKey = 'rating' | 'price_low' | 'price_high'

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
}

function Stars({ value }: { value: number }) {
  if (!value)
    return (
      <span className='text-sm text-muted-foreground'>
        New · no reviews yet
      </span>
    )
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
}: {
  teacher: Teacher
  onOpenChange: (open: boolean) => void
  startRequest?: boolean
}) {
  const { t } = useI18n()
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
  const authUser = useAuthStore((state) => state.auth.user)
  const myRole = authUser?.role?.[0] ?? 'learner'
  const isParent = myRole === 'parent'
  // Shorter booking: prefill from the teacher and from the last booking
  // on this device (subject / area / format). Everything stays editable.
  const [prefs] = useState(loadBookingPrefs)
  const [subject, setSubject] = useState(
    prefs.subject && teacher.subjects.includes(prefs.subject)
      ? prefs.subject
      : (teacher.subjects[0] ?? 'Homework help')
  )
  const [date, setDate] = useState(() => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    return tomorrow.toISOString().slice(0, 10)
  })
  const [startTime, setStartTime] = useState('16:00')
  const [endTime, setEndTime] = useState('17:00')
  const [format, setFormat] = useState<'online' | 'in-person'>(
    prefs.format === 'in-person' && teacher.inPerson
      ? 'in-person'
      : prefs.format === 'online' && teacher.online
        ? 'online'
        : teacher.online
          ? 'online'
          : 'in-person'
  )
  const [initialArea] = useState(() =>
    prefs.area === CUSTOM_AREA_VALUE
      ? { selection: CUSTOM_AREA_VALUE, custom: { ...emptyCustomAddress } }
      : prefs.area && (areas as readonly string[]).includes(prefs.area)
        ? { selection: prefs.area, custom: { ...emptyCustomAddress } }
        : areaSelectionFor(teacher.area, null, areas[0])
  )
  const [area, setArea] = useState(initialArea.selection)
  const [customAddress, setCustomAddress] = useState<CustomAddress>(
    initialArea.custom
  )
  const [note, setNote] = useState('')
  const [quantity, setQuantity] = useState(1)
  const totalEtb = Math.round(teacher.priceEtb * quantity)
  const [error, setError] = useState<string | null>(null)
  const [children, setChildren] = useState<Child[]>([])
  const [childrenStatus, setChildrenStatus] = useState<
    'loading' | 'ready' | 'error'
  >('loading')
  const [childId, setChildId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!showForm || !isParent) return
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
  }, [showForm, isParent])

  const today = new Date().toISOString().slice(0, 10)

  async function submitRequest() {
    if (isParent && !childId)
      return setError('Add a child profile before requesting a lesson.')
    if (!date) return setError('Pick a date for the lesson.')
    if (endTime <= startTime)
      return setError('End time must be after start time.')
    if (format === 'in-person' && area === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(customAddress)
      if (issue) return setError(t(issue))
    }
    setError(null)
    const child = isParent ? children.find((c) => c.id === childId) : null
    if (isParent && !child)
      return setError('Pick which child this lesson is for.')
    setSubmitting(true)
    const { error: bookingError } = await createBooking({
      childId: child?.id ?? null,
      childName: child?.name ?? authUser?.name ?? 'Student',
      teacherId: teacher.id,
      teacherName: teacher.name,
      subject: `${subject} · ${teacher.grades}`,
      date,
      time: `${startTime}–${endTime}`,
      format: format === 'online' ? 'Online' : 'In person',
      area:
        format === 'online'
          ? 'Online'
          : resolveAreaSelection(area, customAddress).area,
      customAddress:
        format === 'in-person'
          ? resolveAreaSelection(area, customAddress).customAddress
          : null,
      priceEtb: totalEtb,
      unitPriceEtb: teacher.priceEtb,
      priceType: teacher.priceType,
      priceQuantity: quantity,
      note: note || undefined,
    })
    setSubmitting(false)
    if (bookingError) {
      setError(bookingError)
      return
    }
    saveBookingPrefs({ subject, area, format }) // selection only, never the exact address
    toast.success(t('phase2.request_sent', { name: teacher.name }))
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
              Verified
            </Badge>
          ) : (
            <Badge variant='outline'>Verification pending</Badge>
          )}
        </DialogTitle>
        <DialogDescription>
          {teacher.subjects.join(' · ')} · {teacher.grades}
        </DialogDescription>
      </DialogHeader>
      <div className='space-y-4 text-sm'>
        {showForm ? (
          <>
            <p className='font-medium'>
              {t('phase2.request_teacher_named', { name: teacher.name })}
            </p>
            <div className='rounded-xl border bg-muted/40 p-3'>
              <p className='text-xs text-muted-foreground'>Price</p>
              <p className='text-2xl font-semibold'>
                {teacher.priceEtb > 0
                  ? formatPrice(teacher.priceEtb, teacher.priceType)
                  : t('phase2.price_not_set')}
              </p>
              {teacher.priceEtb > 0 && (
                <div className='mt-3 space-y-1.5'>
                  <Label htmlFor='req-qty'>
                    How many {priceUnit(teacher.priceType, 2)}?
                  </Label>
                  <Input
                    id='req-qty'
                    type='number'
                    min={quantityStep(teacher.priceType)}
                    max={quantityMax(teacher.priceType)}
                    step={quantityStep(teacher.priceType)}
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(
                        Math.min(
                          quantityMax(teacher.priceType),
                          Math.max(
                            quantityStep(teacher.priceType),
                            Number(e.target.value) ||
                              quantityStep(teacher.priceType)
                          )
                        )
                      )
                    }
                  />
                  <p className='font-semibold'>
                    Total to pay: ETB {totalEtb.toLocaleString()}
                  </p>
                </div>
              )}
              <p className='mt-1 text-xs text-muted-foreground'>
                {t('phase2.booking_defaults_note')}
              </p>
            </div>
            {isParent && (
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
                    <Link
                      to='/children'
                      className='font-medium text-primary underline'
                    >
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
                  {teacher.subjects.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>This teacher teaches</SelectLabel>
                      {teacher.subjects.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  <SelectGroup>
                    <SelectLabel>Ethiopian curriculum</SelectLabel>
                    {curriculumSubjects
                      .filter((s) => !teacher.subjects.includes(s))
                      .map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Extra skills</SelectLabel>
                    {extraSkills
                      .filter((s) => !teacher.subjects.includes(s))
                      .map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                  </SelectGroup>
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
                    aria-pressed={format === f}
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
            {format === 'in-person' && (
              <AreaPicker
                label={t('phase2.area')}
                selection={area}
                onSelectionChange={setArea}
                custom={customAddress}
                onCustomChange={setCustomAddress}
              />
            )}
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
            {error && (
              <p role='alert' className='text-sm text-destructive'>
                {error}
              </p>
            )}
            <div className='flex flex-col gap-2 sm:flex-row'>
              <Button
                className='flex-1'
                onClick={submitRequest}
                disabled={submitting || (isParent && children.length === 0)}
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
              <Stars value={teacher.rating} />
              <span className='text-muted-foreground'>
                {reviews.length} review{reviews.length === 1 ? '' : 's'}
              </span>
              <span className='font-semibold'>
                {formatPrice(teacher.priceEtb, teacher.priceType)}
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
                    <p className='mt-1 text-muted-foreground'>{review.body}</p>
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
              <Button
                className='min-h-11 flex-1'
                onClick={() => setShowForm(true)}
              >
                {t('phase2.request_teacher')}
              </Button>
              <Button
                variant='outline'
                className='flex-1'
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
            </div>
          </>
        )}
      </div>
    </DialogContent>
  )
}

function TeacherCard({
  teacher,
  index,
  onOpenProfile,
  onRequest,
}: {
  teacher: Teacher
  index: number
  onOpenProfile: () => void
  onRequest: () => void
}) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const visibleSubjects = expanded
    ? teacher.subjects
    : teacher.subjects.slice(0, 3)
  const hiddenCount = teacher.subjects.length - visibleSubjects.length
  const hasMore =
    teacher.subjects.length > 3 ||
    Boolean(teacher.grades) ||
    Boolean(teacher.bio)

  return (
    <article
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
          {teacher.avatarUrl ? (
            <img
              src={teacher.avatarUrl}
              alt={teacher.name}
              className='size-11 rounded-full object-cover'
            />
          ) : (
            initials(teacher.name)
          )}
        </span>
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <h2 className='truncate font-semibold'>
              <button
                type='button'
                className='truncate text-start hover:underline'
                onClick={onOpenProfile}
              >
                {teacher.name}
              </button>
            </h2>
            {teacher.verified ? (
              <Badge variant='secondary' className='shrink-0 gap-1 text-teal'>
                <ShieldCheck className='size-3.5' aria-hidden />
                Verified
              </Badge>
            ) : (
              <Badge variant='outline' className='shrink-0'>
                Verification pending
              </Badge>
            )}
          </div>
          {expanded && teacher.grades && (
            <p className='text-sm text-muted-foreground'>{teacher.grades}</p>
          )}
        </div>
        <Stars value={teacher.rating} />
      </div>

      <div className='flex flex-wrap gap-1.5'>
        {visibleSubjects.map((item) => (
          <Badge key={item} variant='secondary'>
            {item}
          </Badge>
        ))}
        {!expanded && hiddenCount > 0 && (
          <button
            type='button'
            onClick={() => setExpanded(true)}
            aria-expanded={expanded}
            className='rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
          >
            <Badge variant='outline'>+{hiddenCount} more</Badge>
          </button>
        )}
      </div>

      {expanded && teacher.bio && (
        <p className='text-sm leading-6 text-muted-foreground'>{teacher.bio}</p>
      )}

      <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground'>
        <span className='flex items-center gap-1'>
          <MapPin className='size-4' /> {teacher.area}
        </span>
        {teacher.online && (
          <span className='flex items-center gap-1'>
            <Video className='size-4' /> Online
          </span>
        )}
        {teacher.inPerson && <span>In person</span>}
      </div>

      <div className='mt-auto space-y-2 border-t pt-3'>
        <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-2'>
          <span className='shrink-0 font-semibold whitespace-nowrap'>
            {formatPrice(teacher.priceEtb, teacher.priceType)}
          </span>
          {hasMore && (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              className='min-h-11 px-3'
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'See less' : 'See more'}
              <ChevronDown
                className={cn(
                  'size-4 transition-transform',
                  expanded && 'rotate-180'
                )}
                aria-hidden
              />
            </Button>
          )}
        </div>
        <Button className='min-h-11 w-full' onClick={onRequest}>
          {t('phase2.request_teacher')}
        </Button>
      </div>
    </article>
  )
}

export function TeachersPage() {
  const route = getRouteApi('/_authenticated/teachers/')
  const navigate = route.useNavigate()
  // Landing subject cards link in as /teachers?subject=Physics.
  const { subject: subjectParam, teacher: teacherParam } = route.useSearch()

  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState(() =>
    subjectParam && (subjects as readonly string[]).includes(subjectParam)
      ? subjectParam
      : 'all'
  )
  const [area, setArea] = useState('all')
  const [format, setFormat] = useState('all')
  const [priceType, setPriceType] = useState('all')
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
      if (priceType !== 'all' && teacher.priceType !== priceType) return false
      return true
    })

    return filtered.sort((a, b) => {
      if (sort === 'price_low') return a.priceEtb - b.priceEtb
      if (sort === 'price_high') return b.priceEtb - a.priceEtb
      return b.rating - a.rating
    })
  }, [teachers, query, subject, area, format, priceType, sort])

  const hasFilters =
    query !== '' ||
    subject !== 'all' ||
    area !== 'all' ||
    format !== 'all' ||
    priceType !== 'all'

  const activeFilters = [subject, area, format, priceType].filter(
    (v) => v !== 'all'
  ).length

  function clearFilters() {
    setQuery('')
    setSubject('all')
    setArea('all')
    setFormat('all')
    setPriceType('all')
    navigate({ search: {}, replace: true })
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
          navigate({
            search: (prev) => ({
              ...prev,
              subject: next === 'all' ? undefined : next,
            }),
            replace: true,
          })
        }}
        aria-label='Filter by subject'
      >
        <option value='all'>All subjects</option>
        <optgroup label='Ethiopian curriculum'>
          {curriculumSubjects.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </optgroup>
        <optgroup label='Extra skills'>
          {extraSkills.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </optgroup>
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
        {customAreaOptions(teachers.map((teacher) => teacher.area)).map(
          (item) => (
            <option key={item} value={item}>
              {item}
            </option>
          )
        )}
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
        value={priceType}
        onChange={(e) => setPriceType(e.target.value)}
        aria-label='Filter by price type'
      >
        <option value='all'>All price types</option>
        {priceTypes.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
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
    </>
  )

  return (
    <>
      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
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
        {/* Search + filters */}
        <div className='space-y-3 rounded-[1.75rem] border border-border/70 bg-card/80 p-3 shadow-soft backdrop-blur sm:p-4'>
          <div className='relative'>
            <Search
              aria-hidden
              className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Search by name or subject…'
              className='ps-9'
              aria-label='Search teachers'
              type='search'
              autoComplete='off'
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
            <Button variant='ghost' size='sm' onClick={clearFilters}>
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
              loading='lazy'
              decoding='async'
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
              <TeacherCard
                key={teacher.id}
                teacher={teacher}
                index={index}
                onOpenProfile={() => {
                  setRequestOnOpen(false)
                  setSelected(teacher)
                }}
                onRequest={() => {
                  setRequestOnOpen(true)
                  setSelected(teacher)
                }}
              />
            ))}
          </div>
        )}

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Teacher profiles are listed by teachers themselves — check each
          profile's verification status before booking.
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
            key={`${selected.id}-${requestOnOpen ? 'request' : 'profile'}`}
            teacher={selected}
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
