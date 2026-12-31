import { useState } from 'react'
import {
  BookOpen,
  CalendarCheck,
  GraduationCap,
  Laptop,
  MapPin,
  School,
  Target,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  CUSTOM_AREA_VALUE,
  areaSelectionFor,
  customAddressFromPrefs,
  resolveAreaSelection,
  validateCustomAddress,
  type CustomAddress,
} from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { AreaPicker } from '@/components/area-picker'
import {
  AREA_OPTIONS,
  ChipPicker,
  EditorBanner,
  Field,
  FormError,
  GRADE_OPTIONS,
  MiniStat,
  NotesTextarea,
  SUBJECT_OPTIONS,
  SaveBar,
  SectionCard,
  SelectField,
  asString,
  asStringArray,
  initialsOf,
  isValidLink,
  prefsSection,
  useSaver,
  type EditorProps,
} from './shared'

const FORMAT_OPTIONS = ['Online', 'In-person', 'Both (online + in-person)']
const WEEKLY_GOAL_OPTIONS = [
  '1–2 hours per week',
  '3–4 hours per week',
  '5–6 hours per week',
  '7+ hours per week',
]
const GRADE_CHOICES = [...GRADE_OPTIONS]

export function LearnerEditor({ me, email, onSaved }: EditorProps) {
  const profile = prefsSection(me, 'profile')
  const learner = prefsSection(me, 'learner')

  const initial = {
    name: me.name,
    phone: me.phone,
    username: asString(profile.username, me.email.split('@')[0]),
    bio: asString(profile.bio, asString(learner.bio)),
    grade: GRADE_OPTIONS.includes(asString(learner.grade))
      ? asString(learner.grade)
      : 'Grade 10',
    school: asString(learner.school),
    ...(() => {
      const initialArea = areaSelectionFor(
        asString(learner.city),
        customAddressFromPrefs(learner.customAddress),
        AREA_OPTIONS[0]
      )
      return { city: initialArea.selection, customAddress: initialArea.custom }
    })(),
    subjects: asStringArray(learner.subjects),
    format: FORMAT_OPTIONS.includes(asString(learner.format))
      ? asString(learner.format)
      : FORMAT_OPTIONS[2],
    weeklyGoal: WEEKLY_GOAL_OPTIONS.includes(asString(learner.weeklyGoal))
      ? asString(learner.weeklyGoal)
      : WEEKLY_GOAL_OPTIONS[1],
    goals: asString(learner.goals),
    urls: asStringArray(profile.urls),
  }

  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const { saving, save } = useSaver(email, onSaved)
  const { t } = useI18n()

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

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (form.name.trim().length < 2) {
      const issue = 'Please enter your name (at least 2 characters).'
      setError(issue)
      toast.error(issue)
      return
    }
    if (form.username.trim().length < 2) {
      const issue = 'Your username must be at least 2 characters.'
      setError(issue)
      toast.error(issue)
      return
    }
    if (form.subjects.length === 0) {
      const issue = 'Pick at least one subject you want to learn.'
      setError(issue)
      toast.error(issue)
      return
    }
    if (form.city === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(form.customAddress)
      if (issue) {
        setError(t(issue))
        toast.error(t(issue))
        return
      }
    }
    if (form.urls.some((url) => url.trim() && !isValidLink(url))) {
      const issue = 'One of your profile links is not a valid URL.'
      setError(issue)
      toast.error(issue)
      return
    }
    setError('')
    await save(
      {
        name: form.name.trim(),
        phone: form.phone.trim(),
        prefs: {
          profile: {
            username: form.username.trim(),
            bio: form.bio.trim(),
            urls: form.urls.map((url) => url.trim()).filter(Boolean),
          },
          learner: {
            grade: form.grade,
            school: form.school.trim(),
            city: resolveAreaSelection(form.city, form.customAddress).area,
            customAddress: resolveAreaSelection(form.city, form.customAddress)
              .customAddress,
            subjects: form.subjects,
            format: form.format,
            weeklyGoal: form.weeklyGoal,
            goals: form.goals.trim(),
            bio: form.bio.trim(),
          },
        },
      },
      'Student profile saved'
    )
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <EditorBanner
        icon={GraduationCap}
        eyebrow='Student profile'
        title='Your learning profile'
        description='Tell teachers what you are studying and how you like to learn. It helps match you with the right tutor in seconds.'
      >
        <Badge variant='secondary'>Student</Badge>
      </EditorBanner>

      <FormError message={error} />

      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]'>
        <div className='min-w-0 space-y-4'>
          <SectionCard
            icon={UserRound}
            title='Who you are'
            description='Basic details shown on your student profile.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field label='Full name'>
                <Input
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder='e.g. Hana Mohammed'
                  autoComplete='name'
                />
              </Field>
              <Field label='Username'>
                <Input
                  value={form.username}
                  onChange={(e) => update('username', e.target.value)}
                  placeholder='e.g. hana.m'
                />
              </Field>
              <Field label='Phone number (optional)' className='sm:col-span-2'>
                <Input
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  placeholder='+251 9xx xxx xxx'
                  inputMode='tel'
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard
            icon={School}
            title='School & study level'
            description='Where you study and which grade you are in.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <SelectField
                label='Grade'
                value={form.grade}
                onValueChange={(value) => update('grade', value)}
                options={GRADE_CHOICES}
              />
              <Field label='School / university (optional)'>
                <Input
                  value={form.school}
                  onChange={(e) => update('school', e.target.value)}
                  placeholder='e.g. Addis Ketema Secondary'
                />
              </Field>
              <AreaPicker
                label='City / area'
                selection={form.city}
                onSelectionChange={(value) => update('city', value)}
                custom={form.customAddress}
                onCustomChange={(custom: CustomAddress) =>
                  update('customAddress', custom)
                }
                className='sm:col-span-2'
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={BookOpen}
            title='What you want to learn'
            description='Choose subjects, lesson format and your weekly study goal.'
          >
            <div className='space-y-1.5'>
              <p className='text-sm font-medium'>Subjects of interest</p>
              <ChipPicker
                options={SUBJECT_OPTIONS}
                  allCurriculum
                selected={form.subjects}
                onChange={(subjects) => update('subjects', subjects)}
                allowCustom
                customPlaceholder='Add a subject, e.g. Coding'
              />
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <SelectField
                label='Preferred lesson format'
                value={form.format}
                onValueChange={(value) => update('format', value)}
                options={FORMAT_OPTIONS}
              />
              <SelectField
                label='Weekly study goal'
                value={form.weeklyGoal}
                onValueChange={(value) => update('weeklyGoal', value)}
                options={WEEKLY_GOAL_OPTIONS}
              />
            </div>
            <Field
              label='Learning goals'
              hint='What do you want to achieve this term?'
            >
              <NotesTextarea
                value={form.goals}
                onChange={(value) => update('goals', value)}
                placeholder='e.g. Improve algebra problem solving and prepare for the Grade 10 national exam.'
                rows={4}
              />
            </Field>
            <Field label='Short bio (optional)'>
              <NotesTextarea
                value={form.bio}
                onChange={(value) => update('bio', value)}
                placeholder='A sentence or two about how you like to learn.'
                rows={3}
              />
            </Field>
          </SectionCard>
        </div>

        <aside className='space-y-4 lg:sticky lg:top-4 lg:self-start'>
          <section className='overflow-hidden rounded-2xl border border-primary/20 bg-card shadow-sm'>
            <div className='bg-gradient-to-br from-primary to-primary/70 p-4 text-primary-foreground'>
              <p className='text-[11px] font-semibold tracking-wider uppercase opacity-80'>
                Student pass
              </p>
              <div className='mt-3 flex items-center gap-3'>
                <span className='grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20 text-base font-bold backdrop-blur'>
                  {initialsOf(form.name || 'Student')}
                </span>
                <div className='min-w-0'>
                  <p className='truncate font-semibold'>
                    {form.name || 'Your name'}
                  </p>
                  <p className='truncate text-xs opacity-85'>
                    @{form.username || 'username'} · {form.grade}
                  </p>
                </div>
              </div>
            </div>
            <div className='space-y-3 p-4'>
              <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                <School className='size-3.5 shrink-0' />
                <span className='truncate'>
                  {form.school || 'School not added yet'}
                </span>
              </div>
              <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                <MapPin className='size-3.5 shrink-0' />
                <span className='truncate'>
                  {form.city === CUSTOM_AREA_VALUE
                    ? form.customAddress.subCity || form.customAddress.city
                    : form.city.split(',')[0]}
                </span>
              </div>
              <div className='flex flex-wrap gap-1.5'>
                {form.subjects.length > 0 ? (
                  form.subjects.map((subject) => (
                    <Badge key={subject} variant='secondary'>
                      {subject}
                    </Badge>
                  ))
                ) : (
                  <Badge variant='outline'>Pick your subjects</Badge>
                )}
              </div>
              <div className='grid grid-cols-2 gap-2'>
                <MiniStat
                  label='Format'
                  value={form.format.replace(' (online + in-person)', '')}
                />
                <MiniStat
                  label='Weekly goal'
                  value={form.weeklyGoal.split(' per week')[0]}
                />
              </div>
              {(form.goals || form.bio) && (
                <div className='space-y-2 border-t pt-3 text-xs leading-5 text-muted-foreground'>
                  {form.goals && (
                    <p className='flex gap-1.5'>
                      <Target className='mt-0.5 size-3.5 shrink-0 text-primary' />
                      <span>{form.goals}</span>
                    </p>
                  )}
                  {form.bio && <p className='italic'>{form.bio}</p>}
                </div>
              )}
              <div className='flex items-center gap-1.5 border-t pt-3 text-[11px] text-muted-foreground'>
                <Laptop className='size-3.5' />
                Learner · Abqi
              </div>
            </div>
          </section>

          <SectionCard
            icon={CalendarCheck}
            title='Study tip'
            description='Students who add subjects and a weekly goal get matched with teachers 2× faster.'
          >
            <p className='text-xs leading-5 text-muted-foreground'>
              Keep your grade and school up to date each term so teachers can
              prepare the right material.
            </p>
          </SectionCard>
        </aside>
      </div>

      <SaveBar saving={saving} label='Save student profile' onReset={reset} />
    </form>
  )
}
