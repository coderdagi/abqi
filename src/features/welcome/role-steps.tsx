import { useState } from 'react'
import {
  BookOpen,
  Loader2,
  MapPin,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { createChild } from '@/lib/children'
import {
  CUSTOM_AREA_VALUE,
  emptyCustomAddress,
  resolveAreaSelection,
  validateCustomAddress,
  type CustomAddress,
} from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import { patchMe } from '@/lib/me'
import { priceTypes, type PriceType } from '@/lib/pricing'
import { saveOwnTeacherProfile } from '@/lib/teachers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AreaPicker } from '@/components/area-picker'
import {
  AREA_OPTIONS,
  ChipPicker,
  Field,
  SUBJECT_OPTIONS,
  SelectField,
} from '@/features/settings/profile/shared'

const GRADE_OPTIONS = [
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
  'University',
]

type StepProps = {
  onDone: () => void
  onSkip: () => void
}

/** Learner: picks subjects/grade/area, saved to the same `prefs.learner`
 * shape the full Settings → Profile learner editor reads and writes. */
export function LearnerStep({ onDone, onSkip }: StepProps) {
  const [subjects, setSubjects] = useState<string[]>([])
  const { t } = useI18n()
  const [grade, setGrade] = useState(GRADE_OPTIONS[4])
  const [city, setCity] = useState(AREA_OPTIONS[0])
  const [customAddress, setCustomAddress] = useState<CustomAddress>({
    ...emptyCustomAddress,
  })
  const [saving, setSaving] = useState(false)

  async function handleContinue() {
    if (subjects.length === 0) {
      toast.error('Pick at least one subject you want to learn')
      return
    }
    if (city === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(customAddress)
      if (issue) {
        toast.error(t(issue))
        return
      }
    }
    const resolved = resolveAreaSelection(city, customAddress)
    setSaving(true)
    try {
      await patchMe({
        prefs: {
          learner: {
            subjects,
            grade,
            city: resolved.area,
            customAddress: resolved.customAddress,
          },
        },
      })
      toast.success('Learning preferences saved')
      onDone()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not save your preferences'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='space-y-5'>
      <div className='space-y-1.5'>
        <p className='flex items-center gap-2 text-sm font-semibold'>
          <BookOpen className='size-4 text-primary' /> What do you want to
          learn?
        </p>
        <ChipPicker
          options={SUBJECT_OPTIONS}
          allCurriculum
          selected={subjects}
          onChange={setSubjects}
          allowCustom
          customPlaceholder='Add a subject'
        />
      </div>
      <div className='grid gap-3 sm:grid-cols-2'>
        <SelectField
          label='Grade'
          value={grade}
          onValueChange={setGrade}
          options={GRADE_OPTIONS}
        />
        <AreaPicker
          label='City / area'
          selection={city}
          onSelectionChange={setCity}
          custom={customAddress}
          onCustomChange={setCustomAddress}
        />
      </div>
      <div className='flex flex-wrap gap-2 pt-1'>
        <Button onClick={handleContinue} disabled={saving} className='gap-2'>
          {saving && <Loader2 className='size-4 animate-spin' />}
          Save and continue
        </Button>
        <Button variant='ghost' onClick={onSkip} disabled={saving}>
          I'll do this later
        </Button>
      </div>
    </div>
  )
}

/** Parent: adds a real first child row to `public.children`. */
export function ParentStep({ onDone, onSkip }: StepProps) {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState(GRADE_OPTIONS[3])
  const [birthYear, setBirthYear] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleContinue() {
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('Enter your child’s name, or skip for now')
      return
    }
    setSaving(true)
    const { error } = await createChild({
      name: trimmed,
      grade,
      birthYear: birthYear ? Number(birthYear) : null,
      subjects: [],
      consent: null,
    })
    setSaving(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(`${trimmed} added to your family`)
    onDone()
  }

  return (
    <div className='space-y-5'>
      <div className='space-y-1.5'>
        <p className='flex items-center gap-2 text-sm font-semibold'>
          <Users className='size-4 text-primary' /> Add your first child
        </p>
        <p className='text-sm text-muted-foreground'>
          One account per child — used for bookings, lessons and consent
          records. You can add more any time from Children.
        </p>
      </div>
      <div className='grid gap-3 sm:grid-cols-2'>
        <Field label='Full name' className='sm:col-span-2'>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder='e.g. Hana Mekonnen'
          />
        </Field>
        <SelectField
          label='Grade'
          value={grade}
          onValueChange={setGrade}
          options={GRADE_OPTIONS}
        />
        <Field label='Birth year (optional)'>
          <Input
            inputMode='numeric'
            value={birthYear}
            onChange={(e) => setBirthYear(e.target.value)}
            placeholder='e.g. 2014'
          />
        </Field>
      </div>
      <div className='flex flex-wrap gap-2 pt-1'>
        <Button onClick={handleContinue} disabled={saving} className='gap-2'>
          {saving && <Loader2 className='size-4 animate-spin' />}
          Add child and continue
        </Button>
        <Button variant='ghost' onClick={onSkip} disabled={saving}>
          I'll do this later
        </Button>
      </div>
    </div>
  )
}

/** Teacher: creates their real row in `public.teachers` — the only way
 * they appear in the public directory. Mirrors the full editor's shape with
 * sensible defaults for fields not collected here. */
export function TeacherStep({
  name: teacherName,
  onDone,
  onSkip,
}: StepProps & { name: string }) {
  const [headline, setHeadline] = useState('')
  const { t } = useI18n()
  const [subjects, setSubjects] = useState<string[]>([])
  const [area, setArea] = useState(AREA_OPTIONS[0])
  const [customAddress, setCustomAddress] = useState<CustomAddress>({
    ...emptyCustomAddress,
  })
  const [priceEtb, setPriceEtb] = useState('350')
  const [priceType, setPriceType] = useState<PriceType>('lesson')
  const [bio, setBio] = useState('')
  const [online, setOnline] = useState(true)
  const [inPerson, setInPerson] = useState(false)
  const [saving, setSaving] = useState(false)

  async function handleContinue() {
    if (!headline.trim()) {
      toast.error('Add a short headline, e.g. "Grade 9-12 Math tutor"')
      return
    }
    if (subjects.length === 0) {
      toast.error('Choose at least one subject you teach')
      return
    }
    if (bio.trim().length < 20) {
      toast.error('Write a short bio (at least 20 characters)')
      return
    }
    if (!online && !inPerson) {
      toast.error('Choose at least one teaching mode')
      return
    }
    if (area === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(customAddress)
      if (issue) {
        toast.error(t(issue))
        return
      }
    }
    const resolvedArea = resolveAreaSelection(area, customAddress)
    setSaving(true)
    const { error } = await saveOwnTeacherProfile({
      name: teacherName,
      subjects,
      grades: '',
      priceEtb: Math.max(0, Math.round(Number(priceEtb) || 0)),
      priceType,
      area: resolvedArea.area,
      customAddress: resolvedArea.customAddress,
      online,
      inPerson,
      bio: bio.trim(),
      freeTimes: [],
      headline: headline.trim(),
      languages: [],
      experienceYears: null,
      qualifications: '',
      certifications: '',
      cvUrl: '',
      introVideoUrl: '',
    })
    setSaving(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success('Your teacher profile is live')
    onDone()
  }

  return (
    <div className='space-y-5'>
      <div className='space-y-1.5'>
        <p className='flex items-center gap-2 text-sm font-semibold'>
          <Sparkles className='size-4 text-primary' /> Set up your public
          profile
        </p>
        <p className='text-sm text-muted-foreground'>
          This is what parents and learners see in the directory. You can refine
          every detail later from Settings.
        </p>
      </div>
      <Field label='Headline'>
        <Input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder='e.g. Grade 9–12 Mathematics tutor'
        />
      </Field>
      <div className='space-y-1.5'>
        <p className='text-sm font-medium'>Subjects you teach</p>
        <ChipPicker
          options={SUBJECT_OPTIONS}
          allCurriculum
          selected={subjects}
          onChange={setSubjects}
          allowCustom
          customPlaceholder='Add a subject'
        />
      </div>
      <div className='grid gap-3 sm:grid-cols-2'>
        <AreaPicker
          label='Area'
          selection={area}
          onSelectionChange={setArea}
          custom={customAddress}
          onCustomChange={setCustomAddress}
        />
        <Field label='Price (ETB)'>
          <div className='relative'>
            <Wallet className='pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              className='ps-9'
              inputMode='numeric'
              value={priceEtb}
              onChange={(e) => setPriceEtb(e.target.value)}
            />
          </div>
        </Field>
        <Field label='Price type'>
          <select
            className='h-10 w-full rounded-md border bg-background px-3'
            value={priceType}
            onChange={(e) => setPriceType(e.target.value as PriceType)}
          >
            {priceTypes.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className='flex flex-wrap gap-4'>
        <label className='flex items-center gap-2 text-sm'>
          <Checkbox
            checked={online}
            onCheckedChange={(v) => setOnline(Boolean(v))}
          />
          Online
        </label>
        <label className='flex items-center gap-2 text-sm'>
          <Checkbox
            checked={inPerson}
            onCheckedChange={(v) => setInPerson(Boolean(v))}
          />
          In person
        </label>
        {area && area !== CUSTOM_AREA_VALUE && (
          <Badge variant='secondary' className='gap-1'>
            <MapPin className='size-3' /> {area}
          </Badge>
        )}
      </div>
      <Field label='Short bio'>
        <Textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder='Tell parents and learners about your teaching style and experience.'
          rows={3}
        />
      </Field>
      <div className='flex flex-wrap gap-2 pt-1'>
        <Button onClick={handleContinue} disabled={saving} className='gap-2'>
          {saving && <Loader2 className='size-4 animate-spin' />}
          Publish and continue
        </Button>
        <Button variant='ghost' onClick={onSkip} disabled={saving}>
          I'll do this later
        </Button>
      </div>
    </div>
  )
}
