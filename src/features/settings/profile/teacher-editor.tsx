import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  BookOpen,
  Briefcase,
  CalendarClock,
  Clock,
  Eye,
  FileBadge,
  Globe,
  GraduationCap,
  Languages,
  Link2,
  MapPin,
  Monitor,
  Sparkles,
  UserRound,
  Video,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { useOwnProfile } from '@/hooks/use-own-profile'
import {
  fetchOwnTeacherRow,
  saveOwnTeacherProfile,
  type Teacher,
  type TeacherCategory,
} from '@/lib/teachers'
import {
  fetchTeacherAvailability,
  saveOwnAvailability,
  type AvailabilityWindow,
} from '@/lib/availability'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { QrCard } from '@/components/qr-card'
import {
  AREA_OPTIONS,
  ChipPicker,
  DAY_OPTIONS,
  EditorBanner,
  Field,
  FormError,
  GRADE_OPTIONS,
  LANGUAGE_OPTIONS,
  ListEditor,
  MiniStat,
  NotesTextarea,
  SUBJECT_OPTIONS,
  SaveBar,
  SectionCard,
  SelectField,
  ToggleRow,
  asString,
  asStringArray,
  initialsOf,
  isValidLink,
  prefsSection,
  useSaver,
  type EditorProps,
} from './shared'

/**
 * Loads the signed-in teacher's own directory row from Supabase before
 * mounting the form — the row (not `me.prefs`) is the real source of truth
 * for every public-directory field now, so the "basics/teaching" tabs must
 * start from what is actually stored, not a stale local default.
 */
export function TeacherEditor(props: EditorProps) {
  const [ownTeacher, setOwnTeacher] = useState<Teacher | null | undefined>(
    undefined
  )

  useEffect(() => {
    let cancelled = false
    fetchOwnTeacherRow().then((row) => {
      if (!cancelled) setOwnTeacher(row)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (ownTeacher === undefined) {
    return (
      <div className='space-y-4' aria-busy='true' aria-label='Loading teacher profile'>
        <Skeleton className='h-28 w-full rounded-2xl' />
        <Skeleton className='h-96 w-full rounded-2xl' />
      </div>
    )
  }

  return <TeacherEditorForm {...props} ownTeacher={ownTeacher} />
}

function TeacherEditorForm({
  me,
  email,
  onSaved,
  ownTeacher,
}: EditorProps & { ownTeacher: Teacher | null }) {
  const profile = prefsSection(me, 'profile')

  const initial = {
    name: me.name,
    phone: me.phone,
    username: asString(profile.username, me.email.split('@')[0]),
    headline: ownTeacher?.headline ?? '',
    bio: asString(profile.bio, ownTeacher?.bio ?? ''),
    subjects: ownTeacher?.subjects.length ? ownTeacher.subjects : ['Mathematics'],
    grades: ownTeacher?.grades
      ? ownTeacher.grades.split(',').map((g) => g.trim()).filter(Boolean)
      : ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
    languages: ownTeacher?.languages.length
      ? ownTeacher.languages
      : ['Amharic', 'English'],
    priceEtb: String(ownTeacher?.priceEtb ?? 350),
    area: AREA_OPTIONS.includes(ownTeacher?.area ?? '')
      ? (ownTeacher?.area ?? AREA_OPTIONS[0])
      : AREA_OPTIONS[0],
    online: ownTeacher?.online ?? true,
    inPerson: ownTeacher?.inPerson ?? false,
    experienceYears:
      ownTeacher?.experienceYears != null ? String(ownTeacher.experienceYears) : '',
    qualifications: ownTeacher?.qualifications ?? '',
    certifications: ownTeacher?.certifications ?? '',
    cvUrl: ownTeacher?.cvUrl ?? '',
    introVideoUrl: ownTeacher?.introVideoUrl ?? '',
    freeTimes: ownTeacher?.freeTimes ?? [],
    category: (ownTeacher?.category ?? 'tutoring') as TeacherCategory,
    urls: asStringArray(profile.urls),
  }

  const { t } = useI18n()
  const [form, setForm] = useState(initial)
  const [windows, setWindows] = useState<AvailabilityWindow[]>([])
  const [availabilityUnavailable, setAvailabilityUnavailable] =
    useState(false)
  useEffect(() => {
    if (!ownTeacher) return
    let cancelled = false
    fetchTeacherAvailability(ownTeacher.id).then((result) => {
      if (cancelled) return
      setWindows(result.windows)
      setAvailabilityUnavailable(result.status === 'unavailable')
    })
    return () => {
      cancelled = true
    }
  }, [ownTeacher])
  const [tab, setTab] = useState('basics')
  const [error, setError] = useState('')
  const { saving, save } = useSaver(email, onSaved)

  function update<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function reset() {
    setForm(initial)
    setError('')
  }

  const checks = [
    form.headline.trim().length > 0,
    form.bio.trim().length >= 20,
    form.subjects.length > 0,
    form.grades.length > 0,
    form.languages.length > 0,
    form.priceEtb.trim().length > 0,
    form.area.trim().length > 0,
    form.online || form.inPerson,
    form.experienceYears.trim().length > 0,
    form.qualifications.trim().length > 0,
    form.certifications.trim().length > 0,
    form.cvUrl.trim().length > 0 || form.introVideoUrl.trim().length > 0,
    form.freeTimes.some((slot) => slot.trim().length > 0),
  ]
  const completion = Math.round(
    (checks.filter(Boolean).length / checks.length) * 100
  )

  const modeLabel =
    form.online && form.inPerson
      ? 'Online + in-person'
      : form.online
        ? 'Online'
        : form.inPerson
          ? 'In-person'
          : 'Not set'

  function validate(): string | null {
    if (form.name.trim().length < 2) {
      return 'Please enter your full name (at least 2 characters).'
    }
    if (form.username.trim().length < 2) {
      return 'Your public username must be at least 2 characters.'
    }
    if (form.subjects.length === 0) {
      return 'Choose at least one subject you teach.'
    }
    if (form.grades.length === 0) {
      return 'Choose at least one grade level.'
    }
    const price = Number(form.priceEtb)
    if (!Number.isFinite(price) || price < 0 || form.priceEtb.trim() === '') {
      return 'Enter an hourly rate in ETB (0 or more).'
    }
    if (form.experienceYears.trim()) {
      const years = Number(form.experienceYears)
      if (!Number.isFinite(years) || years < 0 || years > 60) {
        return 'Years of experience must be a number between 0 and 60.'
      }
    }
    if (!form.online && !form.inPerson) {
      return 'Choose at least one teaching mode: online or in-person.'
    }
    if (form.cvUrl.trim() && !isValidLink(form.cvUrl)) {
      return 'CV link must be a valid http(s) URL or /path.'
    }
    if (form.introVideoUrl.trim() && !isValidLink(form.introVideoUrl)) {
      return 'Intro video link must be a valid http(s) URL or /path.'
    }
    if (form.urls.some((url) => url.trim() && !isValidLink(url))) {
      return 'One of your profile links is not a valid URL.'
    }
    return null
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const issue = validate()
    if (issue) {
      setError(issue)
      toast.error(issue)
      return
    }
    setError('')
    const freeTimes = form.freeTimes.map((slot) => slot.trim()).filter(Boolean)
    const urls = form.urls.map((url) => url.trim()).filter(Boolean)

    // The real source of truth for the public directory: writes straight to
    // the `teachers` table in Supabase (RLS: only the signed-in owner can
    // insert/update their own row), not a local preview-only preference blob.
    const { error: directoryError } = await saveOwnTeacherProfile({
      name: form.name.trim(),
      subjects: form.subjects,
      grades: form.grades.join(', '),
      priceEtb: Math.round(Number(form.priceEtb) || 0),
      area: form.area,
      online: form.online,
      inPerson: form.inPerson,
      bio: form.bio.trim(),
      freeTimes,
      headline: form.headline.trim(),
      languages: form.languages,
      experienceYears: form.experienceYears.trim()
        ? Math.max(0, Math.round(Number(form.experienceYears) || 0))
        : null,
      qualifications: form.qualifications.trim(),
      certifications: form.certifications.trim(),
      cvUrl: form.cvUrl.trim(),
      introVideoUrl: form.introVideoUrl.trim(),
      category: form.category,
    })
    if (directoryError) {
      setError(directoryError)
      toast.error(directoryError)
      return
    }

    // Structured weekly windows (Phase 4). If the migration is not applied
    // yet, say so honestly instead of pretending slots were saved.
    const validWindows = windows.filter(
      (window) => window.endTime > window.startTime
    )
    const availabilityResult = await saveOwnAvailability(validWindows)
    if (availabilityResult.unavailable) {
      toast.info(
        'Availability slots are not available yet — your profile was saved, but weekly windows will only take effect once the Phase 4 database update is applied.'
      )
    } else if (availabilityResult.error) {
      toast.error(availabilityResult.error)
    }

    await save(
      {
        name: form.name.trim(),
        phone: form.phone.trim(),
        prefs: {
          profile: {
            username: form.username.trim(),
            bio: form.bio.trim(),
            urls,
          },
        },
      },
      'Teacher profile saved — now live in the public directory'
    )
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <EditorBanner
        icon={GraduationCap}
        eyebrow='Teacher studio'
        title='Advanced teacher profile'
        description='Build a complete public profile: subjects, pricing, credentials, availability and intro media. Everything here is saved to your account and mirrored to the public teacher directory.'
      >
        <div className='flex flex-col items-start gap-2 sm:items-end'>
          <div className='flex items-center gap-2'>
            <Badge variant='secondary'>Profile strength {completion}%</Badge>
            <Badge variant='outline'>Teacher</Badge>
          </div>
          <div className='h-2 w-44 overflow-hidden rounded-full bg-muted'>
            <div
              className='h-full rounded-full bg-primary transition-all'
              style={{ width: `${completion}%` }}
            />
          </div>
        </div>
      </EditorBanner>

      <FormError message={error} />

      <div className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]'>
        <Tabs value={tab} onValueChange={setTab} className='min-w-0'>
          <TabsList className='h-auto w-full flex-wrap justify-start gap-1'>
            <TabsTrigger value='basics' className='h-8'>
              <UserRound className='size-3.5' />
              Basics
            </TabsTrigger>
            <TabsTrigger value='teaching' className='h-8'>
              <BookOpen className='size-3.5' />
              Teaching
            </TabsTrigger>
            <TabsTrigger value='credentials' className='h-8'>
              <FileBadge className='size-3.5' />
              Credentials
            </TabsTrigger>
            <TabsTrigger value='availability' className='h-8'>
              <CalendarClock className='size-3.5' />
              Availability
            </TabsTrigger>
          </TabsList>

          <TabsContent value='basics' className='mt-2 space-y-4'>
            <SectionCard
              icon={UserRound}
              title='Identity'
              description='Your name, handle and how students reach you.'
            >
              <div className='grid gap-3 sm:grid-cols-2'>
                <Field label='Full name'>
                  <Input
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder='e.g. Dawit Bekele'
                    autoComplete='name'
                  />
                </Field>
                <Field
                  label='Public username'
                  hint='Shown on your profile and reviews.'
                >
                  <Input
                    value={form.username}
                    onChange={(e) => update('username', e.target.value)}
                    placeholder='e.g. dawit.maths'
                  />
                </Field>
                <Field label='Phone number' className='sm:col-span-2'>
                  <Input
                    value={form.phone}
                    onChange={(e) => update('phone', e.target.value)}
                    placeholder='+251 9xx xxx xxx'
                    inputMode='tel'
                  />
                </Field>
              </div>
              <Field
                label='Headline'
                hint='One line shown under your name in teacher search.'
              >
                <Input
                  value={form.headline}
                  onChange={(e) => update('headline', e.target.value)}
                  placeholder='e.g. Maths & Physics tutor for Grades 9–12'
                  maxLength={90}
                />
              </Field>
              <Field
                label='About you'
                hint='Teaching style, results, how you run lessons.'
              >
                <NotesTextarea
                  value={form.bio}
                  onChange={(value) => update('bio', value)}
                  placeholder='Tell students how you teach, what you specialise in, and what they will achieve.'
                  rows={5}
                />
              </Field>
              <Field
                label='Public links'
                hint='Website, Telegram channel, YouTube and more.'
              >
                <ListEditor
                  icon={Link2}
                  items={form.urls}
                  onChange={(urls) => update('urls', urls)}
                  placeholder='https://t.me/yourchannel'
                  addLabel='Add link'
                  inputType='url'
                />
              </Field>
            </SectionCard>
          </TabsContent>

          <TabsContent value='teaching' className='mt-2 space-y-4'>
            <SectionCard
              icon={BookOpen}
              title='Subjects & grade levels'
              description='Pick everything you can teach. Add custom subjects if yours is not listed.'
            >
              <div className='space-y-1.5'>
                <p className='text-sm font-medium'>
                  {t('phase4.category_all')}
                </p>
                <div className='flex gap-2'>
                  {(
                    [
                      ['tutoring', t('phase4.category_tutoring')],
                      ['training', t('phase4.category_training')],
                    ] as [TeacherCategory, string][]
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type='button'
                      aria-pressed={form.category === value}
                      onClick={() => update('category', value)}
                      className={
                        form.category === value
                          ? 'min-h-11 flex-1 rounded-xl border border-primary bg-primary/10 px-3 py-2 text-sm text-primary'
                          : 'min-h-11 flex-1 rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground'
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className='text-xs text-muted-foreground'>
                  {t('phase4.trainee_note')}
                </p>
              </div>
              <div className='space-y-1.5'>
                <p className='text-sm font-medium'>Subjects</p>
                <ChipPicker
                  options={SUBJECT_OPTIONS}
                  selected={form.subjects}
                  onChange={(subjects) => update('subjects', subjects)}
                  allowCustom
                  customPlaceholder='Add a subject, e.g. Coding'
                />
              </div>
              <div className='space-y-1.5'>
                <p className='text-sm font-medium'>Grades</p>
                <ChipPicker
                  options={GRADE_OPTIONS}
                  selected={form.grades}
                  onChange={(grades) => update('grades', grades)}
                />
              </div>
            </SectionCard>

            <SectionCard
              icon={Wallet}
              title='Pricing, location & experience'
              description='Students filter by price, city area and mode.'
            >
              <div className='grid gap-3 sm:grid-cols-2'>
                <Field
                  label='Hourly rate (ETB)'
                  hint='Set 0 for free trial lessons only.'
                >
                  <Input
                    type='number'
                    min={0}
                    inputMode='numeric'
                    value={form.priceEtb}
                    onChange={(e) => update('priceEtb', e.target.value)}
                    placeholder='350'
                  />
                </Field>
                <Field
                  label='Years of experience'
                  hint='Total years of teaching.'
                >
                  <Input
                    type='number'
                    min={0}
                    max={60}
                    inputMode='numeric'
                    value={form.experienceYears}
                    onChange={(e) => update('experienceYears', e.target.value)}
                    placeholder='5'
                  />
                </Field>
                <SelectField
                  label='Primary area'
                  value={form.area}
                  onValueChange={(value) => update('area', value)}
                  options={AREA_OPTIONS}
                  className='sm:col-span-2'
                />
              </div>
              <div className='grid gap-2 sm:grid-cols-2'>
                <ToggleRow
                  icon={Monitor}
                  label='Online lessons'
                  hint='Video calls and live classes'
                  checked={form.online}
                  onCheckedChange={(checked) => update('online', checked)}
                />
                <ToggleRow
                  icon={MapPin}
                  label='In-person lessons'
                  hint='At a library or student home'
                  checked={form.inPerson}
                  onCheckedChange={(checked) => update('inPerson', checked)}
                />
              </div>
            </SectionCard>

            <SectionCard
              icon={Languages}
              title='Languages you teach in'
              description='Add every language you can comfortably run a lesson in.'
            >
              <ChipPicker
                options={LANGUAGE_OPTIONS}
                selected={form.languages}
                onChange={(languages) => update('languages', languages)}
                allowCustom
                customPlaceholder='Add a language'
              />
            </SectionCard>
          </TabsContent>

          <TabsContent value='credentials' className='mt-2 space-y-4'>
            <SectionCard
              icon={BadgeCheck}
              title='Qualifications & certifications'
              description='Admin reviewers use these when verifying your profile.'
            >
              <Field
                label='Qualifications'
                hint='Degrees, institutions, graduation years.'
              >
                <NotesTextarea
                  value={form.qualifications}
                  onChange={(value) => update('qualifications', value)}
                  placeholder='e.g. BSc in Mathematics, Addis Ababa University, 2019'
                  rows={3}
                />
              </Field>
              <Field
                label='Certifications & training'
                hint='Teaching certificates, first aid, subject awards...'
              >
                <NotesTextarea
                  value={form.certifications}
                  onChange={(value) => update('certifications', value)}
                  placeholder='e.g. TEFL 120-hour certificate, 2022'
                  rows={3}
                />
              </Field>
              <div className='flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs leading-5 text-muted-foreground'>
                <Sparkles className='mt-0.5 size-4 shrink-0 text-primary' />
                <span>
                  Profiles with complete credentials are reviewed faster and
                  rank higher in teacher search. Verification badges are granted
                  by admins only.
                </span>
              </div>
            </SectionCard>

            <SectionCard
              icon={Video}
              title='CV & intro media'
              description='Attach a public CV link and a short intro video.'
            >
              <Field
                label='CV link'
                hint='Google Drive, Dropbox or your website.'
              >
                <Input
                  type='url'
                  value={form.cvUrl}
                  onChange={(e) => update('cvUrl', e.target.value)}
                  placeholder='https://drive.google.com/...'
                />
              </Field>
              <Field
                label='Intro video link'
                hint='YouTube, Vimeo or a direct .mp4 / .webm link.'
              >
                <Input
                  type='url'
                  value={form.introVideoUrl}
                  onChange={(e) => update('introVideoUrl', e.target.value)}
                  placeholder='https://youtu.be/...'
                />
              </Field>
            </SectionCard>
          </TabsContent>

          <TabsContent value='availability' className='mt-2 space-y-4'>
            <SectionCard
              icon={CalendarClock}
              title='Weekly availability'
              description='Add the time slots students can book. Tap a day to start a slot.'
            >
              <div className='flex flex-wrap gap-1.5'>
                {DAY_OPTIONS.map((day) => (
                  <button
                    key={day}
                    type='button'
                    onClick={() =>
                      update('freeTimes', [...form.freeTimes, `${day} · `])
                    }
                    className='inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground'
                  >
                    <Clock className='size-3' />
                    {day}
                  </button>
                ))}
              </div>
              <ListEditor
                icon={Clock}
                items={form.freeTimes}
                onChange={(freeTimes) => update('freeTimes', freeTimes)}
                placeholder='e.g. Saturday · 16:00 – 17:00'
                addLabel='Add time slot'
              />
              <p className='text-xs text-muted-foreground'>
                Free-text times are shown on your profile. Learners can
                request these times; a lesson is only confirmed once you
                accept it. Empty rows are ignored when saving.
              </p>
              <div className='space-y-2 border-t pt-3'>
                <p className='text-sm font-medium'>
                  {t('phase4.pick_slot')} — weekly windows
                </p>
                {availabilityUnavailable && (
                  <p className='text-xs text-muted-foreground' role='status'>
                    Structured availability is not switched on yet. You can
                    prepare windows here; they will take effect once the
                    Phase 4 database update is applied.
                  </p>
                )}
                {windows.map((window, index) => (
                  <div
                    key={index}
                    className='flex flex-wrap items-center gap-2'
                  >
                    <select
                      aria-label='Weekday'
                      className='min-h-11 rounded-xl border border-border bg-background px-2 text-sm'
                      value={window.weekday}
                      onChange={(event) =>
                        setWindows((current) =>
                          current.map((item, i) =>
                            i === index
                              ? { ...item, weekday: Number(event.target.value) }
                              : item
                          )
                        )
                      }
                    >
                      {DAY_OPTIONS.map((day, dayIndex) => (
                        <option key={day} value={(dayIndex + 1) % 7}>
                          {day}
                        </option>
                      ))}
                    </select>
                    <Input
                      type='time'
                      aria-label={t('phase4.start')}
                      className='w-32'
                      value={window.startTime}
                      onChange={(event) =>
                        setWindows((current) =>
                          current.map((item, i) =>
                            i === index
                              ? { ...item, startTime: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                    <Input
                      type='time'
                      aria-label={t('phase4.end')}
                      className='w-32'
                      value={window.endTime}
                      onChange={(event) =>
                        setWindows((current) =>
                          current.map((item, i) =>
                            i === index
                              ? { ...item, endTime: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='min-h-11'
                      onClick={() =>
                        setWindows((current) =>
                          current.filter((_, i) => i !== index)
                        )
                      }
                    >
                      {t('common.clear')}
                    </Button>
                  </div>
                ))}
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='min-h-11'
                  onClick={() =>
                    setWindows((current) => [
                      ...current,
                      { weekday: 6, startTime: '09:00', endTime: '12:00' },
                    ])
                  }
                >
                  Add weekly window
                </Button>
              </div>
            </SectionCard>
          </TabsContent>
        </Tabs>

        <aside className='space-y-4 xl:sticky xl:top-4 xl:self-start'>
          <SectionCard
            icon={Eye}
            title='Public preview'
            description='How students see your profile.'
          >
            <div className='space-y-3'>
              <div className='flex items-center gap-3'>
                <span className='grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-lg font-bold text-primary'>
                  {initialsOf(form.name || 'Teacher')}
                </span>
                <div className='min-w-0'>
                  <p className='truncate font-semibold'>
                    {form.name || 'Your name'}
                  </p>
                  <p className='line-clamp-2 text-xs text-muted-foreground'>
                    {form.headline || 'Your headline appears here'}
                  </p>
                </div>
              </div>

              <div className='flex flex-wrap gap-1.5'>
                {form.subjects.length > 0 ? (
                  form.subjects.map((subject) => (
                    <Badge key={subject} variant='secondary'>
                      {subject}
                    </Badge>
                  ))
                ) : (
                  <Badge variant='outline'>Add subjects</Badge>
                )}
              </div>

              <p className='max-h-28 overflow-y-auto text-xs leading-5 whitespace-pre-line text-muted-foreground'>
                {form.bio ||
                  'Your bio will appear here. Tell students what makes your lessons different.'}
              </p>

              <div className='grid grid-cols-2 gap-2'>
                <MiniStat
                  label='Rate'
                  value={`${form.priceEtb || '0'} ETB/hr`}
                />
                <MiniStat
                  label='Experience'
                  value={
                    form.experienceYears ? `${form.experienceYears} yrs` : 'New'
                  }
                />
                <MiniStat
                  label='Area'
                  value={form.area.split(',')[0] || 'Not set'}
                />
                <MiniStat label='Mode' value={modeLabel} />
              </div>

              {form.grades.length > 0 && (
                <div className='flex items-start gap-2 text-xs text-muted-foreground'>
                  <Briefcase className='mt-0.5 size-3.5 shrink-0' />
                  <span>{form.grades.join(' · ')}</span>
                </div>
              )}

              {form.languages.length > 0 && (
                <div className='flex items-start gap-2 text-xs text-muted-foreground'>
                  <Globe className='mt-0.5 size-3.5 shrink-0' />
                  <span>{form.languages.join(', ')}</span>
                </div>
              )}

              {form.freeTimes.filter((slot) => slot.trim()).length > 0 && (
                <div className='space-y-1 rounded-xl border border-border bg-background/60 p-2.5'>
                  <p className='text-[11px] font-semibold tracking-wide text-muted-foreground uppercase'>
                    Next available slots
                  </p>
                  {form.freeTimes
                    .filter((slot) => slot.trim())
                    .slice(0, 4)
                    .map((slot, index) => (
                      <p
                        key={`${slot}-${index}`}
                        className='flex items-center gap-1.5 text-xs'
                      >
                        <Clock className='size-3 text-primary' />
                        {slot}
                      </p>
                    ))}
                </div>
              )}

              {(form.cvUrl || form.introVideoUrl) && (
                <div className='flex flex-wrap gap-2 border-t pt-3 text-xs'>
                  {form.cvUrl && (
                    <span className='inline-flex items-center gap-1 text-primary'>
                      <FileBadge className='size-3.5' /> CV attached
                    </span>
                  )}
                  {form.introVideoUrl && (
                    <span className='inline-flex items-center gap-1 text-primary'>
                      <Video className='size-3.5' /> Intro video
                    </span>
                  )}
                </div>
              )}
            </div>
          </SectionCard>

          <ProfileQrCard />
        </aside>
      </div>

      <SaveBar saving={saving} label='Save teacher profile' onReset={reset} />
    </form>
  )
}

/**
 * Permanent QR code for this teacher's public profile. Always encodes the
 * same URL (keyed on their Supabase `teacher_slug`), so it can be printed
 * once and reused — unlike the per-lesson attendance QR in Attendance.
 */
function ProfileQrCard() {
  const { profile, loading } = useOwnProfile()

  if (loading) {
    return (
      <SectionCard
        icon={Sparkles}
        title='Your profile QR code'
        description='Loading…'
      >
        <div className='h-40 animate-pulse rounded-2xl bg-muted' />
      </SectionCard>
    )
  }

  if (!profile?.teacher_slug) {
    return null
  }

  const url = `${window.location.origin}/t/${profile.teacher_slug}`

  return (
    <SectionCard
      icon={Sparkles}
      title='Your profile QR code'
      description='Print it on flyers or share it in class — scanning it opens your public Abqi profile so students can book you.'
    >
      <QrCard
        title='Public profile'
        description='Opens your booking page, no sign-in required to view.'
        url={url}
        fileName={`abqi-${profile.teacher_slug}-profile-qr.png`}
      />
    </SectionCard>
  )
}
